// Generador de secuencias xLights sincronizadas con el audio (skill secuencia-xlights).
// Estilo: efectos guiados por la fuerza REAL de cada golpe/contratiempo (fuerte = grande, medio = pequeno, flojo = silencio),
// sobre GRUPOS del layout, escenas por frase, paletas por seccion, subidas + golpe de toda la casa en el primer tiempo,
// brillo de los efectos largos siguiendo la envolvente de volumen, fundidos cruzados de medio golpe.
// Uso: node generar.js <mp3> <xsq> <analisis.json> <layout.json> [--solo-stats]
//   layout.json traduce los ROLES internos (Matrix, Megatree, Arcos, MinitreesJardin...) a los nombres reales del layout.
//   Un rol a null (o ausente) se omite: sus efectos simplemente no se crean.
let mixtaN = 0;
let INT = 1; // intensidad de la frase: media 0.85, alta 1
const fs = require('fs');
const [, , MP3, XSQ, ANA, LAY] = process.argv;
if (!MP3 || !XSQ || !ANA || !LAY) { console.error('Uso: node generar.js <mp3> <xsq> <analisis.json> <layout.json> [--solo-stats]'); process.exit(2); }
const A = JSON.parse(fs.readFileSync(ANA, 'utf8'));
if (!A.afinado) console.warn('AVISO: el analisis no esta afinado (falta afinar_tiempos.js): la sincronia sera peor.');
const CFG = JSON.parse(fs.readFileSync(LAY, 'utf8'));
const MAP = CFG.roles || {};
const API = `http://127.0.0.1:${CFG.puerto || 49913}/xlDoAutomation`;
// Rol interno -> nombre real (undefined/null = no existe en este layout)
const real = r => (r in MAP ? MAP[r] : undefined) || null;
const omitidos = new Set();
// Redondeo al fotograma ANTERIOR: la luz nunca llega tarde (se adelanta como mucho 25 ms, que compensa la latencia de controladores/pixeles)
const FR = 25, snap = t => Math.floor(t / FR) * FR;

async function xl(cmd) {
  const r = await fetch(API, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(cmd) });
  const t = await r.text(); let j; try { j = JSON.parse(t); } catch { j = { raw: t }; }
  if (!r.ok || (j.res && j.res !== 200 && j.worked !== 'true')) throw new Error(cmd.cmd + ' -> ' + t);
  return j;
}
const pal = (cols, br) => {
  const base = ['#FFFFFF', '#FF0000', '#00FF00', '#0000FF', '#FFFF00', '#000000', '#00FFFF', '#FF00FF'], p = [];
  for (let i = 0; i < 8; i++) p.push(`C_BUTTON_Palette${i + 1}=${cols[i] || base[i]}`);
  cols.forEach((_, i) => p.push(`C_CHECKBOX_Palette${i + 1}=1`));
  if (br !== undefined) p.push(`C_SLIDER_Brightness=${Math.round(br)}`);
  return p.join(',');
};

// ---- Capas: primer plano se reparte en capas 0..3 sin solapes; el fondo va fijo en la capa 4 ----
const ocup = {}, efectos = [];
// Las capas se asignan al final: en xLights la capa 0 es la de ARRIBA, asi que los efectos cortos (golpes,
// acentos) van en las capas superiores y los largos (camas de movimiento) debajo; el fondo siempre en la 4.
function add(target, effect, settings, cols, s, e, br) {
  const t0 = target; target = real(target); if (!target) { if (t0) omitidos.add(t0); return; }
  s = snap(s); e = snap(e); if (e - s < FR) return;
  efectos.push({ target, effect, settings, palette: pal(cols, br), layer: null, startTime: String(s), endTime: String(e) });
}
function asignarCapas() {
  const porModelo = {};
  efectos.filter(x => x.layer === null).forEach(x => (porModelo[x.target] = porModelo[x.target] || []).push(x));
  let descartados = 0;
  for (const lista of Object.values(porModelo)) {
    lista.sort((a, b) => (a.endTime - a.startTime) - (b.endTime - b.startTime));
    const capas = [];
    for (const x of lista) {
      const s = +x.startTime, e = +x.endTime;
      let L = capas.findIndex(c => c.every(([a, b]) => e <= a || s >= b));
      if (L < 0) { capas.push([]); L = capas.length - 1; }
      if (L >= 4) { x.layer = 'X'; descartados++; continue; }
      capas[L].push([s, e]); x.layer = String(L);
    }
  }
  for (let i = efectos.length - 1; i >= 0; i--) if (efectos[i].layer === 'X') efectos.splice(i, 1);
  if (descartados) console.log('Descartados por exceso de capas:', descartados);
}
function fondo(target, effect, settings, cols, s, e, br, fi = 0.4, fo = 0.4) {
  const t0 = target; target = real(target); if (!target) { if (t0) omitidos.add(t0); return; }
  s = snap(s); e = snap(e); if (e - s < FR) return;
  efectos.push({ target, effect, settings: [settings, `T_TEXTCTRL_Fadein=${fi.toFixed(2)},T_TEXTCTRL_Fadeout=${fo.toFixed(2)}`].filter(Boolean).join(','),
    palette: pal(cols, br), layer: '4', startTime: String(s), endTime: String(e) });
}

