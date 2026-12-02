# API de automatización de xLights y xSchedule

## xLights
`POST http://127.0.0.1:49913/xlDoAutomation`, cuerpo JSON `{"cmd": ..., ...}`. Requiere la automatización activa (xFadePort=1 en preferencias).

| Comando | Parámetros | Notas |
|---|---|---|
| getOpenSequence | — | `seq` vacío si no hay ninguna abierta |
| closeSequence | force:"true", quiet:"true" | |
| newSequence | force, mediaFile, frameMS (25), view:"All Models" | |
| openSequence | seq, force | ruta dentro del show |
| addEffect | target, effect, settings, palette, layer, startTime, endTime | tiempos en ms como string; reintentar si falla |
| saveSequence | seq | también escribe el .fseq si ya está renderizado |
| renderAll | highdef:"false" | **responde antes de terminar**: esperar ~30 s y guardar en bucle hasta que el .fseq deje de crecer |
| getModel | model | |
| help | — | **no usar, se cuelga** |

### Cadenas de parámetros
- Paleta: `C_BUTTON_Palette1..8=#RRGGBB`, `C_CHECKBOX_PaletteN=1`, `C_SLIDER_Brightness=0..100`.
- Curva de brillo: en la paleta, `C_VALUECURVE_Brightness=Active=TRUE|Id=ID_VALUECURVE_Brightness|Type=Custom|Min=0.00|Max=400.00|P1=1.00|RV=TRUE|Values=x:y;...|` (x 0..1 en la duración; y × 400 = % de brillo).
- Fundidos: `T_TEXTCTRL_Fadein=seg`, `T_TEXTCTRL_Fadeout=seg` (en settings).
- On: `E_TEXTCTRL_Eff_On_Start=0..100,E_TEXTCTRL_Eff_On_End=0..100`.
- Bars: `E_SLIDER_Bars_BarCount, E_CHOICE_Bars_Direction (Left/Right/up/down…), E_TEXTCTRL_Bars_Cycles`.
- Curtain: `E_CHOICE_Curtain_Edge (center/left/right), E_CHOICE_Curtain_Effect (open/close), E_SLIDER_Curtain_Swag, E_TEXTCTRL_Curtain_Speed`.
- Shockwave, SingleStrand (Chase: `E_CHOICE_Chase_Type1`, `E_TEXTCTRL_Chase_Rotations`), Color Wash (`E_TEXTCTRL_ColorWash_Cycles`), Twinkle, Spirals, Butterfly, Pinwheel, Wave, Meteors: ver ejemplos en `generar.js`.

### Pistas de tiempo
No se crean por la API: `generar.js` guarda, cierra, inserta los `<Element type="timing">` en el .xsq y vuelve a abrir.

## .fseq v2
Cabecera: offset de datos en bytes 4–5, canales por frame 10–13, nº frames 14–17, ms por frame 18, compresión zstd (byte 20) con índice de bloques desde el byte 32. `leer_fseq.js` lo abre.

## xSchedule
`http://127.0.0.1:31500/xScheduleCommand?Command=...`: `Stop all now`, `GetPlayingStatus` (vía xScheduleQuery). Playlists en `<show>/xlights.xschedule`. Nunca dejar nada reproduciéndose.
