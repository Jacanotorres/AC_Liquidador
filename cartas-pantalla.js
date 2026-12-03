/* Paso "Cartas": preguntas guiadas a un lado y la carta escribiéndose al otro.
   Los datos del carro son los mismos campos del paso de documentos (se corrigen en cualquiera de los dos).
   Se carga después del script de index.html, del que usa CONFIG, $, valorCampo, revision y las descargas. */

/* Cómo se pregunta cada dato del carro y dónde está en la tarjeta. */
const CARTA_VEHICULO = {
  placa: { etiqueta: "Placa", donde: "PLACA" },
  marca: { etiqueta: "Marca", donde: "MARCA" },
  linea: { etiqueta: "Línea", donde: "LÍNEA", garantia: "Línea · en la carta: «Modelo»" },
  modelo: { etiqueta: "Año modelo", donde: "MODELO", garantia: "Año modelo · en la carta: «Año»", digitos: true },
  color: { etiqueta: "Color", donde: "COLOR" },
  servicio: { etiqueta: "Servicio", donde: "SERVICIO", opciones: ["PARTICULAR", "PUBLICO"] },
  carroceria: { etiqueta: "Tipo (carrocería)", donde: "TIPO CARROCERÍA" },
  motor: { etiqueta: "Número de motor", donde: "NÚMERO DE MOTOR" },
  chasis: { etiqueta: "Número de chasis", donde: "NÚMERO DE CHASIS" },
  vin: { etiqueta: "VIN · número de serie", donde: "VIN" },
};

const CARTA_ROLES = {
  entrega: {
    titulo: "Quién entrega el carro",
    responsabilidad: "Desde la fecha queda libre de responsabilidad.",
    garantia: "Declara la venta y firma como asesor.",
  },
  recibe: {
    titulo: "Quién recibe el carro",
    responsabilidad: "Firma la carta y asume gastos, daños y fotomultas.",
    garantia: "Es el comprador: acepta el carro sin garantía.",
  },
};
const CARTA_FUENTES = [["p", "Propietario"], ["c", "Comprador"], ["otro", "Otra persona"]];