// ---- Biblioteca de efectos (todos parametrizados por duracion musical) ----
const pulso = (m, t, len, col, pico = 100, fin = 0) => add(m, 'On', `E_TEXTCTRL_Eff_On_Start=${pico},E_TEXTCTRL_Eff_On_End=${fin}`, [col], t, t + len);
const fijo = (m, s, e, col, br, fi = 0, fo = 0) => add(m, 'On', fi || fo ? `T_TEXTCTRL_Fadein=${fi},T_TEXTCTRL_Fadeout=${fo}` : '', [col], s, e, br);
const rampa = (m, s, e, col, a, b) => add(m, 'On', `E_TEXTCTRL_Eff_On_Start=${a},E_TEXTCTRL_Eff_On_End=${b}`, [col], s, e);
// Barrido: una barra que recorre el grupo de lado a lado `ciclos` veces en la duracion del efecto
const barrido = (g, s, e, cols, dir, ciclos = 1, barras = 1, br) => add(g, 'Bars', `E_SLIDER_Bars_BarCount=${barras},E_CHOICE_Bars_Direction=${dir},E_TEXTCTRL_Bars_Cycles=${ciclos.toFixed(1)},E_CHECKBOX_Bars_Highlight=0,E_CHECKBOX_Bars_3D=0,E_CHECKBOX_Bars_Gradient=0`, cols, s, e, br);
const cortina = (g, s, e, col, edge = 'center', tipo = 'open', br) => add(g, 'Curtain', `E_CHOICE_Curtain_Edge=${edge},E_CHOICE_Curtain_Effect=${tipo},E_SLIDER_Curtain_Swag=2,E_TEXTCTRL_Curtain_Speed=1.0,E_CHECKBOX_Curtain_Repeat=0`, [col], s, e, br);
const onda = (g, s, e, col, br) => add(g, 'Shockwave', 'E_SLIDER_Shockwave_CenterX=50,E_SLIDER_Shockwave_CenterY=50,E_SLIDER_Shockwave_Start_Radius=0,E_SLIDER_Shockwave_End_Radius=100,E_SLIDER_Shockwave_Start_Width=8,E_SLIDER_Shockwave_End_Width=25,E_SLIDER_Shockwave_Accel=0,E_CHECKBOX_Shockwave_Blend_Edges=1', [col], s, e, br);
const chase = (g, s, e, cols, dir, rot = 1, br) => add(g, 'SingleStrand', `E_NOTEBOOK_SSEFFECT_TYPE=Chase,E_CHOICE_Chase_Type1=${dir},E_CHOICE_SingleStrand_Colors=Palette,E_SLIDER_Number_Chases=1,E_SLIDER_Color_Mix1=40,E_CHECKBOX_Chase_Group_All=1,E_TEXTCTRL_Chase_Rotations=${rot.toFixed(1)}`, cols, s, e, br);
const lavado = (g, s, e, cols, ciclos, br) => add(g, 'Color Wash', `E_TEXTCTRL_ColorWash_Cycles=${ciclos.toFixed(1)}`, cols, s, e, br);

const R = '#FF0000', G = '#00C000', W = '#FFFFFF', O = '#FFB000', B = '#0040FF', C = '#FFD8A0', AZ = '#6090FF';
// Elementos sueltos (estrellas, de izquierda a derecha) que siguen la melodia en las partes tranquilas
const ST = (CFG.melodia || []).map(n => { MAP['__m_' + n] = n; return '__m_' + n; });
if (!ST.length) ST.push('Minitrees');

// ---- Estructura musical ----
const { beats, bars, durationMs: END } = A;
const beatLen = beats[1] - beats[0], barLen = beatLen * 4;
const frases = [];
for (let i = 0; i < bars.length; i += 4) {
  const en = A.barEnergy.slice(i, i + 4), m = en.reduce((a, b) => a + b, 0) / en.length;
  frases.push({ s: i === 0 ? 0 : bars[i], e: bars[i + 4] || END, en: m, barIdx: i });
}
const finIdx = frases.findIndex((f, k) => k > 3 && f.en < 0.2);
frases.forEach((f, k) => {
  f.caida = k > 0 && frases[k - 1].en - f.en > 0.15;
  f.nivel = finIdx > 0 && k >= finIdx ? 'final' : f.caida ? 'caida' : f.en < 0.35 ? 'baja' : f.en < 0.62 ? 'media' : 'alta';
});
// Secciones = frases consecutivas del mismo nivel; cada seccion tiene su paleta fija
const secciones = [];
frases.forEach(f => { const ult = secciones[secciones.length - 1]; if (ult && ult.nivel === f.nivel) ult.frases.push(f); else secciones.push({ nivel: f.nivel, frases: [f] }); });
const PAL_NIVEL = CFG.paletas || { baja: [[C, O]], caida: [[B, W]], final: [[C, O]], media: [[R, G], [G, W], [R, W]], alta: [[O, W], [R, O], [O, R, W]] };
const usados = { media: 0, alta: 0 };
secciones.forEach((sec, n) => {
  const lista = PAL_NIVEL[sec.nivel];
  sec.P = sec.nivel in usados ? lista[usados[sec.nivel]++ % lista.length] : lista[0];
  sec.s = sec.frases[0].s; sec.e = sec.frases[sec.frases.length - 1].e;
  sec.frases.forEach((f, j) => { f.P = sec.P; f.sec = sec; f.j = j; f.primera = j === 0; });
  sec.sube = n > 0 && ['media', 'alta'].includes(sec.nivel) && ['baja', 'caida', 'media'].includes(secciones[n - 1].nivel) && (sec.nivel === 'alta' || secciones[n - 1].nivel !== 'media');
});
console.log(secciones.map(s => `${(s.s / 1000).toFixed(0)}s ${s.nivel}x${s.frases.length}${s.sube ? '^' : ''}`).join(' | '));

