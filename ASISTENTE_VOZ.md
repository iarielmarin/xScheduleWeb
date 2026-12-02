# Asistente de voz de la casa (tablet)

Una tablet en la que los visitantes hablan con la casa: piden canciones (con dedicatoria si quieren), preguntan qué suena y qué se puede hacer, y la casa contesta en voz alta.

- Página de la tablet: `asistente.html`, servida por el servidor Node en `http://IP-DEL-PC:3000/asistente`
- Cerebro: `webserver/asistente.js` (Claude Haiku 5.5 por la API de Anthropic), montado desde `webserver/main.js`
- Encola por el mismo camino que la web (`POST /canciones`): moderación de dedicatorias, cola con Simón dice/Kahoot, etc.
- Cumpleaños: pone "Cumpleaños Feliz" con el nombre de quien cumple escrito en las luces.
- Desde la tablet no se juega: si preguntan por juegos, la casa explica que Simón dice y Kahoot están en la web con el móvil.
- Sabe el horario y la hora actual. El horario se cambia al principio de `webserver/asistente.js` (`HORARIO`); con
  `soloEnHorario: true` no deja pedir canciones fuera de horario.
- No puede parar el show, cambiar el volumen ni nada de administración.

## 1. Poner la clave (lo único que falta)

1. Crea una clave en console.anthropic.com → API Keys → Create Key (la cuenta necesita saldo en Billing).
2. Guárdala sola, en una línea, en `webserver/ANTHROPIC_key`, por ejemplo así (cambiando el texto):

   ```powershell
   Set-Content -Path "C:\Program Files\xLights\xScheduleWeb\webserver\ANTHROPIC_key" -Value "PEGA-AQUI-TU-CLAVE" -NoNewline -Encoding ascii
   ```

No hace falta reiniciar el servidor: se lee en la siguiente pregunta. El archivo está en `.gitignore`, no se sube a git.
(También vale la variable de entorno `ANTHROPIC_API_KEY`. Para usar otro modelo: variable `ASISTENTE_MODELO`.)

## 2. Preparar la tablet (Android + Chrome, misma WiFi)

1. IP del PC: en el PC ejecuta `ipconfig` y apunta la "Dirección IPv4" (por ejemplo `192.168.1.50`).
2. Chrome solo deja usar el micrófono en páginas seguras (HTTPS). Para la WiFi de casa, en la tablet:
   - Abre `chrome://flags/#unsafely-treat-insecure-origin-as-secure`
   - Escribe `http://192.168.1.50:3000` (con tu IP), pon la opción en **Enabled** y pulsa **Relaunch**.
3. Abre `http://192.168.1.50:3000/asistente`, pulsa el botón rojo y acepta el permiso de micrófono.
4. Recomendado: menú de Chrome → "Añadir a pantalla de inicio" y fijar la app (Android: Ajustes → Seguridad → Fijar aplicación) para que nadie salga de ella.

Si la tablet no carga la página, permite el puerto 3000 en el Firewall de Windows del PC (red privada).

## Cómo funciona

- La pantalla es una casa con cara animada: parpadea en reposo, levanta las cejas y se balancea al escuchar,
  mira hacia arriba con una nube de "…" mientras piensa y mueve la boca al hablar.
- Se toca la casa o el botón rojo para hablar; lo que se ha oído y la respuesta corta salen debajo de la casa.
- Si hay mucha información (lista de canciones, cola, cómo se juega…), la casa la pone en un bocadillo de cómic
  (herramienta `mostrar_bocadillo`) y en voz alta solo dice un resumen. El bocadillo dura 1 minuto o hasta cerrarlo con la ✕.
- Si la casa termina con una pregunta, vuelve a escuchar sola para seguir la conversación.
- Tras 2 minutos sin hablar, empieza conversación nueva (siguiente visitante).
- Arriba: lo que suena y cuántas canciones hay en cola (se actualiza cada 5 s).
- Sin micrófono (navegador no compatible o sin la opción de Chrome) aparece un cuadro para escribir.
- En la consola del servidor se registra cada pregunta, cada acción y cada respuesta (`ASISTENTE ...`).
