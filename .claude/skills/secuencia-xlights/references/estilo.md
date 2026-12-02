# Cómo decide generar.js los efectos

## Sincronía (lo más importante)
- Los tiempos vienen del análisis **afinado**: inicio real del ataque (50 % de la subida del flujo espectral hacia el pico), resolución 5,8 ms. Los golpes solo se mueven si el ataque está a ≤ 60 ms del beat de la rejilla (si no, se queda la rejilla).
- Todo inicio de efecto se redondea **hacia abajo** al fotograma de 25 ms (`snap`): la luz nunca llega tarde, como mucho se adelanta un fotograma.
- Duración de un golpe = lo que suena (caída de 6 dB × 1,2), entre 0,4 y 2 golpes, sin pasar del siguiente golpe que suena ni de un contratiempo fuerte.
- Brillo del golpe = (45 + 55 × fuerza) %, escalado por la intensidad de la frase.
- Efectos largos (> 1,5 s, no pulsos): curva de brillo personalizada que sigue la envolvente de volumen (55 % dinámica global + 45 % contraste local de ±2 s), entre 50 % y 125 % del brillo base.
- Efectos largos consecutivos en el mismo grupo: se solapan medio golpe con fundido cruzado.

## Fuerza de los golpes
- `fuerte` (≥ 0,6): efecto completo; los dos lados de la casa a la vez.
- `medio` (≥ 0,3, o primer tiempo del compás): efecto pequeño/tenue; los lados alternan.
- `flojo`: silencio.
- Contratiempos fuertes (≥ 0,6, síncopas, redobles): golpes extra (blanco, en tejado/estrellas/bolas según escena).

## Estructura
- Frases = 4 compases. Nivel por energía: `baja` < 0,35 ≤ `media` < 0,62 ≤ `alta`; `caida` si baja > 0,15 respecto a la frase anterior; `final` desde que la energía cae < 0,2 cerca del final.
- Secciones = frases seguidas del mismo nivel; cada sección tiene una paleta fija.
- Escenas por frase (sin repetir la anterior):
  - media: mixta, arcos, fluida, bolas, pinwheel, matrices, minitrees
  - alta: casaGolpe, fluida, pinwheel, mixta
  - baja/caída: fondo cálido con fundido largo, estrellas siguiendo la melodía de izquierda a derecha, MegaStar respirando; en la caída azul con meteoros en la matriz.
- Escenas: `arcos` (barrido por arcos en cada golpe), `matrices` (cortinas/barras en la matriz), `minitrees` (jardín y entrada se responden), `bolas` (fuertes todas, medios alternan), `casaGolpe` (toda la casa solo en fuertes, una fachada en medios), `fluida` (casa entera en movimiento con velocidades atadas al tempo y los fuertes resaltando encima), `mixta` (un lado fluido y el otro al golpe; se intercambian), `pinwheel` (megatree girando un giro por compás).
- Lo que no es protagonista lleva fondo tenue (30–40 %) en la capa 4 con fundidos.
- Transiciones: compás de subida (barridos cada medio golpe, rampa en el megatree) y golpe de `Todo` justo en el primer tiempo de una parte fuerte; al entrar en una caída, toda la casa funde a negro en un golpe.
- Final: belén y estrella se quedan y se apagan con la música.

## Capas
La capa 0 es la de ARRIBA en xLights. Las capas se asignan al final por grupo, los efectos más cortos arriba (capas 0–3) para que los golpes no queden tapados por las camas largas; el fondo siempre en la capa 4.

## Pistas de tiempo que se añaden
Golpes, Compases, Escenas, Secciones, Bombo, Caja, Notas: sirven al usuario para retocar a mano en xLights.
