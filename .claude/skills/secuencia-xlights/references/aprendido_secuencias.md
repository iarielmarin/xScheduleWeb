# Lo aprendido de las secuencias hechas a mano del usuario

Estudio del 2026-12-03 con `scripts/cruzar_con_audio.js`: cada efecto de la secuencia frente al análisis
afinado de SU audio (golpes, contratiempos, notas, fuerza, volumen).

Secuencias estudiadas (las que estaban completas, con su mp3 original, en `C:\xLights\Show2024\secuencias`):
- **Can't Stop the Feeling**, **Michael Jackson Mix** y **Star Wars**: las tres son profesionales (importadas en 2016) y las tres buenas.
- **All I Want For Christmas** y **Los peces en el río** son sencillas (casi todo On en rojo/blanco, o VU Meter): se descartan como modelo.
- **The Lion King** (la referencia favorita del usuario) **no** se pudo estudiar: el zip del USB (`xLights_secuencias.zip`)
  tiene un 41 % de bloques borrados y la secuencia salió dañada. Su mp3 sí estaba bien. Cuando el usuario dé otra copia del .xsq,
  pásale `cruzar_con_audio.js` y completa este documento.

## Números de las secuencias buenas (Can't Stop / MJ / Star Wars)

| Medida | A mano | Skill v6 (Adeste/Campana) | Skill v9 |
|---|---|---|---|
| Adelanto de la luz respecto al sonido | 0 a −100 ms | −17 a −30 ms | igual |
| Inicios sobre golpe / contratiempo | 41-47 % / 8-30 % | ~70 % / ~25 % | 48-66 % / 19-26 % |
| Inicios en notas de melodía/voz fuera de la rejilla, o "libres" | 25-36 % | 0-7 % | 7-27 % |
| Inicios en semicorchea | 9-14 % | 0-3 % | 1-5 % |
| Golpes medios (fuerza 0,3-0,6) con efecto | 52-66 % | 77-84 % | 57-65 % |
| Golpes fuertes con efecto | 36-76 % | 92-100 % | 92-100 % (se mantiene: al usuario le gusta) |
| Efectos de ~1 golpe (0,75-1,5) | 42-56 % | 18-24 % | 14-15 % |
| Efectos de menos de medio golpe | 2-26 % | 1-8 % | 2-11 % |
| Efectos de 12 golpes o más | 0-1 % | 11-19 % | 4-7 % (solo en partes tranquilas) |
| Cambios de escena (5 o más elementos a la vez) | cada 1,3-2,1 s | cada 1,9-4 s | cada 1-1,6 s |
| Elementos encendidos a la vez | ~35 % del total | ~37 % | ~37 % |
| Tipos de efecto | On 35-44 %, **SingleStrand 13-42 %**, Curtain, Pictures, Shockwave | On 51-61 %, Bars, Color Wash | On 42-47 %, SingleStrand 16 % |
| Fundidos | prácticamente ninguno: cortes secos | 16-20 % | solo en lo tranquilo |
| Colores por efecto | 1,6-2,2 (primarios saturados + blanco + azul claro #3ABBFF) | 1,3 | 1,3 |

## Conclusiones (aplicadas en generar.js v9)
1. **No se marca todo.** Los fuertes casi siempre llevan efecto, pero solo la mitad de los medios: el umbral "medio" pasó de 0,3 a 0,4.
2. **La melodía y la voz también mandan.** Un cuarto de los efectos empiezan en notas que no son golpe ni contratiempo. v9 añade
   pulsos en las estrellas/ventanas para las notas fuertes fuera de la rejilla (≥ 60 ms de golpe y contratiempo) en partes media/alta.
3. **Destellos de semicorchea** en las partes fuertes (platos a 1/4 y 3/4 de golpe): v9 los pone muy cortos en cornisa/snows.
4. **Nada de camas largas iguales.** Las camas de movimiento y los fondos se trocean por compás, alternando colores y sentido; los
   elementos lineales (arcos, tejado, cornisa, entre bolas) usan persecuciones (SingleStrand) que cambian de sentido cada compás.
5. **Cortes secos con ritmo**; los fundidos cruzados solo en partes baja/caída/final.

## Pendiente (ideas para siguientes versiones)
- Los cambios de escena a mano no se concentran en el primer tiempo (23-33 %, casi al azar entre los 4 tiempos): siguen los
  riffs. La skill los pone sobre todo en el primer tiempo (63-72 %).
- Dos colores por efecto en vez de uno; meter #3ABBFF (azul claro) en las paletas de partes medias.
- Efectos de imagen en la matriz (Pictures) en estribillos, como hacen las profesionales (10-18 %).
- Estudiar The Lion King en cuanto aparezca una copia buena.
