// Generador de secuencias xLights sincronizadas con el audio (skill secuencia-xlights).
// Estilo: efectos guiados por la fuerza REAL de cada golpe/contratiempo (fuerte = grande, medio = pequeno, flojo = silencio),
// sobre GRUPOS del layout, escenas por frase, paletas por seccion, subidas + golpe de toda la casa en el primer tiempo,
// brillo de los efectos largos siguiendo la envolvente de volumen, fundidos cruzados de medio golpe.
// v9 (aprendido de secuencias hechas a mano: Cant stop the feeling, Michael Jackson Mix, Star Wars...):
//   no se marcan todos los golpes (umbral medio 0.4), la melodia/voz fuera de la rejilla tambien enciende luces,
//   semicorcheas rapidas en las partes fuertes, camas de movimiento troceadas por compas (nada de 16 golpes iguales),
//   mas persecuciones (SingleStrand) y cortes secos en las partes con ritmo (fundidos solo en lo tranquilo).
// v10: PERSONALIDAD por cancion (paleta, repertorio de escenas de 14, golpe, tranquila, subida, caida, acentos, fondos, melodia, final)
//   sorteada con semilla fija por nombre de archivo; --semilla X da otra version de la misma cancion.
// Uso: node generar.js <mp3> <xsq> <analisis.json> <layout.json> [--solo-stats] [--volcar prueba.xsq] [--semilla X]
//   --volcar escribe un .xsq minimo con los efectos (sin xLights) para medirlo con cruzar.js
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

// ===== v10: PERSONALIDAD propia de cada cancion =====
// Antes todas las secuencias eran "la misma adaptada a la cancion" (mismas 7 escenas en el mismo orden, misma paleta,
// misma subida...). Ahora cada cancion sortea (con semilla fija por nombre de archivo, reproducible) su paleta, SU
// repertorio de escenas (de 14), su escena "firma" de estribillo, como recorre la casa un golpe, la parte tranquila,
// subidas, caidas, acentos, fondos y quien sigue la melodia. El caracter de la cancion (tempo/energia) pesa el sorteo.
// --semilla <algo> da otra version distinta de la misma cancion.
const iSem = process.argv.indexOf('--semilla');
const hashStr = s => { let h = 2166136261; for (const ch of s) h = Math.imul(h ^ ch.charCodeAt(0), 16777619); return h >>> 0; };
const SEMILLA = (hashStr(require('path').basename(MP3).toLowerCase()) ^ (iSem > 0 ? hashStr(String(process.argv[iSem + 1])) : 0)) >>> 0;
const rnd = (() => { let a = SEMILLA; a ^= a >>> 16; a = Math.imul(a, 0x85ebca6b); a ^= a >>> 13; a = Math.imul(a, 0xc2b2ae35); a ^= a >>> 16; return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; })();
const eligeP = pesos => { const ks = Object.keys(pesos), tot = ks.reduce((s, k) => s + pesos[k], 0); let r = rnd() * tot; for (const k of ks) if ((r -= pesos[k]) <= 0) return k; return ks[ks.length - 1]; };
const baraja = arr => { const x = [...arr]; for (let i = x.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [x[i], x[j]] = [x[j], x[i]]; } return x; };
// Memoria del show: lo que ya usan las OTRAS canciones pesa menos (x0.35 por cada cancion que lo usa), para que
// las secuencias del show se distingan entre si. Se guarda en secuencia_personalidades.json junto al layout.
const MEMO = require('path').join(require('path').dirname(LAY), 'secuencia_personalidades.json');
const CLAVE = require('path').basename(MP3).replace(/.[^.]+$/, '');
const OTRAS = (() => { try { const m = JSON.parse(fs.readFileSync(MEMO, 'utf8')); delete m[CLAVE]; return Object.values(m); } catch { return []; } })();
const penaliza = (campo, pesos, f = 0.35) => Object.fromEntries(Object.entries(pesos).map(([k, v]) => [k, v * Math.pow(f, OTRAS.filter(o => o[campo] === k).length)]));
const sacaN = (pesos, n) => { const p = { ...pesos }, out = []; while (out.length < n && Object.keys(p).length) { const k = eligeP(p); out.push(k); delete p[k]; } return out; };
const enMedia = A.barEnergy.reduce((s, v) => s + v, 0) / A.barEnergy.length;
const pctFuertes = A.beatStr.filter(s => s >= 0.6).length / A.beatStr.length;
const CARACTER = A.bpm < 95 && enMedia < 0.6 ? 'tranquila' : (A.bpm >= 128 || pctFuertes > 0.6) ? 'energica' : 'alegre';
const peso = (base, por) => Object.fromEntries(Object.entries(base).map(([k, v]) => [k, v * ((por[CARACTER] || {})[k] || 1)]));
const MO = '#8000FF', RS = '#FF00C0', CY = '#00FFFF', AM = '#FFFF00', NA = '#FF6000';
const FAMILIAS = {
  clasica: { baja: [['#FFD8A0', '#FFB000']], caida: [['#0040FF', '#FFFFFF']], final: [['#FFD8A0', '#FFB000']], media: [['#FF0000', '#00C000'], ['#00C000', '#FFFFFF'], ['#FF0000', '#FFFFFF']], alta: [['#FFB000', '#FFFFFF'], ['#FF0000', '#FFB000'], ['#FFB000', '#FF0000', '#FFFFFF']] },
  hielo: { baja: [['#6090FF', '#FFFFFF']], caida: [['#0040FF', MO]], final: [['#FFFFFF', '#6090FF']], media: [['#0040FF', '#FFFFFF'], ['#6090FF', CY], ['#FFFFFF', '#0040FF']], alta: [['#FFFFFF', CY], ['#0040FF', '#FFFFFF', '#6090FF'], [CY, '#0040FF']] },
  dorada: { baja: [['#FFD8A0', '#FFB000']], caida: [[NA, '#FFD8A0']], final: [['#FFB000', '#FFD8A0']], media: [['#FFB000', '#FFFFFF'], ['#FFB000', '#FF0000'], ['#FFD8A0', NA]], alta: [['#FFB000', '#FFFFFF'], [NA, '#FFB000', '#FFFFFF'], ['#FF0000', '#FFB000']] },
  caramelo: { baja: [['#FFD8A0', '#FF8080']], caida: [['#FF0000', '#FFD8A0']], final: [['#FFD8A0', '#FF0000']], media: [['#FF0000', '#FFFFFF'], ['#FFFFFF', '#FF0000'], ['#FF0060', '#FFFFFF']], alta: [['#FF0000', '#FFFFFF'], ['#FFFFFF', '#FF0000', '#FF0060'], ['#FF0000', '#00C000', '#FFFFFF']] },
  arcoiris: { baja: [['#FFD8A0', '#FF80C0']], caida: [[MO, '#0040FF']], final: [['#FFD8A0', '#FFB000']], media: [['#FF0000', '#00C000'], ['#0040FF', AM], [RS, CY], ['#FFB000', '#0040FF']], alta: [['#FF0000', AM, '#00C000'], ['#0040FF', RS, '#FFFFFF'], [CY, '#FFB000']] },
  bosque: { baja: [['#00A040', '#FFD8A0']], caida: [['#00C000', '#0040FF']], final: [['#FFD8A0', '#00A040']], media: [['#00C000', '#FFB000'], ['#00C000', '#FFFFFF'], ['#FF0000', '#00C000']], alta: [['#00C000', '#FFB000', '#FFFFFF'], ['#FF0000', '#00C000', '#FFB000']] },
  noche: { baja: [['#6000C0', '#6090FF']], caida: [['#0040FF', '#6000C0']], final: [['#6090FF', MO]], media: [[MO, RS], ['#0040FF', RS], [MO, '#FFFFFF']], alta: [[RS, '#FFFFFF'], [MO, CY, '#FFFFFF'], ['#0040FF', RS]] },
};
const ESC_MEDIA = { mixta: 1, arcos: 1, fluida: 1, bolas: 1, pinwheel: 1, matrices: 1, minitrees: 1, ola: 1, escalera: 1, espejo: 1, galaxia: 1, candy: 0.7 };
const ESC_ALTA = { casaGolpe: 1, fluida: 1, pinwheel: 1, mixta: 1, ola: 1, fuegos: 1, rayos: 1, espejo: 1, candy: 0.7, escalera: 0.8 };
const PREF = {
  tranquila: { fluida: 2.5, galaxia: 2.5, arcos: 2, minitrees: 2, espejo: 1.5, matrices: 1.3, casaGolpe: 0.4, rayos: 0.4, fuegos: 0.7, escalera: 0.5 },
  energica: { casaGolpe: 2, rayos: 2.5, fuegos: 2, ola: 2, escalera: 1.8, pinwheel: 1.5, matrices: 1.5, galaxia: 0.6, minitrees: 0.6 },
  alegre: { candy: 2.5, bolas: 2, escalera: 2, mixta: 1.5, ola: 1.7, fuegos: 1.3, espejo: 1.3 },
};
const P = {
  caracter: CARACTER,
  familia: eligeP(penaliza('familia', peso({ clasica: 1, hielo: 1, dorada: 1, caramelo: 1, arcoiris: 1, bosque: 1, noche: 1 },
    { tranquila: { hielo: 2.5, dorada: 2.5, clasica: 1.5, bosque: 1.5, arcoiris: 0.4, noche: 0.8 }, energica: { arcoiris: 2.5, noche: 2.5, caramelo: 1.5, dorada: 0.6 }, alegre: { caramelo: 2.5, clasica: 2, bosque: 1.5, arcoiris: 1.5 } }), 0.25)),
  media: sacaN(penaliza('firmaMedia', peso(ESC_MEDIA, PREF), 0.5), 7), // se recorta segun cuantas frases medias tenga la cancion
  alta: sacaN(penaliza('firmaAlta', peso(ESC_ALTA, PREF), 0.5), 7),
  golpe: eligeP(penaliza('golpe', { todo: 1, ola: 1, centro: 1 })),          // como recorre la casa un golpe fuerte
  tranquila: eligeP(penaliza('tranquila', peso({ estrellas: 1, velas: 1, nieve: 1, galaxia: 1 }, { tranquila: { velas: 1.5, nieve: 1.5 } }))),
  caida: eligeP(penaliza('caida', { azul: 1, nieve: 1, rayo: 1 })),
  subida: eligeP(penaliza('subida', peso({ barridos: 1, estrobo: 1, ola: 1, redoble: 1 }, { tranquila: { estrobo: 0.4, redoble: 0.6 }, energica: { estrobo: 2, redoble: 1.5 } }))),
  entrada: eligeP(penaliza('entrada', { blanco: 1, color: 1, onda: 1 })),       // golpe al entrar una parte fuerte
  acento: eligeP(penaliza('acento', { MegaStar: 1.5, Megatree: 1, Matrix: 1, Snows: 1 })),
  melodia: eligeP(penaliza('melodia', { estrellas: 1.5, minitrees: 1, bolas: 1, ventanas: 1 })),
  linea: eligeP(penaliza('linea', { chase: 1.5, marquee: 1, garlands: 1 })),  // fondo de los elementos lineales
  fondoMatrix: eligeP(penaliza('fondoMatrix', { wash: 1, plasma: 1, garlands: 1, nieve: 1 })),
  fondoTree: eligeP(penaliza('fondoTree', { spirals: 1, twinkle: 1, garlands: 1 })),
  final: eligeP(penaliza('final', { belen: 1, estrellas: 1, galaxia: 1 })),
  umbral: +(0.36 + rnd() * 0.1).toFixed(2),
  vel: +(0.75 + rnd() * 0.6).toFixed(2),
};
// Orden espacial de la casa de izquierda a derecha (Jardin = izquierda) para olas y golpes que la recorren
const ORDEN_LR = ['MinitreesJardin', 'BolasJardin', 'Arcos', 'Megatree', 'Matrix', 'BolasEntrada', 'MinitreesEntrada'];
const PASO_OLA = () => FR;
// Ola sin perder la sincronia: TODO se enciende EN el golpe y la ola se dibuja al APAGARSE (cada elemento dura un poco mas
// que el anterior). Con retrasos al encender, el grueso de la luz llegaba 50-75 ms tarde (medido: 83 % de golpes tarde).
const colaOla = (j, n, len) => len * (0.45 + 0.55 * j / Math.max(1, n - 1));

