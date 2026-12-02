// Analiza un mp3: tempo, golpes (beats), compases, acentos y energia. Salida JSON.
// Uso: node analizar.js <mp3> <salida.json>
const { execFileSync } = require('child_process');
const fs = require('fs');
const [, , MP3, OUT] = process.argv;
const SR = 22050, HOP = 512, N = 2048;

const raw = execFileSync('ffmpeg', ['-v', 'error', '-i', MP3, '-ac', '1', '-ar', String(SR), '-f', 'f32le', '-'], { maxBuffer: 1 << 30 });
const x = new Float32Array(raw.buffer, raw.byteOffset, raw.length / 4);
const nF = Math.floor((x.length - N) / HOP);
const fps = SR / HOP;

// FFT radix-2
function fft(re, im) {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) { let b = n >> 1; for (; j & b; b >>= 1) j ^= b; j ^= b; if (i < j) { [re[i], re[j]] = [re[j], re[i]]; [im[i], im[j]] = [im[j], im[i]]; } }
  for (let len = 2; len <= n; len <<= 1) {
    const a = -2 * Math.PI / len, wr = Math.cos(a), wi = Math.sin(a);
    for (let i = 0; i < n; i += len) {
      let cr = 1, ci = 0;
      for (let k = 0; k < len / 2; k++) {
        const ur = re[i + k], ui = im[i + k];
        const vr = re[i + k + len / 2] * cr - im[i + k + len / 2] * ci, vi = re[i + k + len / 2] * ci + im[i + k + len / 2] * cr;
        re[i + k] = ur + vr; im[i + k] = ui + vi; re[i + k + len / 2] = ur - vr; im[i + k + len / 2] = ui - vi;
        const t = cr * wr - ci * wi; ci = cr * wi + ci * wr; cr = t;
      }
    }
  }
}

const win = new Float32Array(N).map((_, i) => 0.5 - 0.5 * Math.cos(2 * Math.PI * i / N));
const half = N / 2;
let prev = new Float32Array(half);
const flux = new Float32Array(nF), rms = new Float32Array(nF), low = new Float32Array(nF);
const fLow = new Float32Array(nF), fMid = new Float32Array(nF), fHigh = new Float32Array(nF);
const lowBin = Math.round(150 * N / SR), midBin = Math.round(2500 * N / SR), hiBin = Math.round(5000 * N / SR);
for (let f = 0; f < nF; f++) {
  const re = new Float64Array(N), im = new Float64Array(N);
  let e = 0;
  for (let i = 0; i < N; i++) { const s = x[f * HOP + i]; re[i] = s * win[i]; e += s * s; }
  rms[f] = Math.sqrt(e / N);
  fft(re, im);
  let fl = 0, lo = 0;
  for (let k = 1; k < half; k++) {
    const m = Math.log1p(100 * Math.hypot(re[k], im[k]));
    const d = m - prev[k]; if (d > 0) { fl += d; if (k <= lowBin) fLow[f] += d; else if (k <= midBin) fMid[f] += d; else if (k >= hiBin) fHigh[f] += d; }
    if (k <= lowBin) lo += m;
    prev[k] = m;
  }
  flux[f] = fl; low[f] = lo;
}

// Normalizar flujo (quitar media movil)
const onset = new Float32Array(nF);
const W = Math.round(fps * 0.5);
for (let f = 0; f < nF; f++) {
  let s = 0, c = 0;
  for (let j = Math.max(0, f - W); j < Math.min(nF, f + W); j++) { s += flux[j]; c++; }
  onset[f] = Math.max(0, flux[f] - s / c);
}
const omax = Math.max(...onset); for (let f = 0; f < nF; f++) onset[f] /= omax;

// Tempo por autocorrelacion (60-180 BPM, sesgo hacia ~110)
let best = 0, bestLag = 0;
for (let bpm = 60; bpm <= 180; bpm += 0.5) {
  const lag = fps * 60 / bpm;
  let s = 0;
  for (let f = Math.ceil(lag); f < nF; f++) s += onset[f] * (onset[Math.round(f - lag)] || 0);
  s *= Math.exp(-0.5 * Math.pow(Math.log2(bpm / 110) / 0.9, 2));
  if (s > best) { best = s; bestLag = lag; }
}
const bpm = fps * 60 / bestLag;

