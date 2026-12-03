---
name: secuencia-xlights
description: Crea secuencias de luces de xLights (.xsq + .fseq renderizado) para cualquier canción, con los efectos sincronizados con precisión al audio. Analiza el mp3 (tempo, golpes, fuerza de cada golpe, contratiempos, notas, envolvente de volumen), afina cada tiempo al inicio real del ataque, genera los efectos por la API de automatización de xLights sobre los grupos del layout, renderiza y MIDE la sincronía sobre el .fseq. Usa esta skill siempre que el usuario pida crear, hacer, generar, rehacer o mejorar una secuencia de luces, un show de luces navideño, xLights, xSchedule, efectos al ritmo de una canción, o sincronizar luces con música, aunque no diga "skill" ni "xLights".
---

# Secuencias xLights sincronizadas con el audio

El objetivo número uno es que **la luz vaya con el sonido**: cada destello cae en el ataque real del golpe, la luz dura lo que suena la nota y el brillo general sube y baja con el volumen. Un efecto bonito que llega 50 ms tarde se ve peor que uno sencillo que clava el golpe, así que no te saltes los pasos de afinado ni la medición final.

Todos los scripts están en `scripts/` (dentro de la carpeta de esta skill) y se ejecutan con Node (≥ 22, porque usa `zlib.zstdDecompressSync` para leer el .fseq). También necesitan `ffmpeg` en el PATH.

## Reglas que no se negocian

- **No reproducir.** Al terminar no dejes nada sonando en xSchedule. Si hace falta añadir la secuencia a una playlist, añádela pero no la lances; si algo se pone a sonar, páralo (`Stop all now` en la API de xSchedule, puerto 31500).
- **Copia de seguridad** antes de sobrescribir un `.xsq`/`.fseq` existente (por ejemplo `nombre.xsq.bak-AAAAMMDD-HHMM`). **Cópialo, no lo muevas**: si xLights tiene esa secuencia abierta y el archivo desaparece, su protección ShowFileGuard bloquea el guardado por automatización ("Sequence not saved, see the log").
- Las secuencias se guardan **dentro de la carpeta del show** (xLights rechaza guardar fuera).
- No uses el comando `help` de la API: se queda colgado.

## Flujo

### 0. Comprobaciones previas
- xLights abierto con la carpeta del show correcta y la API activa: `POST http://127.0.0.1:49913/xlDoAutomation` con `{"cmd":"getOpenSequence"}` debe responder (si no responde, el usuario tiene que activar la automatización / xFadePort en las preferencias de xLights).
- `ffmpeg -version` y `node -v`.
- Localiza el mp3 (normalmente en `<show>/secuencias/`) y decide el nombre del `.xsq` (al lado del mp3, mismo nombre de la canción).

### 1. Configuración del layout (una vez por show)
El generador piensa en **roles** (Matrix, Megatree, MegaStar, Arcos, Minitrees + MinitreesJardin/MinitreesEntrada, Bolas + BolasJardin/BolasEntrada, EntreBolas, Tejado, Cornisa, Snows, VentanaHab, VentanaTej, Todo, Nacimiento, Belen_Estrella) y un archivo `<show>/secuencia_layout.json` los traduce a los grupos reales. Si ya existe, úsalo. Si no:
1. `node scripts/listar_layout.js <carpeta_show>`: lista grupos y modelos (de izquierda a derecha).
2. Escribe `secuencia_layout.json` siguiendo `references/layout_ejemplo.json`. Asigna a cada rol el grupo que mejor encaje (un rol sin equivalente → `null`; sus efectos se omiten). Los pares Jardin/Entrada son **los dos lados de la casa** (izquierda/derecha): son esenciales para equilibrar, así que si el layout no tiene esos grupos, búscale dos mitades razonables (o pídele al usuario que cree los grupos). `melodia` = elementos sueltos de izquierda a derecha (estrellas, minitrees…) que siguen la melodía en las partes tranquilas.
3. Opcional: `paletas` para cambiar los colores por nivel de sección (`baja`, `caida`, `final`, `media`, `alta`; cada uno una lista de paletas `["#RRGGBB", ...]`). Por defecto son navideños (rojo/verde/blanco, cálidos en lo tranquilo, azul en las caídas).

### 2. Análisis del audio
Trabaja en una carpeta temporal (el scratchpad) para los JSON:
```
node scripts/analizar.js "<cancion.mp3>" analisis.json
node scripts/afinar_tiempos.js "<cancion.mp3>" analisis.json
```
- `analizar.js` saca tempo, golpes (beat tracking), compases, energía por compás, fuerza de cada golpe y contratiempo, bombo/caja/hi-hat, notas y acentos. Revisa lo que imprime: si el BPM parece el doble o la mitad del real, o la cancion no tiene pulso claro, díselo al usuario.
- `afinar_tiempos.js` **siempre** después: mueve cada golpe/contratiempo/nota al inicio real del ataque (resolución 5,8 ms), añade la envolvente de volumen y la caída (cuánto suena) de cada golpe. Ejecútalo sobre un análisis recién creado, nunca dos veces sobre el mismo archivo. Imprime el desfase por tramos de 15 s: si un tramo sale con desfases grandes, el beat tracking ahí es dudoso.