// ---- Estructura musical ----
const { beats, bars, durationMs: END } = A;
const beatLen = beats[1] - beats[0], barLen = beatLen * 4;
const frases = [];
for (let i = 0; i < bars.length; i += 4) {
  const en = A.barEnergy.slice(i, i + 4), m = en.reduce((a, b) => a + b, 0) / en.length;
  frases.push({ s: i === 0 ? 0 : bars[i], e: bars[i + 4] || END, en: m, barIdx: i });
}
// Niveles relativos al maximo de la cancion (una cancion con intro muy larga y suave tambien tiene partes "altas")
const EMAX = Math.max(0.6, ...frases.map(f => f.en)), ESC_E = Math.min(1, EMAX / 0.85); // solo baja umbrales, nunca los sube
// Final = desde la ultima frase floja tras la cual ya no vuelve nada fuerte (no una intro larga y suave)
let finIdx = -1;
for (let k = frases.length - 1; k > 3; k--) { if (frases[k].en < 0.2 * ESC_E) finIdx = k; else break; }
if (finIdx > 0 && frases[finIdx].s < END * 0.75) finIdx = -1;
frases.forEach((f, k) => {
  f.caida = k > 0 && frases[k - 1].en - f.en > 0.15 * ESC_E && f.en < 0.62 * ESC_E; // v10: si sigue en nivel alto no es una caida (p.ej. tras un golpe de intro)
  f.nivel = finIdx > 0 && k >= finIdx ? 'final' : f.caida ? 'caida' : f.en < 0.35 * ESC_E ? 'baja' : f.en < 0.62 * ESC_E ? 'media' : 'alta';
});
// Secciones = frases consecutivas del mismo nivel; cada seccion tiene su paleta fija
const secciones = [];
// v10: una seccion media/alta de mas de 4 frases se parte en bloques de 4 (16 compases, lo tipico de estrofa/estribillo):
// cada bloque estrena paleta y vuelve a abrir con la escena firma (antes Jingle Bells eran 1:50 con los mismos 2 colores)
frases.forEach(f => { const ult = secciones[secciones.length - 1];
  if (ult && ult.nivel === f.nivel && !(['media', 'alta'].includes(f.nivel) && ult.frases.length >= 4)) ult.frases.push(f);
  else secciones.push({ nivel: f.nivel, frases: [f], bloque: !!(ult && ult.nivel === f.nivel) }); });