// Seguimiento de golpes por programacion dinamica (Ellis 2007)
const score = new Float64Array(nF), back = new Int32Array(nF).fill(-1);
const alpha = 100;
for (let f = 0; f < nF; f++) {
  let bs = 0, bp = -1;
  for (let p = Math.round(f - 2 * bestLag); p <= Math.round(f - bestLag / 2); p++) {
    if (p < 0) continue;
    const s = score[p] - alpha * Math.pow(Math.log((f - p) / bestLag), 2);
    if (bp < 0 || s > bs) { bs = s; bp = p; }
  }
  score[f] = onset[f] + (bp >= 0 ? bs : 0); back[f] = bp;
}
let f = nF - 1; for (let k = nF - Math.round(bestLag); k < nF; k++) if (score[k] > score[f]) f = k;
const beatsF = []; while (f >= 0) { beatsF.unshift(f); f = back[f]; }
const tms = fr => Math.round((fr * HOP + N / 2) / SR * 1000);
const beats = beatsF.map(tms);

// Compas (4/4): elegir la fase con mas energia de graves en el primer tiempo
let bestPh = 0, bestV = -1;
for (let ph = 0; ph < 4; ph++) { let v = 0; for (let i = ph; i < beatsF.length; i += 4) v += low[beatsF[i]] + 20 * onset[beatsF[i]]; if (v > bestV) { bestV = v; bestPh = ph; } }
const bars = beats.filter((_, i) => i % 4 === bestPh);

// Energia suavizada por compas (0..1)
const sm = Array.from(rms); const E = [];
for (let i = 0; i < bars.length; i++) {
  const a = Math.floor(bars[i] / 1000 * fps), b = Math.floor((bars[i + 1] || tms(nF)) / 1000 * fps);
  let s = 0; for (let k = a; k < b; k++) s += sm[k] || 0; E.push(s / Math.max(1, b - a));
}
const emin = Math.min(...E), emax = Math.max(...E);
const barEnergy = E.map(e => +((e - emin) / (emax - emin)).toFixed(3));

// Acentos: picos de onset fuertes (top ~8%), separados >= 1 golpe
const peaks = [];
for (let k = 2; k < nF - 2; k++) if (onset[k] > 0.35 && onset[k] >= onset[k - 1] && onset[k] >= onset[k + 1]) peaks.push([k, onset[k]]);
peaks.sort((a, b) => b[1] - a[1]);
const chosen = [];
for (const [k] of peaks) { if (chosen.length >= Math.round(beats.length * 0.08)) break; if (chosen.every(c => Math.abs(c - k) > bestLag)) chosen.push(k); }
const accents = chosen.sort((a, b) => a - b).map(tms);

// Secciones: cambios de energia entre bloques de 4 compases
const blocks = [];
for (let i = 0; i < bars.length; i += 4) { const sl = barEnergy.slice(i, i + 4); blocks.push({ start: bars[i], energy: +(sl.reduce((a, b) => a + b, 0) / sl.length).toFixed(3) }); }

// Golpes por banda (bombo = graves, caja/voz = medios, platos = agudos): picos sobre umbral adaptativo
function picos(env, sens, minGapMs) {
  const out = [], gap = Math.round(minGapMs / 1000 * fps), w = Math.round(fps * 0.4);
  const mx = Math.max(...env);
  let last = -1e9;
  for (let k = 1; k < nF - 1; k++) {
    if (!(env[k] > env[k - 1] && env[k] >= env[k + 1])) continue;
    let s = 0, c = 0; for (let j = Math.max(0, k - w); j < Math.min(nF, k + w); j++) { s += env[j]; c++; }
    if (env[k] > s / c * sens && env[k] > mx * 0.08 && k - last >= gap) { out.push(tms(k)); last = k; }
  }
  return out;
}
const kicks = picos(fLow, 1.8, 180), snares = picos(fMid, 1.8, 180), hats = picos(fHigh, 1.8, 110);

