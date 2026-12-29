const colecciones = {
  aparicionessintomas: "aparicionesSintomas",
  tomasmedicacion: "tomasMedicacion",
  entradasdiarias: "entradasDiarias",
  usuarios: "usuarios",
};

const coleccionesDependientes = [
  colecciones.aparicionessintomas,
  colecciones.tomasmedicacion,
];

const insertarRegistro = async (req, res, registros) => {
  const registro = await registros.insert(req.body).write();
  const rutaRegistro = `${req.protocol}://${req.get("host")}${req.originalUrl}/${registro.id}`;
  return res
    .set("Access-Control-Expose-Headers", "Location")
    .location(rutaRegistro)
    .status(201)
    .jsonp(registro);
};

module.exports = async (req, res, next) => {
  if (req.method === "POST" && /^\/entradasDiarias\/?$/i.test(req.path)) {
    const usuarioId = String(req.body?.usuarioId ?? "");
    const fecha = req.body?.fecha;
    if (!usuarioId || !fecha) return next();

    const entradas = req.app.db.get("entradasDiarias");
    const ocupada = entradas
      .some(
        (entrada) =>
          String(entrada.usuarioId ?? "") === usuarioId &&
          entrada.fecha === fecha
      )
      .value();
    if (ocupada) return res.status(409).json({});

    try {
      // Comprobar e insertar en el mismo turno evita que ambas altas vean el día libre.
      return await insertarRegistro(req, res, entradas);
    } catch (error) {
      return next(error);
    }
  }

  const altaDependiente =
    req.method === "POST" &&
    req.path.match(/^\/(aparicionesSintomas|tomasMedicacion)\/?$/i);
  if (altaDependiente) {
    const entradaId = String(req.body?.entradaId ?? "");
    const existeEntrada =
      entradaId &&
      req.app.db
        .get("entradasDiarias")
        .some((entrada) => String(entrada.id) === entradaId)
        .value();
    if (!existeEntrada) return res.status(409).json({});

    // La inserción y la comprobación comparten turno con el borrado de la entrada.
    const coleccion = colecciones[altaDependiente[1].toLowerCase()];
    try {
      return await insertarRegistro(req, res, req.app.db.get(coleccion));
    } catch (error) {
      return next(error);
    }
  }

  const ruta =
    /^\/(aparicionesSintomas|tomasMedicacion|entradasDiarias|usuarios)\/([^/]+)\/?$/i;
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
  if (!registros.getById(id).value()) return res.status(404).jsonp({});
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
    return res.jsonp({});
  } catch (error) {
    return next(error);
  }
};
