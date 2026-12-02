// Mide sobre el .fseq renderizado: (1) correlacion brillo total vs volumen, (2) desfase de los destellos vs golpes del audio
const abrir = require(require('path').join(__dirname, 'leer_fseq.js')); const A = JSON.parse(require('fs').readFileSync(process.argv[3] || 'analisis.json', 'utf8'));
const path = process.argv[2]; const F = abrir(path);
const L = new Float64Array(F.frames), up = new Float64Array(F.frames);
let prev = null;
for (let f = 0; f < F.frames; f++) { const fr = F.frame(f); let s = 0, u = 0; for (let i = 0; i < fr.length; i++) { s += fr[i]; if (prev) { const d = fr[i] - prev[i]; if (d > 0) u += d; } } L[f] = s; up[f] = u; prev = Buffer.from(fr); }
// (1) correlacion con la envolvente (cada 50 ms), desde 2 s hasta el final
const xs = [], ys = [];
for (let t = 2000; t < Math.min(A.durationMs, F.frames * F.step) - 500; t += 50) { xs.push(L[Math.floor(t / F.step)]); ys.push(A.env[Math.round(t / A.envStep)]); }
const m = a => a.reduce((p, q) => p + q, 0) / a.length, mx = m(xs), my = m(ys);
let sxy = 0, sxx = 0, syy = 0; xs.forEach((v, i) => { sxy += (v - mx) * (ys[i] - my); sxx += (v - mx) ** 2; syy += (ys[i] - my) ** 2; });
const corr = sxy / Math.sqrt(sxx * syy);
// (2) para cada golpe fuerte del audio (fuerza>=0.6), el frame de subida de luz mas fuerte en +-100 ms
const off = [];
A.beats.forEach((t, i) => {
  if (A.beatStr[i] < 0.6) return;
  const f0 = Math.floor(t / F.step); let best = -1, bv = 0;
  for (let f = f0 - 4; f <= f0 + 4; f++) if (f > 0 && f < F.frames && up[f] > bv) { bv = up[f]; best = f; }
  if (best >= 0 && bv > 0) off.push(best * F.step - t);
});
off.sort((a, b) => a - b);
const q = p => off[Math.floor(p * (off.length - 1))];
const tarde = off.filter(v => v > 10).length;
console.log(`${path.split(/[\/]/).slice(-2).join('/')}\n  correlacion brillo/volumen: ${corr.toFixed(2)} | destellos en golpes fuertes: ${off.length}, desfase luz-sonido mediana ${q(.5)} ms (p10 ${q(.1)}, p90 ${q(.9)}) | llegan >10 ms tarde: ${tarde} (${(100 * tarde / off.length).toFixed(0)}%)`);
