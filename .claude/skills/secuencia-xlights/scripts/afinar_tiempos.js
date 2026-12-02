// Afinado de tiempos a alta resolucion (5.8 ms): mueve cada golpe/contratiempo/nota al INICIO real del ataque
// del sonido y mide el desfase que tenia. Reescribe analisis.json con los tiempos afinados.
// Uso: node afinar_tiempos.js <mp3> <analisis.json>
const { execFileSync } = require('child_process');
const fs = require('fs');
const [, , MP3, ANA] = process.argv;
const A = JSON.parse(fs.readFileSync(ANA, 'utf8'));
const SR = 22050, HOP = 128, N = 1024;
const raw = execFileSync('ffmpeg', ['-v', 'error', '-i', MP3, '-ac', '1', '-ar', String(SR), '-f', 'f32le', '-'], { maxBuffer: 1 << 30 });
const x = new Float32Array(raw.buffer, raw.byteOffset, raw.length / 4);
const nF = Math.floor((x.length - N) / HOP), fps = SR / HOP;

function fft(re, im) {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) { let b = n >> 1; for (; j & b; b >>= 1) j ^= b; j ^= b; if (i < j) { [re[i], re[j]] = [re[j], re[i]]; [im[i], im[j]] = [im[j], im[i]]; } }
  for (let len = 2; len <= n; len <<= 1) {
    const a = -2 * Math.PI / len, wr = Math.cos(a), wi = Math.sin(a);
    for (let i = 0; i < n; i += len) { let cr = 1, ci = 0;
      for (let k = 0; k < len / 2; k++) { const p = i + k, q = p + len / 2;
        const vr = re[q] * cr - im[q] * ci, vi = re[q] * ci + im[q] * cr;
        re[q] = re[p] - vr; im[q] = im[p] - vi; re[p] += vr; im[p] += vi;
        const t = cr * wr - ci * wi; ci = cr * wi + ci * wr; cr = t; } } }
}
const win = new Float64Array(N).map((_, i) => 0.5 - 0.5 * Math.cos(2 * Math.PI * i / N));
let prev = new Float64Array(N / 2); const flux = new Float32Array(nF);
for (let f = 0; f < nF; f++) {
  const re = new Float64Array(N), im = new Float64Array(N);
  for (let i = 0; i < N; i++) re[i] = x[f * HOP + i] * win[i];
  fft(re, im); let fl = 0;
  for (let k = 1; k < N / 2; k++) { const m = Math.log1p(100 * Math.hypot(re[k], im[k])); const d = m - prev[k]; if (d > 0) fl += d; prev[k] = m; }
  flux[f] = fl;
}
// Tiempo (ms) de un frame: el ataque empieza donde la ventana empieza a "ver" el sonido nuevo -> final de la ventana
// anterior ~ inicio del frame + N/2 (centro). Usamos el centro de la ventana como instante del ataque.
const tms = f => (f * HOP + N / 2) / SR * 1000;
const frm = t => Math.round((t / 1000 * SR - N / 2) / HOP);

// Busca el ataque cerca de t: pico de flujo en +-ventana y, desde el pico hacia atras, el punto donde el flujo
// sube por encima del 50% del pico (inicio del ataque). Devuelve null si no hay ataque claro.
function ataque(t, vent = 70) {
  const a = frm(t - vent), b = frm(t + vent);
  let pk = -1, pv = 0;
  for (let f = Math.max(1, a); f <= Math.min(nF - 2, b); f++) if (flux[f] > pv) { pv = flux[f]; pk = f; }
  if (pk < 0) return null;
  // ruido local: mediana del flujo en +-300 ms
  const loc = []; for (let f = frm(t - 300); f <= frm(t + 300); f++) if (f >= 0 && f < nF) loc.push(flux[f]);
  loc.sort((p, q) => p - q); const med = loc[loc.length >> 1] || 1e-9;
  if (pv < med * 1.8) return null;
  let s = pk; while (s > a && flux[s - 1] > med + (pv - med) * 0.5) s--;
  return tms(s);
}

