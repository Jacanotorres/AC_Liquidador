# AC Liquidador — documentos y cotización de vehículos

Página para concesionarios que lee la tarjeta de propiedad con dos fotos y llena los documentos de la
operación (FUN, compraventa y contrato de mandato). También sabe cotizar y calcular el impuesto vehicular con
la base gravable oficial del Ministerio de Transporte (tablas guardadas en Supabase y tarifas del decreto de
Hacienda); **esa parte está oculta por ahora**.

## Cómo se usa (3 pasos)

1. **Vehículo.** Sube las dos fotos de la tarjeta de propiedad (frente y reverso, tocando o arrastrando) y
   revisa lo leído. Sin fotos, el botón de abajo lleva a escribir los datos a mano.
2. **Documentos.** Elige el documento (FUN, compraventa o contrato de mandato), mira la vista previa y
   descárgalo en Excel o en PDF. Cada uno sale por separado y se llena solo. Se ve cuántos campos faltan por
   grupo.
3. **Cartas.** Arma la carta de responsabilidad o la de venta sin garantía, y la descarga en PDF o en Word.

Arriba, un resumen con el vehículo queda a la vista en todos los pasos; "Empezar de nuevo" borra la operación.

## Mostrar u ocultar la cotización

En `CONFIG`, al inicio del script de `index.html`:

```js
cotizacion: false,   // true: vuelve el paso de cotización
```

Con `false` (como está ahora) no se muestran el paso de cotización, la selección del vehículo a mano, las
versiones del Ministerio ni los detalles que solo sirven para cotizar; tampoco se busca el vehículo en las
tablas, así que una tarjeta de cualquier clase sirve para llenar documentos. Supabase solo se usa para la lista
de marcas, que afina la lectura; si no responde, la tarjeta se lee igual. Con `true` la página vuelve a tener
cuatro pasos (vehículo, cotización, documentos y cartas). El código de la cotización no se borró.

## Apariencia

Formal y en escala de grises: superficies planas, líneas finas y títulos con serifa, en modo oscuro o claro
según el sistema. El logo se muestra a una tinta. Como no hay color, los estados se distinguen por la forma:
lo que falta por revisar lleva borde grueso y etiqueta rellena con "!", lo verificado una etiqueta de
contorno con "✓", y los campos sin verificar de los documentos, borde punteado.

## Archivos

| Ruta | Qué es |
|---|---|
| `index.html` | La página y su lógica. Configurar `CONFIG` al inicio del script. |
| `cotizacion.js` | Cuentas de la cotización para cada rol del concesionario (sin pantalla, se prueba en Node). |
| `lectura.js` | Lee la tarjeta campo por campo desde las 2 fotos, vota y valida. |
| `tarjeta.js` | Interpreta el texto de la tarjeta y la busca en las tablas del Ministerio. |
| `formatos.js` | Llena la hoja Datos Basicos y deja un Excel por documento. |
| `cartas.js` | Texto de las dos cartas; arma sus páginas, el PDF y el Word. |
| `cartas-pantalla.js` | El paso de cartas: preguntas guiadas y la carta escribiéndose. |
| `hoja.js`, `dibujo.js` | Leen una hoja de la plantilla y la dibujan en PDF y en la vista previa. |
| `assets/` | Logo, íconos y `logo-runt.png` (copia en PNG del logo de RUNT del FUN). |
| `supabase-base-gravable.sql` | Tablas, políticas (solo lectura pública) y funciones `avaluo_marcas`, `avaluo_lineas`, `calcular_impuesto_vehicular`. |
| `datos/avaluo_vehiculos_2026.csv` | 16.090 líneas de vehículo con avalúos por año modelo, en pesos. |
| `plantillas/documentos-compra.xlsx` | Plantilla integrada de los formatos (hoy se usan FUN, compraventa y mandato), sin datos de personas. |
| `herramientas/extraer_tabla.py` | PDF de un anexo del Ministerio → CSV (requiere `pdfplumber`). |
| `herramientas/preparar_csv.py` | Une los CSV de las tablas 1 a 9 en el CSV de carga. |
| `herramientas/servidor_prueba.py` | Servidor local que imita Supabase sobre Postgres, para probar sin credenciales. |

