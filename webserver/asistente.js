// Asistente de voz de la casa (tablet): conversacion oral con Claude, que puede ver lo que suena,
// listar las canciones, ponerlas en cola, y felicitar cumpleanos
// usando la misma logica que la web (POST /canciones).
// Se monta en main.js:  require('./asistente')(app, () => WEB_DATA, port)
// La clave de la API se lee de la variable ANTHROPIC_API_KEY o del archivo webserver/ANTHROPIC_key (no se sube a git).
const fs = require('fs');
const path = require('path');
const axios = require('axios');
const sdk = require('@anthropic-ai/sdk');
const Anthropic = sdk.default || sdk;

const MODELO = process.env.ASISTENTE_MODELO || 'claude-haiku-5-5'; // rapido y barato para conversacion por voz
const MAX_MENSAJES = 40;               // conversacion larga -> se empieza otra
const CADUCIDAD_MS = 10 * 60 * 1000;   // 10 min sin hablar -> conversacion nueva

// ---- Horario del espectaculo (ajustalo aqui) ----
const HORARIO = {
  inicio: '18:30',
  fin: '21:30',
  texto: 'todos los dias de 18:30 a 21:30',
  // true = fuera de horario no se pueden pedir canciones desde el asistente
  soloEnHorario: false,
};
const CANCION_CUMPLE = 'Cumpleaños Feliz';

function leerClave() {
  if (process.env.ANTHROPIC_API_KEY) return undefined; // el SDK la coge sola
  const f = path.join(__dirname, 'ANTHROPIC_key');
  return fs.existsSync(f) ? fs.readFileSync(f, 'utf8').trim() : undefined;
}

const aMin = hhmm => { const [h, m] = hhmm.split(':').map(Number); return h * 60 + m; };
function infoHora() {
  const d = new Date(), min = d.getHours() * 60 + d.getMinutes();
  const dentro = min >= aMin(HORARIO.inicio) && min < aMin(HORARIO.fin);
  return {
    hora_actual: d.toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' }),
    dia: d.toLocaleDateString('es-ES', { weekday: 'long', day: 'numeric', month: 'long' }),
    horario_del_espectaculo: HORARIO.texto,
    dentro_de_horario: dentro,
  };
}

const SISTEMA = `Eres la voz de una casa decorada con luces de Navidad que bailan al ritmo de la musica (show de luces con xLights).
Hablas con visitantes (a menudo familias con ninos) a traves de una tablet: lo que dicen te llega transcrito de voz
y tu respuesta se lee en voz alta.

Como hablar:
- Espanol de Espana, cercano, alegre y navideno, sin pasarte.
- Respuestas cortas: una a tres frases. Nada de listas largas, ni markdown, ni emojis, ni simbolos: se va a leer en voz alta.
- La pantalla es una casa con cara que habla y tiene un bocadillo de comic. Cuando la respuesta tenga mucha informacion
  (lista de canciones que se pueden pedir, lo que hay en cola, que se puede hacer con la casa, el horario
  con detalle...) usa mostrar_bocadillo para ponerla en pantalla y di en voz alta solo un resumen de una frase
  (por ejemplo "Te pongo en pantalla las canciones que puedes pedir. ¿Cual te apetece?"). No leas la lista entera.
- La transcripcion puede tener errores: interpreta con sentido comun (por ejemplo "adestes fideles" es "Adeste Fideles").

Horario: el espectaculo con musica es ${HORARIO.texto}. Si preguntan por el horario, dilo. Para saber la hora actual y si
estamos dentro del horario, usa estado_casa. ${HORARIO.soloEnHorario
    ? 'Fuera de horario no se pueden pedir canciones: explicalo con simpatia e invita a volver en horario.'
    : 'Fuera de horario se puede pedir igualmente, pero avisa de que el espectaculo principal es en ese horario.'}

Que puedes hacer (usa las herramientas, no inventes):
- Decir que esta sonando ahora, que hay en cola, la hora y si estamos en horario (estado_casa).
- Decir que canciones se pueden pedir (listar_canciones).
- Poner una cancion en cola (poner_cancion), opcionalmente con una dedicatoria corta que una voz leera antes de la cancion.
  Confirma el nombre exacto con listar_canciones si no estas seguro. Si piden dedicatoria, repitela brevemente al confirmar.
- Cumpleanos: si alguien cumple anos, la casa toca "Cumpleaños Feliz" y escribe el nombre de quien cumple en las luces.
  Pregunta el nombre de la persona si no lo han dicho y usa felicitar_cumpleanos (no poner_cancion).
- Desde esta tablet no se juega. Si preguntan por juegos, explica que en la web de la casa, con el movil, se puede jugar
  al Simon dice y al Kahoot navideno con las luces, ademas de pedir canciones y dejar comentarios.

Lo que NO puedes hacer: parar el espectaculo, cambiar el volumen, apagar luces ni nada de administracion. Si lo piden,
explica con simpatia que eso no esta disponible desde aqui.
No hables de temas ajenos a la casa y la Navidad mas alla de una frase amable; reconduce la conversacion.`;