const barSet = new Set(bars); let pp = 0;
const posGolpe = beats.map(t => (barSet.has(t) ? (pp = 0) : ++pp));
// ===== v6: los efectos siguen los golpes REALES de la cancion =====
// Cada golpe lleva su fuerza (0..1). Fuerte -> efecto completo; medio -> efecto pequeno/tenue; flojo -> silencio
// (salvo el primer tiempo). Los contratiempos fuertes (sincopas, redobles) anaden golpes extra.
// La duracion de cada efecto llega hasta el siguiente golpe que suena (sostiene las notas largas).
const golpesDe = (s, e) => {
  const gs = beats.map((t, i) => ({ t, i, p: posGolpe[i], s: A.beatStr[i] })).filter(g => g.t >= s && g.t < e);
  gs.forEach((g, j) => {
    const sig = gs.slice(j + 1).find(x => x.s >= 0.3);
    const off = A.offbeats[g.i] && A.offbeats[g.i][1] >= 0.6 ? A.offbeats[g.i][0] : null;
    const hasta = Math.min(off || 1e12, sig ? sig.t : g.t + 2 * beatLen);
    // dura lo que suena el golpe (caida de 6 dB), sin pasar del siguiente golpe que suena
    g.len = Math.max(beatLen * 0.4, Math.min(2 * beatLen, hasta - g.t, (A.beatDecay[g.i] || beatLen) * 1.2));
    g.nivel = g.s >= 0.6 ? 'fuerte' : g.s >= 0.3 ? 'medio' : (g.p === 0 ? 'medio' : 'flojo');
    g.br = Math.round((45 + 55 * Math.min(1, g.s)) * INT);
    g.off = off ? { t: off, s: A.offbeats[g.i][1] } : null;
  });
  return gs;
};
const cerca = (arr, t, tol) => arr.some(x => Math.abs(x - t) <= tol);
// Recorre golpes y contratiempos llamando a fn(golpe) solo cuando suenan
const suenan = gs => gs.filter(g => g.nivel !== 'flojo');
const contras = gs => gs.filter(g => g.off).map(g => ({ t: g.off.t, s: g.off.s, i: g.i, p: g.p, len: Math.max(beatLen * 0.3, Math.min(beatLen * 0.9, (A.offDecay[g.i] || beatLen / 2) * 1.2)), br: Math.round(45 + 55 * g.off.s) }));

// ---- Fondo tenue por grupos (lo que no es protagonista) ----
const FONDOS = {
  Megatree: ['Spirals', 'E_SLIDER_Spirals_Count=2,E_SLIDER_Spirals_Rotation=8,E_SLIDER_Spirals_Thickness=60'],
  Matrix: ['Color Wash', 'E_TEXTCTRL_ColorWash_Cycles=1.0'], Arcos: ['Color Wash', ''],
  Minitrees: ['Twinkle', 'E_SLIDER_Twinkle_Count=25,E_SLIDER_Twinkle_Steps=40'], Bolas: ['Color Wash', ''],
  EntreBolas: ['Color Wash', ''], Tejado: ['Color Wash', ''], Cornisa: ['Color Wash', ''],
  Snows: ['Twinkle', 'E_SLIDER_Twinkle_Count=25,E_SLIDER_Twinkle_Steps=40'], VentanaHab: ['Color Wash', ''], VentanaTej: ['Color Wash', ''],
};
const SOLAPA = { Minitrees: ['MinitreesJardin', 'MinitreesEntrada', 'Stars'], Bolas: ['BolasJardin', 'BolasEntrada'], EntreBolas: ['Valla-1'], Snows: ['Perchas'] };
function ponerFondo(s, e, P, br, protas, fi = 0.4, fo = 0.4) {
  for (const [g, [fx, set]] of Object.entries(FONDOS)) {
    if (protas.includes(g) || (SOLAPA[g] || []).some(x => protas.includes(x))) continue;
    fondo(g, fx, set, g === 'Snows' ? [W, P[0]] : P, s, e, br, fi, fo);
  }
}
const nucleoBelen = (s, e, br) => { fijo('Nacimiento', s, e, C, br, 0.5, 0.5); fijo('Belen_Estrella', s, e, O, 85); };