const PAL_NIVEL = CFG.paletas || Object.fromEntries(Object.entries(FAMILIAS[P.familia]).map(([k, v]) => [k, baraja(v)]));
const usados = { media: 0, alta: 0 };
secciones.forEach((sec, n) => {
  const lista = PAL_NIVEL[sec.nivel];
  sec.P = sec.nivel in usados ? lista[usados[sec.nivel]++ % lista.length] : lista[0];
  sec.s = sec.frases[0].s; sec.e = sec.frases[sec.frases.length - 1].e;
  sec.frases.forEach((f, j) => { f.P = sec.P; f.sec = sec; f.j = j; f.primera = j === 0; });
  sec.sube = n > 0 && ['media', 'alta'].includes(sec.nivel) && ['baja', 'caida', 'media'].includes(secciones[n - 1].nivel) && (sec.nivel === 'alta' || secciones[n - 1].nivel !== 'media');
});
// v10: tamano del repertorio segun cuantas frases de cada nivel hay (3 a 7): una cancion con muchos estribillos no se queda en ping-pong de 2 escenas
for (const nv of ['media', 'alta']) { const nf = frases.filter(f => f.nivel === nv).length; P[nv] = P[nv].slice(0, Math.max(3, Math.min(7, Math.round(nf / 3) + (rnd() < 0.5 ? 1 : 0)))); }
P.firmaMedia = P.media[0]; P.firmaAlta = P.alta[0];
if (OTRAS.length) console.log(`Memoria del show: ${OTRAS.length} canciones con personalidad guardada (se evita repetir lo suyo)`);
console.log(`Personalidad (semilla ${SEMILLA}): ${CARACTER} | paleta ${P.familia} | media [${P.media}] alta [${P.alta}] | golpe ${P.golpe} | tranquila ${P.tranquila} | caida ${P.caida} | subida ${P.subida} | entrada ${P.entrada} | acentos ${P.acento} | melodia ${P.melodia} | lineas ${P.linea} | fondos ${P.fondoMatrix}/${P.fondoTree} | final ${P.final} | umbral ${P.umbral} vel ${P.vel}`);
console.log(secciones.map(s => `${(s.s / 1000).toFixed(0)}s ${s.nivel}x${s.frases.length}${s.sube ? '^' : ''}`).join(' | '));

// En las secuencias hechas a mano solo ~50-70 % de los golpes medios llevan efecto: no se marca todo
const UMBRAL_MEDIO = P.umbral; // v10: 0.36-0.46 segun la cancion (unas mas densas que otras)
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
    g.nivel = g.s >= 0.6 ? 'fuerte' : g.s >= UMBRAL_MEDIO ? 'medio' : (g.p === 0 && g.s >= 0.2 ? 'medio' : 'flojo');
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
// v10: el fondo de matriz y megatree cambia segun la cancion
FONDOS.Matrix = { wash: ['Color Wash', 'E_TEXTCTRL_ColorWash_Cycles=1.0'], plasma: ['Plasma', 'E_CHOICE_Plasma_Color=Normal,E_SLIDER_Plasma_Line_Density=3,E_SLIDER_Plasma_Style=3,E_SLIDER_Plasma_Speed=' + Math.round(10 * P.vel)],
  garlands: ['Garlands', 'E_CHOICE_Garlands_Direction=Up,E_SLIDER_Garlands_Spacing=10,E_SLIDER_Garlands_Type=1,E_TEXTCTRL_Garlands_Cycles=2.0'], nieve: ['Snowflakes', 'E_SLIDER_Snowflakes_Count=30,E_SLIDER_Snowflakes_Speed=' + Math.round(6 * P.vel) + ',E_SLIDER_Snowflakes_Type=2'] }[P.fondoMatrix];
FONDOS.Megatree = { spirals: FONDOS.Megatree, twinkle: ['Twinkle', 'E_SLIDER_Twinkle_Count=30,E_SLIDER_Twinkle_Steps=30'],
  garlands: ['Garlands', 'E_CHOICE_Garlands_Direction=Down,E_SLIDER_Garlands_Spacing=8,E_SLIDER_Garlands_Type=0,E_TEXTCTRL_Garlands_Cycles=2.0'] }[P.fondoTree];
const marquee = (g, s, e, cols, rev, br) => add(g, 'Marquee', `E_SLIDER_Marquee_Band_Size=3,E_SLIDER_Marquee_Skip_Size=3,E_SLIDER_Marquee_Speed=${Math.max(1, Math.round(3 * P.vel * A.bpm / 120))},E_SLIDER_Marquee_Thickness=1,E_CHECKBOX_Marquee_Reverse=${rev ? 1 : 0}`, cols, s, e, br);
const guirnalda = (g, s, e, cols, dir, ciclos, br) => add(g, 'Garlands', `E_CHOICE_Garlands_Direction=${dir},E_SLIDER_Garlands_Spacing=7,E_SLIDER_Garlands_Type=0,E_TEXTCTRL_Garlands_Cycles=${Math.max(1, ciclos).toFixed(1)}`, cols, s, e, br);
const SOLAPA = { Minitrees: ['MinitreesJardin', 'MinitreesEntrada', 'Stars'], Bolas: ['BolasJardin', 'BolasEntrada'], EntreBolas: ['Valla-1'], Snows: ['Perchas'] };
// Lineales (arcos, tejado, cornisa, entre bolas): el fondo es una persecucion que cambia de sentido cada compas
const LINEALES = new Set(['Arcos', 'Tejado', 'Cornisa', 'EntreBolas']);
function ponerFondo(s, e, P, br, protas, fi = 0.4, fo = 0.4, trocear = false) {
  for (const [g, [fx, set]] of Object.entries(FONDOS)) {
    if (protas.includes(g) || (SOLAPA[g] || []).some(x => protas.includes(x))) continue;
    const cols = g === 'Snows' ? [W, P[0]] : P;
    if (!trocear) { fondo(g, fx, set, cols, s, e, br, fi, fo); continue; }
    // Partes con ritmo: el fondo tambien se mueve con la musica, un tramo por compas (sin fundidos, cortes secos)
    let n = 0;
    for (let t = s; t < e - 50; t += barLen, n++) {
      const t2 = Math.min(e, t + barLen), c2 = n % 2 ? [cols[1] || cols[0], cols[0]] : cols;
      if (LINEALES.has(g)) {
        if (P.linea === 'marquee') marquee(g, t, t2, c2, n % 2, br);
        else if (P.linea === 'garlands') guirnalda(g, t, t2, c2, n % 2 ? 'Right' : 'Left', 1, br);
        else chase(g, t, t2, c2, n % 2 ? 'Right-Left' : 'Left-Right', 1, br);
      }
      else fondo(g, fx, set, c2, t, t2, br, n === 0 ? fi : 0, 0);
    }
  }
}
const nucleoBelen = (s, e, br) => { fijo('Nacimiento', s, e, C, br, 0.5, 0.5); fijo('Belen_Estrella', s, e, O, 85); };