// Diagnostico: que tal caen los golpes sobre los ataques reales (desfase en ms)
const near = (arr, t) => { let b = 1e9; for (const a of arr) { const d = a - t; if (Math.abs(d) < Math.abs(b)) b = d; } return b; };
const allOn = picos(flux, 1.5, 100);
const desf = beats.map(t => near(allOn, t)).filter(d => Math.abs(d) < 150);
desf.sort((a, b) => a - b);
console.log(`Golpes con ataque real a <150ms: ${desf.length}/${beats.length}, desfase mediano ${desf[desf.length >> 1]}ms`);
const ib = beats.slice(1).map((t, i) => t - beats[i]); ib.sort((a, b) => a - b);
console.log(`Intervalo entre golpes: min ${ib[0]} mediana ${ib[ib.length >> 1]} max ${ib[ib.length - 1]} ms`);
console.log(`Bombos ${kicks.length} | cajas ${snares.length} | platos ${hats.length} | ataques ${allOn.length}`);

// Golpes con fuerza (0..1 relativa a su banda) para que los efectos sigan el ritmo real y su intensidad
function conFuerza(tiempos, env) {
  const v = tiempos.map(t => { const k = Math.round((t / 1000 * SR - N / 2) / HOP); let m = 0; for (let j = k - 1; j <= k + 1; j++) m = Math.max(m, env[j] || 0); return m; });
  const s = [...v].sort((a, b) => a - b), p95 = s[Math.floor(s.length * 0.95)] || 1;
  return tiempos.map((t, i) => [t, +Math.min(1, v[i] / p95).toFixed(2)]);
}
// Rejilla de corcheas para saber en que parte del compas cae cada golpe (0..7)
function corchea(t) {
  let i = beats.findIndex((b, j) => t < (beats[j + 1] || 1e12)); if (i < 0) i = beats.length - 1;
  const bl = (beats[i + 1] || beats[i] + bestLag * HOP / SR * 1000) - beats[i];
  const frac = (t - beats[i]) / bl;
  return { beat: i, sub: frac < 0.25 ? 0 : frac < 0.75 ? 1 : 2 }; // 0 = en el golpe, 1 = contratiempo, 2 = casi el siguiente
}
const ritmo = { kick: conFuerza(kicks, fLow), snare: conFuerza(snares, fMid), hat: conFuerza(hats, fHigh), nota: conFuerza(allOn, flux) };
for (const k of Object.keys(ritmo)) ritmo[k] = ritmo[k].map(([t, s]) => { const c = corchea(t); return [t, s, c.beat, c.sub]; });
const enGolpe = a => (100 * a.filter(x => x[3] !== 1).length / a.length).toFixed(0);
console.log(`En el golpe (no contratiempo): bombo ${enGolpe(ritmo.kick)}% caja ${enGolpe(ritmo.snare)}% platos ${enGolpe(ritmo.hat)}% notas ${enGolpe(ritmo.nota)}%`);

// Fuerza real de cada golpe y de cada contratiempo (corchea), normalizada por la energia local
const fuerzaEn = t => { const k = Math.round((t / 1000 * SR - N / 2) / HOP); let m = 0; for (let j = k - 2; j <= k + 2; j++) m = Math.max(m, flux[j] || 0); return m; };
const locNorm = (t, v) => { // relativa a lo habitual en los ~4 s de alrededor (asi una parte suave tambien tiene "fuertes")
  const vec = beats.filter(b => Math.abs(b - t) < 4000).map(fuerzaEn).sort((a, b) => a - b);
  return Math.min(1, v / (vec[Math.floor(vec.length * 0.9)] || 1));
};
const beatStr = beats.map(t => +locNorm(t, fuerzaEn(t)).toFixed(2));
const offbeats = beats.slice(0, -1).map((t, i) => { const o = (t + beats[i + 1]) / 2; return [Math.round(o), +locNorm(o, fuerzaEn(o)).toFixed(2)]; });
const hist = a => [0.3, 0.6, 0.85].map(u => a.filter(v => v >= u).length).join('/');
console.log(`Golpes >=0.3/0.6/0.85: ${hist(beatStr)} de ${beats.length} | contratiempos: ${hist(offbeats.map(o => o[1]))}`);

const res = { durationMs: tms(nF), bpm: +bpm.toFixed(1), beats, bars, barEnergy, accents, blocks, kicks, snares, hats, onsets: allOn, ritmo, beatStr, offbeats };
fs.writeFileSync(OUT, JSON.stringify(res));
console.log(`BPM ${res.bpm} | golpes ${beats.length} | compases ${bars.length} | acentos ${accents.length}`);
console.log('Energia por bloque de 4 compases:');
console.log(blocks.map(b => `${(b.start / 1000).toFixed(1)}s:${b.energy}`).join('  '));
