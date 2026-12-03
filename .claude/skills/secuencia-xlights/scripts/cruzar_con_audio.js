// Cruza una secuencia hecha a mano (.xsq) con el analisis de su audio (analizar.js + afinar_tiempos.js)
// para ver como coloca, dimensiona y elige los efectos respecto a la musica.
// Uso: node cruzar.js <xsq> <analisis.json> [--json salida.json]
// El analisis debe ser del MISMO audio que usa la secuencia (analizar.js + afinar_tiempos.js). Se corrige solo el
// adelanto/retraso constante con el que este hecha (adelantoLuzMs; negativo = la luz se adelanta al sonido).
const fs = require('fs');
const [, , XSQ, ANA] = process.argv;
const salidaJson = process.argv.includes('--json') ? process.argv[process.argv.indexOf('--json') + 1] : null;
const t = fs.readFileSync(XSQ, 'utf8');
const A = JSON.parse(fs.readFileSync(ANA, 'utf8'));
const db = [...(t.match(/<EffectDB>([\s\S]*?)<\/EffectDB>/) || ['', ''])[1].matchAll(/<Effect>([\s\S]*?)<\/Effect>/g)].map(m => m[1]);
const pal = [...(t.match(/<ColorPalettes>([\s\S]*?)<\/ColorPalettes>/) || ['', ''])[1].matchAll(/<ColorPalette>([\s\S]*?)<\/ColorPalette>/g)].map(m => m[1]);
const ee = (t.match(/<ElementEffects>([\s\S]*?)<\/ElementEffects>/) || ['', ''])[1];
const efs = [], timing = {};
for (const em of ee.matchAll(/<Element type="(\w+)" name="([^"]+)">([\s\S]*?)<\/Element>/g)) {
  const [, type, name, body] = em;
  if (type === 'timing') {
    timing[name] = [...body.matchAll(/<Effect ([^>]*?)\/?>/g)].map(m => +(m[1].match(/startTime="(\d+)"/) || [])[1]);
    continue;
  }
  let li = 0;
  for (const lm of body.matchAll(/<(EffectLayer|SubModelEffectLayer|Strand)([^>]*)>([\s\S]*?)<\/\1>/g)) {
    const sub = lm[1] !== 'EffectLayer', layer = sub ? 0 : li++;
    for (const m of lm[3].matchAll(/<Effect ([^>]*?)\/?>/g)) {
      const a = Object.fromEntries([...m[1].matchAll(/(\w+)="([^"]*)"/g)].map(x => [x[1], x[2]]));
      efs.push({ el: name, sub, layer, tipo: a.name, s: +a.startTime, e: +a.endTime, set: db[+a.ref] || '', pal: pal[+a.palette] || '' });
    }
  }
}
const dur = A.durationMs, beats = A.beats, nb = beats.length;
// Adelanto/retraso constante con el que esta hecha la secuencia: el que mas inicios pone sobre golpes y contratiempos
let ADELANTO = 0;
{
  const ini0 = [...new Set(efs.map(x => x.s))];
  const rej = [...beats, ...A.offbeats.map(o => o[0])].sort((a, b) => a - b);
  const near = x => { let lo = 0, hi = rej.length - 1; while (hi - lo > 1) { const m = (lo + hi) >> 1; if (rej[m] < x) lo = m; else hi = m; } return Math.min(Math.abs(rej[lo] - x), Math.abs(rej[hi] - x)); };
  let mejorN = -1;
  for (let d = -200; d <= 100; d += 5) { const n = ini0.filter(v => near(v - d) <= 30).length; if (n > mejorN) { mejorN = n; ADELANTO = d; } }
  for (const x of efs) { x.s -= ADELANTO; x.e -= ADELANTO; }
}
const bl = (beats[nb - 1] - beats[0]) / (nb - 1); // duracion media de un golpe
const off = A.offbeats.map(o => o[0]), notas = A.onsets.map(o => (Array.isArray(o) ? o[0] : o));
const fuertes = beats.filter((b, i) => A.beatStr[i] >= 0.6);
const cerca = (arr, x) => { let lo = 0, hi = arr.length - 1; while (hi - lo > 1) { const m = (lo + hi) >> 1; if (arr[m] < x) lo = m; else hi = m; } return Math.abs(arr[lo] - x) < Math.abs(arr[hi] - x) ? arr[lo] : arr[hi]; };
const pct = (a, b) => (100 * a / Math.max(1, b)).toFixed(0) + '%';
const R = { id: XSQ.split(/[\\/]/).pop(), bpm: A.bpm, efectos: efs.length, durS: Math.round(dur / 1000), adelantoLuzMs: ADELANTO };