// v10: un golpe fuerte de "toda la casa" se dibuja distinto en cada cancion: todo a la vez, ola de un lado a otro
// o desde el centro hacia fuera. El primer elemento siempre cae EN el golpe (la sincronia no se pierde).
let olaDir = 0;
function golpeCasa(g, col, len, br) {
  const paso = PASO_OLA();
  if (P.golpe === 'ola') { const fila = (olaDir++) % 2 ? [...ORDEN_LR].reverse() : ORDEN_LR; fila.forEach((m, j) => pulso(m, g.t, colaOla(j, fila.length, len), col, br)); return; }
  if (P.golpe === 'centro') { [['Megatree', 'Matrix'], ['Arcos'], ['BolasJardin', 'BolasEntrada'], ['MinitreesJardin', 'MinitreesEntrada']].forEach((r, j) => r.forEach(m => pulso(m, g.t, colaOla(j, 4, len), col, br))); return; }
  ['Arcos', 'MinitreesJardin', 'BolasJardin', 'MinitreesEntrada', 'BolasEntrada'].forEach(x => pulso(x, g.t, len, col, br));
  cortina('Matrix', g.t, g.t + len, col, 'center', 'open', br);
}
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
        golpeCasa(g, g.p % 2 ? b : a, g.len, g.br);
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
    const tramos = Math.max(2, nb); // un tramo por compas (las secuencias a mano casi nunca pasan de 4 golpes iguales)
    for (let h = 0; h < tramos; h++) {
      const s = f.s + h * (f.e - f.s) / tramos, e = f.s + (h + 1) * (f.e - f.s) / tramos, c1 = h % 2 ? b : a, c2 = h % 2 ? a : b, nbh = nb / tramos;
      add('Megatree', h % 2 ? 'Butterfly' : 'Spirals', h % 2 ? 'E_CHOICE_Butterfly_Colors=Palette,E_SLIDER_Butterfly_Style=4,E_SLIDER_Butterfly_Speed=20,E_SLIDER_Butterfly_Chunks=1,E_SLIDER_Butterfly_Skip=3,T_TEXTCTRL_Fadein=0.3'
        : 'E_SLIDER_Spirals_Count=3,E_SLIDER_Spirals_Rotation=20,E_SLIDER_Spirals_Thickness=45,T_TEXTCTRL_Fadein=0.3', [c1, c2], s, e, br);
      add('Matrix', 'Wave', `E_SLIDER_Number_Waves=${h % 2 ? 1200 : 900},E_SLIDER_Thickness_Percentage=30,E_SLIDER_Wave_Speed=${Math.round(30 * 126 / A.bpm)}`, [c1, c2], s, e, br);
      barrido('Arcos', s, e, [c1, c2], h % 2 ? 'Left' : 'Right', Math.max(1, nbh * 2), 2, br);
      lavado('Minitrees', s, e, [c1, c2], nbh, br);
      add('Bolas', 'Twinkle', 'E_SLIDER_Twinkle_Count=35,E_SLIDER_Twinkle_Steps=20', [c1, c2, W], s, e, br);
      chase('EntreBolas', s, e, [c1, W], h % 2 ? 'Left-Right' : 'Right-Left', Math.max(1, nbh), br);
      chase('Tejado', s, e, [c1, c2], h % 2 ? 'Right-Left' : 'Left-Right', Math.max(1, nbh), br);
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
  // ---- v10: escenas nuevas ----
  ola(f, gs, a, b) { // cada golpe que suena cruza la casa de un lado a otro (los medios solo media casa)
    let d = 0; const paso = PASO_OLA();
    suenan(gs).forEach(g => {
      const fila = (d++) % 2 ? [...ORDEN_LR].reverse() : ORDEN_LR, n = g.nivel === 'fuerte' ? fila.length : 4;
      fila.slice(0, n).forEach((m, j) => pulso(m, g.t, colaOla(j, n, g.len), g.p % 2 ? b : a, g.br));
    });
    contras(gs).forEach(c => pulso('MegaStar', c.t, c.len, W, c.br));
    gs.filter(g => g.p === 0).forEach((g, n) => chase('Tejado', g.t, g.t + barLen, [a, W], n % 2 ? 'Left-Right' : 'Right-Left', 1, 60));
    return [...ORDEN_LR, 'Minitrees', 'Bolas', 'Tejado', 'MegaStar'];
  },
  escalera(f, gs, a, b) { // cada tiempo del compas enciende el siguiente escalon (izq->der, al compas siguiente der->izq) y se queda hasta el final del compas
    const pasos = ['MinitreesJardin', 'BolasJardin', 'BolasEntrada', 'MinitreesEntrada'];
    gs.forEach(g => {
      if (g.nivel === 'flojo' && g.p !== 0) return;
      const finC = Math.min(f.e, bars.find(x => x > g.t + 10) || f.e), q = g.p % 4;
      fijo(Math.floor(g.i / 4) % 2 ? pasos[3 - q] : pasos[q], g.t, finC, g.p % 2 ? b : a, g.br);
    });
    suenan(gs).filter(g => g.nivel === 'fuerte').forEach(g => barrido('Matrix', g.t, g.t + g.len, [W], g.p % 2 ? 'Left' : 'Right', 1, 1, g.br));
    gs.filter(g => g.p === 0).forEach(g => barrido('Megatree', g.t, Math.min(f.e, g.t + barLen), [a, b], 'up', 1, 4, Math.round(70 * INT)));
    contras(gs).forEach(c => pulso('Arcos', c.t, c.len, W, c.br));
    return [...pasos, 'Minitrees', 'Bolas', 'Matrix', 'Megatree', 'Arcos'];
  },
  espejo(f, gs, a, b) { // simetrico: fuertes = onda del centro hacia fuera; medios = un anillo cada vez, saliendo
    const anillos = [['Megatree', 'Matrix'], ['Arcos', 'Tejado'], ['BolasJardin', 'BolasEntrada'], ['MinitreesJardin', 'MinitreesEntrada']], paso = PASO_OLA();
    let k = 0;
    suenan(gs).forEach(g => {
      if (g.nivel === 'fuerte') { anillos.forEach((r, j) => r.forEach(m => pulso(m, g.t, colaOla(j, 4, g.len), j % 2 ? b : a, g.br))); k = 1; }
      else { anillos[k % 4].forEach(m => pulso(m, g.t, g.len, k % 2 ? b : a, g.br)); k++; }
    });
    contras(gs).forEach(c => pulso('MegaStar', c.t, c.len, W, c.br));
    return ['Megatree', 'Matrix', 'Arcos', 'Tejado', 'BolasJardin', 'BolasEntrada', 'Bolas', 'MinitreesJardin', 'MinitreesEntrada', 'Minitrees', 'MegaStar'];
  },
  galaxia(f, gs, a, b) { // megatree con galaxia/abanico por compas, ondas en la matriz en los fuertes, guirnaldas en los arcos
    const br = Math.round(85 * INT);
    gs.filter(g => g.p === 0).forEach((g, n) => add('Megatree', n % 2 ? 'Fan' : 'Galaxy', n % 2
      ? `E_SLIDER_Fan_Num_Blades=3,E_SLIDER_Fan_Blade_Width=50,E_SLIDER_Fan_Revolutions=${Math.round(360 * P.vel)},E_SLIDER_Fan_Duration=100,E_SLIDER_Fan_Start_Radius=1,E_SLIDER_Fan_End_Radius=100,E_SLIDER_Fan_CenterX=50,E_SLIDER_Fan_CenterY=50,E_CHECKBOX_Fan_Blend_Edges=1`
      : `E_SLIDER_Galaxy_CenterX=50,E_SLIDER_Galaxy_CenterY=50,E_SLIDER_Galaxy_Start_Radius=1,E_SLIDER_Galaxy_End_Radius=100,E_SLIDER_Galaxy_Start_Width=5,E_SLIDER_Galaxy_End_Width=40,E_SLIDER_Galaxy_Revolutions=${Math.round(720 * P.vel)},E_SLIDER_Galaxy_Duration=100,E_CHECKBOX_Galaxy_Blend_Edges=1`,
      [a, b], g.t, Math.min(f.e, g.t + barLen), br));
    suenan(gs).filter(g => g.nivel === 'fuerte').forEach(g => add('Matrix', 'Ripple', 'E_CHOICE_Ripple_Movement=Explode,E_CHOICE_Ripple_Object_To_Draw=Circle,E_SLIDER_Ripple_Thickness=3,E_TEXTCTRL_Ripple_Cycles=1.0', [g.p % 2 ? b : a], g.t, g.t + g.len, g.br));
    guirnalda('Arcos', f.s, f.e, [a, b], 'Left', Math.round((f.e - f.s) / barLen), Math.round(70 * INT));
    let lado = 0; suenan(gs).filter(g => g.nivel === 'medio').forEach(g => pulso((lado++) % 2 ? 'BolasEntrada' : 'BolasJardin', g.t, g.len, b, g.br));
    contras(gs).forEach((c, n) => pulso(ST[(n * 5) % ST.length], c.t, c.len * 1.5, W, c.br));
    return ['Megatree', 'Matrix', 'Arcos', 'BolasJardin', 'BolasEntrada', 'Bolas'];
  },
  candy(f, gs, a, b) { // baston de caramelo: franjas que avanzan por los lineales y espiral fina; cambian de sentido en cada primer tiempo fuerte
    const br = Math.round(85 * INT), cortes = [f.s, ...gs.filter(g => g.p === 0 && g.s >= 0.6 && g.t > f.s + beatLen).map(g => g.t), f.e];
    for (let i = 0; i < cortes.length - 1; i++) {
      const s = cortes[i], e = cortes[i + 1];
      ['Tejado', 'Cornisa', 'EntreBolas', 'Arcos'].forEach(m => marquee(m, s, e, [a, b], i % 2, br));
      add('Megatree', 'Spirals', `E_SLIDER_Spirals_Count=6,E_SLIDER_Spirals_Rotation=${Math.round((i % 2 ? -20 : 20) * P.vel)},E_SLIDER_Spirals_Thickness=50`, [a, b], s, e, br);
    }
    let lado = 0;
    suenan(gs).forEach(g => {
      if (g.nivel === 'fuerte') { pulso('Matrix', g.t, g.len, g.p % 2 ? b : a, g.br); pulso('MegaStar', g.t, g.len, W, g.br); }
      const L = (lado++) % 2; pulso(L ? 'BolasEntrada' : 'BolasJardin', g.t, g.len, L ? a : b, g.br); pulso(L ? 'MinitreesJardin' : 'MinitreesEntrada', g.t, g.len, W, Math.round(g.br * 0.7));
    });
    return ['Tejado', 'Cornisa', 'EntreBolas', 'Arcos', 'Megatree', 'Matrix', 'BolasJardin', 'BolasEntrada', 'Bolas', 'MinitreesJardin', 'MinitreesEntrada', 'Minitrees', 'MegaStar'];
  },
  fuegos(f, gs, a, b) { // fuegos artificiales en matriz/megatree en los fuertes (con destello en el golpe), estrellas en los medios
    let n = 0;
    suenan(gs).forEach(g => {
      if (g.nivel === 'fuerte') {
        const m = (n++) % 2 ? 'Matrix' : 'Megatree';
        pulso(m, g.t, beatLen * 0.3, W, g.br);
        add(m, 'Fireworks', 'E_CHECKBOX_Fireworks_Gravity=1,E_SLIDER_Fireworks_Count=40,E_SLIDER_Fireworks_Explosions=8,E_SLIDER_Fireworks_Fade=40,E_SLIDER_Fireworks_Velocity=4', [a, b, W], g.t, g.t + Math.max(g.len, beatLen * 1.2), g.br);
        pulso(n % 2 ? 'BolasJardin' : 'BolasEntrada', g.t, g.len, a, g.br);
      } else pulso(ST[(n++ * 3) % ST.length], g.t, g.len, b, g.br);
    });
    add('Snows', 'Twinkle', 'E_SLIDER_Twinkle_Count=40,E_SLIDER_Twinkle_Steps=15', [W, a], f.s, f.e, 70);
    contras(gs).forEach((c, k) => pulso(k % 2 ? 'MinitreesJardin' : 'MinitreesEntrada', c.t, c.len, W, c.br));
    return ['Matrix', 'Megatree', 'BolasJardin', 'BolasEntrada', 'Bolas', 'Snows', 'MinitreesJardin', 'MinitreesEntrada', 'Minitrees'];
  },
  rayos(f, gs, a, b) { // dramatica: rayos en la matriz y onda en el megatree en los fuertes; el resto casi a oscuras con un lado en los medios
    let lado = 0;
    suenan(gs).forEach(g => {
      if (g.nivel === 'fuerte') {
        add('Matrix', 'Lightning', 'E_SLIDER_Number_Bolts=3,E_SLIDER_Number_Segments=6,E_CHOICE_Lightning_Direction=Down,E_SLIDER_Lightning_TopX=0,E_SLIDER_Lightning_TopY=0,E_SLIDER_Lightning_BOTX=0,E_SLIDER_Lightning_BOTY=0', [W, a], g.t, g.t + g.len, 100);
        // Lightning dibuja el rayo poco a poco (la luz llegaba 50-100 ms tarde): destello corto EN el golpe y el rayo despues, como un relampago
        pulso('Matrix', g.t, Math.min(g.len, beatLen * 0.25), W, 100);
        onda('Megatree', g.t, g.t + g.len, g.p % 2 ? b : a, g.br);
        pulso('Arcos', g.t, g.len * 0.6, W, g.br); pulso('MegaStar', g.t, g.len, W, g.br);
        pulso('Snows', g.t, beatLen * 0.2, W, 90);
      } else { const L = (lado++) % 2; ['Minitrees', 'Bolas'].forEach(x => pulso(x + (L ? 'Entrada' : 'Jardin'), g.t, g.len, L ? b : a, g.br)); }
    });
    contras(gs).forEach((c, n) => chase('Cornisa', c.t, c.t + c.len * 2, [W], n % 2 ? 'Left-Right' : 'Right-Left', 1, c.br));
    return ['Matrix', 'Megatree', 'Arcos', 'MegaStar', 'Snows', 'MinitreesJardin', 'MinitreesEntrada', 'BolasJardin', 'BolasEntrada', 'Cornisa'];
  },
};

