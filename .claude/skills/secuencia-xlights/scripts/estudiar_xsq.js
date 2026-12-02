// Estadisticas de como esta hecha una secuencia .xsq
const fs = require('fs');
const file = process.argv[2];
const t = fs.readFileSync(file, 'utf8');
const dur = parseFloat((t.match(/<sequenceDuration>([\d.]+)/) || [])[1]) * 1000;
const db = [...(t.match(/<EffectDB>([\s\S]*?)<\/EffectDB>/) || ['', ''])[1].matchAll(/<Effect>([\s\S]*?)<\/Effect>/g)].map(m => m[1]);
const ee = (t.match(/<ElementEffects>([\s\S]*?)<\/ElementEffects>/) || ['', ''])[1];

const efs = [];
const timing = {};
for (const em of ee.matchAll(/<Element type="(\w+)" name="([^"]+)">([\s\S]*?)<\/Element>/g)) {
  const [, type, name, body] = em;
  if (type === 'timing') { timing[name] = (body.match(/<Effect /g) || []).length; continue; }
  // capas del elemento, y sub-capas (submodelos/strands)
  let layerIdx = 0;
  for (const lm of body.matchAll(/<(EffectLayer|SubModelEffectLayer|Strand)([^>]*)>([\s\S]*?)<\/\1>/g)) {
    const sub = lm[1] !== 'EffectLayer';
    const li = sub ? 0 : layerIdx++;
    for (const m of lm[3].matchAll(/<Effect ([^>]*?)\/?>/g)) {
      const a = Object.fromEntries([...m[1].matchAll(/(\w+)="([^"]*)"/g)].map(x => [x[1], x[2]]));
      efs.push({ el: name, sub, layer: li, name: a.name, s: +a.startTime, e: +a.endTime, set: db[+a.ref] || '' });
    }
  }
}
const n = efs.length;
console.log(`\n=== ${file.split(/[\\/]/).pop()} | ${(dur / 1000).toFixed(0)}s | ${n} efectos | ${(n / dur * 1000).toFixed(1)} efectos/s`);
console.log('Pistas de tiempo:', JSON.stringify(timing));
const cnt = (arr, k) => { const o = {}; arr.forEach(x => o[k(x)] = (o[k(x)] || 0) + 1); return Object.entries(o).sort((a, b) => b[1] - a[1]); };
console.log('Tipos:', cnt(efs, x => x.name).slice(0, 18).map(([k, v]) => `${k} ${(100 * v / n).toFixed(0)}%`).join(', '));
const d = efs.map(x => x.e - x.s).sort((a, b) => a - b);
const q = p => d[Math.floor(p * (d.length - 1))];
console.log(`Duracion efecto ms: p10 ${q(.1)} p25 ${q(.25)} mediana ${q(.5)} p75 ${q(.75)} p90 ${q(.9)}`);
console.log(`<0.6s: ${(100 * d.filter(x => x < 600).length / n).toFixed(0)}%  | >8s: ${(100 * d.filter(x => x > 8000).length / n).toFixed(0)}%`);
console.log('En submodelos/strands:', (100 * efs.filter(x => x.sub).length / n).toFixed(0) + '%', '| capas max:', Math.max(...efs.map(x => x.layer)) + 1);
console.log('Elementos mas usados:', cnt(efs, x => x.el).slice(0, 14).map(([k, v]) => `${k}:${v}`).join(', '));
// Concurrencia: elementos activos a la vez (muestreo cada 250ms)
const act = [];
for (let tt = 0; tt < dur; tt += 250) act.push(new Set(efs.filter(x => x.s <= tt && x.e > tt).map(x => x.el)).size);
act.sort((a, b) => a - b);
console.log(`Elementos activos a la vez: mediana ${act[act.length >> 1]} p90 ${act[Math.floor(act.length * .9)]} max ${act[act.length - 1]} (de ${new Set(efs.map(x => x.el)).size} usados)`);
// Ajustes tipicos
const sets = efs.map(x => x.set);
const has = k => (100 * sets.filter(s => s.includes(k)).length / n).toFixed(0) + '%';
console.log(`Con fade in/out: ${has('T_TEXTCTRL_Fade')} | value curves: ${has('VALUECURVE')} | On con rampa: ${(100 * efs.filter(x => x.name === 'On' && /Eff_On_(Start|End)=(?!100)/.test(x.set)).length / Math.max(1, efs.filter(x => x.name === 'On').length)).toFixed(0)}% de los On | Shimmer en On: ${has('E_CHECKBOX_On_Shimmer=1')}`);
// Ejemplos de ajustes de los efectos mas comunes
for (const [tipo] of cnt(efs, x => x.name).slice(0, 6)) {
  const ex = efs.find(x => x.name === tipo && x.set.length > 20);
  if (ex) console.log(`  ej ${tipo} (${ex.e - ex.s}ms, ${ex.el}): ${ex.set.slice(0, 260)}`);
}
// Ritmo de cambios: inicios de efecto por segundo en una ventana central
const mid = dur / 2, ini = efs.filter(x => x.s >= mid && x.s < mid + 10000);
console.log(`Inicios de efecto en 10s centrales: ${ini.length}; distintos instantes: ${new Set(ini.map(x => x.s)).size}`);