// 1) Donde empiezan: instantes de inicio (sin repetir) frente a golpe / contratiempo / nota
const inicios = [...new Set(efs.map(x => x.s))].filter(s => s > 0 && s < dur - 200).sort((a, b) => a - b);
const TOL = 40;
let enGolpe = 0, enContra = 0, enNota = 0, nada = 0, enSemi = 0; const desNota = [], desGolpe = [];
for (const s of inicios) {
  const dg = s - cerca(beats, s), dc = s - cerca(off, s), dn = s - cerca(notas, s);
  if (Math.abs(dg) <= TOL) { enGolpe++; desGolpe.push(dg); } else if (Math.abs(dc) <= TOL) enContra++; else if (Math.abs(dn) <= TOL) enNota++; else { const i = Math.max(0, beats.findIndex((b, j) => s < (beats[j + 1] || 1e12))); const f = ((s - beats[i]) / bl) % 0.5; if (Math.abs(f - 0.25) * bl <= TOL) enSemi++; else nada++; }
  if (Math.abs(dn) <= 80) desNota.push(dn);
}
const med = a => { const s = [...a].sort((x, y) => x - y); return s[s.length >> 1]; };
R.inicios = { instantes: inicios.length, golpe: pct(enGolpe, inicios.length), contratiempo: pct(enContra, inicios.length), soloNota: pct(enNota, inicios.length), semicorchea: pct(enSemi, inicios.length), libre: pct(nada, inicios.length), desfaseMedianoGolpeMs: med(desGolpe), desfaseMedianoNotaMs: med(desNota) };
// Con pistas de tiempo: cuanto coinciden los inicios con ellas
R.pistasTiempo = Object.fromEntries(Object.entries(timing).map(([k, v]) => [k, { marcas: v.length, iniciosSobreElla: pct(inicios.filter(s => v.some(x => Math.abs(x - s) <= 15)).length, inicios.length) }]));

// 2) Cuanto duran, en golpes
const enGolpes = efs.map(x => (x.e - x.s) / bl);
const tramos = [[0, 0.4], [0.4, 0.75], [0.75, 1.5], [1.5, 3], [3, 6], [6, 12], [12, 1e9]];
R.duracionEnGolpes = Object.fromEntries(tramos.map(([a, b]) => [`${a}-${b > 1e8 ? '+' : b}`, pct(enGolpes.filter(v => v >= a && v < b).length, efs.length)]));
R.finEnGolpeOContra = pct(efs.filter(x => Math.min(Math.abs(x.e - cerca(beats, x.e)), Math.abs(x.e - cerca(off, x.e))) <= TOL).length, efs.length);

// 3) Que golpes reciben efecto segun su fuerza
const conInicio = b => inicios.some(s => Math.abs(s - b) <= TOL);
const porFuerza = [[0, 0.3], [0.3, 0.6], [0.6, 0.85], [0.85, 1.01]].map(([a, b]) => { const g = beats.filter((_, i) => A.beatStr[i] >= a && A.beatStr[i] < b); return [`${a}-${b}`, `${pct(g.filter(conInicio).length, g.length)} de ${g.length}`]; });
R.golpesConEfectoSegunFuerza = Object.fromEntries(porFuerza);
// cuantos elementos arrancan a la vez en un golpe segun su fuerza
const arrancan = b => new Set(efs.filter(x => Math.abs(x.s - b) <= TOL).map(x => x.el)).size;
R.elementosQueArrancanSegunFuerza = Object.fromEntries([[0, 0.3], [0.3, 0.6], [0.6, 0.85], [0.85, 1.01]].map(([a, b]) => { const g = beats.filter((_, i) => A.beatStr[i] >= a && A.beatStr[i] < b).map(arrancan).filter(v => v > 0); return [`${a}-${b}`, g.length ? +(g.reduce((s, v) => s + v, 0) / g.length).toFixed(1) : 0]; }));

// 4) Energia de la musica frente a lo que se enciende
const envAt = tm => A.env[Math.min(A.env.length - 1, Math.round(tm / A.envStep))] || 0;
const muestras = [];
for (let tm = 0; tm < dur; tm += 500) {
  const act = efs.filter(x => x.s <= tm && x.e > tm);
  muestras.push({ env: envAt(tm), elems: new Set(act.map(x => x.el)).size, cambios: efs.filter(x => x.s > tm - 1000 && x.s <= tm).length });
}
const corr = (a, b) => { const n = a.length, ma = a.reduce((s, v) => s + v, 0) / n, mb = b.reduce((s, v) => s + v, 0) / n; let c = 0, va = 0, vb = 0; for (let i = 0; i < n; i++) { c += (a[i] - ma) * (b[i] - mb); va += (a[i] - ma) ** 2; vb += (b[i] - mb) ** 2; } return +(c / Math.sqrt(va * vb || 1)).toFixed(2); };
R.correlacionVolumen = { elementosActivos: corr(muestras.map(m => m.env), muestras.map(m => m.elems)), efectosPorSegundo: corr(muestras.map(m => m.env), muestras.map(m => m.cambios)) };
const tercio = m => m.env < 0.4 ? 'flojo' : m.env < 0.7 ? 'medio' : 'fuerte';
const totalEls = new Set(efs.map(x => x.el)).size;
R.segunVolumen = {};
for (const k of ['flojo', 'medio', 'fuerte']) {
  const g = muestras.filter(m => tercio(m) === k);
  if (!g.length) continue;
  R.segunVolumen[k] = { tiempo: pct(g.length, muestras.length), elementosActivos: +(g.reduce((s, m) => s + m.elems, 0) / g.length).toFixed(1) + ' de ' + totalEls, efectosPorSeg: +(g.reduce((s, m) => s + m.cambios, 0) / g.length).toFixed(1) };
}
// Tipos de efecto segun el volumen en el que empiezan
const tiposPor = {};
for (const x of efs) { const k = tercio({ env: envAt(x.s) }); (tiposPor[k] = tiposPor[k] || {}); tiposPor[k][x.tipo] = (tiposPor[k][x.tipo] || 0) + 1; }
R.tiposSegunVolumen = Object.fromEntries(Object.entries(tiposPor).map(([k, o]) => { const tot = Object.values(o).reduce((s, v) => s + v, 0); return [k, Object.entries(o).sort((a, b) => b[1] - a[1]).slice(0, 7).map(([n, v]) => `${n} ${pct(v, tot)}`).join(', ')]; }));