### 3. Generación
```
node scripts/generar.js "<cancion.mp3>" "<show>/secuencias/<Nombre>.xsq" analisis.json "<show>/secuencia_layout.json" --solo-stats
```
Primero con `--solo-stats` (no toca xLights): revisa secciones, escenas por frase, recuento por elemento y roles omitidos. Comprueba que los dos lados (Jardin/Entrada) tienen cantidades parecidas. Luego sin `--solo-stats` para crearla de verdad (abre/crea la secuencia en xLights, añade los efectos, mete pistas de tiempo y renderiza). Tarda unos 30 s en una canción de 2 minutos con ~1.800 efectos (Jingle Bells: cerrar 1 s, crear y cargar audio 2,5 s, añadir efectos 3 s, guardar + pistas + reabrir 5 s, render 4,5 s, comprobar render 12 s) y algo más en canciones largas. Al final imprime `Tiempos xLights: ...` con cada fase: dáselos al usuario si pregunta. El render se da por bueno cuando el `.fseq` no cambia de tamaño entre dos guardados (cada 3 s), hay luz en al menos el 90 % de la canción y ocupa al menos el 1 % de frames × canales (uno completo ronda el 4 %; uno a medias, el 0,2 %). Si no, repite el `renderAll`. Lánzalo en segundo plano. Si `medir_sincro.js` falla justo después, repítelo: xLights puede estar terminando de escribir el `.fseq`.

**Cada canción sale distinta (v10)**: el generador sortea una *personalidad* por canción (paleta, repertorio y escena firma, forma del golpe, parte tranquila, subidas, caídas, acentos, fondos, final) y la imprime. Cuéntasela al usuario. Si quiere otra versión de la misma canción, usa `--semilla <algo>`. Las personalidades del show se guardan en `<show>/secuencia_personalidades.json` para no repetir lo que ya usan otras canciones. Nunca vuelvas a un patrón fijo igual para todas: al usuario no le gusta.

Cómo decide los efectos (para explicarlo o para ajustar el script): ver `references/estilo.md`. Lo aprendido de las secuencias hechas a mano del usuario (y en qué se diferencia la skill, con números) está en `references/aprendido_secuencias.md`: léelo antes de cambiar el estilo.

Para comprobar el estilo sin xLights: añade `--volcar prueba.xsq` (escribe un .xsq mínimo con los efectos y no toca xLights) y mídelo con `cruzar_con_audio.js` (ver Herramientas extra).

### 4. Verificar la sincronía (obligatorio)
```
node scripts/medir_sincro.js "<show>/secuencias/<Nombre>.fseq" analisis.json
```
- Mira el **% de destellos que llegan > 10 ms tarde** respecto al golpe fuerte del audio: objetivo ≤ 10 % (una buena secuencia da ~5 %). La mediana negativa pequeña (−10 a −20 ms) es correcta: la luz se adelanta un fotograma a propósito para compensar la latencia de controladores y píxeles.
- La correlación brillo/volumen debería estar por encima de ~0,3.
- Si el .fseq pesa muy poco (< 1 MB) el render no terminó: vuelve a abrir la secuencia, `renderAll`, espera ~30 s y guarda en bucle hasta que el tamaño del .fseq deje de cambiar.
- Si la sincronía no pasa: revisa que el análisis está afinado (`afinado: true`), que el mp3 de la secuencia es el mismo que el de xSchedule y que la playlist no tiene retardo (`Delay`).

### 5. Entregar
- Opcional (si el usuario lo pide): añadir a la playlist de xSchedule (`<show>/xlights.xschedule`), con el mismo mp3. **No la reproduzcas.**
- Resume: duración, BPM, escenas, número de efectos, resultado de la sincronía y dónde está el archivo. Sugiere abrirla en xLights para verla.

## Ajustes cuando el usuario pide cambios
Edita `generar.js` (o una copia junto al análisis), no metas efectos a mano por la API uno a uno. Retroalimentación que ya se ha recibido y que hay que respetar:
- Malo: efectos largos que duran toda la frase (soso), toda la casa siempre encendida, casa casi apagada con solo pulsos, elecciones que parecen aleatorias, barridos "manuales" modelo a modelo, abusar de un lado de la casa.
- Bueno: mezcla de efectos de toda la casa y de pocos elementos (también dentro de una misma frase), grupos y efectos propios de barrido de la matriz (Bars/Curtain/Wave sobre el grupo), velocidades atadas al tempo, colores por sección, transiciones (fundidos, compás de subida, golpe de toda la casa justo en el primer tiempo), los golpes fuertes grandes y los flojos en silencio, ambos lados en los fuertes y alternando en los medios.

## Herramientas extra
- `scripts/estudiar_xsq.js <archivo.xsq>`: estadísticas de cómo está hecha una secuencia ajena (tipos de efecto, duraciones, simultaneidad, pistas de tiempo).
- `scripts/cruzar_con_audio.js <archivo.xsq> <analisis.json> [--json salida.json]`: cruza cada efecto de una secuencia con el análisis afinado de **su mismo audio**: dónde empiezan (golpe, contratiempo, semicorchea, melodía, libre), cuánto duran en golpes, qué golpes reciben efecto según su fuerza, qué se enciende según el volumen, cambios de escena, tipos y colores. Corrige solo el adelanto constante de la luz. Úsalo para aprender de las secuencias de referencia del usuario y para comparar una versión nueva de la skill (con `--volcar`) contra ellas. Antes analiza el mp3 de la secuencia (el de su `<mediaFile>`) con `analizar.js` + `afinar_tiempos.js`.
- `scripts/buscar_desfase.js <archivo.xsq> <analisis.json>`: histograma del desfase entre los inicios de efecto y los golpes (para ver si una secuencia está hecha adelantada o con otra versión del audio).
- Si el usuario trae secuencias en un zip o USB, comprueba que se extraen enteras (un .xsq vacío o sin `</xsequence>` al final está dañado) antes de sacar conclusiones.
- `scripts/leer_fseq.js <fseq> <canalInicio> <n> <t0> <t1> <cada>`: vuelca valores de canales del render para comprobar algo concreto.
- Detalles de la API y de los parámetros de efectos: `references/api_xlights.md`.