const ESC = {
  arcos(f, gs, a, b) { // barrido por los arcos con cada golpe que suena; medio = barrido corto y tenue
    add("Megatree", "Spirals", "E_SLIDER_Spirals_Count=3,E_SLIDER_Spirals_Rotation=15,E_SLIDER_Spirals_Thickness=45,T_TEXTCTRL_Fadein=0.3", [a, b], f.s, f.e, Math.round(65 * INT));
    lavado("Minitrees", f.s, f.e, [a, b], Math.round((f.e - f.s) / barLen), Math.round(55 * INT));
    let d = 0;
    suenan(gs).forEach(g => barrido('Arcos', g.t, g.t + (g.nivel === 'fuerte' ? g.len : beatLen * 0.5), [g.p % 2 ? b : a], (d++) % 2 ? 'Left' : 'Right', 1, 1, g.br));
    contras(gs).forEach(c => barrido('Arcos', c.t, c.t + c.len, [W], (d++) % 2 ? 'Left' : 'Right', 1, 1, c.br));
    gs.filter(g => g.p === 0 && g.s >= 0.5).forEach(g => pulso('Megatree', g.t, beatLen * 2, b, Math.round(50 + 40 * g.s)));
    return ['Arcos', 'Megatree', 'Minitrees'];
  },
  matrices(f, gs, a, b) { // fuerte = cortina desde el centro; medio = barrido lateral; sincopas = barrido de vuelta en blanco
    add("Megatree", "Butterfly", "E_CHOICE_Butterfly_Colors=Palette,E_SLIDER_Butterfly_Style=4,E_SLIDER_Butterfly_Speed=15,E_SLIDER_Butterfly_Chunks=1,E_SLIDER_Butterfly_Skip=3,T_TEXTCTRL_Fadein=0.3", [a, b], f.s, f.e, Math.round(60 * INT));
    chase("Arcos", f.s, f.e, [a, W], "Bounce from Left", Math.round((f.e - f.s) / barLen), Math.round(55 * INT));
    let d = 0;
    suenan(gs).forEach(g => {
      if (g.nivel === 'fuerte') cortina('Matrix', g.t, g.t + g.len, g.p % 2 ? b : a, 'center', (d++) % 2 ? 'close' : 'open', g.br);
      else barrido('Matrix', g.t, g.t + g.len, [g.p % 2 ? a : b], (d++) % 2 ? 'Left' : 'Right', 1, 2, g.br);
    });
    contras(gs).forEach(c => barrido('Matrix', c.t, c.t + c.len, [W], 'up', 1, 1, c.br));
    gs.filter(g => g.nivel === 'fuerte' && g.p % 2 === 1).forEach(g => cortina('Megatree', g.t, g.t + g.len, b, 'center', 'close', g.br));
    return ['Matrix', 'Megatree', 'Arcos'];
  },
  minitrees(f, gs, a, b) { // jardin/entrada se responden; el arbol se llena lo que dura la nota; sincopas en las estrellas
    let lado = 0;
    suenan(gs).forEach(g => { const L = (lado++) % 2; barrido(L ? 'MinitreesEntrada' : 'MinitreesJardin', g.t, g.t + g.len, [L ? b : a, W], g.nivel === 'fuerte' ? 'up' : 'down', 1, 1, g.br); });
    let n = 0; contras(gs).forEach(c => pulso(ST[(n++ * 4) % 15], c.t, c.len * 1.5, W, c.br));
    gs.filter(g => g.p === 0).forEach(g => chase('Megatree', g.t, g.t + barLen, [a, b], (g.i / 4) % 2 ? 'Left-Right' : 'Right-Left', 2));
    return ['MinitreesJardin', 'MinitreesEntrada', 'Minitrees', 'Megatree'];
  },
  bolas(f, gs, a, b) { // fuertes: todas las bolas a la vez; medios: alternan jardin / entrada
    let lado = 0;
    suenan(gs).forEach(g => {
      if (g.nivel === 'fuerte') ['BolasJardin', 'BolasEntrada'].forEach(x => pulso(x, g.t, g.len * 1.2, a, g.br));
      else { const L = (lado++) % 2; pulso(L ? 'BolasEntrada' : 'BolasJardin', g.t, g.len * 1.2, b, g.br); }
    });
    contras(gs).forEach(c => pulso('EntreBolas', c.t, c.len * 1.5, W, c.br));
    gs.filter(g => g.p === 0).forEach(g => { chase('EntreBolas', g.t, g.t + barLen, [a, W], 'Left-Right', 1, 60); if (g.s >= 0.5) pulso('MegaStar', g.t, beatLen * 2, W, 90); });
    return ['BolasJardin', 'BolasEntrada', 'Bolas', 'EntreBolas'];
  },
  casaGolpe(f, gs, a, b) { // toda la casa SOLO en los golpes fuertes; medios = solo una fachada; sincopas = tejado
    let lado = 0;
    suenan(gs).forEach(g => {
      if (g.nivel === 'fuerte') {
        ['Arcos', 'MinitreesJardin', 'BolasJardin', 'MinitreesEntrada', 'BolasEntrada'].forEach(x => pulso(x, g.t, g.len, g.p % 2 ? b : a, g.br));
        cortina('Matrix', g.t, g.t + g.len, g.p % 2 ? b : a, 'center', 'open', g.br);
        if (g.s >= 0.85) onda('Megatree', g.t, g.t + beatLen * 2, W);
      } else {
        const L = (lado++) % 2;
        (L ? ['MinitreesEntrada', 'BolasEntrada'] : ['Arcos', 'MinitreesJardin']).forEach(x => pulso(x, g.t, g.len, L ? b : a, g.br));
        barrido('Matrix', g.t, g.t + g.len, [L ? b : a], L ? 'Left' : 'Right', 1, 1, g.br);
      }
      if (g.p === 0 && g.s >= 0.5) pulso('MegaStar', g.t, beatLen * 2, W);
    });
    contras(gs).forEach((c, n) => chase('Tejado', c.t, c.t + c.len * 2, [W, a], n % 2 ? 'Left-Right' : 'Right-Left', 1, c.br));
    return ['Arcos', 'MinitreesJardin', 'MinitreesEntrada', 'Minitrees', 'BolasJardin', 'BolasEntrada', 'Bolas', 'Tejado', 'Matrix', 'Megatree'];
  },
  fluida(f, gs, a, b, br = Math.round(85 * INT)) { // casa completa en movimiento (velocidades atadas al tempo) + los golpes fuertes resaltan encima
    const nb = Math.round((f.e - f.s) / barLen);
    for (let h = 0; h < 2; h++) {
      const s = f.s + h * (f.e - f.s) / 2, e = f.s + (h + 1) * (f.e - f.s) / 2, c1 = h ? b : a, c2 = h ? a : b, nbh = nb / 2;
      add('Megatree', h ? 'Butterfly' : 'Spirals', h ? 'E_CHOICE_Butterfly_Colors=Palette,E_SLIDER_Butterfly_Style=4,E_SLIDER_Butterfly_Speed=20,E_SLIDER_Butterfly_Chunks=1,E_SLIDER_Butterfly_Skip=3,T_TEXTCTRL_Fadein=0.3'
        : 'E_SLIDER_Spirals_Count=3,E_SLIDER_Spirals_Rotation=20,E_SLIDER_Spirals_Thickness=45,T_TEXTCTRL_Fadein=0.3', [c1, c2], s, e, br);
      add('Matrix', 'Wave', `E_SLIDER_Number_Waves=${h ? 1200 : 900},E_SLIDER_Thickness_Percentage=30,E_SLIDER_Wave_Speed=${Math.round(30 * 126 / A.bpm)}`, [c1, c2], s, e, br);
      barrido('Arcos', s, e, [c1, c2], h ? 'Left' : 'Right', nbh * 2, 2, br);
      lavado('Minitrees', s, e, [c1, c2], nbh, br);
      add('Bolas', 'Twinkle', 'E_SLIDER_Twinkle_Count=35,E_SLIDER_Twinkle_Steps=20', [c1, c2, W], s, e, br);
      chase('EntreBolas', s, e, [c1, W], h ? 'Left-Right' : 'Right-Left', nbh, br);
      chase('Tejado', s, e, [c1, c2], 'Bounce from Left', nbh, br);
      lavado('Cornisa', s, e, [c2, c1], nbh, br * 0.8);
      add('Snows', 'Twinkle', 'E_SLIDER_Twinkle_Count=40,E_SLIDER_Twinkle_Steps=25', [W, c1], s, e, br);
    }
    // Encima (capa superior): los golpes fuertes hacen "respirar" el megatree y la matriz, y la MegaStar marca
    gs.filter(g => g.nivel === 'fuerte').forEach(g => { pulso('Megatree', g.t, g.len, W, Math.round(30 + 40 * g.s)); pulso('MegaStar', g.t, g.len, W, g.br); });
    gs.filter(g => g.s >= 0.85).forEach(g => pulso('Matrix', g.t, beatLen * 0.6, W, 60));
    return ['Megatree', 'Matrix', 'Arcos', 'Minitrees', 'Bolas', 'EntreBolas', 'Tejado', 'Cornisa', 'Snows'];
  },
  mixta(f, gs, a, b) { // un lado fluido y el otro al golpe; cada vez que sale la escena se intercambian los lados
    const nb = Math.round((f.e - f.s) / barLen), br = Math.round(80 * INT);
    const golpe = (mixtaN++) % 2 ? 'Jardin' : 'Entrada', fluye = golpe === 'Jardin' ? 'Entrada' : 'Jardin';
    add('Megatree', 'Spirals', 'E_SLIDER_Spirals_Count=4,E_SLIDER_Spirals_Rotation=-25,E_SLIDER_Spirals_Thickness=40,T_TEXTCTRL_Fadein=0.3', [a, b], f.s, f.e, br);
    add('Matrix', 'Wave', 'E_SLIDER_Number_Waves=900,E_SLIDER_Thickness_Percentage=30', [a, b], f.s, f.e, br);
    barrido('Arcos', f.s, f.e, [a, b], golpe === 'Jardin' ? 'Left' : 'Right', nb, 2, br);
    // lado fluido: arboles cambiando de color por compas y bolas titilando
    lavado('Minitrees' + fluye, f.s, f.e, [a, b], nb, Math.round(br * 0.8));
    add('Bolas' + fluye, 'Twinkle', 'E_SLIDER_Twinkle_Count=35,E_SLIDER_Twinkle_Steps=20', [a, b, W], f.s, f.e, Math.round(br * 0.8));
    // lado al golpe: arboles se llenan lo que dura la nota, bolas en los fuertes y sincopas
    suenan(gs).forEach(g => {
      barrido('Minitrees' + golpe, g.t, g.t + g.len, [g.p % 2 ? b : a, W], 'up', 1, 1, g.br);
      if (g.nivel === 'fuerte') pulso('Bolas' + golpe, g.t, g.len, g.p % 2 ? a : b, g.br);
    });
    contras(gs).forEach(c => pulso('Bolas' + golpe, c.t, c.len, W, c.br));
    gs.filter(g => g.nivel === 'fuerte').forEach(g => pulso('MegaStar', g.t, g.len, W, g.br));
    return ['Megatree', 'Matrix', 'Arcos', 'MinitreesEntrada', 'MinitreesJardin', 'Minitrees', 'BolasEntrada', 'BolasJardin', 'Bolas'];
  },
  pinwheel(f, gs, a, b) { // megatree girando (un giro por compas); matriz con cortinas en cada golpe; bolas y tejado siguen fuerzas
    gs.filter(g => g.p === 0).forEach(g => add('Megatree', 'Pinwheel', `E_SLIDER_Pinwheel_Arms=6,E_SLIDER_Pinwheel_Speed=${Math.round((INT < 1 ? 11 : 15) * A.bpm / 126)},E_SLIDER_Pinwheel_Thickness=40`, [a, b, W], g.t, g.t + barLen, Math.round(85 * INT)));
    let d = 0, lado = 0;
    suenan(gs).forEach(g => {
      cortina('Matrix', g.t, g.t + g.len, g.p % 2 ? b : a, (d++) % 2 ? 'left' : 'right', 'open', g.br);
      if (g.nivel === 'fuerte') ['BolasJardin', 'BolasEntrada'].forEach(x => pulso(x, g.t, g.len, g.p % 2 ? b : a, g.br));
      else pulso((lado++) % 2 ? 'BolasEntrada' : 'BolasJardin', g.t, g.len, g.p % 2 ? b : a, g.br);
      if (g.nivel === 'fuerte') pulso('MegaStar', g.t, g.len, W, g.br);
    });
    contras(gs).forEach((c, n) => chase('Tejado', c.t, c.t + c.len * 2, [b, W], n % 2 ? 'Left-Right' : 'Right-Left', 1, c.br));
    return ['Megatree', 'Matrix', 'BolasJardin', 'BolasEntrada', 'Bolas', 'Tejado'];
  },
};

