const PREGUNTAS = [
    {
        pregunta: "¿EN QUÉ PAÍS SE ORIGINÓ LA TRADICIÓN DEL ÁRBOL DE NAVIDAD?",
        respuestas: ["ITALIA", "ALEMANIA", "FRANCIA", "INGLATERRA"],
        solucion: "ALEMANIA"
    },
    {
        pregunta: "¿QUÉ SE CELEBRA EL 25 DE DICIEMBRE?",
        respuestas: ["LOS REYES MAGOS", "LA ANUNCIACIÓN", "NACIMIENTO DE JESÚS", "LA PASCUA"],
        solucion: "NACIMIENTO DE JESÚS"
    },
    {
        pregunta: "¿CÓMO SE LLAMA EN INGLÉS EL VILLANCICO QUE EMPIEZA CON 'NOCHE DE PAZ'?",
        respuestas: ["JINGLE BELLS", "SILENT NIGHT", "WHITE CHRISTMAS", "O HOLY NIGHT"],
        solucion: "SILENT NIGHT"
    },
    {
        pregunta: "¿QUÉ PAÍS ES FAMOSO POR ENVIAR ÁRBOLES DE NAVIDAD AL REINO UNIDO COMO SÍMBOLO DE AMISTAD?",
        respuestas: ["CANADÁ", "NORUEGA", "SUECIA", "DINAMARCA"],
        solucion: "NORUEGA"
    },
    {
        pregunta: "¿QUÉ FESTIVIDAD SIGUE INMEDIATAMENTE DESPUÉS DE LA NAVIDAD EN EL CALENDARIO CRISTIANO?",
        respuestas: ["LA EPIFANÍA", "AÑO NUEVO", "SAN ESTEBAN", "LA CUARESMA"],
        solucion: "SAN ESTEBAN"
    },
    {
        pregunta: "¿QUÉ FIGURA TRAE REGALOS A LOS NIÑOS EN ESPAÑA EL 6 DE ENERO?",
        respuestas: ["PAPÁ NOEL", "OLENTZERO", "LOS REYES MAGOS", "SAN NICOLÁS"],
        solucion: "LOS REYES MAGOS"
    },
    {
        pregunta: "¿EN QUÉ PAÍS COMENZÓ LA TRADICIÓN DE PAPÁ NOEL VESTIDO DE ROJO?",
        respuestas: ["FRANCIA", "ESTADOS UNIDOS", "FINLANDIA", "HOLANDA"],
        solucion: "ESTADOS UNIDOS"
    },
    {
        pregunta: "¿QUÉ DULCE SE COME TRADICIONALMENTE EN ITALIA DURANTE LA NAVIDAD?",
        respuestas: ["ROSCÓN DE REYES", "PANETTONE", "MAZAPÁN", "PESTIÑOS"],
        solucion: "PANETTONE"
    },
    {
        pregunta: "¿QUÉ SIGNIFICA LA PALABRA 'ADVIENTO'?",
        respuestas: ["ESPERANZA", "LLEGADA", "FIESTA", "MILAGRO"],
        solucion: "LLEGADA"
    },
    {
        pregunta: "¿QUÉ ANIMAL LLEVÓ A MARÍA A BELÉN SEGÚN LA TRADICIÓN POPULAR?",
        respuestas: ["UN CAMELLO", "UN BURRO", "UN CABALLO", "UNA MULA"],
        solucion: "UN BURRO"
    },
    {
        pregunta: "¿EN QUÉ PAÍS SE CELEBRA EL 'DÍA DE LAS VELITAS' EL 7 DE DICIEMBRE?",
        respuestas: ["VENEZUELA", "MÉXICO", "COLOMBIA", "PERÚ"],
        solucion: "COLOMBIA"
    },
    {
        pregunta: "¿CUÁL ES EL NOMBRE DEL FESTIVAL JUDÍO QUE COINCIDE CON LA TEMPORADA NAVIDEÑA?",
        respuestas: ["ROSH HASHANÁ", "HANUKKAH", "YOM KIPUR", "PESAJ"],
        solucion: "HANUKKAH"
    },
    {
        pregunta: "¿QUÉ PERSONAJE NAVIDEÑO SE LLAMA 'DED MOROZ' EN RUSIA?",
        respuestas: ["SAN NICOLÁS", "PAPÁ NOEL", "EL NIÑO JESÚS", "EL HOMBRE DE NIEVE"],
        solucion: "PAPÁ NOEL"
    },
    {
        pregunta: "¿QUÉ FLOR SE ASOCIA TRADICIONALMENTE CON LA NAVIDAD?",
        respuestas: ["ROSA", "FLOR DE PASCUA", "MARGARITA", "TULIPÁN"],
        solucion: "FLOR DE PASCUA"
    },
    {
        pregunta: "¿QUIÉN ESCRIBIÓ 'CUENTO DE NAVIDAD'?",
        respuestas: ["MARK TWAIN", "CHARLES DICKENS", "JANE AUSTEN", "VICTOR HUGO"],
        solucion: "CHARLES DICKENS"
    },
    {
        pregunta: "¿CÓMO SE LLAMA EL BASTÓN DULCE QUE SE CUELGA EN LOS ÁRBOLES DE NAVIDAD?",
        respuestas: ["BASTÓN DE CARAMELO", "BASTÓN DE JENGIBRE", "BASTÓN DE AZÚCAR", "BASTÓN DE MENTA"],
        solucion: "BASTÓN DE CARAMELO"
    },
    {
        pregunta: "¿QUÉ ÁNGEL ANUNCIÓ A MARÍA QUE SERÍA MADRE DE JESÚS?",
        respuestas: ["MIGUEL", "GABRIEL", "RAFAEL", "URIEL"],
        solucion: "GABRIEL"
    },
    {
        pregunta: "¿EN QUÉ PAÍS SE ORIGINARON LOS VILLANCICOS?",
        respuestas: ["INGLATERRA", "ESPAÑA", "ALEMANIA", "FRANCIA"],
        solucion: "INGLATERRA"
    },
    {
        pregunta: "¿QUÉ ANIMAL APARECE EN EL PESEBRE JUNTO AL NIÑO JESÚS SEGÚN LA TRADICIÓN?",
        respuestas: ["GALLO", "BUEY", "CABALLO", "ZORRO"],
        solucion: "BUEY"
    },
    {
        pregunta: "¿EN QUÉ AÑO SE ESTRENÓ LA PELÍCULA 'SOLO EN CASA'?",
        respuestas: ["1990", "1989", "1991", "1988"],
        solucion: "1990"
    },
    {
        pregunta: "¿QUÉ PAÍS INTRODUJO EL VILLANCICO 'NOCHE DE PAZ' AL MUNDO?",
        respuestas: ["AUSTRIA", "ALEMANIA", "SUIZA", "ITALIA"],
        solucion: "AUSTRIA"
    },
    {
        pregunta: "¿QUÉ PLANTA SE CONSIDERA UN SÍMBOLO DE LA NAVIDAD Y ES POPULAR PARA DECORAR?",
        respuestas: ["ACEBO", "HIEDRA", "MUÉRDAGO", "PINO"],
        solucion: "MUÉRDAGO"
    },
    {
        pregunta: "¿CÓMO SE DICE 'FELIZ NAVIDAD' EN ALEMÁN?",
        respuestas: ["MERRY CHRISTMAS", "JOYEUX NOËL", "FRÖHLICHE WEIHNACHTEN", "BUON NATALE"],
        solucion: "FRÖHLICHE WEIHNACHTEN"
    },
    {
        pregunta: "¿QUÉ COMIDA SE CONSIDERA TRADICIONAL EN INGLATERRA PARA EL DÍA DE NAVIDAD?",
        respuestas: ["PAVO ASADO", "JAMÓN GLASEADO", "POLLO", "LOMO DE CERDO"],
        solucion: "PAVO ASADO"
    },
    {
        pregunta: "¿QUÉ MARATÓN DE PELÍCULAS ES POPULAR DURANTE LA NAVIDAD?",
        respuestas: ["HARRY POTTER", "STAR WARS", "SOLO EN CASA", "EL SEÑOR DE LOS ANILLOS"],
        solucion: "SOLO EN CASA"
    },
    {
        pregunta: "¿CÓMO SE LLAMA EL DULCE NAVIDEÑO ITALIANO ESPONJOSO?",
        respuestas: ["PANETTONE", "TURRÓN", "MAZAPÁN", "POLVORÓN"],
        solucion: "PANETTONE"
    },
    {
        pregunta: "¿QUÉ TRAEN LOS REYES CUANDO TE PORTAS MAL?",
        respuestas: ["CARBÓN", "AZÚCAR", "PIZARRA", "HUMO"],
        solucion: "CARBÓN"
    },
    {
        pregunta: "¿NOMBRE DEL TRINEO DE PAPÁ NOEL EN INGLÉS?",
        respuestas: ["SLEIGH", "CAR", "SLED", "WAGON"],
        solucion: "SLEIGH"
    },
    {
        pregunta: "¿CÓMO SE LLAMA EL PERSONAJE CATALÁN QUE 'CAGA' REGALOS?",
        respuestas: ["TIÓ", "NINOT", "MENA", "ONCLE"],
        solucion: "TIÓ"
    },
    {
        pregunta: "¿EN QUÉ CIUDAD SE CELEBRA LA DANZA DE LOS PASTORES 'ZAMBOMBÁ'?",
        respuestas: ["JEREZ", "SEVILLA", "MÁLAGA", "CÁDIZ"],
        solucion: "JEREZ"
    },
    {
        pregunta: "¿CÓMO SE LLAMA LA FAMOSA BEBIDA DE HUEVO NAVIDEÑA EN EE.UU.?",
        respuestas: ["EGGNOG", "PUNCH", "TODDY", "MULLED"],
        solucion: "EGGNOG"
    },
    {
        pregunta: "¿CÓMO SE LLAMA EL DÍA QUE MARCA EL FIN DE LA NAVIDAD EN ESPAÑA?",
        respuestas: ["REYES", "PASCUA", "AVELLA", "OCTAVA"],
        solucion: "REYES"
    },
    {
        pregunta: "¿NOMBRE DEL PERSONAJE QUE ROBA LA NAVIDAD?",
        respuestas: ["GRINCH", "YETI", "SCROOGE", "HOBBIT"],
        solucion: "GRINCH"
    },
    {
        pregunta: "¿CÓMO SE LLAMA EL PASTEL ALEMÁN DE FRUTA NAVIDEÑO?",
        respuestas: ["STOLLEN", "STRUDEL", "KUCHEN", "TORTE"],
        solucion: "STOLLEN"
    },
    {
        pregunta: "¿CÓMO SE LLAMA EL DÍA DESPUÉS DE NAVIDAD EN INGLATERRA?",
        respuestas: ["BOXING", "GIVING", "SANTA", "WINTER"],
        solucion: "BOXING"
    },
    {
        pregunta: "¿QUÉ FIGURA NAVIDEÑA SE ASOCIA A LA BUENA SUERTE EN ALEMANIA?",
        respuestas: ["CERDO", "ELFO", "GANSO", "RATÓN"],
        solucion: "CERDO"
    },
    {
        pregunta: "¿CÓMO SE LLAMA LA CABRA NAVIDEÑA DE SUECIA?",
        respuestas: ["YULE", "GOAT", "GÄVLE", "CABRA"],
        solucion: "GÄVLE"
    },
    {
        pregunta: "COMPLETA: ....... VERDE CIRCULAR DE ADVIENTO?",
        respuestas: ["CORONA", "GUIRNALDA", "ADVIENTO", "ARO"],
        solucion: "CORONA"
    },
    {
        pregunta: "¿NOMBRE DE LA ÉPOCA PREVIA A NAVIDAD EN CRISTIANISMO?",
        respuestas: ["ADVIENTO", "CUARESMA", "PASCUA", "TIEMPO"],
        solucion: "ADVIENTO"
    },
    {
        pregunta: "¿CÓMO SE LLAMA EL MERCADO NAVIDEÑO FAMOSO EN ALEMANIA?",
        respuestas: ["WEIHNACHT", "MÄRKT", "NOEL", "TIANGUI"],
        solucion: "WEIHNACHT"
    },
    {
        pregunta: "¿CÓMO SE LLAMA EL DÍA QUE SE DESMONTAN ADORNOS EN MUCHOS PAÍSES?",
        respuestas: ["EPIFANÍA", "REYES", "COSTUMBRE", "TRADICIÓN"],
        solucion: "EPIFANÍA"
    },
    {
        pregunta: "¿CÓMO SE LLAMA EL MUÑECO DECORATIVO DEL INVIERNO?",
        respuestas: ["MUÑECO", "NIEVE", "SNOWMAN", "FROST"],
        solucion: "NIEVE"
    },
    {
        pregunta: "¿NOMBRE DEL PERSONAJE QUE ACOMPAÑA A SAN NICOLÁS EN CENTROEUROPA?",
        respuestas: ["KRAMPUS", "ELFO", "BANSHEE", "NYX"],
        solucion: "KRAMPUS"
    },
    {
        pregunta: "¿CÓMO SE LLAMA EL CANTAR NAVIDEÑO POPULAR?",
        respuestas: ["VILLANCICO", "CANCIÓN", "BALADA", "HIMNO"],
        solucion: "VILLANCICO"
    },
    {
        pregunta: "¿CÓMO SE LLAMA EL PUEBLO DONDE SEGÚN LA TRADICIÓN NACE JESÚS?",
        respuestas: ["BELÉN", "NAZARET", "GÁLILEA", "JERUSALÉN"],
        solucion: "BELÉN"
    },
    {
        pregunta: "¿CÓMO SE LLAMA LA FIGURA DEL PORTADOR DE REGALOS EN FRANCIA?",
        respuestas: ["NOËL", "PÈRE", "SAINT", "CLAUS"],
        solucion: "NOËL"
    },
    {
        pregunta: "¿CÓMO SE LLAMA LA FIGURA GALLEGA QUE TRAE REGALOS?",
        respuestas: ["APALPADOR", "MEIGA", "TRASTO", "LAR"],
        solucion: "APALPADOR"
    },
    {
        pregunta: "¿NOMBRE DE LA FLOR ROJA TÍPICA DE NAVIDAD?",
        respuestas: ["POINSETTIA", "ROSA", "AZALEA", "DALIA"],
        solucion: "POINSETTIA"
    },
    {
        pregunta: "¿QUÉ ANIMAL APARECE JUNTO AL NIÑO EN EL BELÉN?",
        respuestas: ["BUEY", "CABRA", "PERRO", "LORO"],
        solucion: "BUEY"
    },
    {
        pregunta: "¿QUÉ DA EL REY EN ESPAÑA POR NAVIDAD?",
        respuestas: ["DISCURSO", "MENSAJE", "NAVIDAD", "PENA"],
        solucion: "MENSAJE"
    },
    {
        pregunta: "¿QUÉ DÍA QUE SE SORTEA EL GORDO?",
        respuestas: ["22", "24", "25", "31"],
        solucion: "22"
    },
    {
        pregunta: "¿NOMBRE DEL RENO DE LA NARIZ ROJA?",
        respuestas: ["RUDOLPH", "COMET", "BLITZEN", "CUPID"],
        solucion: "RUDOLPH"
    },
    {
        pregunta: "¿CÓMO SE LLAMA EL DÍA DE DESPEDIDA DEL AÑO?",
        respuestas: ["NOCHEVIEJA", "NOCHEBUENA", "FIN", "AÑO"],
        solucion: "NOCHEVIEJA"
    },
    {
        pregunta: "¿CÓMO SE LLAMA EL PAN DULCE ALEMÁN DE ADVIENTO?",
        respuestas: ["LEBKUCHEN", "PANETTONE", "BAUMKUCHEN", "STRUDEL"],
        solucion: "LEBKUCHEN"
    },
    {
        pregunta: "¿CÓMO SE LLAMA EL DÍA EN QUE SE ENCIENDE EL ÁRBOL EN CASA?",
        respuestas: ["ADVIENTO", "PUENTE", "INMACULADA", "DOMINGO"],
        solucion: "PUENTE"
    },
    {
        pregunta: "¿NOMBRE DEL REY MAGO NEGRO?",
        respuestas: ["BALTASAR", "MELCHOR", "GASPAR", "HERODES"],
        solucion: "BALTASAR"
    },
    {
        pregunta: "¿NOMBRE DEL REY MAGO QUÉ LLEVA ORO?",
        respuestas: ["MELCHOR", "GASPAR", "BALTASAR", "NABU"],
        solucion: "MELCHOR"
    },
    {
        pregunta: "¿NOMBRE DEL REY MAGO QUE LLEVA INCIENSO?",
        respuestas: ["GASPAR", "MELCHOR", "BALTASAR", "HORUS"],
        solucion: "GASPAR"
    },
    {
        pregunta: "¿NOMBRE DEL REY MAGO QUE LLEVA MIRRA?",
        respuestas: ["GASPAR", "MELCHOR", "BALTASAR", "HORUS"],
        solucion: "BALTASAR"
    },
    {
        pregunta: "¿CÓMO SE LLAMA EL DULCE DE ALMENDRA TÍPICO?",
        respuestas: ["TURRÓN", "PAN", "BOLLO", "NEULA"],
        solucion: "TURRÓN"
    },
    {
        pregunta: "¿CÓMO SE LLAMA EL DÍA QUE SE CELEBRA LA SAGRADA FAMILIA?",
        respuestas: ["DOMINGO", "NAVIDAD", "EPIFANÍA", "PASCUA"],
        solucion: "DOMINGO"
    },
    {
        pregunta: "¿QUÉ OBJETO SE CUELGA EN LA CHIMENEA PARA REGALOS?",
        respuestas: ["CALCETÍN", "ZAPATO", "BOLSA", "GUIRNALDA"],
        solucion: "CALCETÍN"
    },
    {
        pregunta: "¿CÓMO SE LLAMA LA FIGURA TRAVIESA DEL BELÉN CATALÁN?",
        respuestas: ["CAGANER", "TIÓ", "PASTOR", "MENA"],
        solucion: "CAGANER"
    },
    {
        pregunta: "¿CÓMO SE LLAMA EL POSTRE DE REYES REDONDO?",
        respuestas: ["ROSCÓN", "TARTA", "GALET", "DONUT"],
        solucion: "ROSCÓN"
    },
    {
        pregunta: "¿CÓMO SE LLAMA EL DÍA QUE SE TOMA CALDO POR TRADICIÓN EN CATALUÑA?",
        respuestas: ["SANESTEVE", "NADAL", "GALLES", "EPIFANIA"],
        solucion: "SANESTEVE"
    },
    {
        pregunta: "¿CÓMO SE LLAMA EL EVENTO NOCTURNO DE REYES CON CARROZAS?",
        respuestas: ["CABALGATA", "PROCESIÓN", "DESFILE", "RUEDA"],
        solucion: "CABALGATA"
    },
    {
        pregunta: "¿CÓMO SE LLAMA LA FIGURA DE LOS AYUDANTES DE PAPÁ NOEL?",
        respuestas: ["ELFOS", "GNOMOS", "DUENDES", "NISSES"],
        solucion: "ELFOS"
    },
    {
        pregunta: "¿CÓMO SE LLAMA LA HOJA DEL SIMBÓLICO BESO BAJO UNA RAMA?",
        respuestas: ["MUÉRDAGO", "LAUREL", "PALMITO", "ABETO"],
        solucion: "MUÉRDAGO"
    },
    {
        pregunta: "¿NOMBRE DE LA CIUDAD FAMOSA POR SU BELÉN VIVIENTE?",
        respuestas: ["BECERRIL", "YECLA", "ARCHENA", "ARACENA"],
        solucion: "YECLA"
    },
    {
        pregunta: "¿CÓMO SE LLAMA EL POSTRE BLANCO DE ALMENDRA Y AZÚCAR?",
        respuestas: ["MAZAPÁN", "TURRÓN", "NEVADO", "POLVO"],
        solucion: "MAZAPÁN"
    },
    {
        pregunta: "¿CÓMO SE LLAMA LA FAMOSA MISA DE NOCHEBUENA?",
        respuestas: ["GALLO", "NOEL", "PAZ", "NATAL"],
        solucion: "GALLO"
    }    

];

function obtenerPreguntasAleatorias(numeroPreguntas) {
    // Crear una copia de las preguntas para no modificar el original
    const preguntasDisponibles = [...PREGUNTAS];

    // Ajustar el número de preguntas si es mayor al total disponible
    const numeroFinal = Math.min(numeroPreguntas, preguntasDisponibles.length);

    // Seleccionar preguntas aleatorias sin repetición
    const preguntasSeleccionadas = [];
    for (let i = 0; i < numeroFinal; i++) {
        const indiceAleatorio = Math.floor(Math.random() * preguntasDisponibles.length);
        const pregunta = { ...preguntasDisponibles[indiceAleatorio] }; // Copiar la pregunta

        // Desordenar el array de respuestas
        pregunta.respuestas = pregunta.respuestas.sort(() => Math.random() - 0.5);

        preguntasSeleccionadas.push(pregunta);
        preguntasDisponibles.splice(indiceAleatorio, 1); // Eliminar la pregunta seleccionada
    }

    // console.log({preguntasSeleccionadas})
    return preguntasSeleccionadas;
}

module.exports = obtenerPreguntasAleatorias;