// v10: cada cancion usa SU repertorio (P.media / P.alta). La primera frase de cada seccion lleva la escena "firma"
// (asi los estribillos se reconocen entre si); el resto sale de una baraja que se rehace al agotarse (sin orden fijo).
const mazo = { media: [], alta: [] };
function siguienteEscena(nivel, f, previa) {
  const firma = nivel === 'media' ? P.firmaMedia : P.firmaAlta;
  if (f.primera && firma !== previa) return firma;
  if (!mazo[nivel].length) mazo[nivel] = baraja(P[nivel].length > 1 ? P[nivel].filter(x => x !== firma) : P[nivel]);
  let n = mazo[nivel].shift();
  if (n === previa && mazo[nivel].length) { mazo[nivel].push(n); n = mazo[nivel].shift(); }
  if (n === previa) n = P[nivel].find(x => x !== previa) || n;
  return n;
}
// v10: partes tranquilas con 4 tratamientos distintos (sorteado por cancion)
function tranquila(f, k, gs, nivel) {
  const caida = nivel === 'caida', modo = caida ? null : P.tranquila;
  const warm = caida ? AZ : f.P[0], br0 = k === 0 ? 18 : 28;
  if (caida) {
    ponerFondo(f.s, f.e, f.P, br0, ['Matrix', 'Megatree', 'Minitrees'], f.primera ? 1.5 : 0, 0.4);
    if (P.caida === 'nieve') { add('Matrix', 'Snowflakes', `E_SLIDER_Snowflakes_Count=30,E_SLIDER_Snowflakes_Speed=${Math.round(5 * P.vel)},E_SLIDER_Snowflakes_Type=2,T_TEXTCTRL_Fadein=0.8`, [W, AZ], f.s, f.e, 65); add('Megatree', 'Snowflakes', 'E_SLIDER_Snowflakes_Count=20,E_SLIDER_Snowflakes_Speed=4,E_SLIDER_Snowflakes_Type=1', [W, f.P[0]], f.s, f.e, 50); }
    else if (P.caida === 'rayo') { add('Megatree', 'Twinkle', 'E_SLIDER_Twinkle_Count=15,E_SLIDER_Twinkle_Steps=50', [f.P[0], f.P[1] || W], f.s, f.e, 35); gs.filter(g => g.p === 0 && g.s >= 0.3).forEach(g => { pulso('Matrix', g.t, beatLen * 0.25, W, 90); add('Matrix', 'Lightning', 'E_SLIDER_Number_Bolts=2,E_SLIDER_Number_Segments=5,E_CHOICE_Lightning_Direction=Down', [W, AZ], g.t, g.t + beatLen, 85); }); }
    else { add('Megatree', 'Twinkle', 'E_SLIDER_Twinkle_Count=15,E_SLIDER_Twinkle_Steps=50,T_TEXTCTRL_Fadein=1.0', [f.P[0], W], f.s, f.e, 40); add('Matrix', 'Meteors', 'E_SLIDER_Meteors_Count=8,E_SLIDER_Meteors_Length=25,E_CHOICE_Meteors_Effect=Down,E_SLIDER_Meteors_Speed=6,T_TEXTCTRL_Fadein=0.8', [W, AZ], f.s, f.e, 60); }
    gs.filter(g => g.p === 0).forEach(g => pulso('Snows', g.t, barLen, AZ, 70));
  } else if (modo === 'velas') { // calidez de velas: fuego bajo en la matriz, todo titilando, minitrees respirando por compas
    ponerFondo(f.s, f.e, f.P, br0, ['Matrix', 'Megatree', 'Minitrees', 'Snows'], f.primera ? 1.5 : 0, 0.4);
    add('Matrix', 'Fire', 'E_CHOICE_Fire_Location=Bottom,E_SLIDER_Fire_Height=30,E_SLIDER_Fire_HueShift=0,T_TEXTCTRL_Fadein=1.5', [O], f.s, f.e, 35);
    add('Megatree', 'Twinkle', 'E_SLIDER_Twinkle_Count=20,E_SLIDER_Twinkle_Steps=60,T_TEXTCTRL_Fadein=1.0', [C, O], f.s, f.e, 30);
    add('Snows', 'Twinkle', 'E_SLIDER_Twinkle_Count=15,E_SLIDER_Twinkle_Steps=60', [C, W], f.s, f.e, 30);
    gs.filter(g => g.p === 0).forEach((g, n) => rampa(n % 2 ? 'MinitreesEntrada' : 'MinitreesJardin', g.t, Math.min(f.e, g.t + barLen), warm, 70, 15));
  } else if (modo === 'nieve') { // nieve cayendo; las notas encienden estrellas en blanco, de derecha a izquierda
    ponerFondo(f.s, f.e, f.P, br0, ['Matrix', 'Megatree', 'Snows'], f.primera ? 1.5 : 0, 0.4);
    add('Matrix', 'Snowflakes', `E_SLIDER_Snowflakes_Count=35,E_SLIDER_Snowflakes_Speed=${Math.round(5 * P.vel)},E_SLIDER_Snowflakes_Type=2,T_TEXTCTRL_Fadein=1.0`, [W, AZ], f.s, f.e, 45);
    add('Megatree', 'Meteors', 'E_SLIDER_Meteors_Count=6,E_SLIDER_Meteors_Length=30,E_CHOICE_Meteors_Effect=Down,E_SLIDER_Meteors_Speed=4,T_TEXTCTRL_Fadein=1.0', [W, f.P[0]], f.s, f.e, 50);
    add('Snows', 'Twinkle', 'E_SLIDER_Twinkle_Count=40,E_SLIDER_Twinkle_Steps=30', [W], f.s, f.e, 55);
    let n = 0;
    A.onsets.filter(t => t >= f.s && t < f.e).filter((t, i, arr) => i === 0 || t - arr[i - 1] > 300)
      .forEach(t => pulso(ST[ST.length - 1 - ((n++) % ST.length)], t, 1100, W, 75));
    return;
  } else if (modo === 'galaxia') { // megatree girando despacio, guirnaldas en los arcos; la melodia salta entre los minitrees
    ponerFondo(f.s, f.e, f.P, br0, ['Megatree', 'Arcos', 'MinitreesJardin', 'MinitreesEntrada', 'Minitrees'], f.primera ? 1.5 : 0, 0.4);
    add('Megatree', 'Galaxy', `E_SLIDER_Galaxy_CenterX=50,E_SLIDER_Galaxy_CenterY=50,E_SLIDER_Galaxy_Start_Radius=1,E_SLIDER_Galaxy_End_Radius=100,E_SLIDER_Galaxy_Start_Width=10,E_SLIDER_Galaxy_End_Width=50,E_SLIDER_Galaxy_Revolutions=${Math.round(360 * P.vel)},E_SLIDER_Galaxy_Duration=100,E_CHECKBOX_Galaxy_Blend_Edges=1,T_TEXTCTRL_Fadein=1.0`, [f.P[0], f.P[1] || W], f.s, f.e, 40);
    guirnalda('Arcos', f.s, f.e, [f.P[0], W], 'Left', Math.round((f.e - f.s) / barLen / 2), 45);
    let n = 0;
    A.onsets.filter(t => t >= f.s && t < f.e).filter((t, i, arr) => i === 0 || t - arr[i - 1] > 300)
      .forEach(t => pulso((n++) % 2 ? 'MinitreesEntrada' : 'MinitreesJardin', t, 900, warm, 70));
  } else { // estrellas (v9): fondo calido, estrellas de izquierda a derecha con la melodia
    ponerFondo(f.s, f.e, f.P, br0, ['Megatree', 'Minitrees'], f.primera ? 1.5 : 0, 0.4);
    add('Megatree', 'Twinkle', 'E_SLIDER_Twinkle_Count=15,E_SLIDER_Twinkle_Steps=50,T_TEXTCTRL_Fadein=1.0', [C], f.s, f.e, 40);
  }
  if (modo === 'estrellas' || caida) {
    let n = 0;
    A.onsets.filter(t => t >= f.s && t < f.e).filter((t, i, arr) => i === 0 || t - arr[i - 1] > 250)
      .forEach(t => pulso(ST[(n++) % ST.length], t, 900, caida ? AZ : C, 85));
  }
  rampa('MegaStar', f.s, f.s + 2 * barLen, caida ? AZ : O, 25, 80); rampa('MegaStar', f.s + 2 * barLen, f.e, caida ? AZ : O, 80, 25);
}