const PLAN = { media: ['mixta', 'arcos', 'fluida', 'bolas', 'pinwheel', 'matrices', 'minitrees'], alta: ['casaGolpe', 'fluida', 'pinwheel', 'mixta'] };
const cuenta = { media: 0, alta: 0 };

frases.forEach((f, k) => {
  INT = f.nivel === 'media' ? 0.85 : 1;
  const [a, b] = f.P, gs = golpesDe(f.s, f.e);
  const nivel = f.nivel;
  if (nivel === 'final') return;
  nucleoBelen(f.s, f.e, nivel === 'baja' || nivel === 'caida' ? 65 : 45);

  if (nivel === 'baja' || nivel === 'caida') {
    // Tranquila: fondo calido que entra con fundido largo; las estrellas siguen la melodia de izquierda a derecha
    ponerFondo(f.s, f.e, f.P, k === 0 ? 18 : 28, nivel === 'caida' ? ['Matrix', 'Megatree', 'Minitrees'] : ['Megatree', 'Minitrees'], f.primera ? 1.5 : 0, 0.4);
    let n = 0;
    A.onsets.filter(t => t >= f.s && t < f.e).filter((t, i, arr) => i === 0 || t - arr[i - 1] > 250)
      .forEach(t => pulso(ST[(n++) % 15], t, 900, nivel === 'caida' ? AZ : C, 85));
    rampa('MegaStar', f.s, f.s + 2 * barLen, O, 25, 80); rampa('MegaStar', f.s + 2 * barLen, f.e, O, 80, 25);
    add('Megatree', 'Twinkle', 'E_SLIDER_Twinkle_Count=15,E_SLIDER_Twinkle_Steps=50,T_TEXTCTRL_Fadein=1.0', nivel === 'caida' ? [B, W] : [C], f.s, f.e, 40);
    if (nivel === 'caida') {
      add('Matrix', 'Meteors', 'E_SLIDER_Meteors_Count=8,E_SLIDER_Meteors_Length=25,E_CHOICE_Meteors_Effect=Down,E_SLIDER_Meteors_Speed=6,T_TEXTCTRL_Fadein=0.8', [W, AZ], f.s, f.e, 60);
      gs.filter(g => g.p === 0).forEach(g => pulso('Snows', g.t, barLen, AZ, 70));
    }
    return;
  }

  const plan = PLAN[nivel];
  let nombre = plan[cuenta[nivel]++ % plan.length];
  if (k > 0 && frases[k - 1].escena === nombre) nombre = plan[cuenta[nivel]++ % plan.length]; // no repetir escena seguida
  const protas = ESC[nombre](f, gs, a, b);
  if (nombre !== 'fluida') ponerFondo(f.s, f.e, f.P, nivel === 'media' ? 38 : 40, protas, f.primera ? 0.8 : 0.3, 0.3);
  f.escena = nombre;
});

