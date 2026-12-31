// Contrato de la API local. No autentica ni autoriza a una cuenta.
const campos = {
  usuarios: ["nombreUsuario", "email", "fechaNacimiento", "aceptaCondiciones"],
  mensajes: [
    "usuarioId",
    "nombre",
    "email",
    "telefono",
    "prefiereLlamada",
    "motivo",
    "mensaje",
  ],
  entradasDiarias: [
    "usuarioId",
    "fecha",
    "horasSueno",
    "nivelEnergia",
    "nivelEstres",
    "notas",
  ],
  definicionesSintomas: ["nombre", "categoria", "descripcion", "activo"],
  aparicionesSintomas: [
    "entradaId",
    "definicionSintomaId",
    "nombreRegistrado",
    "intensidad",
  ],
  medicamentos: ["nombre", "dosisPrescritaTexto"],
  tratamientos: [
    "medicamentoId",
    "vecesAlDia",
    "horas",
    "fechaInicio",
    "fechaFin",
  ],
  tomasMedicacion: [
    "entradaId",
    "medicamentoId",
    "nombreMedicamentoRegistrado",
    "dosisTexto",
    "hora",
    "nota",
    "estado",
  ],
};

const filtros = new Set([
  "id",
  "nombreUsuario",
  "email",
  "usuarioId",
  "usuarioId_ne",
  "entradaId",
  "fecha",
  "fecha_gte",
  "fecha_lte",
  "q",
  "_sort",
  "_order",
  "_page",
  "_limit",
]);
const horaValida = (valor) =>
  typeof valor === "string" && /^([01]\d|2[0-3]):[0-5]\d$/.test(valor);
const idValido = (valor) =>
  Number.isSafeInteger(valor) ||
  (typeof valor === "string" &&
    valor.length <= 128 &&
    valor.trim() !== "" &&
    valor !== "." &&
    valor !== ".." &&
    valor.isWellFormed());

const maximos = {
  nombreUsuario: 40,
  email: 254,
  telefono: 20,
  mensaje: 1000,
  dosisPrescritaTexto: 80,
  dosisTexto: 80,
};

// Algunos campos históricos son opcionales. Se exige el núcleo de cada alta.
const obligatorios = {
  usuarios: ["nombreUsuario", "email", "fechaNacimiento", "aceptaCondiciones"],
  mensajes: ["mensaje"],
  entradasDiarias: ["usuarioId", "fecha"],
  definicionesSintomas: ["nombre", "categoria"],
  aparicionesSintomas: ["entradaId", "definicionSintomaId"],
  medicamentos: ["nombre", "dosisPrescritaTexto"],
  tratamientos: ["medicamentoId", "vecesAlDia", "horas", "fechaInicio"],
  tomasMedicacion: ["entradaId", "medicamentoId"],
};

const referencias = {
  usuarioId: "usuarios",
  medicamentoId: "medicamentos",
  definicionSintomaId: "definicionesSintomas",
};

function hayConflicto(db, coleccion, dato) {
  if (db.get(coleccion).getById(dato.id).value()) return true;
  for (const [clave, tabla] of Object.entries(referencias)) {
    // Los almacenes parciales pueden carecer del catálogo completo.
    if (
      Object.hasOwn(dato, clave) &&
      db.has(tabla).value() &&
      !db.get(tabla).getById(dato[clave]).value()
    )
      return true;
  }
  return false;
}

function valorValido(clave, valor) {
  if (clave === "id" || clave.endsWith("Id")) return idValido(valor);
  if (clave === "aceptaCondiciones") return valor === true;
  if (["activo", "prefiereLlamada"].includes(clave))
    return typeof valor === "boolean";
  if (clave === "horasSueno")
    return Number.isFinite(valor) && valor >= 0 && valor <= 24;
  if (["nivelEnergia", "nivelEstres", "intensidad"].includes(clave))
    return (
      Number.isInteger(valor) &&
      valor >= (clave === "intensidad" ? 0 : 1) &&
      valor <= 10
    );
  if (clave === "vecesAlDia")
    return Number.isInteger(valor) && valor >= 1 && valor <= 96;
  if (clave === "horas")
    return (
      Array.isArray(valor) && valor.length <= 96 && valor.every(horaValida)
    );
  if (clave === "hora") return horaValida(valor);
  if (clave === "email")
    return (
      typeof valor === "string" &&
      valor.length <= 254 &&
      /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(valor)
    );
  if (clave === "creadoEn" || clave === "actualizadoEn")
    return (
      typeof valor === "string" &&
      valor.length <= 40 &&
      Number.isFinite(Date.parse(valor))
    );
  if (clave === "fechaFin" && valor === null) return true;
  if (clave.startsWith("fecha")) {
    if (typeof valor !== "string" || !/^\d{4}-\d\d-\d\d$/.test(valor))
      return false;
    const fecha = new Date(valor);
    return (
      Number.isFinite(fecha.getTime()) &&
      fecha.toISOString().slice(0, 10) === valor
    );
  }
  return typeof valor === "string" && valor.length <= (maximos[clave] ?? 10000);
}