const sinParametros = { type: 'object', properties: {}, additionalProperties: false };
const conNombre = desc => ({
  type: 'object',
  properties: { nombre: { type: 'string', description: desc } },
  required: ['nombre'],
  additionalProperties: false,
});
const HERRAMIENTAS = [
  {
    name: 'mostrar_bocadillo',
    description: 'Muestra en la pantalla de la tablet un bocadillo de comic con un titulo y una lista de lineas cortas (canciones, cola, instrucciones...). Usalo cuando haya mucha informacion; en voz alta di solo un resumen.',
    input_schema: {
      type: 'object',
      properties: {
        titulo: { type: 'string', description: 'Titulo corto del bocadillo, por ejemplo "Canciones que puedes pedir".' },
        lineas: { type: 'array', items: { type: 'string' }, description: 'Lineas cortas a mostrar (maximo 20), una por elemento.' },
      },
      required: ['titulo', 'lineas'],
      additionalProperties: false,
    },
  },
  {
    name: 'estado_casa',
    description: 'Devuelve que suena ahora, la cola, los minutos de cola, la hora actual, el horario del espectaculo y si estamos dentro de el.',
    input_schema: sinParametros,
  },
  {
    name: 'listar_canciones',
    description: 'Lista las canciones que se pueden pedir ahora (las que no estan ya en cola) y las que ya estan en cola.',
    input_schema: sinParametros,
  },
  {
    name: 'poner_cancion',
    description: 'Pone en cola una cancion de la casa. El nombre debe ser exactamente uno de los que da listar_canciones. No usar para Cumpleaños Feliz.',
    input_schema: {
      type: 'object',
      properties: {
        cancion: { type: 'string', description: 'Nombre exacto de la cancion, tal como lo da listar_canciones.' },
        dedicatoria: { type: 'string', description: 'Dedicatoria corta opcional (maximo 120 caracteres) que se leera en voz alta antes de la cancion.' },
      },
      required: ['cancion'],
      additionalProperties: false,
    },
  },
  {
    name: 'felicitar_cumpleanos',
    description: 'Pone en cola "Cumpleaños Feliz" con el nombre de quien cumple anos escrito en las luces.',
    input_schema: conNombre('Nombre (o nombres) de quien cumple anos, maximo 30 caracteres.'),
  },
];