const informe = [];
function afinar(lista, vent, nombre) {
  let movidos = 0; const desf = [];
  const out = lista.map(t => { const r = ataque(t, vent); if (r === null) return t; desf.push(t - r); if (Math.abs(t - r) > 1) movidos++; return Math.round(r); });
  const abs = desf.map(Math.abs).sort((a, b) => a - b);
  const q = p => abs.length ? Math.round(abs[Math.floor(p * (abs.length - 1))]) : 0;
  const media = desf.length ? Math.round(desf.reduce((a, b) => a + b, 0) / desf.length) : 0;
  console.log(`${nombre}: ${desf.length}/${lista.length} con ataque claro | desfase medio ${media} ms (+ = la luz iba tarde) | |desfase| mediana ${q(.5)} p90 ${q(.9)} max ${q(1)} ms | >40ms: ${abs.filter(v => v > 40).length}`);
  return { out, desf };
}

// 1) Golpes: desfase por zonas de la cancion (antes de tocar nada)
const g = afinar(A.beats, 70, 'Golpes');
const zonas = [];
for (let z = 0; z < A.durationMs; z += 15000) {
  const d = A.beats.map((t, i) => [t, g.out[i]]).filter(([t]) => t >= z && t < z + 15000).map(([t, r]) => t - r).filter(v => v !== 0);
  if (!d.length) continue;
  const m = Math.round(d.reduce((a, b) => a + b, 0) / d.length);
  zonas.push(`${(z / 1000).toFixed(0)}s:${m > 0 ? '+' : ''}${m}`);
}
console.log('Desfase medio de los golpes por tramos de 15 s (ms):', zonas.join('  '));

// 2) Contratiempos, notas, acentos
const off = afinar(A.offbeats.map(o => o[0]), 60, 'Contratiempos');
const notas = afinar(A.onsets, 50, 'Notas');
const acc = afinar(A.accents, 60, 'Acentos');

// 3) Golpes afinados, pero sin romper la rejilla: si un ataque se va >60 ms, se queda el tiempo de rejilla
const beats = A.beats.map((t, i) => (Math.abs(g.out[i] - t) <= 60 ? g.out[i] : t));
const mapa = new Map(A.beats.map((t, i) => [t, beats[i]]));
A.bars = A.bars.map(t => mapa.get(t) ?? t);
A.beats = beats;
A.offbeats = A.offbeats.map((o, i) => [off.out[i], o[1]]);
A.onsets = notas.out; A.accents = acc.out;
A.afinado = true;

// ---- Envolvente de volumen (para que el brillo siga a la musica) y caida de cada golpe ----
// RMS en ventanas de 1024 muestras cada 5.8 ms, en dB
const rmsDb = new Float32Array(nF);
for (let f = 0; f < nF; f++) { let s = 0; for (let i = 0; i < N; i++) { const v = x[f * HOP + i]; s += v * v; } rmsDb[f] = 10 * Math.log10(s / N + 1e-10); }
// Envolvente suave cada 50 ms (media de ~150 ms), normalizada 0..1 entre el percentil 5 y el 98 de la cancion
const ENV_STEP = 50, env = [];
for (let t = 0; t < A.durationMs; t += ENV_STEP) { let s = 0, c = 0; for (let f = frm(t - 75); f <= frm(t + 75); f++) if (f >= 0 && f < nF) { s += rmsDb[f]; c++; } env.push(c ? s / c : -100); }
const ord = [...env].sort((a, b) => a - b), lo = ord[Math.floor(ord.length * 0.05)], hi = ord[Math.floor(ord.length * 0.98)];
A.env = env.map(v => +Math.max(0, Math.min(1, (v - lo) / (hi - lo))).toFixed(3)); A.envStep = ENV_STEP;
// Caida: cuanto tarda el sonido de un golpe en bajar 6 dB desde su pico (lo que "suena" ese golpe)
function caida(t) {
  const f0 = frm(t); let pk = f0, pv = -1e9;
  for (let f = f0; f <= f0 + Math.round(0.06 * fps) && f < nF; f++) if (rmsDb[f] > pv) { pv = rmsDb[f]; pk = f; }
  let f = pk; const lim = pk + Math.round(1.2 * fps);
  while (f < lim && f < nF - 1 && rmsDb[f] > pv - 6) f++;
  return Math.round((f - frm(t)) / fps * 1000);
}
A.beatDecay = A.beats.map(caida);
A.offDecay = A.offbeats.map(o => caida(o[0]));
const dd = [...A.beatDecay].sort((a, b) => a - b);
console.log(`Caida de los golpes (ms): p10 ${dd[Math.floor(dd.length * .1)]} mediana ${dd[dd.length >> 1]} p90 ${dd[Math.floor(dd.length * .9)]}`);
fs.writeFileSync(ANA, JSON.stringify(A));
fs.writeFileSync(ANA, JSON.stringify(A));
console.log('analisis.json actualizado con tiempos afinados');