## Puesta en marcha

1. Supabase → SQL Editor: pegar y ejecutar `supabase-base-gravable.sql`.
2. Table Editor → `avaluo_vehiculos` → Import: cargar `datos/avaluo_vehiculos_2026.csv`.
3. En `index.html`, completar `CONFIG`: `supabaseUrl`, `supabaseKey` (llave pública) y `concesionario`.
4. Publicar `index.html` en cualquier hosting estático.

## Lectura de la tarjeta de propiedad (2 fotos)

La página pide **dos fotos: frente y reverso** (cada una en su casilla; si llegan cambiadas se acomodan
solas, y si son del mismo lado lo dice). **Es gratis y no necesita llaves ni servidores:** el OCR
([Tesseract.js](https://github.com/naptha/tesseract.js)) corre en el navegador, las fotos no salen del
dispositivo y no se guardan. La primera vez descarga el lector (unos 15 MB, desde jsDelivr).

Cómo lee (`lectura.js`):

1. Busca en cada foto los títulos impresos (PLACA, MARCA, VIN, ORGANISMO…) y con ellos calcula dónde está la
   tarjeta, aunque esté inclinada, de lado o al revés.
2. La endereza, recorta **cada campo por separado** y lo lee cuatro veces con filtros distintos.
3. Vota las lecturas y las comprueba: dígito de control del VIN (cuando empieza por 1 a 5), VIN/serie/chasis
   entre sí, formato de placa, fechas reales y en orden, año modelo contra el VIN y listas de clase y servicio.
4. Muestra 30 datos, cada uno junto a su recorte y con estado: verificado, revisar o no leído. Lo que no
   queda verificado se confirma o se corrige, y pasa a los formatos (resaltado mientras esté pendiente).

- Los números exigen más coincidencias que las palabras. La limitación a la propiedad (prenda) y los demás
  campos que suelen venir con `******` **nunca** se dan por vacíos sin que la persona lo confirme.
- "Verificado" significa que las lecturas coinciden y pasan las comprobaciones, **no es una garantía**: antes
  de firmar hay que comparar placa, VIN y cédula con la tarjeta.
- Medición: en 10 versiones alteradas (giro, perspectiva, desenfoque, poca luz, ruido, de lado, al revés) de
  las 2 fotos de **una sola tarjeta real**, acertó 286 de 300 campos (95,3 %); la lectura anterior, 101. De 215
  campos marcados como verificados ninguno estaba mal. La plantilla se midió sobre esa misma tarjeta, así que
  falta confirmarlo con tarjetas de otros vehículos.
- Con la foto original de la cámara (no reenviada por WhatsApp), buena luz y la tarjeta llenando la foto, la
  lectura mejora. El código de barras del reverso no se usa: no se pudo decodificar en las fotos de prueba.
- `tarjeta.js` interpreta el texto completo (apoyo de la lectura por campos) y busca la línea en las tablas
  del Ministerio; siempre se muestran las opciones con su avalúo para confirmar.
- Si el OCR no sirve para una foto, el vehículo se elige a mano (marca, línea, año).
- Traspaso, tramitador y prenda vienen precargados con valores de ejemplo (`CONFIG.tramites`); en
  pantalla se pueden cambiar y el navegador los recuerda. El SOAT se digita por cotización.

## Documentos de compra (FUN, compraventa y contrato de mandato)

Los formatos vienen **integrados**: `plantillas/documentos-compra.xlsx` se incluye con la aplicación. En el
paso 3 hay una tarjeta por documento, cada una con **Vista previa**, **Excel** y **PDF**. No hay que subir
ningún archivo. Por ahora están estos tres; los otros formatos de la plantilla (mandato jurídico, doble
dueño, consignaciones) quedaron fuera a propósito.

- **Vista previa:** muestra las páginas tal como saldrán, antes de descargar.
- **PDF:** se dibuja directamente desde la hoja de la plantilla (columnas, celdas combinadas, bordes,
  negritas y subrayados, logos e imágenes), con las medidas de impresión del Excel (por ejemplo el FUN en
  horizontal a 75 % y 2 páginas). No pasa por Excel, así que puede haber pequeñas diferencias con lo que
  imprimiría Excel.
- **Excel:** un archivo con solo ese documento. Trae además la hoja "Datos Basicos" oculta para que las
  fórmulas sigan vivas: si cambias un dato ahí, el documento se actualiza.

Cómo se llenan: sube la foto de la tarjeta (frente y reverso), completa lo que no está en ella (dirección,
teléfono y ciudad del propietario; datos del comprador) y revisa los campos con borde punteado (placa, motor,
VIN, chasis, cédula): vienen del OCR, que los confunde, sobre todo con fotos pequeñas. En "Datos de la
empresa" se pueden poner el nombre, el representante y el NIT; vacíos, se usan los de la plantilla.

Detalles técnicos:

- `formatos.js` llena la hoja **Datos Basicos** editando el XML (sin librería de Excel, para no perder
  imágenes ni estilos) y `soloHoja` deja un Excel con un solo documento. Un campo vacío se escribe como texto
  vacío, no como celda vacía, porque en Excel una fórmula que apunta a una celda vacía muestra "0".
- `hoja.js` lee una hoja (anchos, alturas, combinadas, estilos, textos con formato, imágenes), calcula las
  fórmulas (referencias a Datos Basicos y a la misma hoja, y `TODAY()`) y arma las páginas. `dibujo.js` las
  pinta en un PDF (jsPDF) y en la vista previa (canvas) con las mismas instrucciones.
- El logo de RUNT del FUN viene en un formato (EMF) que los navegadores no dibujan: se usa una copia en PNG,
  `assets/logo-runt.png`, extraída de ese mismo archivo.
- Para agregar otro documento: sumar una entrada a `DOCUMENTOS` en `index.html` con el nombre de su hoja.
- La página debe servirse desde un servidor web (no con doble clic en `index.html`); al publicar, subir también
  `plantillas/`, `assets/` y todos los `.js` (incluidos `lectura.js` y `cotizacion.js`).

### Actualizar o cambiar los formatos

La plantilla integrada no tiene datos de personas: `herramientas/limpiar_plantilla.py` la prepara a partir
de tu Excel (vacía los datos de ejemplo, los valores guardados de las fórmulas y los metadatos del autor, y
verifica que no quede rastro):

```bash
python herramientas/limpiar_plantilla.py "Documentos Compra De Vehiculos.xlsx" plantillas/documentos-compra.xlsx
```

La hoja "Datos Basicos" debe conservar su estructura (los datos del vehículo, el propietario y el comprador
en C3:C40). Si cambias de lugar alguno, hay que ajustar `CAMPOS` en `formatos.js`. La plantilla actual trae
los datos de la empresa de ejemplo (C42:C44, incluido un NIT de relleno): reemplázalos en Excel o escríbelos
en la página.

## Cartas de responsabilidad y de venta sin garantía

El último paso arma dos cartas y las descarga en PDF o Word:

- **Carta de responsabilidad:** quien recibe el carro asume desde la fecha gastos, daños y fotomultas.
- **Declaración de venta de vehículo usado sin garantía:** el comprador acepta el carro como está.

Los datos del carro son los mismos de los documentos (se corrigen en cualquiera de los dos pasos). Quien
entrega y quien recibe se toman del propietario o del comprador, o se escriben aparte, y sirven para ambas
cartas. La hoja en pantalla se va llenando y cada espacio lleva a su pregunta. Los datos leídos sin
verificar muestran el recorte de la tarjeta para confirmarlos.

- El texto de las cartas está en `CARTAS`, dentro de `cartas.js`: cada `{dato}` es un espacio que se llena.
- `CONFIG.cartas` (en `index.html`): ciudad que sale por defecto, centros de diagnóstico sugeridos y
  `marcaDeAgua` (el logo de fondo; `""` lo quita).

## Los dos roles de la cotización (oculta por ahora)

| | Somos vendedores (el cliente compra) | Somos compradores (el cliente vende) |
|---|---|---|
| Parte del | valor del vehículo menos el descuento | valor acordado por el vehículo |
| Se suma | impuesto, SOAT, traspaso, tramitador y prenda (si aplica) | nada |
| Se resta | nada | retención en la fuente, impuesto del cliente, mitad del traspaso y mitad del tramitador |
| Resultado | "Valor final" que paga el cliente | "Valor a pagar al cliente"; el PDF sale como "Liquidación de compra" |

- **Retención en la fuente:** `CONFIG.retencion` (1 %) sobre el **valor de Fasecolda**, no sobre el valor
  acordado. Ese valor se escribe a mano; si falta, la cotización lo avisa y no inventa la retención.
- **Meses del impuesto:** si vendemos, el cliente paga desde el mes elegido hasta diciembre; si compramos, el
  mes elegido es el de la compra y el cliente paga de enero al mes anterior (así los dos clientes se reparten
  los 12 meses). Es una convención; confírmala con tu contador.
- SOAT, prenda y descuento solo existen cuando somos vendedores. El rol elegido se recuerda en el navegador.

## PDF de la cotización (oculta por ahora)

El botón "Descargar cotización en PDF" (paso 2) genera un PDF A4 con el logo, el vehículo, el detalle de
valores, el total y las notas, con lo mismo que se ve en pantalla (usa jsPDF, cargado desde jsDelivr).

## Probar en local

```bash
pip install pgserver psycopg2-binary   # Python 3.12
python herramientas/servidor_prueba.py  # http://localhost:8761/
```

## Actualización anual

El Ministerio publica la resolución en noviembre (la de 2027 debería salir a fines de noviembre de 2026).

1. Bajar los anexos 1 a 9 de la nueva resolución.
2. `python herramientas/extraer_tabla.py anexoN.pdf tablaN_<nombre>_<año>.csv` por cada anexo.
3. `python herramientas/preparar_csv.py <carpeta> salida.csv <vigencia>` (revisar que `ANIOS` y los
   nombres `tabla*_2026.csv` del script cubran el nuevo año).
4. Cargar el CSV y agregar las tarifas de la vigencia en `tarifas_impuesto_vehicular`
   (Decreto de Hacienda de diciembre). Cambiar `vigencia` en `CONFIG`.

## Alcance y límites

- Solo vehículos particulares (tablas 1 a 4 y 9). Motos, servicio público, carga y ambulancias
  tienen tarifas propias que no están cargadas; la función falla en vez de inventarlas.
- Vehículos nuevos: la base es la factura sin IVA, no la tabla.
- Es un estimado. La liquidación oficial la hace la gobernación o secretaría de hacienda del
  lugar de matrícula (descuentos, intereses, tasas).
- El PDF del Ministerio parte algunos nombres de marca (p. ej. "MESSERSCHMIT T"); se dejaron tal cual.
- Fuentes 2026: Resolución 20253040048935 de 2025 (Mintransporte) y Decreto 1457 de 2025 (Hacienda).

## Pruebas

```bash
node herramientas/probar_lectura.js        # lectura por campos: geometría, validaciones y votación
node herramientas/probar_ocr.js            # lectura e interpretación de la tarjeta (datos inventados)
node herramientas/probar_coincidencia.js   # coincidencia con las tablas del Ministerio (usa tu Supabase)
node herramientas/probar_cotizacion.js     # cuentas de los dos roles (vendedor y comprador)
npm install jszip jspdf                    # solo para las tres siguientes
node herramientas/probar_formatos.js       # llenado del Excel con una plantilla mínima inventada
node herramientas/probar_plantilla.js      # la plantilla integrada no trae datos de personas y se llena bien
node herramientas/probar_documentos.js     # los 3 documentos: páginas, textos, PDF y Excel individual
node herramientas/probar_cartas.js         # las 2 cartas: textos, páginas, PDF y Word
```
