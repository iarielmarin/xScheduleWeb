# Cómo decide generar.js los efectos

> v9 (2026-12-03): cambios sacados de las secuencias hechas a mano del usuario; los números están en `aprendido_secuencias.md`.
> v10 (2026-12-03): **cada canción tiene su propia personalidad**. El usuario se quejó de que todas las secuencias eran "la misma adaptada a la canción".

## Personalidad por canción (v10)
Al empezar, `generar.js` sortea una personalidad e imprime una línea `Personalidad (semilla N): ...`. La semilla sale del nombre del mp3, así que la misma canción da siempre lo mismo. `--semilla X` da otra versión. El carácter de la canción (`tranquila` si es lenta y suave, `energica` si es rápida o de muchos golpes fuertes, `alegre` el resto) da más peso a las opciones que le pegan.
- **paleta**: una familia de 7: clasica, hielo, dorada, caramelo, arcoiris, bosque, noche (`CFG.paletas` del layout la sigue anulando).
- **repertorio de escenas**: de 3 a 7 escenas para las partes medias y otras tantas para las altas, sacadas de 14. Su número depende de cuántas frases de ese nivel tenga la canción. La primera es la escena **firma** y abre cada sección de ese nivel, para que los estribillos se reconozcan entre sí. Las demás salen de una baraja sin orden fijo.
- **golpe**: cómo recorre la casa un golpe fuerte: todo a la vez, ola de lado a lado o del centro hacia fuera. El primer elemento siempre cae en el golpe.
- **tranquila**: estrellas con la melodía, velas (fuego en la matriz y titileo cálido), nieve (copos y meteoros; las notas encienden estrellas de derecha a izquierda) o galaxia (megatree girando, guirnaldas, la melodía salta entre minitrees).
- **caída**: azul con meteoros, nieve o rayos en los primeros tiempos.
- **subida**: barridos, estrobo que se acelera, ola que va llenando la casa o redoble en semicorcheas.
- **entrada**: golpe en blanco, en el color de la sección u onda (shockwave + ripple).
- **acentos**: en la MegaStar, en el megatree, en la matriz o en snows/cornisa.
- **melodía** fuera de la rejilla: estrellas, minitrees, bolas o ventanas.
- **fondos**: lineales con chase, marquee o garlands; matriz con wash, plasma, garlands o nieve; megatree con spirals, twinkle o garlands.
- **final**: belén, estrellas que se apagan de una en una o galaxia que se recoge.
- **umbral** de golpe medio (0,36-0,46) y **velocidad** de los movimientos (×0,75-1,35).

**Memoria del show**: al generar de verdad, la personalidad se guarda en `<show>/secuencia_personalidades.json`, junto al layout. En cada canción nueva, lo que ya usan las otras pesa menos: ×0,35 por cada canción que lo usa (×0,25 la paleta, ×0,5 las escenas firma). Así las secuencias del show se distinguen entre sí.

Lecciones medidas al probar la v10 en Canon Rock (no las deshagas):
- **Olas sin retraso al encender**: toda la casa se enciende EN el golpe y la ola se dibuja al apagarse (cada elemento dura un poco más). Con retrasos de 25-60 ms al encender, el 83 % de los golpes de esas escenas llegaba tarde.
- **Cama de fondo bajo las escenas de pulsos sueltos** (rayos, fuegos, espejo, ola, galaxia, escalera, candy): sin ella la casa quedaba casi a oscuras en lo más fuerte y la correlación brillo/volumen caía a 0,18. Con ella, 0,32.
- Partes tranquilas (velas, nieve, galaxia) tenues: brillo de 30 a 45 como mucho.

- **Bloques de 4 frases**: una sección media/alta de más de 4 frases (16 compases) se parte en bloques. Cada bloque estrena paleta y abre con la escena firma; la transición es una persecución de medio compás por arcos y tejado con el color nuevo y un golpe en la MegaStar. Antes, Jingle Bells pasaba 1:50 con los mismos 2 colores.
- **Rayos con destello**: Lightning dibuja el rayo poco a poco (la luz llegaba 50-100 ms tarde). Ahora hay un destello blanco corto en la matriz EN el golpe y el rayo se dibuja después. Con esto, Jingle Bells pasó del 9 % al 3 % de destellos tarde.

Escenas nuevas en v10: `ola`, `escalera` (cada tiempo enciende un escalón y el compás siguiente va al revés), `espejo` (simétrica desde el centro), `galaxia` (Galaxy/Fan + Ripple + Garlands), `candy` (franjas Marquee que cambian de sentido), `fuegos` (Fireworks con destello en el golpe) y `rayos` (Lightning, Shockwave y Strobe).