frases.forEach((f, k) => {
  INT = f.nivel === 'media' ? 0.85 : 1;
  const [a, b] = f.P, gs = golpesDe(f.s, f.e);
  const nivel = f.nivel;
  if (nivel === 'final') return;
  nucleoBelen(f.s, f.e, nivel === 'baja' || nivel === 'caida' ? 65 : 45);

  if (nivel === 'baja' || nivel === 'caida') { tranquila(f, k, gs, nivel); f.escena = nivel === 'caida' ? 'caida-' + P.caida : P.tranquila; return; }

  const nombre = siguienteEscena(nivel, f, k > 0 ? frases[k - 1].escena : null);
  const protas = ESC[nombre](f, gs, a, b);
  // v10: las escenas de pulsos sueltos dejaban la casa casi a oscuras en lo mas fuerte (medido: rayos 13, fuegos 19,
  // espejo 22, ola 27 de brillo medio frente a 20 en la intro tranquila) y el brillo dejaba de seguir al volumen. Llevan
  // cama de fondo en la capa de abajo bajo sus elementos de pulsos (los golpes siguen destacando encima).
  const CAMA = { rayos: ['Matrix'], fuegos: ['Snows'], espejo: [], ola: ['Tejado'], galaxia: ['Megatree', 'Arcos'], escalera: ['Megatree'], candy: ['Tejado', 'Cornisa', 'EntreBolas', 'Arcos', 'Megatree'] };
  if (nombre !== 'fluida') ponerFondo(f.s, f.e, f.P, CAMA[nombre] ? (nivel === 'alta' ? 48 : 30) : (nivel === 'media' ? 32 : 58), CAMA[nombre] || protas, f.primera ? 0.8 : 0, 0, true);
  f.escena = nombre;
});

