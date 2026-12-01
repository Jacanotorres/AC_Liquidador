/* Lectura campo por campo de la licencia de tránsito (frente y reverso). Sin DOM:
   window.Lectura en el navegador, module.exports en Node. Necesita tarjeta.js.

   1. Una pasada de OCR a toda la foto para encontrar los títulos impresos (PLACA, MARCA, VIN…).
   2. Con esos títulos se calcula dónde está la tarjeta (giro, tamaño y perspectiva).
   3. Se endereza la tarjeta y se vuelve a leer completa, para afinar la posición.
   4. Cada campo se recorta y se lee por separado, varias veces y con distintos filtros.
   5. Las lecturas se votan y se comprueban (dígito de control del VIN, formatos, fechas, listas).
   Cada campo sale como "ok" (las lecturas coinciden), "revisar" o "falta". Nunca se inventa un valor.

   Las imágenes son { w, h, d: Uint8Array } en grises. El OCR lo pone quien llama:
     ocr(imagen, { linea: bool, disperso: bool, permitidos: "ABC…" }) -> { texto, confianza (0-100), palabras: [{ texto, x, y }] } */
(function (raiz) {
  const T = typeof module !== "undefined" && module.exports ? require("./tarjeta.js") : raiz.Tarjeta;

  /* ---------- Plantillas ----------
     Medidas sobre una tarjeta de referencia de 1600 px de ancho. `anclas`: centro de cada título impreso.
     `campos`: [xInicio, yInicio, xFin, yFin, alto] = la línea sobre la que está escrito el valor. */
  const PLANTILLAS = {
    frente: {
      ancho: 1600, alto: 1033,
      anclas: {
        REPUBLICA: [472, 127], COLOMBIA: [1076, 127], MINISTERIO: [621, 191], TRANSPORTE: [962, 191],
        LICENCIA: [433, 279], TRANSITO: [747, 279], PLACA: [128, 346], MARCA: [404, 343], LINEA: [890, 339],
        MODELO: [1417, 335], CILINDRADA: [150, 449], COLOR: [404, 446], SERVICIO: [1258, 436],
        VEHICULO: [286, 552], CARROCERIA: [662, 546], COMBUSTIBLE: [1000, 541], CAPACIDAD: [1345, 536],
        MOTOR: [297, 656], SERIE: [293, 761], CHASIS: [1072, 742], PROPIETARIO: [176, 892],
        APELLIDO: [340, 886], IDENTIFICACION: [1325, 862],
      },
      campos: {
        licencia: [1122, 243, 1480, 243, 50], placa: [72, 391, 290, 390, 50], marca: [348, 388, 800, 385, 50],
        linea: [842, 382, 1345, 378, 50], modelo: [1352, 378, 1480, 378, 50], cilindraje: [72, 497, 290, 495, 50],
        color: [348, 492, 1150, 486, 50], servicio: [1188, 480, 1505, 478, 50], clase: [72, 595, 450, 592, 50],
        carroceria: [500, 589, 850, 586, 50], combustible: [900, 586, 1200, 582, 50],
        capacidad: [1252, 580, 1390, 580, 52], motor: [72, 699, 540, 696, 50], vin: [972, 680, 1420, 676, 50],
        serie: [72, 803, 560, 797, 50], chasis: [850, 785, 1300, 778, 50],
        propietario: [72, 936, 960, 916, 50], identificacion: [1165, 905, 1465, 900, 50],
      },
    },
    reverso: {
      ancho: 1600, alto: 1083,
      anclas: {
        RESTRICCION: [153, 135], MOVILIDAD: [320, 124], BLINDAJE: [720, 101], POTENCIA: [925, 90],
        DECLARACION: [180, 243], IMPORTACION: [412, 228], PUERTAS: [975, 196], LIMITACION: [153, 340],
        PROPIEDAD: [388, 326], MATRICULA: [280, 455], VENCIMIENTO: [958, 413], ORGANISMO: [172, 566],
        TRANSITO: [385, 549],
      },
      campos: {
        restriccion: [75, 171, 430, 158, 42], blindaje: [650, 140, 820, 132, 42], potencia: [848, 140, 975, 133, 50],
        declaracion: [82, 289, 470, 271, 52], fecha_importacion: [622, 262, 858, 248, 52],
        puertas: [900, 247, 985, 243, 50], limitacion: [86, 374, 1030, 322, 44],
        fecha_matricula: [93, 508, 330, 496, 52], fecha_expedicion: [428, 487, 660, 475, 52],
        fecha_vencimiento: [775, 462, 990, 452, 46], organismo: [102, 632, 1040, 572, 54],
        numero_lt: [585, 1005, 1150, 969, 104],   // lejos de los títulos: más margen
      },
    },
  };

  const DIGITOS = "0123456789", LETRAS = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";
  const CODIGO = LETRAS + DIGITOS;

  /* Qué es cada campo: etiqueta para la pantalla, lista de caracteres permitidos al leerlo y tipo. */
  const CAMPOS = {
    licencia: { etiqueta: "Licencia de tránsito No.", tipo: "numero", largo: [10, 11], permitidos: DIGITOS },
    placa: { etiqueta: "Placa", tipo: "placa", permitidos: CODIGO, clave: true },
    marca: { etiqueta: "Marca", tipo: "texto" },
    linea: { etiqueta: "Línea", tipo: "texto" },
    modelo: { etiqueta: "Modelo", tipo: "anio", permitidos: DIGITOS },
    cilindraje: { etiqueta: "Cilindraje", tipo: "numero", largo: [3, 4], permitidos: DIGITOS + "." },
    color: { etiqueta: "Color", tipo: "texto" },
    servicio: { etiqueta: "Servicio", tipo: "lista", lista: ["PARTICULAR", "PUBLICO", "OFICIAL", "DIPLOMATICO", "ESPECIAL"] },
    clase: { etiqueta: "Clase", tipo: "lista", lista: ["AUTOMOVIL", "CAMIONETA", "CAMPERO", "MOTOCICLETA", "MOTOCARRO", "CUATRIMOTO", "MICROBUS", "BUSETA", "BUS", "CAMION", "VOLQUETA", "TRACTOCAMION"] },
    carroceria: { etiqueta: "Carrocería", tipo: "texto", sugeridos: ["SEDAN", "HATCHBACK", "HATCH BACK", "WAGON", "STATION WAGON", "DOBLE CABINA", "PICKUP", "PICK UP", "COUPE", "CONVERTIBLE", "FURGON", "CABINADO", "MINIVAN", "SUV", "SPORT BACK", "FASTBACK", "CAMPERO"] },
    combustible: { etiqueta: "Combustible", tipo: "texto", sugeridos: ["GASOLINA", "DIESEL", "ACPM", "ELECTRICO", "HIBRIDO", "GAS NATURAL", "GASOLINA GAS", "GASOLINA ELECTRICO", "HIBRIDO GASOLINA", "DIESEL ELECTRICO"] },
    capacidad: { etiqueta: "Capacidad", tipo: "numero", largo: [1, 2], permitidos: DIGITOS },
    motor: { etiqueta: "Número de motor", tipo: "codigo", permitidos: CODIGO + "-*", clave: true },
    vin: { etiqueta: "VIN", tipo: "vin", permitidos: CODIGO + "*", clave: true },
    serie: { etiqueta: "Número de serie", tipo: "vin", permitidos: CODIGO + "*", clave: true },
    chasis: { etiqueta: "Número de chasis", tipo: "vin", permitidos: CODIGO + "*", clave: true },
    propietario: { etiqueta: "Propietario", tipo: "texto", clave: true },
    identificacion: { etiqueta: "Identificación", tipo: "documento", permitidos: DIGITOS + "CENIT. ", clave: true },
    restriccion: { etiqueta: "Restricción de movilidad", tipo: "libre" },
    blindaje: { etiqueta: "Blindaje", tipo: "libre" },
    potencia: { etiqueta: "Potencia (HP)", tipo: "numero", largo: [2, 4], permitidos: DIGITOS },
    declaracion: { etiqueta: "Declaración de importación", tipo: "numero", largo: [8, 20], permitidos: DIGITOS },
    fecha_importacion: { etiqueta: "Fecha de importación", tipo: "fecha", permitidos: DIGITOS + "/" },
    puertas: { etiqueta: "Puertas", tipo: "numero", largo: [1, 1], permitidos: DIGITOS },
    limitacion: { etiqueta: "Limitación a la propiedad (prenda)", tipo: "libre", clave: true },
    fecha_matricula: { etiqueta: "Fecha de matrícula", tipo: "fecha", permitidos: DIGITOS + "/" },
    fecha_expedicion: { etiqueta: "Fecha de expedición", tipo: "fecha", permitidos: DIGITOS + "/" },
    fecha_vencimiento: { etiqueta: "Fecha de vencimiento", tipo: "libre" },
    organismo: { etiqueta: "Organismo de tránsito", tipo: "texto", clave: true },
    numero_lt: { etiqueta: "No. de la lámina", tipo: "lt", permitidos: "LT" + DIGITOS },
  };

  /* ---------- Operaciones de imagen ---------- */

  /* Giro en sentido horario. Los múltiplos de 90 son exactos; otro ángulo agranda el lienzo. */
  function girar(img, grados) {
    grados = ((grados % 360) + 360) % 360;
    if (!grados) return img;
    if (grados % 90) {
      const a = (grados * Math.PI) / 180, c = Math.cos(a), n = Math.sin(a);
      const W = Math.round(Math.abs(img.w * c) + Math.abs(img.h * n)), H = Math.round(Math.abs(img.w * n) + Math.abs(img.h * c));
      return remuestrear(img, W, H, (x, y) => {
        const dx = x - W / 2, dy = y - H / 2;
        return [c * dx + n * dy + img.w / 2, -n * dx + c * dy + img.h / 2];
      });
    }
    const { w, h, d } = img, ancho = grados === 180 ? w : h, alto = grados === 180 ? h : w;
    const o = new Uint8Array(w * h);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const [X, Y] = grados === 90 ? [h - 1 - y, x] : grados === 180 ? [w - 1 - x, h - 1 - y] : [y, w - 1 - x];
      o[Y * ancho + X] = d[y * w + x];
    }
    return { w: ancho, h: alto, d: o };
  }

  const cubica = (p0, p1, p2, p3, t) => p1 + 0.5 * t * (p2 - p0 + t * (2 * p0 - 5 * p1 + 4 * p2 - p3 + t * (3 * (p1 - p2) + p3 - p0)));

  /* Valor de la imagen en un punto no entero (interpolación bicúbica). */
  function muestra(img, x, y) {
    const { w, h, d } = img;
    const x1 = Math.floor(x), y1 = Math.floor(y), tx = x - x1, ty = y - y1;
    const px = (i, j) => d[(j < 0 ? 0 : j >= h ? h - 1 : j) * w + (i < 0 ? 0 : i >= w ? w - 1 : i)];
    const f = [0, 0, 0, 0];
    for (let k = 0; k < 4; k++) {
      const j = y1 + k - 1;
      f[k] = cubica(px(x1 - 1, j), px(x1, j), px(x1 + 1, j), px(x1 + 2, j), tx);
    }
    const v = cubica(f[0], f[1], f[2], f[3], ty);
    return v < 0 ? 0 : v > 255 ? 255 : v;
  }

  /* Nueva imagen de w×h en la que cada píxel sale del punto de la foto que diga `aFoto(x, y)`. */
  function remuestrear(img, w, h, aFoto) {
    const d = new Uint8Array(w * h);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const [X, Y] = aFoto(x, y);
      d[y * w + x] = X < -1 || Y < -1 || X > img.w || Y > img.h ? 255 : muestra(img, X, Y);
    }
    return { w, h, d };
  }

  function escalar(img, k) {
    return remuestrear(img, Math.round(img.w * k), Math.round(img.h * k), (x, y) => [(x + 0.5) / k - 0.5, (y + 0.5) / k - 0.5]);
  }

  /* Estira el contraste: el 1 % más oscuro pasa a negro y el 15 % más claro a blanco. */
  function contraste(img, bajo = 0.01, alto = 0.85) {
    const h = new Array(256).fill(0);
    for (const v of img.d) h[v]++;
    const corte = (p) => { let a = 0; for (let i = 0; i < 256; i++) { a += h[i]; if (a >= p * img.d.length) return i; } return 255; };
    const a = corte(bajo), b = Math.max(a + 30, corte(alto));
    return { w: img.w, h: img.h, d: img.d.map((v) => Math.max(0, Math.min(255, Math.round((v - a) * 255 / (b - a))))) };
  }

  /* Realce de bordes (máscara de enfoque con una media de 3×3). */
  function enfocar(img, fuerza = 1.2) {
    const { w, h, d } = img, o = new Uint8Array(d);
    for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) {
      const i = y * w + x;
      const m = (d[i - w - 1] + d[i - w] + d[i - w + 1] + d[i - 1] + d[i] + d[i + 1] + d[i + w - 1] + d[i + w] + d[i + w + 1]) / 9;
      o[i] = Math.max(0, Math.min(255, Math.round(d[i] + fuerza * (d[i] - m))));
    }
    return { w, h, d: o };
  }

  /* Blanco y negro con el umbral de Otsu. */
  function binarizar(img) {
    const h = new Array(256).fill(0);
    let suma = 0;
    for (const v of img.d) { h[v]++; suma += v; }
    let n0 = 0, s0 = 0, mejor = -1, umbral = 127;
    for (let t = 0; t < 256; t++) {
      n0 += h[t]; s0 += t * h[t];
      const n1 = img.d.length - n0;
      if (!n0 || !n1) continue;
      const entre = n0 * n1 * (s0 / n0 - (suma - s0) / n1) ** 2;
      if (entre > mejor) { mejor = entre; umbral = t; }
    }
    return { w: img.w, h: img.h, d: img.d.map((v) => (v > umbral ? 255 : 0)) };
  }

  function conMargen(img, m) {
    const w = img.w + 2 * m, h = img.h + 2 * m, d = new Uint8Array(w * h).fill(255);
    for (let y = 0; y < img.h; y++) d.set(img.d.subarray(y * img.w, (y + 1) * img.w), (y + m) * w + m);
    return { w, h, d };
  }

  /* La imagen como archivo BMP de grises: es lo que se le entrega al lector de texto (codificarla así es
     inmediato; pasar por un canvas tarda hasta 1 s por recorte). */
  function aBMP({ w, h, d }) {
    const fila = (w + 3) & ~3, inicio = 54 + 1024, b = new Uint8Array(inicio + fila * h), v = new DataView(b.buffer);
    b[0] = 66; b[1] = 77;
    const pon = (pos, n) => v.setUint32(pos, n, true);
    pon(2, b.length); pon(10, inicio); pon(14, 40); pon(18, w); pon(22, h); v.setUint16(26, 1, true); v.setUint16(28, 8, true);
    pon(34, fila * h); pon(38, 11811); pon(42, 11811);                       // 300 ppp
    for (let i = 0; i < 256; i++) pon(54 + i * 4, i * 0x010101);
    for (let y = 0; y < h; y++) b.set(d.subarray(y * w, (y + 1) * w), inicio + (h - 1 - y) * fila);
    return b;
  }

  /* ---------- Geometría: dónde está la tarjeta en la foto ---------- */

  /* Resuelve A·x = b (eliminación de Gauss con pivote). */
  function resolver(A, b) {
    const n = b.length, M = A.map((f, i) => [...f, b[i]]);
    for (let c = 0; c < n; c++) {
      let p = c;
      for (let f = c + 1; f < n; f++) if (Math.abs(M[f][c]) > Math.abs(M[p][c])) p = f;
      if (Math.abs(M[p][c]) < 1e-10) return null;
      [M[c], M[p]] = [M[p], M[c]];
      for (let f = 0; f < n; f++) if (f !== c) {
        const k = M[f][c] / M[c][c];
        for (let j = c; j <= n; j++) M[f][j] -= k * M[c][j];
      }
    }
    return M.map((f, i) => f[n] / f[i]);
  }

  /* Transformación plantilla -> foto por mínimos cuadrados. `grados`: 4 = giro+escala, 6 = afín, 8 = perspectiva.
     pares: [[xPlantilla, yPlantilla, xFoto, yFoto]]. Devuelve la función (x, y) -> [X, Y]. */
  function ajustar(pares, grados) {
    const E = 1000;   // se trabaja en miles para que las cuentas sean estables
    const filas = [], b = [];
    for (const [x0, y0, X0, Y0] of pares) {
      const x = x0 / E, y = y0 / E, X = X0 / E, Y = Y0 / E;
      if (grados === 4) { filas.push([x, -y, 1, 0], [y, x, 0, 1]); }
      else if (grados === 6) { filas.push([x, y, 1, 0, 0, 0], [0, 0, 0, x, y, 1]); }
      else { filas.push([x, y, 1, 0, 0, 0, -x * X, -y * X], [0, 0, 0, x, y, 1, -x * Y, -y * Y]); }
      b.push(X, Y);
    }
    const n = filas[0].length;
    const AtA = Array.from({ length: n }, (_, i) => Array.from({ length: n }, (_, j) => filas.reduce((s, f) => s + f[i] * f[j], 0)));
    const Atb = Array.from({ length: n }, (_, i) => filas.reduce((s, f, k) => s + f[i] * b[k], 0));
    const p = resolver(AtA, Atb);
    if (!p) return null;
    return (x0, y0) => {
      const x = x0 / E, y = y0 / E;
      if (grados === 4) return [(p[0] * x - p[1] * y + p[2]) * E, (p[1] * x + p[0] * y + p[3]) * E];
      if (grados === 6) return [(p[0] * x + p[1] * y + p[2]) * E, (p[3] * x + p[4] * y + p[5]) * E];
      const k = p[6] * x + p[7] * y + 1;
      return [(p[0] * x + p[1] * y + p[2]) / k * E, (p[3] * x + p[4] * y + p[5]) / k * E];
    };
  }

  const dist = (f, [x, y, X, Y]) => { const [a, b] = f(x, y); return Math.hypot(a - X, b - Y); };

  /* Palabras leídas -> pares (título de la plantilla, posición en la foto). */
  function buscarAnclas(palabras, plantilla) {
    const nombres = Object.keys(plantilla.anclas);
    const hallados = {};
    for (const p of palabras) {
      for (const parte of T.norm(p.texto).split(" ")) {
        if (parte.length < 4) continue;
        let mejor = null, nota = 0;
        for (const n of nombres) {
          // admite el título pegado a otra palabra ("LICENCIADE") o con un error de lectura
          const s = parte === n ? 1 : (n.length >= 6 && parte.startsWith(n) && parte.length <= n.length + 2) ? 0.9 : T.similitud(parte, n);
          if (s > nota) { nota = s; mejor = n; }
        }
        if (mejor && nota >= 0.8) (hallados[mejor] ||= []).push([...plantilla.anclas[mejor], p.x, p.y, nota]);
      }
    }
    return Object.values(hallados).flat();
  }

  /* Ajuste que ignora los títulos mal ubicados: prueba parejas de anclas y se queda con la posición en la
     que coinciden más. Devuelve { f, buenos, grados } o null. */
  function ubicar(pares) {
    if (pares.length < 3) return null;
    let mejor = null;
    for (let i = 0; i < pares.length; i++) for (let j = i + 1; j < pares.length; j++) {
      if (Math.hypot(pares[i][0] - pares[j][0], pares[i][1] - pares[j][1]) < 150) continue;
      const f = ajustar([pares[i], pares[j]], 4);
      if (!f) continue;
      const escala = Math.hypot(f(1000, 0)[0] - f(0, 0)[0], f(1000, 0)[1] - f(0, 0)[1]) / 1000;
      const buenos = pares.filter((p) => dist(f, p) < 55 * escala);
      if (!mejor || buenos.length > mejor.buenos.length) mejor = { f, buenos, escala };
    }
    if (!mejor || mejor.buenos.length < 3) return null;
    let { f, buenos, escala } = mejor, grados = 4;
    const extension = (k) => Math.max(...buenos.map((p) => p[k])) - Math.min(...buenos.map((p) => p[k]));
    for (let vuelta = 0; vuelta < 3; vuelta++) {
      // con más títulos bien repartidos se corrige también la inclinación y la perspectiva
      grados = buenos.length >= 9 && extension(0) > 800 && extension(1) > 350 ? 8
        : buenos.length >= 5 && extension(0) > 500 && extension(1) > 200 ? 6 : 4;
      const g = ajustar(buenos, grados);
      if (!g) break;
      f = g;
      const nuevos = pares.filter((p) => dist(f, p) < 30 * escala);
      if (nuevos.length >= 3) buenos = nuevos;
    }
    const error = buenos.reduce((s, p) => s + dist(f, p), 0) / buenos.length / escala;
    return { f, buenos: buenos.length, grados, escala, error };
  }

  /* Recorta la línea de un campo ya enderezada, con `altoSalida` px de alto. */
  function recortar(img, f, [x0, y0, x1, y1, alto], altoSalida) {
    const largo = Math.hypot(x1 - x0, y1 - y0), ux = (x1 - x0) / largo, uy = (y1 - y0) / largo;
    const k = altoSalida / alto, w = Math.round(largo * k);
    return remuestrear(img, w, altoSalida, (x, y) => {
      const a = x / k, b = y / k - alto / 2;
      return f(x0 + ux * a - uy * b, y0 + uy * a + ux * b);
    });
  }

  /* ---------- Validaciones ---------- */

  const A_NUMERO = { O: "0", Q: "0", D: "0", I: "1", L: "1", Z: "2", S: "5", G: "6", T: "7", B: "8" };
  const VALOR_VIN = { A: 1, B: 2, C: 3, D: 4, E: 5, F: 6, G: 7, H: 8, J: 1, K: 2, L: 3, M: 4, N: 5, P: 7, R: 9, S: 2, T: 3, U: 4, V: 5, W: 6, X: 7, Y: 8, Z: 9 };
  const PESOS_VIN = [8, 7, 6, 5, 4, 3, 2, 10, 0, 9, 8, 7, 6, 5, 4, 3, 2];
  const CONFUSOS = { 5: "S", S: "5", 8: "B", B: "8", 6: "G", G: "6", 2: "Z", Z: "2", 0: "D", D: "0", 1: "L", L: "1", V: "U", U: "V", M: "N", N: "M", 3: "8", E: "F", F: "E" };

  /* Dígito de control de la posición 9 (obligatorio en vehículos fabricados en Norteamérica: VIN que
     empieza por 1 a 5; en otras regiones muchos fabricantes no lo usan). */
  function digitoVIN(vin) {
    if (vin.length !== 17) return null;
    let s = 0;
    for (let i = 0; i < 17; i++) {
      const c = vin[i], v = /\d/.test(c) ? Number(c) : VALOR_VIN[c];
      if (v === undefined) return null;
      s += v * PESOS_VIN[i];
    }
    return s % 11 === 10 ? "X" : String(s % 11);
  }
  const controlVIN = (vin) => vin.length === 17 && digitoVIN(vin) === vin[8];

  /* Reglas fijas de un VIN: no usa I, O ni Q, y sus últimos 4 caracteres son números. */
  function corregirVIN(t) {
    let v = t.replace(/[IOQ]/g, (c) => (c === "I" ? "1" : "0"));
    if (v.length === 17) v = v.slice(0, 13) + [...v.slice(13)].map((c) => A_NUMERO[c] || c).join("");
    return v;
  }

  function fechaValida(t) {
    const m = String(t).match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
    if (!m) return false;
    const [, d, mes, a] = m.map(Number);
    const f = new Date(a, mes - 1, d);
    return a >= 1950 && a <= 2100 && f.getDate() === d && f.getMonth() === mes - 1;
  }

  /* Texto de una lectura -> valor con el formato del campo, o null si no puede ser ese campo. */
  function normalizar(id, texto) {
    const c = CAMPOS[id];
    const limpio = String(texto ?? "").normalize("NFD").replace(/[̀-ͯ]/g, "").toUpperCase().replace(/\s+/g, " ").trim();
    if (!limpio) return null;
    const pegado = limpio.replace(/[^A-Z0-9]/g, "");
    switch (c.tipo) {
      case "numero": {
        const d = limpio.replace(/\D/g, "");
        return d.length >= c.largo[0] && d.length <= c.largo[1] ? d : null;
      }
      case "anio": { const m = pegado.match(/(19[5-9]\d|20[0-3]\d)/); return m ? m[1] : null; }
      case "placa": {
        const p = T.normalizarPlaca(pegado);
        return p.seguro ? p.placa : null;
      }
      case "vin": {
        const v = corregirVIN(pegado);
        return v.length >= 11 && v.length <= 19 && /\d{3}/.test(v) ? v : null;
      }
      case "codigo": {
        const v = limpio.replace(/[^A-Z0-9-]/g, "");
        return v.length >= 5 && v.length <= 20 && /\d{3}/.test(v) ? v : null;
      }
      case "fecha": {
        const d = limpio.replace(/\D/g, "");
        const f = d.length === 8 ? `${d.slice(0, 2)}/${d.slice(2, 4)}/${d.slice(4)}` : null;
        return f && fechaValida(f) ? f : null;
      }
      case "documento": {
        const grupos = limpio.replace(/[.,]/g, "").match(/\d{5,12}/g);
        return grupos ? grupos.sort((a, b) => b.length - a.length)[0] : null;
      }
      case "lt": { const m = pegado.match(/LT(\d{11})/); return m ? "LT" + m[1] : null; }   // siempre 11 dígitos
      case "lista": {
        const t = T.norm(limpio).split(" ");
        const hit = c.lista.find((x) => t.includes(x)) || c.lista.find((x) => t.some((y) => T.similitud(y, x) > 0));
        return hit || null;
      }
      case "libre": {
        // "******" en la tarjeta = sin dato. Solo se toma como texto si hay palabras de verdad.
        const palabras = T.norm(limpio).split(" ").filter((p) => /^[A-Z]{4,}$/.test(p) && /[AEIOU]/.test(p));
        return palabras.length ? T.norm(limpio) : null;
      }
      default: {
        const t = T.norm(limpio).split(" ").filter((p, i, a) => p.length > 1 || (i > 0 && i < a.length - 1) || /\d/.test(p)).join(" ");
        if (t.length < 3) return null;
        if (c.sugeridos) {
          const hit = c.sugeridos.find((x) => x === t) || c.sugeridos.find((x) => T.similitud(x.replace(/ /g, ""), t.replace(/ /g, "")) > 0);
          if (hit) return hit;
        }
        return t;
      }
    }
  }

  /* ---------- Votación ---------- */

  /* lecturas: [{ valor, peso }] -> { valor, acuerdo (0-1), n } */
  function votar(lecturas) {
    const suma = {};
    for (const l of lecturas) suma[l.valor] = (suma[l.valor] || 0) + l.peso;
    const orden = Object.keys(suma).sort((a, b) => suma[b] - suma[a]);
    if (!orden.length) return { valor: null, acuerdo: 0, n: 0 };
    const total = lecturas.reduce((s, l) => s + l.peso, 0);
    return { valor: orden[0], acuerdo: suma[orden[0]] / total, n: lecturas.filter((l) => l.valor === orden[0]).length };
  }

  /* Códigos: primero se decide el largo y luego se vota carácter por carácter.
     `acuerdo` = el del carácter más discutido. */
  function votarPorCaracter(lecturas) {
    if (!lecturas.length) return { valor: null, acuerdo: 0, n: 0, dudosas: [] };
    const largo = Number(votar(lecturas.map((l) => ({ valor: String(l.valor.length), peso: l.peso }))).valor);
    const iguales = lecturas.filter((l) => l.valor.length === largo);
    let valor = "", peor = 1;
    const dudosas = [], opciones = [];
    for (let i = 0; i < largo; i++) {
      const v = votar(iguales.map((l) => ({ valor: l.valor[i], peso: l.peso })));
      valor += v.valor; peor = Math.min(peor, v.acuerdo);
      opciones.push(new Set(iguales.map((l) => l.valor[i])));
      if (v.acuerdo < 0.75) dudosas.push(i);
    }
    return { valor, acuerdo: peor, n: iguales.length, dudosas, opciones };
  }

  /* VIN: si empieza por 1-5 el dígito de control debe cuadrar; si no cuadra, se busca un único cambio entre
     caracteres que el OCR confunde (o que alguna lectura vio) con el que sí cuadre. */
  function resolverVIN(lecturas) {
    const v = votarPorCaracter(lecturas);
    if (!v.valor) return { ...v, control: null };
    if (v.valor.length !== 17) return { ...v, control: null };
    if (controlVIN(v.valor)) return { ...v, control: true };
    if (!/^[1-5]/.test(v.valor)) return { ...v, control: null };
    const arreglos = new Set();
    for (let i = 0; i < 17; i++) {
      const alternativas = new Set([...(v.opciones[i] || []), CONFUSOS[v.valor[i]]].filter((c) => c && c !== v.valor[i]));
      for (const c of alternativas) {
        const t = v.valor.slice(0, i) + c + v.valor.slice(i + 1);
        if (!/[IOQ]/.test(t) && controlVIN(t)) arreglos.add(t);
      }
    }
    // si hay varios arreglos posibles, solo vale uno que alguna lectura haya visto en ese punto
    let validos = [...arreglos];
    if (validos.length > 1) {
      const vistos = validos.filter((t) => [...t].every((c, i) => c === v.valor[i] || v.opciones[i].has(c)));
      if (vistos.length) validos = vistos;
    }
    if (validos.length !== 1) return { ...v, control: false };
    const adivinado = [...validos[0]].some((c, i) => c !== v.valor[i] && !v.opciones[i].has(c));
    return { ...v, valor: validos[0], control: true, adivinado };
  }

  /* Junta las lecturas de cada campo y decide el valor y su estado. */
  function decidir(id, lecturas) {
    const c = CAMPOS[id];
    /* Campos que casi siempre son "******": solo se muestra un texto si dos lecturas coinciden en él
       (los asteriscos salen distintos cada vez). Nunca se dan por buenos ni por vacíos sin confirmar. */
    if (c.tipo === "libre") {
      const v = votar(lecturas);
      return v.n >= (id === "limitacion" ? 2 : 3)
        ? { valor: v.valor, estado: "revisar", nota: "La tarjeta tiene texto aquí: compáralo con el recorte." }
        : { valor: null, estado: "vacio", nota: "No se distingue texto (suele ser ******). Confírmalo en el recorte." };
    }
    if (!lecturas.length) return { valor: null, estado: "falta", nota: "No se pudo leer." };
    if (c.tipo === "codigo") {
      const v = votarPorCaracter(lecturas);
      const ok = v.n >= 3 && v.acuerdo >= 0.75;
      return { valor: v.valor, estado: ok ? "ok" : "revisar", nota: ok ? "" : "Las lecturas no coinciden en todos los caracteres." };
    }
    const v = votar(lecturas);
    const cifras = ["numero", "documento", "fecha", "placa", "lt", "anio"].includes(c.tipo);
    const ok = v.n >= (cifras ? 3 : 2) && v.acuerdo >= (c.clave || cifras ? 0.8 : 0.6);
    return { valor: v.valor, estado: ok ? "ok" : "revisar", nota: ok ? "" : "Las lecturas no coinciden." };
  }

  /* VIN, serie y chasis suelen ser el mismo número impreso tres veces: si se parecen, se votan juntos. */
  function cruzarVIN(lecturas) {
    const ids = ["vin", "serie", "chasis"];
    const propio = Object.fromEntries(ids.map((id) => [id, resolverVIN(lecturas[id] || [])]));
    // la referencia sale de las lecturas con forma de VIN (17 caracteres), si las hay
    const todas = ids.flatMap((id) => lecturas[id] || []), de17 = todas.filter((l) => l.valor.length === 17);
    const base = resolverVIN(de17.length ? de17 : todas);
    const salida = {};
    for (const id of ids) {
      const p = propio[id];
      const parecido = !p.valor || (base.valor && T.lev(p.valor, base.valor) <= 6);
      const r = parecido ? base : p;
      if (!r.valor) { salida[id] = { valor: null, estado: "falta", nota: "No se pudo leer." }; continue; }
      const coinciden = ids.filter((o) => propio[o].valor === r.valor).length;
      let estado = "revisar", nota = "";
      // esta impresión se leyó, con seguridad, distinta de las otras: no se tapa con el consenso
      const discrepa = p.valor && p.valor !== r.valor && p.valor.length === 17 && p.n >= 3 && p.acuerdo >= 0.75;
      if (r.valor.length !== 17) nota = "Un VIN tiene 17 caracteres: compáralo.";
      else if (discrepa) nota = "Esta impresión se leyó distinta de las otras: compara las tres.";
      else if (r.control === true && r.adivinado) nota = "Se ajustó un carácter con el dígito de control: confírmalo.";
      else if (r.control === true && (coinciden >= 2 || (coinciden >= 1 && r.acuerdo >= 0.6))) { estado = "ok"; nota = "Dígito de control correcto."; }
      else if (r.control === false) nota = "El dígito de control no cuadra: revisa cada carácter.";
      else if (coinciden >= 2 && r.acuerdo >= 0.7) { estado = "ok"; nota = `Coincide en ${coinciden} de las 3 impresiones.`; }
      else nota = "Revisa cada carácter contra el recorte.";
      salida[id] = { valor: r.valor, estado, nota, compartido: parecido };
    }
    return salida;
  }

  /* Comprobaciones entre campos: lo que no cuadra baja a "revisar" con la explicación. */
  function revisarCoherencia(c) {
    const dudar = (id, nota) => { if (c[id] && c[id].valor) { c[id].estado = "revisar"; c[id].nota = nota; } };
    const orden = (f) => (f ? f.split("/").reverse().join("") : null);
    const [imp, mat, exp] = ["fecha_importacion", "fecha_matricula", "fecha_expedicion"].map((i) => orden(c[i] && c[i].valor));
    if (imp && mat && imp > mat) dudar("fecha_importacion", "La importación aparece después de la matrícula.");
    if (mat && exp && mat > exp) dudar("fecha_expedicion", "La expedición aparece antes de la matrícula.");
    const modelo = c.modelo && Number(c.modelo.valor);
    if (modelo && mat && modelo > Number(mat.slice(0, 4)) + 1) dudar("modelo", "El modelo no cuadra con la fecha de matrícula.");
    // posición 10 del VIN = año modelo (confiable en vehículos fabricados en Norteamérica)
    const vin = c.vin && c.vin.valor;
    if (modelo && vin && vin.length === 17 && /^[1-5]/.test(vin) && modelo >= 2010 && modelo <= 2030) {
      const codigo = "ABCDEFGHJKLMNPRSTVWXY"[modelo - 2010];
      if (vin[9] !== codigo) dudar("modelo", `El VIN indica otro año modelo (posición 10 = ${vin[9]}).`);
    }
    return c;
  }

  /* "STRIA DE TTOYTTE MCPAL CALI" -> "CALI" */
  function ciudadDeOrganismo(texto) {
    const r = T.interpretarReverso("ORGANISMO\n" + (texto || ""));
    return r.ciudad || null;
  }

  /* ---------- El proceso completo ---------- */

  /* Los tres filtros con los que se lee cada recorte, a dos tamaños. */
  const VARIANTES = [
    { alto: 64, filtro: (i) => contraste(i) },
    { alto: 80, filtro: (i) => enfocar(contraste(i)) },
    { alto: 96, filtro: (i) => contraste(i, 0.02, 0.75) },
    { alto: 72, filtro: (i) => binarizar(enfocar(contraste(i), 0.8)) },
  ];

  /* Busca la tarjeta en la foto y dice qué lado es. Se lee en modo "texto disperso" (encuentra los títulos
     aunque el fondo estorbe). Si la foto está torcida, de lado o al revés, se endereza y se busca otra vez:
     primero con el ángulo que indiquen los pocos títulos encontrados y después probando giros. */
  async function localizar(foto, ocr, avance) {
    const cola = [0, 90, 270, 180, -9, 9, -18, 18], probados = [];
    let mejor = null, textoDerecho = "";
    while (cola.length) {
      const giro = cola.shift();
      if (probados.some((g) => Math.abs(((giro - g + 540) % 360) - 180) < 3)) continue;
      probados.push(giro);
      avance(probados.length === 1 ? "Buscando la tarjeta…" : "Buscando la tarjeta (enderezando la foto)…");
      const img = girar(foto, giro);
      const k = Math.min(3.5, 2800 / Math.max(img.w, img.h));
      const r = await ocr(contraste(escalar(img, k)), { disperso: true });
      const palabras = r.palabras.map((p) => ({ texto: p.texto, x: p.x / k, y: p.y / k }));
      if (!giro) textoDerecho = r.texto;
      for (const lado of ["frente", "reverso"]) {
        const u = ubicar(buscarAnclas(palabras, PLANTILLAS[lado]));
        if (!u || (mejor && u.buenos <= mejor.u.buenos)) continue;
        mejor = { lado, u, img, giro, texto: r.texto };
        // inclinación que queda según los títulos: si es notoria, se prueba la foto ya enderezada
        const [a, b] = [u.f(0, 0), u.f(1000, 0)];
        const resto = (Math.atan2(b[1] - a[1], b[0] - a[0]) * 180) / Math.PI;
        if (Math.abs(resto) > 4 && u.buenos < 8) cola.unshift(giro - resto);
      }
      if (mejor && mejor.u.buenos >= 7) break;
    }
    return mejor || { lado: null, texto: textoDerecho };
  }

  /* Endereza la tarjeta completa, la vuelve a leer y afina la posición con los títulos ya nítidos. */
  async function enderezar(loc, ocr) {
    const p = PLANTILLAS[loc.lado], k = 1.4;
    const plana = remuestrear(loc.img, Math.round(p.ancho * k), Math.round(p.alto * k), (x, y) => loc.u.f(x / k, y / k));
    const nitida = contraste(plana, 0.01, 0.8);
    const r = await ocr(nitida, { disperso: true });
    // las posiciones se pasan de la tarjeta enderezada a la foto original
    const palabras = r.palabras.map((w) => { const [x, y] = loc.u.f(w.x / k, w.y / k); return { texto: w.texto, x, y }; });
    const u = ubicar(buscarAnclas(palabras, p));
    const mejora = u && (u.buenos > loc.u.buenos || (u.buenos === loc.u.buenos && u.error <= loc.u.error));
    // el frente se lee además renglón por renglón, que es lo que entiende el intérprete de texto completo
    const texto = loc.lado === "frente" ? (await ocr(nitida, {})).texto : r.texto;
    return { u: mejora ? u : loc.u, texto };
  }

  /* Una foto -> { lado, campos: {id: [lecturas]}, recortes: {id: imagen}, textos, tarjetaPx } */
  async function leerLado(foto, ocr, avance = () => {}) {
    const loc = await localizar(foto, ocr, avance);
    if (!loc.lado) return { lado: null, textos: [loc.texto] };
    avance("Enderezando la tarjeta…");
    const { u, texto } = await enderezar(loc, ocr);
    const p = PLANTILLAS[loc.lado];
    const lecturas = {}, recortes = {};
    const ids = Object.keys(p.campos);
    for (let n = 0; n < ids.length; n++) {
      const id = ids[n], c = CAMPOS[id], caja = p.campos[id];
      avance(`Leyendo campo ${n + 1} de ${ids.length}: ${c.etiqueta}…`);
      recortes[id] = recortar(loc.img, u.f, caja, 80);
      lecturas[id] = [];
      for (const v of VARIANTES) {
        // el alto de salida sigue al de la caja para que las letras queden del mismo tamaño en todos los campos
        const img = conMargen(v.filtro(recortar(loc.img, u.f, caja, Math.round(v.alto * caja[4] / 50))), 24);
        const r = await ocr(img, { linea: true, permitidos: c.permitidos || "" });
        const valor = normalizar(id, r.texto);
        if (valor) lecturas[id].push({ valor, peso: Math.max(0.1, r.confianza / 100) });
      }
    }
    // ancho de la tarjeta en píxeles de la foto: con menos de ~900 las letras pequeñas pierden detalle
    const [a, b] = [u.f(0, p.alto / 2), u.f(p.ancho, p.alto / 2)];
    return { lado: loc.lado, campos: lecturas, recortes, textos: [loc.texto, texto], tarjetaPx: Math.round(Math.hypot(b[0] - a[0], b[1] - a[1])), anclas: u.buenos };
  }

  /* Suma como lecturas adicionales lo que se entendió del texto completo (sin recortes). */
  function sumarTextoCompleto(lado, campos, textos, marcas) {
    for (const t of textos) {
      if (lado === "frente") {
        const d = T.interpretarOCR(t, marcas);
        if (!d.marca) continue;
        const p = d.propietario || {};
        const extra = {
          placa: d.placa, marca: d.marca, linea: d.linea, modelo: d.modelo, cilindraje: d.cilindraje_cc, color: d.color,
          servicio: d.servicio, clase: d.clase, carroceria: d.carroceria, combustible: d.combustible,
          capacidad: d.pasajeros, motor: d.motor, vin: d.vin, propietario: p.tokens && p.tokens.join(" "), identificacion: p.documento,
        };
        for (const [id, v] of Object.entries(extra)) {
          const valor = v ? normalizar(id, String(v)) : null;
          if (valor) (campos[id] ||= []).push({ valor, peso: 0.7 });
        }
      }
    }
    return campos;
  }

  /* Lo leído de los dos lados -> resultado por campo. */
  function combinar(lados, marcas) {
    const campos = {};
    for (const l of lados) {
      const lect = sumarTextoCompleto(l.lado, l.campos, l.textos, marcas);
      const cruzados = l.lado === "frente" ? cruzarVIN(lect) : {};
      for (const id of Object.keys(PLANTILLAS[l.lado].campos)) {
        let lecturas = lect[id] || [];
        if (id === "marca") {
          lecturas = lecturas.map((x) => { const m = T.elegirMarca(marcas, x.valor); return m ? { valor: m, peso: x.peso } : x; });
        }
        campos[id] = cruzados[id] || decidir(id, lecturas);
        if (id === "marca" && marcas.length && campos[id].valor && !marcas.includes(campos[id].valor)) {
          campos[id].estado = "revisar"; campos[id].nota = "La marca no está en las tablas del Ministerio.";
        }
        campos[id].lado = l.lado;
      }
    }
    return revisarCoherencia(campos);
  }

  /* El resultado por campo -> el mismo objeto de datos que usa la página. */
  function aTarjeta(c) {
    const v = (id) => (c[id] && c[id].valor) || null;
    const nombre = (v("propietario") || "").split(" ").filter((t) => /^[A-Z]+$/.test(t));
    return {
      es_tarjeta: true, placa: v("placa"), marca: v("marca"), linea: v("linea"), modelo: v("modelo") ? Number(v("modelo")) : null,
      cilindraje_cc: v("cilindraje") ? Number(v("cilindraje")) : null, clase: v("clase"), carroceria: v("carroceria"),
      combustible: v("combustible"), servicio: v("servicio"), pasajeros: v("capacidad") ? Number(v("capacidad")) : null,
      color: v("color"), motor: v("motor"), vin: v("vin"), chasis: v("chasis") || v("vin"), potencia: v("potencia"),
      ciudad_matricula: ciudadDeOrganismo(v("organismo")), organismo_transito: v("organismo"),
      propietario: nombre.length >= 2 ? { tokens: nombre, documento: v("identificacion"), ...T.separarNombre(nombre) }
        : v("identificacion") ? { documento: v("identificacion") } : null,
      dudas: [],
    };
  }

  const api = { PLANTILLAS, CAMPOS, aBMP, girar, escalar, remuestrear, contraste, enfocar, binarizar, recortar, ajustar,
    buscarAnclas, ubicar, digitoVIN, controlVIN, corregirVIN, fechaValida, normalizar, votar, votarPorCaracter,
    resolverVIN, cruzarVIN, decidir, revisarCoherencia, ciudadDeOrganismo, leerLado, combinar, aTarjeta };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else raiz.Lectura = api;
})(typeof window !== "undefined" ? window : globalThis);