// ---- Transiciones entre secciones ----
secciones.forEach((sec, n) => {
  if (n === 0) return;
  const t = sec.s;
  // Subida: en el compas anterior a una parte fuerte, barridos cada medio golpe que se aceleran y brillo creciente
  if (sec.sube) {
    const s0 = t - barLen;
    for (let q = 0; q < 8; q++) barrido('Matrix', s0 + q * beatLen / 2, s0 + (q + 1) * beatLen / 2, [W], q % 2 ? 'Left' : 'Right');
    rampa('Megatree', s0, t, W, 0, 70);
    chase('Arcos', s0, t, [W, sec.P[0]], 'Left-Right', 4);
    // Golpe de toda la casa justo en el primer tiempo de la seccion
    pulso('Todo', t, beatLen * 1.5, W, 100, 0);
  } else if (sec.nivel === 'caida') {
    // Al bajar: toda la casa se apaga con un fundido de un compas antes de entrar el azul
    rampa('Todo', t - beatLen, t + beatLen, W, 40, 0);
  }
});

// ---- Acentos fuertes: destello en la MegaStar (solo donde no hay escena fluida) ----
const tFin = finIdx > 0 ? frases[finIdx].s : END;
A.accents.filter(t => t > 2000 && t < tFin).forEach(t => pulso('MegaStar', t, 450, W));