// ---- Transiciones entre secciones ----
secciones.forEach((sec, n) => {
  if (n === 0) return;
  if (sec.bloque) { const t0 = sec.s, c0 = sec.P[0]; chase('Arcos', t0 - barLen / 2, t0, [c0, W], (n % 2) ? 'Right-Left' : 'Left-Right', 2); chase('Tejado', t0 - barLen / 2, t0, [W, c0], (n % 2) ? 'Left-Right' : 'Right-Left', 2); pulso('MegaStar', t0, beatLen, c0); return; }
  const t = sec.s;
  // Subida: en el compas anterior a una parte fuerte, barridos cada medio golpe que se aceleran y brillo creciente
  if (sec.sube) {
    const s0 = t - barLen, c0 = sec.P[0];
    if (P.subida === 'estrobo') { // destellos que se aceleran: negras, corcheas, semicorcheas
      [[0, 1], [1, 0.5], [2, 0.5], [3, 0.25]].forEach(([q, paso]) => { for (let u = 0; u < 1 - 1e-6; u += paso) { const tt = s0 + (q + u) * beatLen; ['Snows', 'Cornisa', 'Matrix'].forEach(m => pulso(m, tt, beatLen * paso * 0.5, W, 60 + 13 * q)); } });
      rampa('Megatree', s0, t, c0, 0, 70);
    } else if (P.subida === 'ola') { // la casa se va llenando de izquierda a derecha, un elemento por corchea
      ORDEN_LR.forEach((m, j) => fijo(m, s0 + j * barLen / ORDEN_LR.length, t, j % 2 ? W : c0, 40 + 8 * j));
      chase('Tejado', s0, t, [W, c0], 'Left-Right', 4);
    } else if (P.subida === 'redoble') { // redoble en semicorcheas sobre MegaStar y matriz con brillo creciente
      for (let q = 0; q < 16; q++) ['MegaStar', 'Matrix'].forEach(m => pulso(m, s0 + q * beatLen / 4, beatLen / 8, q % 2 ? c0 : W, 30 + 4.5 * q));
      rampa('Arcos', s0, t, c0, 0, 80);
    } else { // barridos (v9)
      for (let q = 0; q < 8; q++) barrido('Matrix', s0 + q * beatLen / 2, s0 + (q + 1) * beatLen / 2, [W], q % 2 ? 'Left' : 'Right');
      rampa('Megatree', s0, t, W, 0, 70);
      chase('Arcos', s0, t, [W, c0], 'Left-Right', 4);
    }
    // Golpe de toda la casa justo en el primer tiempo de la seccion (blanco, color de la seccion u onda)
    if (P.entrada === 'onda') { onda('Megatree', t, t + beatLen * 2, W); add('Matrix', 'Ripple', 'E_CHOICE_Ripple_Movement=Explode,E_CHOICE_Ripple_Object_To_Draw=Circle,E_SLIDER_Ripple_Thickness=3,E_TEXTCTRL_Ripple_Cycles=1.0', [W], t, t + beatLen * 1.5); pulso('Todo', t, beatLen, c0, 100, 0); }
    else pulso('Todo', t, beatLen * 1.5, P.entrada === 'color' ? c0 : W, 100, 0);
  } else if (sec.nivel === 'caida') {
    // Al bajar: toda la casa se apaga con un fundido de un compas antes de entrar el azul
    rampa('Todo', t - beatLen, t + beatLen, W, 40, 0);
  }
});

// ---- v9: lo que no cae en la rejilla tambien suena ----
// En las secuencias a mano ~20-30 % de los efectos empiezan en notas de melodia/voz que no son golpe ni contratiempo,
// y en las partes fuertes ~20 % son destellos de semicorchea (< medio golpe). Aqui se anaden encima de la escena.
{
  const rej = [...beats, ...A.offbeats.map(o => o[0])].sort((x, y) => x - y);
  const dist = t => { let lo = 0, hi = rej.length - 1; while (hi - lo > 1) { const m = (lo + hi) >> 1; if (rej[m] < t) lo = m; else hi = m; } return Math.min(Math.abs(rej[lo] - t), Math.abs(rej[hi] - t)); };
  const fuerzaNota = t => { let best = 0; for (const n of (A.ritmo && A.ritmo.nota) || []) if (Math.abs(n[0] - t) <= 30 && n[1] > best) best = n[1]; return best; };
  // v10: quien sigue la melodia cambia segun la cancion
  const MEL = { estrellas: [...ST.filter((_, i) => i % 2 === 0), 'VentanaHab', 'VentanaTej'], minitrees: ['MinitreesJardin', 'MinitreesEntrada'],
    bolas: ['BolasJardin', 'BolasEntrada', 'EntreBolas'], ventanas: ['VentanaHab', 'VentanaTej', 'MegaStar'] }[P.melodia];
  let nm = 0, ns = 0, cm = 0;
  for (const f of frases) {
    if (!['media', 'alta'].includes(f.nivel)) continue;
    const [a, b] = f.P;
    // Melodia/voz fuera de la rejilla (>= 60 ms de golpe y contratiempo), con fuerza suficiente
    let ult = -1e9;
    for (const t of A.onsets) {
      if (t < f.s || t >= f.e || dist(t) < 60 || t - ult < beatLen * 0.45) continue;
      const fz = fuerzaNota(t); if (fz < 0.35) continue;
      pulso(MEL[(cm++) % MEL.length], t, beatLen * 0.6, cm % 2 ? a : W, Math.round(55 + 45 * fz));
      ult = t; nm++;
    }
    // Semicorcheas: platos fuertes a 1/4 o 3/4 de golpe en las partes altas -> destello muy corto
    if (f.nivel !== 'alta') continue;
    for (const h of (A.ritmo && A.ritmo.hat) || []) {
      const [t, fz] = h; if (t < f.s || t >= f.e || fz < 0.6) continue;
      const i = beats.findIndex((x, j) => t < (beats[j + 1] || 1e12)); if (i < 0) continue;
      const fr = ((t - beats[i]) / beatLen) % 0.5; if (Math.abs(fr - 0.25) > 0.08) continue;
      pulso(ns % 2 ? 'Cornisa' : 'Snows', t, beatLen * 0.25, W, Math.round(50 + 50 * fz)); ns++;
    }
  }
  console.log(`v9: ${nm} notas de melodia fuera de rejilla, ${ns} semicorcheas`);
}

// ---- Acentos fuertes: destello en la MegaStar (solo donde no hay escena fluida) ----
const tFin = finIdx > 0 ? frases[finIdx].s : END;
// v10: el elemento que marca los acentos cambia segun la cancion
A.accents.filter(t => t > 2000 && t < tFin).forEach(t => {
  if (P.acento === 'Megatree') onda('Megatree', t, t + 500, W);
  else if (P.acento === 'Matrix') add('Matrix', 'Ripple', 'E_CHOICE_Ripple_Movement=Explode,E_CHOICE_Ripple_Object_To_Draw=Circle,E_SLIDER_Ripple_Thickness=3,E_TEXTCTRL_Ripple_Cycles=1.0', [W], t, t + 500);
  else if (P.acento === 'Snows') { pulso('Snows', t, 300, W); pulso('Cornisa', t, 300, W); }
  else pulso('MegaStar', t, 450, W);
});

