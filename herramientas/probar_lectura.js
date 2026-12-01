// Pruebas de la lectura campo por campo: geometría, validaciones y votación. Datos inventados.
// Uso: node herramientas/probar_lectura.js
const assert = require("assert"), path = require("path");
const L = require(path.join(__dirname, "..", "lectura.js"));
let n = 0;
const ok = (t) => { n++; console.log("OK   " + t); };
const de = (...v) => v.map((valor) => ({ valor, peso: 0.8 }));
const VIN = "1M8GDM9AXKP042788";   // VIN de ejemplo usado para explicar el dígito de control

// ---- VIN
assert.ok(L.controlVIN(VIN)); assert.ok(!L.controlVIN(VIN.replace("42788", "42789")));
assert.strictEqual(L.corregirVIN("IM8GDM9AXKPO42788"), VIN, "no usa I ni O");
ok("dígito de control del VIN y caracteres que un VIN no usa");

const malo = VIN.slice(0, 10) + "R" + VIN.slice(11);          // todas las lecturas se equivocan igual
let r = L.resolverVIN(de(malo, malo, malo));
assert.ok(r.control !== true || r.adivinado, "un arreglo que ninguna lectura vio no se da por seguro");
r = L.resolverVIN(de(malo, malo, malo, VIN));
assert.strictEqual(r.valor, VIN); assert.strictEqual(r.control, true); assert.ok(!r.adivinado);
ok("el dígito de control corrige solo, y avisa cuando ninguna lectura vio el carácter corregido");

let c = L.cruzarVIN({ vin: de(VIN, VIN, VIN), serie: de(VIN, VIN), chasis: de(VIN, VIN) });
assert.deepStrictEqual(["vin", "serie", "chasis"].map((i) => c[i].estado), ["ok", "ok", "ok"]);
const otro = VIN.slice(0, 15) + "11";
c = L.cruzarVIN({ vin: de(VIN, VIN, VIN, VIN), serie: de(VIN, VIN, VIN, VIN), chasis: de(otro, otro, otro) });
assert.strictEqual(c.chasis.estado, "revisar", "un chasis leído con seguridad distinto no se tapa con el consenso");
c = L.cruzarVIN({ vin: de(VIN, VIN), serie: de("AB12345XY", "AB12345XY"), chasis: [] });
assert.strictEqual(c.serie.valor, "AB12345XY", "una serie totalmente distinta se respeta"); assert.strictEqual(c.serie.estado, "revisar");
assert.strictEqual(c.chasis.valor, VIN);
ok("VIN, serie y chasis se cruzan sin ocultar diferencias reales");

// ---- Formato de cada campo
const casos = [
  ["placa", "ABC I23", "ABC123"], ["placa", "AB", null], ["modelo", "2019.", "2019"], ["cilindraje", "1.395", "1395"],
  ["identificacion", "C.C. 12.345.678", "12345678"], ["fecha_matricula", "31/08/2018", "31/08/2018"], ["fecha_matricula", "31/02/2018", null],
  ["numero_lt", "LT12345678901", "LT12345678901"], ["numero_lt", "LT123456789", null], ["clase", "AUTOMOVlL", "AUTOMOVIL"],
  ["carroceria", "SEDAM", "SEDAN"], ["carroceria", "HATCH BACK", "HATCH BACK"], ["limitacion", "KKK ***", null], ["limitacion", "PRENDA BANCO EJEMPLO", "PRENDA BANCO EJEMPLO"],
];
for (const [id, texto, esperado] of casos) assert.strictEqual(L.normalizar(id, texto), esperado, `${id}: "${texto}"`);
ok("cada campo acepta solo su formato (placa, fechas reales, cédula, lámina de 11 dígitos, listas)");

// ---- Cuándo se da algo por verificado
assert.strictEqual(L.decidir("potencia", de("150", "150")).estado, "revisar", "dos lecturas no bastan para un número");
assert.strictEqual(L.decidir("potencia", de("150", "150", "150")).estado, "ok");
assert.strictEqual(L.decidir("identificacion", de("12345678", "12345678", "12345678", "12345673")).estado, "revisar", "un número en disputa");
assert.strictEqual(L.decidir("color", de("ROJO", "ROJO")).estado, "ok");
assert.strictEqual(L.decidir("color", []).estado, "falta");
ok("los números exigen más coincidencias que las palabras");