## Sincronía (lo más importante)
- Los tiempos vienen del análisis **afinado**: inicio real del ataque (50 % de la subida del flujo espectral hacia el pico), resolución 5,8 ms. Los golpes solo se mueven si el ataque está a ≤ 60 ms del beat de la rejilla (si no, se queda la rejilla).
- Todo inicio de efecto se redondea **hacia abajo** al fotograma de 25 ms (`snap`): la luz nunca llega tarde, como mucho se adelanta un fotograma.
- Duración de un golpe = lo que suena (caída de 6 dB × 1,2), entre 0,4 y 2 golpes, sin pasar del siguiente golpe que suena ni de un contratiempo fuerte.
- Brillo del golpe = (45 + 55 × fuerza) %, escalado por la intensidad de la frase.
- Efectos largos (> 1,5 s, no pulsos): curva de brillo personalizada que sigue la envolvente de volumen (55 % dinámica global + 45 % contraste local de ±2 s), entre 50 % y 125 % del brillo base.
- Efectos largos consecutivos en el mismo grupo: en partes tranquilas se solapan medio golpe con fundido cruzado; con ritmo, corte seco (como a mano).

## Fuerza de los golpes
- `fuerte` (≥ 0,6): efecto completo; los dos lados de la casa a la vez.
- `medio` (≥ 0,4, o primer tiempo del compás con fuerza ≥ 0,2): efecto pequeño/tenue; los lados alternan. (Antes 0,3: a mano solo la mitad de los golpes medios llevan efecto.)
- `flojo`: silencio.
- Contratiempos fuertes (≥ 0,6, síncopas, redobles): golpes extra (blanco, en tejado/estrellas/bolas según escena).

## Estructura
- Frases = 4 compases. Nivel por energía: `baja` < 0,35 ≤ `media` < 0,62 ≤ `alta`; `caida` si baja > 0,15 respecto a la frase anterior; `final` = las últimas frases con energía < 0,2 tras las que ya no vuelve nada fuerte (y en el último 25 % de la canción; una intro larga y suave no es el final). Si la frase más fuerte de la canción no llega a 0,85, todos estos umbrales se bajan en proporción (nunca se suben).
- Secciones = frases seguidas del mismo nivel; cada sección tiene una paleta fija.
- Escenas por frase (sin repetir la anterior). Hasta v9 eran listas fijas; desde v10 cada canción usa su propio repertorio (ver arriba). Las de v9:
  - media: mixta, arcos, fluida, bolas, pinwheel, matrices, minitrees
  - alta: casaGolpe, fluida, pinwheel, mixta
  - baja/caída: fondo cálido con fundido largo, estrellas siguiendo la melodía de izquierda a derecha, MegaStar respirando; en la caída azul con meteoros en la matriz.
- Escenas: `arcos` (barrido por arcos en cada golpe), `matrices` (cortinas/barras en la matriz), `minitrees` (jardín y entrada se responden), `bolas` (fuertes todas, medios alternan), `casaGolpe` (toda la casa solo en fuertes, una fachada en medios), `fluida` (casa entera en movimiento con velocidades atadas al tempo y los fuertes resaltando encima), `mixta` (un lado fluido y el otro al golpe; se intercambian), `pinwheel` (megatree girando un giro por compás).
- Lo que no es protagonista lleva fondo tenue (30–40 %) en la capa 4. En partes media/alta el fondo se trocea **por compás** alternando colores, y en los elementos lineales (arcos, tejado, cornisa, entre bolas) es una persecución que cambia de sentido cada compás. Con fundido solo en partes tranquilas.
- La escena `fluida` también va por compases (antes medias frases de 8 golpes iguales).
- Encima de la escena (v9): notas fuertes de melodía/voz que no caen en golpe ni contratiempo → pulsos en estrellas/ventanas; en partes altas, platos fuertes en semicorchea → destellos muy cortos en cornisa/snows.
- Transiciones: compás de subida (barridos cada medio golpe, rampa en el megatree) y golpe de `Todo` justo en el primer tiempo de una parte fuerte; al entrar en una caída, toda la casa funde a negro en un golpe.
- Final: belén y estrella se quedan y se apagan con la música.

## Capas
La capa 0 es la de ARRIBA en xLights. Las capas se asignan al final por grupo, los efectos más cortos arriba (capas 0–3) para que los golpes no queden tapados por las camas largas; el fondo siempre en la capa 4.

## Pistas de tiempo que se añaden
Golpes, Compases, Escenas, Secciones, Bombo, Caja, Notas: sirven al usuario para retocar a mano en xLights.