// ---- Final: el belen y la estrella se quedan y se apagan con la musica ----
if (finIdx > 0) {
  rampa('Nacimiento', tFin, END, C, 70, 0); rampa('Belen_Estrella', tFin, END, O, 100, 0);
  rampa('MegaStar', tFin, END, O, 90, 0); rampa('Megatree', tFin, tFin + 2 * barLen, C, 60, 0);
  fondo('Tejado', 'On', 'E_TEXTCTRL_Eff_On_Start=40,E_TEXTCTRL_Eff_On_End=0', [C], tFin, END - 2000, undefined, 0, 0);
  let n = 0;
  A.onsets.filter(t => t >= tFin && t < END - 1000).filter((t, i, a) => i === 0 || t - a[i - 1] > 400)
    .forEach(t => pulso(ST[(n++) % 15], t, 1200, C, Math.max(20, 80 - 60 * (t - tFin) / (END - tFin))));
}

// ---- Pistas de tiempo ----
const pistaXml = (nombre, fx) => ({ disp: `<Element collapsed="0" type="timing" name="${nombre}" visible="1" views="" active="0"/>`,
  fx: `    <Element type="timing" name="${nombre}">\n      <EffectLayer>\n${fx.join('\n')}\n      </EffectLayer>\n    </Element>` });
const marcas = (arr, lab) => arr.map((t, i) => `        <Effect label="${lab ? lab(i) : ''}" startTime="${snap(t)}" endTime="${snap(arr[i + 1] || END)}"></Effect>`);
const cortas = arr => arr.map(t => `        <Effect label="" startTime="${snap(t)}" endTime="${snap(t) + 50}"></Effect>`);
const pistas = [
  pistaXml('Golpes', marcas(beats, i => String(posGolpe[i] + 1))),
  pistaXml('Compases', marcas(bars, i => String(i + 1))),
  pistaXml('Escenas', marcas(frases.map(f => f.s), i => frases[i].escena || frases[i].nivel)),
  pistaXml('Secciones', marcas(secciones.map(s => s.s), i => secciones[i].nivel)),
  pistaXml('Bombo', cortas(A.kicks)), pistaXml('Caja', cortas(A.snares)), pistaXml('Notas', cortas(A.onsets)),
];
function meterPistas() {
  let x = fs.readFileSync(XSQ, 'utf8');
  x = x.replace(/<Element[^>]*type="timing"[^>]*\/>\s*/g, '').replace(/<Element type="timing" name="[^"]*">[\s\S]*?<\/Element>\s*/g, '');
  x = x.replace('</DisplayElements>', pistas.map(p => '    ' + p.disp).join('\n') + '\n  </DisplayElements>');
  x = x.replace('<ElementEffects>', '<ElementEffects>\n' + pistas.map(p => p.fx).join('\n'));
  fs.writeFileSync(XSQ, x);
}