// 5) Cambios de escena: instantes en que arrancan 5+ elementos a la vez; donde caen en el compas
const bars = A.bars || [];
const escenas = inicios.filter(s => new Set(efs.filter(x => Math.abs(x.s - s) <= 25).map(x => x.el)).size >= 5);
const posCompas = s => { const i = bars.findIndex((b, j) => s < (bars[j + 1] || 1e12)); if (i < 0) return null; const frac = (s - bars[i]) / ((bars[i + 1] || bars[i] + 4 * bl) - bars[i]); return { i, tiempo: Math.round(frac * 4) % 4 }; };
const pe = escenas.map(posCompas).filter(Boolean);
R.cambiosEscena = { cuantos: escenas.length, cadaSeg: +(dur / 1000 / Math.max(1, escenas.length)).toFixed(1), enPrimerTiempo: pct(pe.filter(p => p.tiempo === 0).length, pe.length), compasMultiploDe4: pct(pe.filter(p => p.tiempo === 0 && p.i % 4 === 0).length, pe.length) };
// Distancia entre cambios de escena en compases
const sep = escenas.slice(1).map((s, i) => (s - escenas[i]) / (4 * bl));
R.cambiosEscena.separacionEnCompases = { p25: +(sep.sort((a, b) => a - b)[Math.floor(sep.length * .25)] || 0).toFixed(1), mediana: +(med(sep) || 0).toFixed(1), p75: +(sep[Math.floor(sep.length * .75)] || 0).toFixed(1) };

// 6) Tipos generales, por elemento, y efectos "de toda la casa"
const cnt = (arr, k) => { const o = {}; arr.forEach(x => o[k(x)] = (o[k(x)] || 0) + 1); return Object.entries(o).sort((a, b) => b[1] - a[1]); };
R.tipos = cnt(efs, x => x.tipo).slice(0, 14).map(([k, v]) => `${k} ${pct(v, efs.length)}`).join(', ');
R.elementos = cnt(efs, x => x.el).slice(0, 16).map(([k, v]) => `${k}:${v}`).join(', ');
R.tiposPorElemento = Object.fromEntries(cnt(efs, x => x.el).slice(0, 10).map(([el]) => [el, cnt(efs.filter(x => x.el === el), x => x.tipo).slice(0, 4).map(([k, v]) => `${k}:${v}`).join(' ')]));
// duracion mediana por tipo (en golpes)
R.duracionPorTipo = Object.fromEntries(cnt(efs, x => x.tipo).slice(0, 10).map(([k]) => [k, +med(efs.filter(x => x.tipo === k).map(x => (x.e - x.s) / bl)).toFixed(2)]));
// 7) Colores
const colores = efs.flatMap(x => [...x.pal.matchAll(/C_BUTTON_Palette(\d)=(#[0-9A-Fa-f]{6})/g)].filter(m => new RegExp(`C_CHECKBOX_Palette${m[1]}=1`).test(x.pal)).map(m => m[2].toUpperCase()));
R.colores = cnt(colores, c => c).slice(0, 10).map(([k, v]) => `${k} ${pct(v, colores.length)}`).join(', ');
R.coloresPorEfecto = +(colores.length / efs.length).toFixed(1);
// 8) Ajustes frecuentes
const sets = efs.map(x => x.set);
const has = k => pct(sets.filter(s => s.includes(k)).length, efs.length);
const conFade = efs.filter(x => /T_TEXTCTRL_Fade(in|out)=(?!0(.0+)?(,|$))[d.]+/.test(x.set)).length;
R.ajustes = { fade: pct(conFade, efs.length), valueCurve: pct(efs.filter(x => /VALUECURVE/.test(x.set + x.pal)).length, efs.length), transicionEntrada: has('T_CHOICE_In_Transition_Type'), capas: Math.max(...efs.map(x => x.layer)) + 1, enSubmodelos: pct(efs.filter(x => x.sub).length, efs.length) };

console.log(JSON.stringify(R, null, 1));
if (salidaJson) fs.writeFileSync(salidaJson, JSON.stringify(R, null, 1));
