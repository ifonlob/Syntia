const comprobarContrato = require("./scripts/contrato-api.cjs");

const colecciones = {
  aparicionessintomas: "aparicionesSintomas",
  tomasmedicacion: "tomasMedicacion",
  entradasdiarias: "entradasDiarias",
  usuarios: "usuarios",
  mensajes: "mensajes",
};

const coleccionesDependientes = [
  colecciones.aparicionessintomas,
  colecciones.tomasmedicacion,
];

const insertarRegistro = async (req, res, registros) => {
  const registro = await registros.insert(req.body).write();
  const ruta = req.originalUrl.replace(/\/$/, "");
  const rutaRegistro = `${req.protocol}://${req.get("host")}${ruta}/${encodeURIComponent(registro.id)}`;
  return res
    .set("Access-Control-Expose-Headers", "Location")
    .location(rutaRegistro)
    .status(201)
    .json(registro);
};

module.exports = async (req, res, next) => {
  const estado = comprobarContrato(req, res);
  if (estado) return res.status(estado).json({});

  if (req.method === "POST") {
    const coleccion = req.path.split("/")[1];
    const entradas = req.app.db.get("entradasDiarias");
    const { usuarioId, fecha, entradaId } = req.body;
    if (
      coleccion === "entradasDiarias" &&
      entradas
        .some(
          (entrada) =>
            String(entrada.usuarioId ?? "") === String(usuarioId) &&
            entrada.fecha === fecha
        )
        .value()
    )
      return res.status(409).json({});
    if (
      coleccionesDependientes.includes(coleccion) &&
      !entradas.getById(entradaId).value()
    )
      return res.status(409).json({});

    // Comprobar e insertar en el mismo turno; todas las altas codifican Location.
    try {
      return await insertarRegistro(req, res, req.app.db.get(coleccion));
    } catch (error) {
      return next(error);
    }
  }

  const ruta =
    /^\/(aparicionesSintomas|tomasMedicacion|entradasDiarias|usuarios|mensajes)\/([^/]+)\/?$/i;
  const coincidencia = req.method === "DELETE" && req.path.match(ruta);
  if (!coincidencia) return next();

  let id;
  try {
    id = decodeURIComponent(coincidencia[2]);
  } catch {
    return res.status(400).json({});
  }

  // El DELETE del router nativo purga también referencias rotas de otras filas.
  const coleccion = colecciones[coincidencia[1].toLowerCase()];
  const registros = req.app.db.get(coleccion);
  if (!registros.getById(id).value()) return res.status(404).json({});
  if (
    coleccion === "usuarios" &&
    req.app.db
      .get("entradasDiarias")
      .some((entrada) => String(entrada.usuarioId ?? "") === id)
      .value()
  )
    return res.status(409).json({});
  if (
    coleccion === "entradasDiarias" &&
    coleccionesDependientes.some((dependiente) =>
      req.app.db
        .get(dependiente)
        .some((registro) => String(registro.entradaId) === id)
        .value()
    )
  ) {
    return res.status(409).json({});
  }

  try {
    await registros.removeById(id).write();
    return res.json({});
  } catch (error) {
    return next(error);
  }
};