function hoyISO() {
  const d = new Date(), dos = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${dos(d.getMonth() + 1)}-${dos(d.getDate())}`;
}
function cartasEnBlanco() {
  return {
    id: "responsabilidad",
    servicio: null,   // null = el que se leyó de la tarjeta
    partes: { entrega: { fuente: "p", nombre: "", cedula: "" }, recibe: { fuente: "c", nombre: "", cedula: "" } },
    ciudad: CONFIG.cartas.ciudad || "", fecha: hoyISO(), centro: "",
    descargada: false, activo: null,
  };
}
let cartas = cartasEnBlanco();

/* ---------- Valores ---------- */

function cartaPersona(rol) {
  const p = cartas.partes[rol];
  if (p.fuente === "otro") return { nombre: p.nombre, cedula: p.cedula };
  const nombre = ["nombre1", "nombre2", "apellido1", "apellido2"].map((x) => valorCampo(`${p.fuente}_${x}`)).filter(Boolean).join(" ");
  return { nombre, cedula: valorCampo(p.fuente + "_cedula") };
}

const cartaServicio = () => cartas.servicio ?? ((revision && revision.servicio && revision.servicio.valor) || "");

function cartaValores() {
  const datos = { servicio: cartaServicio(), ciudad: cartas.ciudad, fecha: cartas.fecha, centro: cartas.centro };
  for (const id of Object.keys(CARTA_VEHICULO)) if (id !== "servicio") datos[id] = valorCampo(id);
  for (const rol of ["entrega", "recibe"]) {
    const p = cartaPersona(rol);
    datos[rol + "_nombre"] = p.nombre; datos[rol + "_cedula"] = p.cedula;
  }
  return Cartas.valores(datos);
}

/* Un dato sale "sin verificar" si viene de una lectura que nadie ha confirmado. */
function cartaDudoso(campo) {
  if (campo === "servicio") return cartas.servicio === null && !!cartaServicio() && PENDIENTE(revision.servicio);
  if (CARTA_VEHICULO[campo]) return $("f-" + campo).classList.contains("dudoso");
  const m = /^(entrega|recibe)_(nombre|cedula)$/.exec(campo);
  if (!m) return false;
  const pre = cartas.partes[m[1]].fuente;
  if (pre === "otro") return false;
  const ids = m[2] === "cedula" ? ["cedula"] : ["nombre1", "nombre2", "apellido1", "apellido2"];
  return ids.some((x) => $(`f-${pre}_${x}`).classList.contains("dudoso"));
}

/* Campo de la revisión del paso 1 del que sale un dato de la carta. */
function cartaOrigen(campo) {
  if (CARTA_VEHICULO[campo]) return campo;
  const m = /^(entrega|recibe)_(nombre|cedula)$/.exec(campo);
  return m && cartas.partes[m[1]].fuente === "p" ? (m[2] === "nombre" ? "propietario" : "identificacion") : null;
}

const cartaPedidos = (id) => { const c = Cartas.carta(id); return [...c.vehiculo, ...c.datos]; };
const cartaEntrada = (campo) => $("k-" + (["dia", "mes", "anio"].includes(campo) ? "fecha" : campo.replace("_", "-")));
const cartaNombreDato = (campo) => (campo === "fecha" ? "fecha" : Cartas.ETIQUETAS[campo].toLowerCase());

function resumenCartas() {
  const faltan = Cartas.faltantes(cartas.id, cartaValores()).length;
  if (cartas.descargada) return "Descargada";
  if (!valorCampo("placa") && !valorCampo("marca") && !cartasConDatos()) return "Responsabilidad y garantía";
  return faltan ? (faltan === 1 ? "Falta 1 dato" : `Faltan ${faltan} datos`) : "Carta completa";
}
const cartasDescargadas = () => cartas.descargada;
const cartasConDatos = () => !!(cartas.centro || cartas.servicio || ["entrega", "recibe"].some((r) => cartas.partes[r].nombre || cartas.partes[r].cedula));

/* ---------- Preguntas ---------- */

function crear(etiqueta, clase, texto) {
  const e = document.createElement(etiqueta);
  if (clase) e.className = clase;
  if (texto !== undefined) e.textContent = texto;
  return e;
}

function cartaTarjeta(n, titulo, explicacion) {
  const card = crear("div", "card k-bloque");
  const h = crear("h3", "card-t");
  h.append(crear("span", "k-num", String(n)), crear("span", "", titulo));
  card.append(h);
  if (explicacion) card.append(crear("p", "k-explica", explicacion));
  return card;
}

/* Un dato: etiqueta, caja, dónde encontrarlo y, si falta verificarlo, el recorte de la tarjeta. */
function cartaCampo(campo, etiqueta, { tipo = "text", ayuda = "", opciones = null, digitos = false, escribir }) {
  const f = crear("div", "field k-campo"); f.dataset.k = campo;
  const id = "k-" + campo.replace("_", "-");
  const l = crear("label", "", etiqueta); l.htmlFor = id;
  const i = document.createElement("input");
  Object.assign(i, { id, type: tipo, autocomplete: "off" });
  if (tipo === "text") { i.spellcheck = false; i.style.textTransform = "uppercase"; }
  if (digitos) i.inputMode = "numeric";
  i.addEventListener("input", () => escribir(i.value));
  i.addEventListener("focus", () => cartaResaltar(campo));
  i.addEventListener("blur", () => cartaResaltar(null));
  f.append(l, i);
  if (opciones) {
    const fila = crear("div", "k-chips");
    for (const o of opciones) {
      const b = crear("button", "suave", o); b.type = "button"; b.dataset.valor = o.toUpperCase();
      b.addEventListener("click", () => { i.value = tipo === "date" ? hoyISO() : o; escribir(i.value); });
      fila.append(b);
    }
    f.append(fila);
  }
  if (ayuda) f.append(crear("div", "hint", ayuda));
  const rev = crear("div", "k-revisar"); rev.hidden = true;
  const lienzo = document.createElement("canvas"); lienzo.setAttribute("role", "img");
  lienzo.setAttribute("aria-label", "Recorte de la tarjeta: " + etiqueta);
  const ok = crear("button", "suave", "Está correcto"); ok.type = "button";
  ok.addEventListener("click", () => cartaConfirmar(campo));
  rev.append(crear("span", "", "Sin verificar: compáralo con la tarjeta."), lienzo, ok);
  f.append(rev);
  return f;
}

function cartaConfirmar(campo) {
  const origen = cartaOrigen(campo);
  const b = origen && document.querySelector(`.rev-fila[data-id="${origen}"] .rev-edit button`);
  if (b && !b.hidden) b.click();   // la confirmación del paso 1 actualiza también los documentos
  if (cartaDudoso(campo)) {
    const m = /^(entrega|recibe)_(nombre|cedula)$/.exec(campo);
    const ids = !m ? [campo] : m[2] === "cedula" ? [`${cartas.partes[m[1]].fuente}_cedula`]
      : ["nombre1", "nombre2", "apellido1", "apellido2"].map((x) => `${cartas.partes[m[1]].fuente}_${x}`);
    ids.forEach((x) => $("f-" + x) && $("f-" + x).classList.remove("dudoso"));
    pintarCartas();
  }
}

function cartaEscribirVehiculo(campo, valor) {
  if (campo === "servicio") { cartas.servicio = valor.toUpperCase(); cartaCambio(); return; }
  const destino = $("f-" + campo);
  destino.value = valor.toUpperCase();
  destino.dispatchEvent(new Event("input"));   // actualiza documentos, resumen y esta pantalla
}

/* Al escribir sobre alguien tomado de los documentos pasa a ser "otra persona", sin tocar los documentos. */
function cartaEscribirPersona(rol, dato, valor) {
  const p = cartas.partes[rol];
  if (p.fuente !== "otro") Object.assign(p, cartaPersona(rol), { fuente: "otro" });
  p[dato] = valor.toUpperCase();
  cartaCambio();
}

function cartaElegirFuente(rol, fuente) {
  const p = cartas.partes[rol];
  document.activeElement.blur();
  p.fuente = fuente;
  if (fuente === "otro") { p.nombre = ""; p.cedula = ""; }
  cartaCambio();
  if (fuente === "otro") $(`k-${rol}-nombre`).focus();
}

function cartaCambio() { pintarCartas(); actualizarPasos(); }

function construirPreguntas() {
  const def = Cartas.carta(cartas.id), cont = $("carta-preguntas"); cont.innerHTML = "";

  const carro = cartaTarjeta(1, "El carro", "Llega de la tarjeta de propiedad. Si corriges algo aquí, cambia también en los documentos.");
  const rejilla = crear("div", "k-rejilla");
  for (const campo of def.vehiculo) {
    const c = CARTA_VEHICULO[campo];
    rejilla.append(cartaCampo(campo, c[cartas.id] || c.etiqueta, {
      ayuda: "En la tarjeta: " + c.donde, opciones: c.opciones, digitos: c.digitos,
      escribir: (v) => cartaEscribirVehiculo(campo, v),
    }));
  }
  carro.append(rejilla);

  const gente = cartaTarjeta(2, "Las personas", "Se llenan una vez y sirven para las dos cartas.");
  for (const rol of ["entrega", "recibe"]) {
    const r = CARTA_ROLES[rol], caja = crear("div", "k-persona");
    caja.append(crear("h4", "", r.titulo), crear("p", "k-explica", r[cartas.id]));
    const seg = crear("div", "seg k-fuente"); seg.setAttribute("role", "radiogroup"); seg.setAttribute("aria-label", r.titulo + ": de dónde salen sus datos");
    for (const [v, t] of CARTA_FUENTES) {
      const l = crear("label"), radio = document.createElement("input");
      Object.assign(radio, { type: "radio", name: "k-fuente-" + rol, value: v });
      radio.addEventListener("change", () => cartaElegirFuente(rol, v));
      l.append(radio, crear("span", "", t)); seg.append(l);
    }
    caja.append(seg, crear("div", "hint k-vacia"),
      cartaCampo(rol + "_nombre", "Nombre completo", { escribir: (v) => cartaEscribirPersona(rol, "nombre", v) }),
      cartaCampo(rol + "_cedula", "Cédula", { digitos: true, escribir: (v) => cartaEscribirPersona(rol, "cedula", v) }));
    gente.append(caja);
    if (rol === "entrega") {
      const cambiar = crear("button", "suave k-cambiar", "⇅ Intercambiar quién entrega y quién recibe"); cambiar.type = "button";
      cambiar.addEventListener("click", () => {
        document.activeElement.blur();   // la caja con el cursor no se reescribe: se suelta antes de cambiarlas
        const p = cartas.partes; [p.entrega, p.recibe] = [p.recibe, p.entrega]; cartaCambio();
      });
      gente.append(cambiar);
    }
  }

  const fin = cartaTarjeta(3, def.datos.includes("centro") ? "Lugar, fecha e inspección" : "Lugar y fecha", "");
  fin.append(cartaCampo("ciudad", "Ciudad donde se firma", { escribir: (v) => { cartas.ciudad = v; cartaCambio(); } }),
    cartaCampo("fecha", "Fecha", { tipo: "date", opciones: ["Hoy"], escribir: (v) => { cartas.fecha = v; cartaCambio(); } }));
  if (def.datos.includes("centro")) {
    fin.append(cartaCampo("centro", "Centro de diagnóstico donde se inspeccionó", {
      opciones: CONFIG.cartas.centrosDiagnostico, escribir: (v) => { cartas.centro = v; cartaCambio(); },
    }));
  }
  fin.append(crear("p", "msg aviso k-ojo", def.ojo));

  cont.append(carro, gente, fin);
}

/* ---------- La carta en pantalla ---------- */

function cartaResaltar(campo) {
  cartas.activo = campo;
  const hoja = $("carta-hoja");
  let primero = null;
  hoja.querySelectorAll(".hueco").forEach((h) => {
    const si = h.dataset.k === campo || (campo === "fecha" && ["dia", "mes", "anio"].includes(h.dataset.k));
    h.classList.toggle("activo", si);
    if (si && !primero) primero = h;
  });
  // Solo se desplaza la columna de la carta (en pantallas anchas), nunca la página.
  const col = $("carta-columna");
  if (primero && col.scrollHeight > col.clientHeight) {
    const d = primero.getBoundingClientRect().top - col.getBoundingClientRect().top;
    if (d < 40 || d > col.clientHeight - 60) col.scrollTop += d - col.clientHeight / 3;
  }
}

function cartaIrA(campo) {
  const i = cartaEntrada(campo);
  if (!i) return;
  i.scrollIntoView({ behavior: "smooth", block: "center" });
  i.focus({ preventScroll: true });
}

function pintarHoja(v) {
  const hoja = $("carta-hoja"); hoja.innerHTML = "";
  if (CONFIG.cartas.marcaDeAgua) { const m = crear("img", "hoja-marca"); m.src = CONFIG.cartas.marcaDeAgua; m.alt = ""; hoja.append(m); }
  const texto = (destino, partes) => {
    for (const p of partes) {
      if (!p.campo) { destino.append(p.b ? crear("strong", "", p.s) : document.createTextNode(p.s)); continue; }
      const h = crear("button", "hueco", p.vacio ? Cartas.ETIQUETAS[p.campo] : p.s); h.type = "button"; h.dataset.k = p.campo;
      const campo = p.campo;
      const estado = p.vacio ? "vacio" : cartaDudoso(campo) ? "dudoso" : "lleno";
      h.classList.add(estado);
      h.title = (estado === "vacio" ? "Falta: " : estado === "dudoso" ? "Sin verificar: " : "Cambiar: ") + Cartas.ETIQUETAS[campo].toLowerCase();
      h.addEventListener("click", () => cartaIrA(campo));
      destino.append(h);
    }
  };
  for (const b of Cartas.bloques(cartas.id, v)) {
    if (b.firmas) {
      const fila = crear("div", "hoja-firmas");
      for (const col of b.firmas) {
        const c = crear("div");
        for (const linea of col) { const d = crear("div"); texto(d, linea); c.append(d); }
        fila.append(c);
      }
      hoja.append(fila);
      continue;
    }
    const p = crear("p", `hoja-p ${b.alinear}${b.vineta ? " vineta" : ""}`);
    p.style.marginBottom = b.despues / 14 + "em";
    texto(p, b.partes); hoja.append(p);
  }
  if (cartas.activo) cartaResaltar(cartas.activo);
}

/* Actualiza todo sin reconstruir las cajas (no se pierde el cursor). */
function pintarCartas() {
  if (!$("carta-preguntas").children.length) return;
  const v = cartaValores(), def = Cartas.carta(cartas.id);
  const poner = (campo, valor) => { const i = cartaEntrada(campo); if (i && document.activeElement !== i && i.value !== valor) i.value = valor; };
  for (const campo of def.vehiculo) poner(campo, campo === "servicio" ? cartaServicio() : valorCampo(campo));
  for (const rol of ["entrega", "recibe"]) {
    const p = cartaPersona(rol), fuente = cartas.partes[rol].fuente;
    poner(rol + "_nombre", p.nombre); poner(rol + "_cedula", p.cedula);
    document.querySelectorAll(`input[name="k-fuente-${rol}"]`).forEach((r) => { r.checked = r.value === fuente; });
    const nota = $(`k-${rol}-nombre`).closest(".k-persona").querySelector(".k-vacia");
    nota.hidden = !(fuente !== "otro" && !p.nombre && !p.cedula);
    nota.textContent = fuente === "p" ? "Aún no hay datos del propietario: lee la tarjeta o escríbelos aquí."
      : "Aún no hay datos del comprador: escríbelos aquí o en el paso de documentos.";
  }
  poner("ciudad", cartas.ciudad); poner("fecha", cartas.fecha); poner("centro", cartas.centro);

  const pedidos = cartaPedidos(cartas.id), faltan = Cartas.faltantes(cartas.id, v);
  document.querySelectorAll(".k-campo").forEach((f) => {
    const campo = f.dataset.k, dudoso = !faltan.includes(campo) && cartaDudoso(campo);
    f.dataset.estado = faltan.includes(campo) ? "falta" : dudoso ? "dudoso" : "ok";
    f.querySelector("input").classList.toggle("dudoso", dudoso);
    f.querySelectorAll(".k-chips button").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.valor === String(v[campo] || "").toUpperCase())));
    const rev = f.querySelector(".k-revisar"); rev.hidden = !dudoso;
    if (dudoso) {
      const origen = cartaOrigen(campo), de = origen && document.querySelector(`.rev-fila[data-id="${origen}"] canvas`);
      const a = rev.querySelector("canvas"); a.hidden = !(de && de.width);
      if (!a.hidden) { a.width = de.width; a.height = de.height; a.getContext("2d").drawImage(de, 0, 0); }
    }
  });

  const dudosos = pedidos.filter((c) => c !== "fecha" && !faltan.includes(c) && cartaDudoso(c));
  $("carta-barra").style.width = Math.round(((pedidos.length - faltan.length) / pedidos.length) * 100) + "%";
  const partes = [faltan.length ? `${pedidos.length - faltan.length} de ${pedidos.length} datos · falta${faltan.length === 1 ? "" : "n"} ${faltan.length}` : "La carta está completa"];
  if (dudosos.length) partes.push(`${dudosos.length} sin verificar`);
  $("carta-cuenta").textContent = partes.join(" · ");
  const sig = faltan[0] || dudosos[0], b = $("carta-siguiente");
  b.hidden = !sig;
  if (sig) { b.textContent = `${faltan[0] ? "Llenar" : "Verificar"}: ${cartaNombreDato(sig)} →`; b.onclick = () => cartaIrA(sig); }

  document.querySelectorAll('input[name="carta"]').forEach((r) => {
    r.checked = r.value === cartas.id;
    const n = Cartas.faltantes(r.value, v).length;
    r.parentElement.querySelector(".k-cuenta").textContent = n ? (n === 1 ? "Falta 1 dato" : `Faltan ${n} datos`) : "✓ Completa";
  });
  pintarHoja(v);
}

/* ---------- Vista previa y descargas ---------- */

let marcaDatos = null;
async function cargarMarcaCartas() {
  if (!CONFIG.cartas.marcaDeAgua) return null;
  if (marcaDatos) return marcaDatos;
  try {
    const r = await fetch(CONFIG.cartas.marcaDeAgua);
    if (!r.ok) return null;
    const b = await r.blob();
    marcaDatos = await new Promise((ok) => { const f = new FileReader(); f.onload = () => ok(f.result); f.readAsDataURL(b); });
  } catch (e) { /* sin marca de agua la carta sale igual */ }
  return marcaDatos;
}

async function cartaPaginas(id) {
  const [{ jsPDF }, marca] = await Promise.all([cargarJsPDF(), cargarMarcaCartas()]);
  return { jsPDF, paginas: Cartas.paginas(id, cartaValores(), { medir: Dibujo.crearMedidor(jsPDF), marca }) };
}

function cartaArchivo(id, ext) {
  const placa = valorCampo("placa").replace(/[^A-Z0-9]/g, "");
  return `${Cartas.carta(id).archivo}${placa ? " " + placa : ""}.${ext}`;
}

async function descargarCarta(formato) {
  const id = cartas.id, nombre = cartaArchivo(id, formato);
  if (formato === "pdf") {
    const { jsPDF, paginas } = await cartaPaginas(id);
    Dibujo.aPDF(jsPDF, paginas).save(nombre);
  } else {
    const [JSZip, marca] = await Promise.all([cargarJSZip(), cargarMarcaCartas()]);
    const bytes = await Cartas.docx(JSZip, id, cartaValores(), { marca: marca && marca.split(",")[1] });
    descargarBlob(bytes, nombre, "application/vnd.openxmlformats-officedocument.wordprocessingml.document");
  }
  const v = cartaValores(), faltan = Cartas.faltantes(id, v);
  const dudosos = cartaPedidos(id).filter((c) => c !== "fecha" && !faltan.includes(c) && cartaDudoso(c));
  const ok = $("carta-ok"); $("carta-aviso").hidden = true;
  ok.textContent = `Descargado: ${nombre}.`
    + (faltan.length ? ` Quedaron en blanco: ${faltan.map(cartaNombreDato).join(", ")}.` : "")
    + (dudosos.length ? ` Sin verificar: ${dudosos.map(cartaNombreDato).join(", ")}.` : "");
  ok.hidden = false;
  cartas.descargada = true; actualizarPasos();
}

function vistaCarta() {
  docVista = { carta: cartas.id };
  return mostrarVista(Cartas.carta(cartas.id).nombre, "Descargar Word", async () => (await cartaPaginas(cartas.id)).paginas);
}

/* ---------- Inicio ---------- */

function construirTiposDeCarta() {
  const cont = $("carta-tipos"); cont.innerHTML = "";
  for (const c of Cartas.CARTAS) {
    const l = crear("label", "k-tipo"), radio = document.createElement("input");
    Object.assign(radio, { type: "radio", name: "carta", value: c.id });
    radio.addEventListener("change", () => {
      cartas.id = c.id; cartas.descargada = false; cartas.activo = null;
      $("carta-ok").hidden = true; $("carta-aviso").hidden = true;
      construirPreguntas(); cartaCambio();
    });
    const t = crear("span", "k-tipo-t");
    t.append(crear("strong", "", c.nombre), crear("span", "", c.paraQue), crear("span", "k-firma", c.firma), crear("span", "k-cuenta"));
    l.append(radio, t); cont.append(l);
  }
}

function reiniciarCartas() {
  cartas = cartasEnBlanco();
  $("carta-ok").hidden = true; $("carta-aviso").hidden = true;
  construirPreguntas(); cartaCambio();
}

construirTiposDeCarta();
$("carta-ver-hoja").addEventListener("click", () => $("carta-columna").scrollIntoView({ behavior: "smooth", block: "start" }));
$("carta-vista").addEventListener("click", (e) => conCarga(e.currentTarget, "Abriendo…", vistaCarta, "carta"));
$("carta-word").addEventListener("click", (e) => conCarga(e.currentTarget, "Generando…", () => descargarCarta("docx"), "carta"));
$("carta-pdf").addEventListener("click", (e) => conCarga(e.currentTarget, "Generando…", () => descargarCarta("pdf"), "carta"));
reiniciarCartas();