function escrituraValida(req, coleccion, id) {
  const dato = req.body;
  if (!dato || typeof dato !== "object" || Array.isArray(dato)) return false;
  const admitidos = ["id", "creadoEn", "actualizadoEn", ...campos[coleccion]];
  if (
    !Object.entries(dato).every(
      ([clave, valor]) => admitidos.includes(clave) && valorValido(clave, valor)
    )
  )
    return false;
  if (
    req.method !== "PATCH" &&
    !obligatorios[coleccion].every((clave) => Object.hasOwn(dato, clave))
  )
    return false;
  if (
    obligatorios[coleccion].some(
      (clave) => typeof dato[clave] === "string" && !dato[clave].trim()
    )
  )
    return false;
  if (
    coleccion === "mensajes" &&
    (dato.nombre?.length > 80 ||
      (dato.prefiereLlamada && !dato.telefono?.trim()))
  )
    return false;
  if (req.method === "POST") {
    // lodash-id sustituye un 0 numérico por un ID nuevo al insertar.
    if (!idValido(dato.id) || dato.id === 0) return false;
  } else {
    const original = req.app.db.get(coleccion).getById(id).value();
    if (!original) return true; // El router responde 404.
    // Las compensaciones por PUT conservan las referencias de la fila.
    for (const clave of [
      "id",
      "entradaId",
      "usuarioId",
      "medicamentoId",
      "definicionSintomaId",
      "fecha",
    ]) {
      if (
        (req.method === "PUT" || Object.hasOwn(dato, clave)) &&
        dato[clave] !== original[clave]
      )
        return false;
    }
  }
  if (coleccion === "tratamientos")
    return (
      idValido(dato.medicamentoId) &&
      Array.isArray(dato.horas) &&
      dato.horas.length === dato.vecesAlDia &&
      Boolean(dato.fechaInicio) &&
      (!dato.fechaFin || dato.fechaFin >= dato.fechaInicio)
    );
  return true;
}

module.exports = (req, res) => {
  res.set({ "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" });
  const host = req.get("host");
  if (!/^(localhost|127\.0\.0\.1)(:\d+)?$/.test(host)) return 403;
  const origen = req.get("origin");
  if (origen && origen !== `http://${host}`) {
    if (req.baseUrl || !/^http:\/\/(localhost|127\.0\.0\.1):5500$/.test(origen))
      return 403;
    res.vary("Origin");
    res.set({
      "Access-Control-Allow-Origin": origen,
      "Access-Control-Allow-Methods": "GET, POST, PATCH, PUT, DELETE",
      "Access-Control-Allow-Headers": "Content-Type",
      "Access-Control-Expose-Headers": "X-Total-Count, Location",
    });
  }
  if (req.method === "OPTIONS") return 204;
  const lectura = req.method === "GET" || req.method === "HEAD";
  const consulta = new URLSearchParams(
    req.originalUrl.split("?").slice(1).join("?")
  );
  for (const [clave, valor] of consulta) {
    if (!lectura || !filtros.has(clave) || valor.length > 1000) return 400;
    if (clave !== "entradaId" && consulta.getAll(clave).length > 1) return 400;
    if (clave === "_sort" && valor !== "fecha,id") return 400;
    if (clave === "_order" && !["asc,asc", "desc,asc"].includes(valor))
      return 400;
    if (
      (clave === "_page" || clave === "_limit") &&
      !/^[1-9]\d{0,6}$/.test(valor)
    )
      return 400;
  }
  if (lectura && req.path === "/db") return 0;
  const ruta = req.path.match(/^\/([a-zA-Z]+)(?:\/([^/]+))?\/?$/);
  if (!ruta || !Object.hasOwn(campos, ruta[1])) return 404;
  const coleccion = ruta[1];
  let id;
  try {
    if (ruta[2]) id = decodeURIComponent(ruta[2]);
  } catch {
    return 400;
  }
  if (id !== undefined && !idValido(id)) return 400;
  if (lectura) return 0;
  if (req.get("X-HTTP-Method-Override")) return 405;
  if ((req.method === "POST") === Boolean(id)) return 405;
  const editables = [
    "entradasDiarias",
    "aparicionesSintomas",
    "tomasMedicacion",
  ];
  if (req.method === "DELETE")
    return [...editables, "usuarios", "mensajes"].includes(coleccion) ? 0 : 405;
  if (
    req.method !== "POST" &&
    !(req.method === "PATCH" && coleccion === "usuarios") &&
    !(["PUT", "PATCH"].includes(req.method) && editables.includes(coleccion))
  )
    return 405;
  if (!req.is("application/json")) return 415;
  if (!escrituraValida(req, coleccion, id)) return 422;
  if (req.method === "POST" && hayConflicto(req.app.db, coleccion, req.body))
    return 409;
  return 0;
};