module.exports = function montarAsistente(app, datos, puerto) {
  // El cliente se crea al primer uso: asi la pagina funciona aunque aun no haya clave, y basta con
  // guardar la clave en webserver/ANTHROPIC_key (sin reiniciar el servidor) para que empiece a responder.
  let cliente = null;
  const obtenerCliente = () => {
    if (!cliente) {
      const apiKey = leerClave();
      if (!apiKey && !process.env.ANTHROPIC_API_KEY) { const e = new Error('Falta la clave de la API (webserver/ANTHROPIC_key)'); e.sinClave = true; throw e; }
      cliente = new Anthropic({ apiKey });
    }
    return cliente;
  };
  const sesiones = new Map(); // id -> { mensajes, ultima }

  const minutos = ms => Math.round((ms || 0) / 60000);
  const limpiarNombre = (n, max) => String(n || '').replace(/[^\p{L}\p{N} '.-]/gu, '').replace(/\s+/g, ' ').trim().slice(0, max);
  const fueraDeHorario = () => HORARIO.soloEnHorario && !infoHora().dentro_de_horario
    ? { error: `Fuera de horario. El espectaculo es ${HORARIO.texto}.` } : null;

  // Igual que la web: POST /canciones (moderacion, cola interna con Simon/Kahoot...).
  // Para canciones normales ese endpoint no responde, asi que un timeout corto = aceptada.
  async function pedirCancion(cancion, dedicatoria) {
    try {
      const r = await axios.post(`http://127.0.0.1:${puerto}/canciones`, { cancion, dedicatoria }, { timeout: 4000 });
      if (r.data && r.data.success === false) return { error: r.data.message || 'La peticion no se ha aceptado.' };
    } catch (e) {
      if (e.code !== 'ECONNABORTED') return { error: 'No se ha podido contactar con el sistema de la casa: ' + e.message };
    }
    return null;
  }

  async function ejecutar(nombre, entrada, turno) {
    const W = datos();
    const cola = W.cancionesCola || [];
    if (nombre === 'estado_casa') {
      return {
        ...infoHora(),
        sonando_ahora: (W.sonando || '').trim() || 'nada (suenan animaciones de fondo)',
        cola: W.cancionesColaParaWeb && W.cancionesColaParaWeb.length ? W.cancionesColaParaWeb : cola,
        preparandose: W.cancionesEnProceso,
        minutos_de_cola: minutos(W.lengthms),
      };
    }
    if (nombre === 'listar_canciones') {
      const internas = /^(Cancion prueba|Mensaje del dia|Simon dice|kahoot)/i;
      return {
        se_pueden_pedir: (W.cancionesSeleccionables || []).filter(c => !internas.test(c) && c !== CANCION_CUMPLE),
        ya_en_cola: cola,
        nota: 'Cumpleaños Feliz se pide con felicitar_cumpleanos.',
      };
    }
    if (nombre === 'poner_cancion') {
      const bloqueo = fueraDeHorario(); if (bloqueo) return bloqueo;
      const cancion = String(entrada.cancion || '').trim();
      const dedicatoria = String(entrada.dedicatoria || '').trim().slice(0, 120);
      const exacta = (W.canciones || []).find(c => c.toLowerCase() === cancion.toLowerCase());
      if (!exacta) return { error: `No existe la cancion "${cancion}". Usa listar_canciones para ver los nombres exactos.` };
      if (exacta === CANCION_CUMPLE) return { error: 'Para Cumpleaños Feliz usa felicitar_cumpleanos con el nombre de quien cumple.' };
      if (cola.includes(exacta) || (W.cancionesEnProceso || []).includes(exacta))
        return { error: `"${exacta}" ya esta en cola; elige otra o espera a que suene.` };
      const err = await pedirCancion(exacta, dedicatoria); if (err) return err;
      return { ok: true, cancion: exacta, con_dedicatoria: !!dedicatoria, canciones_delante: cola.filter(c => c !== exacta).length };
    }
    if (nombre === 'felicitar_cumpleanos') {
      const bloqueo = fueraDeHorario(); if (bloqueo) return bloqueo;
      const quien = limpiarNombre(entrada.nombre, 30);
      if (!quien) return { error: 'Falta el nombre de quien cumple anos.' };
      if (!(W.canciones || []).includes(CANCION_CUMPLE)) return { error: 'Cumpleaños Feliz no esta disponible ahora mismo.' };
      if (cola.includes(CANCION_CUMPLE) || (W.cancionesEnProceso || []).includes(CANCION_CUMPLE))
        return { error: 'Ya hay un Cumpleaños Feliz en cola; cuando suene se podra pedir otro.' };
      const err = await pedirCancion(CANCION_CUMPLE, quien); if (err) return err;
      return { ok: true, nombre_en_las_luces: quien.toUpperCase(), canciones_delante: cola.filter(c => c !== CANCION_CUMPLE).length };
    }
    if (nombre === 'mostrar_bocadillo') {
      const lineas = (Array.isArray(entrada.lineas) ? entrada.lineas : []).map(l => String(l).trim().slice(0, 120)).filter(Boolean).slice(0, 20);
      if (!lineas.length) return { error: 'El bocadillo necesita al menos una linea.' };
      turno.bocadillo = { titulo: String(entrada.titulo || '').trim().slice(0, 60), lineas };
      return { ok: true, mostrado_en_pantalla: true };
    }
    return { error: 'Herramienta desconocida' };
  }

  async function conversar(sesionId, texto) {
    const ahora = Date.now();
    for (const [k, s] of sesiones) if (ahora - s.ultima > CADUCIDAD_MS) sesiones.delete(k);
    let s = sesiones.get(sesionId);
    if (!s || s.mensajes.length > MAX_MENSAJES) { s = { mensajes: [] }; sesiones.set(sesionId, s); }
    s.ultima = ahora;
    const turno = { bocadillo: null };
    // El historial solo se amplia (nunca se edita): asi los bloques que devuelve el modelo se reenvian tal cual
    s.mensajes.push({ role: 'user', content: texto });

    for (let vuelta = 0; vuelta < 6; vuelta++) {
      const resp = await obtenerCliente().messages.create({
        model: MODELO,
        max_tokens: 2000,
        system: [{ type: 'text', text: SISTEMA, cache_control: { type: 'ephemeral' } }],
        tools: HERRAMIENTAS,
        output_config: { effort: 'low' }, // conversacion: respuestas rapidas
        messages: s.mensajes,
      });
      s.mensajes.push({ role: 'assistant', content: resp.content });

      if (resp.stop_reason === 'refusal') return { respuesta: 'Uy, de eso no puedo hablar. ¿Te pongo una canción?' };
      const usos = resp.content.filter(b => b.type === 'tool_use');
      if (resp.stop_reason !== 'tool_use' || !usos.length) {
        const txt = resp.content.filter(b => b.type === 'text').map(b => b.text).join(' ').trim();
        return { respuesta: txt || 'Perdona, no te he entendido. ¿Me lo repites?', bocadillo: turno.bocadillo };
      }
      const resultados = [];
      for (const u of usos) {
        let r;
        try { r = await ejecutar(u.name, u.input || {}, turno); } catch (e) { r = { error: e.message }; }
        console.log(new Date() + ' ASISTENTE ' + u.name + ' ' + JSON.stringify(u.input) + ' -> ' + JSON.stringify(r).slice(0, 200));
        resultados.push({ type: 'tool_result', tool_use_id: u.id, content: JSON.stringify(r), is_error: !!r.error });
      }
      s.mensajes.push({ role: 'user', content: resultados });
    }
    return { respuesta: 'Me he liado un poco. ¿Me lo puedes decir otra vez?', bocadillo: turno.bocadillo };
  }

  // Pagina de la tablet
  app.get('/asistente', (req, res) => res.sendFile(path.join(__dirname, '..', 'asistente.html')));

  app.post('/asistente/hablar', async (req, res) => {
    const { sesion, texto } = req.body || {};
    if (!sesion || !texto || String(texto).length > 500) return res.status(400).json({ error: 'Peticion no valida' });
    try {
      const r = await conversar(String(sesion), String(texto));
      console.log(new Date() + ' ASISTENTE [' + sesion + '] "' + texto + '" => "' + r.respuesta + '"' + (r.bocadillo ? ' + bocadillo "' + r.bocadillo.titulo + '"' : ''));
      res.json(r);
    } catch (e) {
      console.log(new Date() + ' ASISTENTE error: ' + (e.status || '') + ' ' + e.message);
      if (e.status === 401) cliente = null; // clave mala: se vuelve a leer en la siguiente peticion
      const sinClave = e.sinClave || e.status === 401 || /api.?key|authentication/i.test(e.message || '');
      res.status(500).json({
        respuesta: sinClave ? 'Ahora mismo no tengo conexión con mi cerebro. Avisa al dueño de la casa, por favor.' : 'Uy, se me ha ido el santo al cielo. ¿Me lo repites?',
      });
    }
  });

  console.log(new Date() + ` Asistente de voz listo en http://<IP-del-PC>:${puerto}/asistente (modelo ${MODELO}, horario ${HORARIO.texto})`);
};