assert.strictEqual(L.decidir("limitacion", []).estado, "vacio");
assert.strictEqual(L.decidir("limitacion", de("TREE")).estado, "vacio");
assert.strictEqual(L.decidir("limitacion", de("PRENDA BANCO", "PRENDA BANCO", "PRENDA BANCO")).estado, "revisar");
assert.strictEqual(L.decidir("limitacion", de("PRENDA BANCO", "PRENDA BANCO")).valor, "PRENDA BANCO");
ok("prenda y demás campos con asteriscos nunca se dan por buenos ni por vacíos sin confirmar");

const coh = L.revisarCoherencia({
  fecha_importacion: { valor: "10/09/2019", estado: "ok" }, fecha_matricula: { valor: "01/08/2019", estado: "ok" },
  modelo: { valor: "2019", estado: "ok" }, vin: { valor: VIN, estado: "ok" },
});
assert.strictEqual(coh.fecha_importacion.estado, "revisar", "importación posterior a la matrícula");
assert.strictEqual(coh.modelo.estado, "ok", "la posición 10 del VIN (K) es 2019");
assert.strictEqual(L.revisarCoherencia({ modelo: { valor: "2018", estado: "ok" }, vin: { valor: VIN, estado: "ok" } }).modelo.estado, "revisar");
ok("fechas en desorden y modelo que no cuadra con el VIN bajan a revisar");

// ---- Geometría: títulos con ruido y dos mal ubicados
const P = L.PLANTILLAS.frente, giro = 0.12, esc = 0.55;
const real = (x, y) => [300 + esc * (Math.cos(giro) * x - Math.sin(giro) * y), 200 + esc * (Math.sin(giro) * x + Math.cos(giro) * y)];
const palabras = Object.entries(P.anclas).map(([texto, [x, y]], i) => { const [X, Y] = real(x, y); return { texto, x: X + (i % 3) - 1, y: Y + (i % 2) }; });
palabras[3] = { ...palabras[3], x: 40, y: 900 }; palabras[9] = { ...palabras[9], x: 1500, y: 30 };
const u = L.ubicar(L.buscarAnclas(palabras, P));
for (const [x, y] of [[0, 0], [1600, 1033], [72, 936]]) {
  const [a, b] = u.f(x, y), [X, Y] = real(x, y);
  assert.ok(Math.hypot(a - X, b - Y) < 4, `punto ${x},${y} a ${Math.hypot(a - X, b - Y).toFixed(1)} px`);
}
assert.strictEqual(L.ubicar(L.buscarAnclas([{ texto: "FACTURA", x: 1, y: 1 }], P)), null);
ok("la tarjeta se ubica aunque esté inclinada y haya títulos mal leídos");

const img = { w: 3, h: 2, d: new Uint8Array([1, 2, 3, 4, 5, 6]) };
assert.deepStrictEqual([...L.girar(img, 90).d], [4, 1, 5, 2, 6, 3]);
assert.deepStrictEqual([...L.girar(img, 180).d], [6, 5, 4, 3, 2, 1]);
assert.deepStrictEqual([...L.girar(img, 270).d], [3, 6, 2, 5, 1, 4]);
assert.deepStrictEqual([...L.girar(L.girar(img, 90), 270).d], [...img.d]);
const bmp = L.aBMP(img); assert.strictEqual(String.fromCharCode(bmp[0], bmp[1]), "BM"); assert.strictEqual(bmp.length, 54 + 1024 + 4 * 2);
ok("giros e imagen que se entrega al lector");

// ---- Salida para la página
const t = L.aTarjeta({ placa: { valor: "ABC123" }, modelo: { valor: "2019" }, potencia: { valor: "150" }, vin: { valor: VIN },
  organismo: { valor: "STRIA DE TTOYTTE MCPAL CALI" }, propietario: { valor: "PEREZ GOMEZ ANA MARIA" }, identificacion: { valor: "12345678" } });
assert.strictEqual(t.ciudad_matricula, "CALI"); assert.strictEqual(t.potencia, "150"); assert.strictEqual(t.chasis, VIN);
assert.strictEqual(t.propietario.apellido1, "PEREZ"); assert.strictEqual(t.propietario.documento, "12345678");
const F = require(path.join(__dirname, "..", "formatos.js"));
assert.strictEqual(F.valoresDesdeTarjeta(t).potencia, "150");
ok("lo leído llega a los formatos, incluidas potencia y ciudad de matrícula");

console.log(`\n${n} pruebas pasaron`);