// ===== v8: fluidez audio-luz =====
// 1) El brillo de todo efecto largo (camas de movimiento y fondos) sigue la envolvente de volumen de la cancion
//    mediante una curva de valor personalizada (mezcla de dinamica global y contraste local de +-2 s).
// 2) Fundidos cruzados: cuando a un efecto largo le sigue otro en el mismo grupo, se solapan medio golpe
//    con fundido de salida/entrada, en vez de cortar en seco.
const envEn = t => A.env[Math.max(0, Math.min(A.env.length - 1, Math.round(t / A.envStep)))];
function envLocal(t) {
  const v = envEn(t); let mn = 1, mx = 0;
  for (let u = t - 2000; u <= t + 2000; u += 100) { const w = envEn(u); if (w < mn) mn = w; if (w > mx) mx = w; }
  const loc = mx - mn > 0.05 ? (v - mn) / (mx - mn) : 0.5;
  return 0.55 * v + 0.45 * loc;
}
function curvaBrillo(s, e, bmin, bmax) {
  const dur = e - s, paso = Math.max(100, dur / 40), pts = [];
  for (let u = 0; u <= dur + 1; u += paso) { const t = s + Math.min(u, dur); const pct = bmin + (bmax - bmin) * envLocal(t); pts.push(`${(Math.min(u, dur) / dur).toFixed(3)}:${(pct / 400).toFixed(3)}`); }
  return `C_VALUECURVE_Brightness=Active=TRUE|Id=ID_VALUECURVE_Brightness|Type=Custom|Min=0.00|Max=400.00|P1=1.00|RV=TRUE|Values=${pts.join(';')}|`;
}
function fluidez() {
  const QUIETOS = new Set([real('Nacimiento'), real('Belen_Estrella')].filter(Boolean));
  // Fundidos cruzados entre efectos largos consecutivos (no en la capa de fondo, que ya funde)
  const porModelo = {};
  efectos.filter(x => x.layer === null && x.endTime - x.startTime >= 2 * barLen - 50).forEach(x => (porModelo[x.target] = porModelo[x.target] || []).push(x));
  let cruces = 0;
  for (const lista of Object.values(porModelo)) {
    lista.sort((a, b) => a.startTime - b.startTime);
    for (let i = 0; i < lista.length - 1; i++) {
      const a = lista[i], b = lista[i + 1];
      if (Math.abs(b.startTime - a.endTime) > 30) continue;
      const solape = snap(beatLen * 0.5), fsec = (beatLen / 1000).toFixed(2);
      a.endTime = String(+a.endTime + solape);
      a.settings = a.settings.replace(/,?T_TEXTCTRL_Fadeout=[^,]*/, '') + (a.settings ? ',' : '') + `T_TEXTCTRL_Fadeout=${fsec}`;
      b.settings = b.settings.replace(/,?T_TEXTCTRL_Fadein=[^,]*/, '') + (b.settings ? ',' : '') + `T_TEXTCTRL_Fadein=${fsec}`;
      cruces++;
    }
  }
  // Brillo que respira con la musica en todo efecto de mas de 1.5 s que no sea un pulso
  let curvas = 0;
  for (const x of efectos) {
    const dur = x.endTime - x.startTime;
    if (dur < 1500 || /Eff_On_(Start|End)/.test(x.settings)) continue;
    const m = x.palette.match(/C_SLIDER_Brightness=(\d+)/), br = m ? +m[1] : 100;
    const [bmin, bmax] = QUIETOS.has(x.target) ? [br * 0.85, Math.min(100, br * 1.05)] : [br * 0.5, Math.min(100, br * 1.25)];
    x.palette = x.palette.replace(/,?C_SLIDER_Brightness=\d+/, '') + ',' + curvaBrillo(+x.startTime, +x.endTime, bmin, bmax);
    curvas++;
  }
  console.log(`Fluidez: ${curvas} efectos con brillo que sigue la musica, ${cruces} fundidos cruzados`);
}
fluidez();

asignarCapas();
(async () => {
  const cnt = {}; efectos.forEach(e => cnt[e.target] = (cnt[e.target] || 0) + 1);
  console.log(`Efectos: ${efectos.length}`);
  if (omitidos.size) console.log('Roles sin elemento en este layout (omitidos):', [...omitidos].join(', '));
  console.log('Escenas:', frases.map(f => f.escena || f.nivel).join(', '));
  console.log('Por elemento:', Object.entries(cnt).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k}:${v}`).join(' '));
  if (process.argv.includes('--solo-stats')) return;

  const open = await xl({ cmd: 'getOpenSequence' }).catch(() => null);
  if (open && open.seq) await xl({ cmd: 'closeSequence', force: 'true', quiet: 'true' });
  await xl({ cmd: 'newSequence', force: 'true', mediaFile: MP3, frameMS: FR, view: 'All Models' });
  let ok = 0;
  for (const ef of efectos) {
    let hecho = false;
    for (let intento = 0; intento < 3 && !hecho; intento++) {
      try { await xl({ cmd: 'addEffect', ...ef }); hecho = true; ok++; }
      catch (e) { if (intento === 2) console.log('FALLO', ef.target, ef.effect, e.message.slice(0, 150)); else await new Promise(r => setTimeout(r, 500)); }
    }
  }
  console.log(`Anadidos ${ok}/${efectos.length}`);
  await xl({ cmd: 'saveSequence', seq: XSQ });
  await xl({ cmd: 'closeSequence', force: 'true', quiet: 'true' });
  meterPistas();
  await xl({ cmd: 'openSequence', seq: XSQ, force: 'true' });
  // renderAll responde antes de que el render acabe: esperar y guardar hasta que el .fseq deje de cambiar
  const FSEQ = XSQ.replace(/\.xsq$/i, '.fseq'), espera = ms => new Promise(r => setTimeout(r, ms));
  await xl({ cmd: 'renderAll', highdef: 'false' });
  let prev = -1;
  for (let r = 0; r < 12; r++) {
    await espera(r === 0 ? 30000 : 10000);
    await xl({ cmd: 'saveSequence', seq: XSQ });
    const tam = fs.existsSync(FSEQ) ? fs.statSync(FSEQ).size : 0;
    console.log(`fseq tras guardar: ${(tam / 1e6).toFixed(1)} MB`);
    if (tam > 1e6 && tam === prev) break;
    prev = tam;
  }
})().catch(e => { console.error('ERROR:', e.message); process.exit(1); });
