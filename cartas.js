/* Las dos cartas de entrega: carta de responsabilidad y declaración de venta sin garantía.

   Cada carta es un texto con huecos ({placa}, {recibe_nombre}...). De esa única definición salen la carta
   en pantalla, la vista previa, el PDF y el Word, así que siempre dicen lo mismo.
   Para cambiar una cláusula basta editar el texto en CARTAS.
   Sin DOM: window.Cartas en el navegador, module.exports en Node. */
(function (raiz) {
  const MESES = ["ENERO", "FEBRERO", "MARZO", "ABRIL", "MAYO", "JUNIO", "JULIO", "AGOSTO", "SEPTIEMBRE", "OCTUBRE", "NOVIEMBRE", "DICIEMBRE"];
  const HUECO = "________________";

  /* Cómo se llama cada dato en la carta en pantalla mientras está vacío. */
  const ETIQUETAS = {
    placa: "Placa", marca: "Marca", linea: "Línea", modelo: "Año modelo", color: "Color", motor: "Número de motor",
    chasis: "Número de chasis", vin: "VIN", carroceria: "Tipo de carrocería", servicio: "Servicio",
    entrega_nombre: "Nombre de quien entrega", entrega_cedula: "Cédula de quien entrega",
    recibe_nombre: "Nombre de quien recibe", recibe_cedula: "Cédula de quien recibe",
    ciudad: "Ciudad", dia: "Día", mes: "Mes", anio: "Año", centro: "Centro de diagnóstico",
  };

  /* **texto** va en negrita; los datos llenados también. */
  const CARTAS = [
    {
      id: "responsabilidad", nombre: "Carta de responsabilidad", archivo: "Carta de responsabilidad",
      paraQue: "Desde la fecha, quien recibe el carro responde por gastos, daños, siniestros y fotomultas. Quien lo entrega queda libre.",
      firma: "La firma quien recibe el carro.",
      ojo: "La carta afirma que el carro pasó la revisión técnico-mecánica: confirma que sea así antes de firmar.",
      vehiculo: ["servicio", "carroceria", "marca", "linea", "motor", "chasis", "modelo", "color", "placa"],
      datos: ["recibe_nombre", "recibe_cedula", "entrega_nombre", "entrega_cedula", "ciudad", "fecha"],
      bloques: [
        { texto: "**CARTA DE RESPONSABILIDAD**", alinear: "centro", despues: 12 },
        { texto: "Yo, {recibe_nombre}, con cédula número {recibe_cedula}, manifiesto expresamente que a la fecha de hoy he recibido a mi entera satisfacción el vehículo que a continuación se describe, el cual se encuentra en condiciones normales de mecánica y carrocería.", alinear: "justo" },
        { texto: "**SERVICIO:** {servicio}", despues: 1 },
        { texto: "**TIPO:** {carroceria}", despues: 1 },
        { texto: "**MARCA:** {marca}", despues: 1 },
        { texto: "**LINEA:** {linea}", despues: 1 },
        { texto: "**MOTOR:** {motor}", despues: 1 },
        { texto: "**CHASIS:** {chasis}", despues: 1 },
        { texto: "**MODELO:** {modelo}", despues: 1 },
        { texto: "**COLOR:** {color}", despues: 1 },
        { texto: "**PLACA:** {placa}", despues: 9 },
        { texto: "Declaro que a partir de la fecha asumo gastos, mantenimiento, toda responsabilidad por daños y perjuicios patrimoniales, que pueda causar o cause yo o cualquier otra persona que autorice conducir el vehículo, a terceros en sus bienes o personas. De esta forma queda exonerado(a) el (la) Señor(a) {entrega_nombre}, identificado(a) con CC número {entrega_cedula}, de cualquier responsabilidad que pueda derivarse del uso, manejo o disposición del vehículo antes descrito. En consecuencia, a partir de la fecha indicada será mi responsabilidad atender los gastos provenientes de siniestros o imprevistos que se le ocasionen al vehículo automotor, a terceros y sus bienes y personas, o fotomultas.", alinear: "justo" },
        { texto: "De igual manera manifiesto que al vehículo recibido se le realizó revisión técnico-mecánica, pasando satisfactoriamente y en condiciones normales de uso; por ser un vehículo usado, por lo tanto, es mi responsabilidad todo lo que ocurra con el vehículo a partir de la fecha.", alinear: "justo" },
        { texto: "Para constancia de lo anterior, suscribo el presente documento en la ciudad de {ciudad} a los {dia} días del mes de {mes} del año {anio}." },
        { texto: "**Recibo conforme,**", despues: 32 },
        { firmas: [["_______________________________", "**Firma**", "{recibe_nombre}", "**C.C.** {recibe_cedula}"]] },
      ],
    },
    {
      id: "garantia", nombre: "Venta sin garantía", archivo: "Declaracion sin garantia",
      paraQue: "El comprador declara que revisó el carro usado y lo acepta como está, sin reclamos posteriores por fallas.",
      firma: "La firman el comprador y quien vende (asesor).",
      ojo: "Nombra solo el centro de diagnóstico donde de verdad se hizo la inspección.",
      vehiculo: ["marca", "linea", "modelo", "placa", "vin", "motor"],
      datos: ["entrega_nombre", "entrega_cedula", "recibe_nombre", "recibe_cedula", "ciudad", "fecha", "centro"],
      bloques: [
        { texto: "**En {ciudad}, {dia} de {mes} de {anio}.**", despues: 22 },
        { texto: "**DECLARACIÓN DE VENTA DE VEHÍCULO USADO SIN GARANTÍA**", despues: 22 },
        { texto: "Yo, {entrega_nombre}, identificado(a) con cédula número {entrega_cedula}, declaro haber vendido a {recibe_nombre}, identificado(a) con cédula número {recibe_cedula}, el vehículo cuyas características se describen a continuación:" },
        { texto: "**Marca:** {marca}", vineta: true, despues: 2 },
        { texto: "**Modelo:** {linea}", vineta: true, despues: 2 },
        { texto: "**Año:** {modelo}", vineta: true, despues: 2 },
        { texto: "**Placa:** {placa}", vineta: true, despues: 2 },
        { texto: "**Número de serie (VIN):** {vin}", vineta: true, despues: 2 },
        { texto: "**Número de motor:** {motor}", vineta: true, despues: 16 },
        { texto: "El comprador declara estar plenamente informado sobre el estado actual del vehículo y haberlo inspeccionado antes de la compra en el centro de diagnóstico {centro}.", despues: 22 },
        { texto: "**CONDICIÓN DE LA VENTA:**", despues: 3 },
        { texto: "El vehículo se vende en el estado en que se encuentra y sin ningún tipo de garantía por parte del vendedor.", despues: 3 },
        { texto: "El comprador acepta que no podrá hacer reclamos futuros relacionados con defectos ocultos o problemas mecánicos, eléctricos, estéticos o de cualquier otro tipo que el vehículo pueda presentar después de la entrega.", despues: 56 },
        { firmas: [
          ["_______________________", "**Firma aprobada**", "**Comprador**", "{recibe_nombre}", "C.C. {recibe_cedula}"],
          ["_______________________", "**Firma aprobada**", "**Asesor**", "{entrega_nombre}", "C.C. {entrega_cedula}"],
        ] },
      ],
    },
  ];

  const carta = (id) => CARTAS.find((c) => c.id === id);

  const cedula = (s) => (/^[\d.\s]+$/.test(s) ? s.replace(/\D/g, "").replace(/\B(?=(\d{3})+(?!\d))/g, ".") : s);

  /* Datos tal como se escribieron -> como salen impresos. `fecha` es "AAAA-MM-DD". */
  function valores(datos) {
    const v = {};
    for (const [id, x] of Object.entries(datos)) v[id] = String(x ?? "").trim().replace(/\s+/g, " ").toUpperCase();
    for (const id of ["entrega_cedula", "recibe_cedula"]) v[id] = cedula(v[id] || "");
    const f = /^(\d{4})-(\d{2})-(\d{2})$/.exec(v.fecha || "");
    const valida = f && MESES[Number(f[2]) - 1];
    v.dia = valida ? f[3] : ""; v.mes = valida ? MESES[Number(f[2]) - 1] : ""; v.anio = valida ? f[1] : "";
    return v;
  }

  /* Datos que pide la carta y siguen vacíos (ids base: la fecha es uno solo). */
  const faltantes = (id, v) => [...carta(id).vehiculo, ...carta(id).datos].filter((c) => !(c === "fecha" ? v.dia : v[c]));

  /* "Yo, {recibe_nombre}, ..." -> [{ s, b }, { campo, s, b, vacio }, ...] */
  function partes(texto, v) {
    const salida = [];
    let negrita = false;
    for (const t of texto.split(/(\*\*|\{\w+\})/)) {
      if (!t) continue;
      if (t === "**") { negrita = !negrita; continue; }
      const m = /^\{(\w+)\}$/.exec(t);
      if (!m) { salida.push({ s: t, b: negrita }); continue; }
      const x = v[m[1]] || "";
      salida.push({ campo: m[1], s: x || HUECO, b: true, vacio: !x });
    }
    return salida;
  }

  /* La carta con los datos puestos: lista de bloques { partes, alinear, vineta, despues } o { firmas }. */
  function bloques(id, v) {
    return carta(id).bloques.map((b) => (b.firmas
      ? { firmas: b.firmas.map((col) => col.map((l) => partes(l, v))) }
      : { partes: partes(b.texto, v), alinear: b.alinear || "izq", vineta: !!b.vineta, despues: b.despues ?? 10 }));
  }

  /* ---------- Páginas para la vista previa y el PDF (tamaño carta, en puntos) ---------- */

  const HOJA = { ancho: 612, alto: 792, margenX: 85, margenY: 71 };
  const TAM = 11, ALTO = 15, SANGRIA = 36;
  const MARCA = { ancho: 441.65, alto: 247.75 };

  const fuente = (b) => ({ fam: "helvetica", tam: TAM, b: !!b, i: false, color: "#000000" });

  /* Junta las partes en palabras (una palabra puede mezclar estilos: nombre en negrita + coma normal). */
  function palabras(ps) {
    const salida = [];
    let actual = [];
    const cerrar = () => { if (actual.length) salida.push(actual); actual = []; };
    for (const p of ps) {
      for (const t of p.s.split(/(\s+)/)) {
        if (!t) continue;
        if (/^\s+$/.test(t)) cerrar();
        else actual.push({ s: t, b: p.b });
      }
    }
    cerrar();
    return salida;
  }

  function renglones(ps, ancho, medir) {
    const espacio = medir(" ", fuente(false));
    const salida = [];
    let r = [], w = 0;
    for (const pal of palabras(ps)) {
      const wp = pal.reduce((n, c) => n + medir(c.s, fuente(c.b)), 0);
      if (r.length && w + espacio + wp > ancho) { salida.push({ palabras: r, w }); r = []; w = 0; }
      w += (r.length ? espacio : 0) + wp;
      r.push({ trozos: pal, w: wp });
    }
    if (r.length) salida.push({ palabras: r, w, ultimo: true });
    return salida;
  }

  /* o = { medir(texto, fuente), marca: dataURL de la marca de agua (opcional) } */
  function paginas(id, v, o) {
    const util = HOJA.ancho - 2 * HOJA.margenX;
    const lista = [];
    let ops, y;
    const nueva = () => {
      ops = []; y = HOJA.margenY;
      if (o.marca) ops.push({ t: "img", src: o.marca, x: (HOJA.ancho - MARCA.ancho) / 2, y: (HOJA.alto - MARCA.alto) / 2, w: MARCA.ancho, h: MARCA.alto });
      lista.push({ ancho: HOJA.ancho, alto: HOJA.alto, ops });
    };
    const cabe = (alto) => { if (y + alto > HOJA.alto - HOJA.margenY) nueva(); };
    const pintar = (r, x, ancho, alinear) => {
      const base = o.medir(" ", fuente(false));
      let esp = base, cx = x;
      if (alinear === "centro") cx = x + (ancho - r.w) / 2;
      if (alinear === "justo" && !r.ultimo && r.palabras.length > 1) esp = base + (ancho - r.w) / (r.palabras.length - 1);
      for (const pal of r.palabras) {
        for (const c of pal.trozos) { ops.push({ t: "texto", s: c.s, x: cx, y: y + TAM, f: fuente(c.b) }); cx += o.medir(c.s, fuente(c.b)); }
        cx += esp;
      }
    };
    nueva();
    for (const b of bloques(id, v)) {
      if (b.firmas) {
        const n = b.firmas.length, hueco = 24, anchoCol = n > 1 ? (util - hueco * (n - 1)) / n : util;
        const cols = b.firmas.map((col) => col.flatMap((l) => renglones(l, anchoCol, o.medir)));
        const filas = Math.max(...cols.map((c) => c.length));
        cabe(filas * ALTO);
        const y0 = y;
        cols.forEach((c, i) => { y = y0; for (const r of c) { pintar(r, HOJA.margenX + i * (anchoCol + hueco), anchoCol, "izq"); y += ALTO; } });
        y = y0 + filas * ALTO;
        continue;
      }
      const x = HOJA.margenX + (b.vineta ? SANGRIA : 0), ancho = util - (b.vineta ? SANGRIA : 0);
      renglones(b.partes, ancho, o.medir).forEach((r, i) => {
        cabe(ALTO);
        if (b.vineta && i === 0) ops.push({ t: "rect", x: x - 16, y: y + 5.6, w: 3.4, h: 3.4, color: "#000000" });
        pintar(r, x, ancho, b.alinear);
        y += ALTO;
      });
      y += b.despues;
    }
    return lista;
  }

  /* ---------- Word (.docx) ---------- */

  const esc = (s) => String(s).replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, "")
    .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  const twips = (pt) => Math.round(pt * 20);
  const emu = (pt) => Math.round(pt * 12700);
  const XML = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
  const NS = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"';

  const corrida = (p) => `<w:r>${p.b ? "<w:rPr><w:b/></w:rPr>" : ""}<w:t xml:space="preserve">${esc(p.s)}</w:t></w:r>`;
  function parrafo(ps, { alinear = "izq", vineta = false, despues = 0 } = {}) {
    const jc = alinear === "centro" ? '<w:jc w:val="center"/>' : alinear === "justo" ? '<w:jc w:val="both"/>' : "";
    const sangria = vineta ? `<w:tabs><w:tab w:val="left" w:pos="${twips(SANGRIA)}"/></w:tabs><w:ind w:left="${twips(SANGRIA)}" w:hanging="${twips(16)}"/>` : "";
    const punto = vineta ? '<w:r><w:t>•</w:t></w:r><w:r><w:tab/></w:r>' : "";
    return `<w:p><w:pPr>${sangria}<w:spacing w:after="${twips(despues)}"/>${jc}</w:pPr>${punto}${ps.map(corrida).join("")}</w:p>`;
  }
  function tablaFirmas(columnas) {
    const util = twips(HOJA.ancho - 2 * HOJA.margenX), w = Math.floor(util / columnas.length);
    const celdas = columnas.map((col) => `<w:tc><w:tcPr><w:tcW w:w="${w}" w:type="dxa"/></w:tcPr>${col.map((l) => parrafo(l)).join("")}</w:tc>`).join("");
    return `<w:tbl><w:tblPr><w:tblW w:w="${util}" w:type="dxa"/><w:tblLayout w:type="fixed"/><w:tblCellMar><w:left w:w="0" w:type="dxa"/><w:right w:w="240" w:type="dxa"/></w:tblCellMar></w:tblPr>` +
      `<w:tblGrid>${columnas.map(() => `<w:gridCol w:w="${w}"/>`).join("")}</w:tblGrid><w:tr>${celdas}</w:tr></w:tbl><w:p/>`;
  }
  const encabezadoMarca = () => `${XML}<w:hdr ${NS}><w:p><w:r><w:drawing><wp:anchor distT="0" distB="0" distL="0" distR="0" simplePos="0" relativeHeight="0" behindDoc="1" locked="0" layoutInCell="1" allowOverlap="1"><wp:simplePos x="0" y="0"/><wp:positionH relativeFrom="page"><wp:align>center</wp:align></wp:positionH><wp:positionV relativeFrom="page"><wp:align>center</wp:align></wp:positionV><wp:extent cx="${emu(MARCA.ancho)}" cy="${emu(MARCA.alto)}"/><wp:wrapNone/><wp:docPr id="1" name="Marca de agua"/><a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:pic><pic:nvPicPr><pic:cNvPr id="1" name="marca.jpg"/><pic:cNvPicPr/></pic:nvPicPr><pic:blipFill><a:blip r:embed="rId1"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill><pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="${emu(MARCA.ancho)}" cy="${emu(MARCA.alto)}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic></a:graphicData></a:graphic></wp:anchor></w:drawing></w:r></w:p></w:hdr>`;

  /* o = { marca: bytes JPG o base64 sin encabezado (opcional) } */
  async function docx(JSZip, id, v, o = {}) {
    const cuerpo = bloques(id, v).map((b) => (b.firmas ? tablaFirmas(b.firmas) : parrafo(b.partes, b))).join("");
    const rel = (rid, tipo, destino) => `<Relationship Id="${rid}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/${tipo}" Target="${destino}"/>`;
    const rels = (x) => `${XML}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${x}</Relationships>`;
    const tipo = (parte, t) => `<Override PartName="/word/${parte}.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.${t}+xml"/>`;
    const zip = new JSZip();
    zip.file("[Content_Types].xml", `${XML}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Default Extension="jpg" ContentType="image/jpeg"/>${tipo("document", "document.main")}${tipo("styles", "styles")}${o.marca ? tipo("header1", "header") : ""}</Types>`);
    zip.file("_rels/.rels", rels(rel("rId1", "officeDocument", "word/document.xml")));
    zip.file("word/_rels/document.xml.rels", rels(rel("rId1", "styles", "styles.xml") + (o.marca ? rel("rId2", "header", "header1.xml") : "")));
    zip.file("word/styles.xml", `${XML}<w:styles ${NS}><w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="Arial" w:hAnsi="Arial" w:cs="Arial" w:eastAsia="Arial"/><w:sz w:val="${TAM * 2}"/><w:szCs w:val="${TAM * 2}"/><w:lang w:val="es-CO"/></w:rPr></w:rPrDefault><w:pPrDefault><w:pPr><w:spacing w:after="0" w:line="264" w:lineRule="auto"/></w:pPr></w:pPrDefault></w:docDefaults></w:styles>`);
    zip.file("word/document.xml", `${XML}<w:document ${NS}><w:body>${cuerpo}<w:sectPr>${o.marca ? '<w:headerReference w:type="default" r:id="rId2"/>' : ""}<w:pgSz w:w="${twips(HOJA.ancho)}" w:h="${twips(HOJA.alto)}"/><w:pgMar w:top="${twips(HOJA.margenY)}" w:right="${twips(HOJA.margenX)}" w:bottom="${twips(HOJA.margenY)}" w:left="${twips(HOJA.margenX)}" w:header="708" w:footer="708" w:gutter="0"/></w:sectPr></w:body></w:document>`);
    if (o.marca) {
      zip.file("word/header1.xml", encabezadoMarca());
      zip.file("word/_rels/header1.xml.rels", rels(rel("rId1", "image", "media/marca.jpg")));
      zip.file("word/media/marca.jpg", o.marca, typeof o.marca === "string" ? { base64: true } : undefined);
    }
    return zip.generateAsync({ type: "uint8array", compression: "DEFLATE" });
  }

  const api = { CARTAS, ETIQUETAS, HUECO, carta, valores, faltantes, bloques, paginas, docx };
  if (typeof module !== "undefined" && module.exports) module.exports = api; else raiz.Cartas = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
