// Pruebas de las cartas (responsabilidad y venta sin garantía): datos puestos en el texto, páginas, PDF y Word.
// Usa datos inventados. Requiere: npm install jszip jspdf. Uso: node herramientas/probar_cartas.js
const assert = require("assert"), fs = require("fs"), path = require("path");
const JSZip = require("jszip"), { jsPDF } = require("jspdf");
const R = path.join(__dirname, "..");
const Cartas = require(path.join(R, "cartas.js")), Dibujo = require(path.join(R, "dibujo.js"));

const DATOS = {
  placa: "abc123", marca: "TOYOTA", linea: "COROLLA XEI", modelo: "2020", color: "GRIS PLATA METALICO", motor: "2ZR1234567",
  chasis: "9BRBL3HE0L0123456", vin: "9BRBL3HE0L0123456", carroceria: "SEDAN", servicio: "particular",
  entrega_nombre: "Luis Fernando Gomez Ruiz", entrega_cedula: "1234567", recibe_nombre: "Ana Maria Perez Soto", recibe_cedula: "1098765432",
  ciudad: "Cali", fecha: "2026-03-05", centro: "Centro de Prueba",
};
const marca = "data:image/jpeg;base64," + fs.readFileSync(path.join(R, "assets", "marca-agua-cartas.jpg")).toString("base64");
const medir = Dibujo.crearMedidor(jsPDF);
const textoDe = (paginas) => paginas.flatMap((p) => p.ops.filter((o) => o.t === "texto").map((o) => o.s)).join(" ");

(async () => {
  const v = Cartas.valores(DATOS);
  assert.strictEqual(v.entrega_cedula, "1.234.567");
  assert.strictEqual(v.recibe_cedula, "1.098.765.432");
  assert.deepStrictEqual([v.dia, v.mes, v.anio], ["05", "MARZO", "2026"]);
  assert.strictEqual(Cartas.valores({ recibe_cedula: "ce 12345" }).recibe_cedula, "CE 12345");
  assert.strictEqual(Cartas.valores({ fecha: "2026-13-01" }).dia, "");

  for (const c of Cartas.CARTAS) {
    assert.deepStrictEqual(Cartas.faltantes(c.id, v), [], c.id + ": no debe faltar nada");
    assert.strictEqual(Cartas.faltantes(c.id, Cartas.valores({})).length, c.vehiculo.length + c.datos.length);
    // Todo hueco del texto se pide en el formulario, y todo lo que se pide aparece en el texto.
    const usados = new Set(Cartas.bloques(c.id, v).flatMap((b) => (b.firmas ? b.firmas.flat(2) : b.partes)).filter((p) => p.campo).map((p) => p.campo));
    const pedidos = [...c.vehiculo, ...c.datos].flatMap((x) => (x === "fecha" ? ["dia", "mes", "anio"] : [x]));
    assert.deepStrictEqual([...usados].sort(), pedidos.sort(), c.id + ": huecos y preguntas deben coincidir");

    const paginas = Cartas.paginas(c.id, v, { medir, marca });
    assert.strictEqual(paginas.length, 1, c.id + ": cabe en una página");
    const t = textoDe(paginas);
    for (const x of [...usados].map((u) => v[u])) for (const palabra of x.split(" ")) assert.ok(t.includes(palabra), `${c.id}: falta ${palabra} en la página`);
    assert.ok(!t.includes("{") && !t.includes("**"), c.id + ": no deben quedar marcas");
    assert.ok(!Cartas.bloques(c.id, v).flatMap((b) => (b.firmas ? b.firmas.flat(2) : b.partes)).some((p) => p.vacio), c.id + ": no deben quedar huecos");
    for (const o of paginas[0].ops) if (o.t === "texto") assert.ok(o.x >= 70 && o.x + medir(o.s, o.f) <= 612 - 80 && o.y < 792 - 60, `${c.id}: "${o.s}" se sale`);
    assert.ok(textoDe(Cartas.paginas(c.id, Cartas.valores({}), { medir })).includes(Cartas.HUECO), c.id + ": lo vacío sale como línea");
    // Un texto muy largo no se sale de la hoja: pasa a otra página.
    const largo = Cartas.paginas(c.id, { ...v, color: "GRIS ".repeat(400), linea: "LINEA ".repeat(400) }, { medir });
    assert.ok(largo.length > 1 && largo.every((p) => p.ops.every((o) => o.t !== "texto" || o.y < 792 - 60)));

    const pdf = Buffer.from(Dibujo.aPDF(jsPDF, paginas).output("arraybuffer"));
    assert.strictEqual(pdf.slice(0, 5).toString(), "%PDF-");
    for (const conMarca of [true, false]) {
      const bytes = await Cartas.docx(JSZip, c.id, v, conMarca ? { marca: marca.split(",")[1] } : {});
      const zip = await JSZip.loadAsync(bytes);
      const xml = await zip.file("word/document.xml").async("string");
      const plano = xml.replace(/<\/w:p>/g, " ").replace(/<[^>]+>/g, "");
      for (const x of [...usados].map((u) => v[u])) assert.ok(plano.includes(x), `${c.id}: falta ${x} en el Word`);
      assert.strictEqual(!!zip.file("word/header1.xml"), conMarca);
      if (conMarca && process.argv[2]) fs.writeFileSync(path.join(process.argv[2], c.id + ".docx"), bytes);
    }
    if (process.argv[2]) fs.writeFileSync(path.join(process.argv[2], c.id + ".pdf"), pdf);
    console.log("ok", c.nombre);
  }
})().catch((e) => { console.error(e); process.exit(1); });