// ---- Final: el belen y la estrella se quedan y se apagan con la musica ----
if (finIdx > 0) {
  rampa('Nacimiento', tFin, END, C, 70, 0); rampa('Belen_Estrella', tFin, END, O, 100, 0);
  rampa('MegaStar', tFin, END, O, 90, 0); rampa('Megatree', tFin, tFin + 2 * barLen, C, 60, 0);
  fondo('Tejado', 'On', 'E_TEXTCTRL_Eff_On_Start=40,E_TEXTCTRL_Eff_On_End=0', [C], tFin, END - 2000, undefined, 0, 0);
  let n = 0;
  if (P.final === 'estrellas') { // las estrellas se quedan encendidas y se apagan una a una de izquierda a derecha
    ST.forEach((m, j) => rampa(m, tFin, tFin + (END - tFin) * (j + 1) / (ST.length + 1), C, 70, 0));
  } else if (P.final === 'galaxia') { // el megatree se recoge hacia dentro
    add('Megatree', 'Galaxy', 'E_SLIDER_Galaxy_CenterX=50,E_SLIDER_Galaxy_CenterY=50,E_SLIDER_Galaxy_Start_Radius=100,E_SLIDER_Galaxy_End_Radius=1,E_SLIDER_Galaxy_Start_Width=40,E_SLIDER_Galaxy_End_Width=5,E_SLIDER_Galaxy_Revolutions=360,E_SLIDER_Galaxy_Duration=100,E_CHECKBOX_Galaxy_Inward=1,T_TEXTCTRL_Fadeout=1.5', [O, C], tFin + 2 * barLen, END - 500, 60);
  } else A.onsets.filter(t => t >= tFin && t < END - 1000).filter((t, i, a) => i === 0 || t - a[i - 1] > 400)
    .forEach(t => pulso(ST[(n++) % ST.length], t, 1200, C, Math.max(20, 80 - 60 * (t - tFin) / (END - tFin))));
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
      // con ritmo, corte seco (como en las secuencias a mano); el fundido cruzado solo en partes tranquilas
      const fr = frases.find(q => +b.startTime >= q.s && +b.startTime < q.e);
      if (fr && ['media', 'alta'].includes(fr.nivel)) continue;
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
// .xsq minimo (sin xLights) con los efectos, para medirlo con cruzar.js antes de generar de verdad
function volcar(ruta) {
  const db = [], idx = new Map(), pals = [], pidx = new Map(), porEl = {};
  const id = (m, map, v) => { if (!map.has(v)) { map.set(v, m.length); m.push(v); } return map.get(v); };
  for (const x of efectos) (porEl[x.target] = porEl[x.target] || {})[x.layer] = [...((porEl[x.target] || {})[x.layer] || []), x];
  const esc = v => v.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');
  const els = Object.entries(porEl).map(([el, capas]) => `<Element type="model" name="${esc(el)}">` + Object.keys(capas).sort().map(L =>
    '<EffectLayer>' + capas[L].sort((p, q) => p.startTime - q.startTime).map(x => `<Effect ref="${id(db, idx, x.settings)}" name="${x.effect}" startTime="${x.startTime}" endTime="${x.endTime}" palette="${id(pals, pidx, x.palette)}"/>`).join('') + '</EffectLayer>').join('') + '</Element>');
  fs.writeFileSync(ruta, `<xsequence><head><sequenceDuration>${(END / 1000).toFixed(3)}</sequenceDuration></head><ColorPalettes>${pals.map(p => '<ColorPalette>' + esc(p) + '</ColorPalette>').join('')}</ColorPalettes><EffectDB>${db.map(d => '<Effect>' + esc(d) + '</Effect>').join('')}</EffectDB><ElementEffects>${els.join('')}</ElementEffects></xsequence>`);
  console.log('Volcado de prueba:', ruta);
}
(async () => {
  const cnt = {}; efectos.forEach(e => cnt[e.target] = (cnt[e.target] || 0) + 1);
  console.log(`Efectos: ${efectos.length}`);
  if (omitidos.size) console.log('Roles sin elemento en este layout (omitidos):', [...omitidos].join(', '));
  console.log('Escenas:', frases.map(f => f.escena || f.nivel).join(', '));
  console.log('Por elemento:', Object.entries(cnt).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k}:${v}`).join(' '));
  const iv = process.argv.indexOf('--volcar');
  if (iv > 0) volcar(process.argv[iv + 1]);
  if (process.argv.includes('--solo-stats') || iv > 0) return;

  // Cronometro por fases (lo que tarda xLights en cada cosa)
  const T = [], t00 = Date.now(); let tp = t00; const marca = n => { const t = Date.now(); T.push(`${n} ${((t - tp) / 1000).toFixed(1)} s`); tp = t; };
  const open = await xl({ cmd: 'getOpenSequence' }).catch(() => null);
  if (open && open.seq) await xl({ cmd: 'closeSequence', force: 'true', quiet: 'true' });
  marca('cerrar anterior');
  await xl({ cmd: 'newSequence', force: 'true', mediaFile: MP3, frameMS: FR, view: 'All Models' });
  marca('crear y cargar audio');
  let ok = 0;
  for (const ef of efectos) {
    let hecho = false;
    for (let intento = 0; intento < 3 && !hecho; intento++) {
      try { await xl({ cmd: 'addEffect', ...ef }); hecho = true; ok++; }
      catch (e) { if (intento === 2) console.log('FALLO', ef.target, ef.effect, e.message.slice(0, 150)); else await new Promise(r => setTimeout(r, 500)); }
    }
  }
  console.log(`Anadidos ${ok}/${efectos.length}`);
  marca(`anadir ${ok} efectos`);
  try { const m = fs.existsSync(MEMO) ? JSON.parse(fs.readFileSync(MEMO, 'utf8')) : {}; m[CLAVE] = { ...P, semilla: SEMILLA, fecha: new Date().toISOString().slice(0, 10) }; fs.writeFileSync(MEMO, JSON.stringify(m, null, 1)); } catch (e) { console.log('No se pudo guardar la personalidad:', e.message); }
  await xl({ cmd: 'saveSequence', seq: XSQ });
  await xl({ cmd: 'closeSequence', force: 'true', quiet: 'true' });
  meterPistas();
  await xl({ cmd: 'openSequence', seq: XSQ, force: 'true' });
  marca('guardar, pistas de tiempo y reabrir');
  // Render: antes se esperaban 30 s fijos + guardados cada 10 s (unos 55 s parados; xLights renderiza en ~5 s).
  // Ahora: guardar cada 3 s hasta que el .fseq no cambie de tamano Y tenga luz en casi toda la cancion
  // (detecta renders a medias, que tambien pueden quedarse "estables" con 1 MB).
  const FSEQ = XSQ.replace(/.xsq$/i, '.fseq'), espera = ms => new Promise(r => setTimeout(r, ms));
  const conLuz = () => { try { const F = require('./leer_fseq.js')(FSEQ), hasta = Math.min(F.frames, Math.floor((finIdx > 0 ? frases[finIdx].s : END) / F.step)); let n = 0, si = 0;
    for (let k = 1; k <= 40; k++) { const fr = F.frame(Math.floor(hasta * (0.03 + 0.94 * k / 41))); n++; for (let i = 0; i < fr.length; i += 7) if (fr[i]) { si++; break; } } return si / n; } catch { return 0; } };
  await xl({ cmd: 'renderAll', highdef: 'false' });
  marca('renderAll');
  let prev = -1, ok2 = false;
  for (let r = 0; r < 40 && !ok2; r++) {
    await espera(3000);
    await xl({ cmd: 'saveSequence', seq: XSQ });
    const tam = fs.existsSync(FSEQ) ? fs.statSync(FSEQ).size : 0, luz = tam > 1e5 ? conLuz() : 0;
    // un render completo comprimido ocupa ~4 % de frames x canales; uno a medias ~0.2 % (medido)
    let crudo = 0; try { const F = require('./leer_fseq.js')(FSEQ); crudo = F.frames * F.chans; } catch { }
    const pct = crudo ? 100 * tam / crudo : 0;
    console.log(`fseq tras guardar: ${(tam / 1e6).toFixed(1)} MB (${pct.toFixed(1)} % del crudo), luz en ${Math.round(luz * 100)} % de la cancion`);
    ok2 = tam > 1e6 && tam === prev && luz >= 0.9 && pct >= 1;
    if (r === 10 && !ok2) { console.log('Render incompleto: renderAll otra vez'); await xl({ cmd: 'renderAll', highdef: 'false' }); }
    prev = tam;
  }
  marca('guardar y comprobar render');
  if (!ok2) console.log('AVISO: el render no se ha podido confirmar completo; abre la secuencia en xLights y renderiza a mano.');
  console.log(`Tiempos xLights: ${T.join(' | ')} | TOTAL ${((Date.now() - t00) / 1000).toFixed(1)} s`);
})().catch(e => { console.error('ERROR:', e.message); process.exit(1); });
