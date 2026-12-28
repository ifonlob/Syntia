const colecciones = {
  aparicionessintomas: "aparicionesSintomas",
  tomasmedicacion: "tomasMedicacion",
  entradasdiarias: "entradasDiarias",
  usuarios: "usuarios",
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
      const entrada = await entradas.insert(req.body).write();
      const rutaEntrada = `${req.protocol}://${req.get("host")}${req.originalUrl}/${entrada.id}`;
      return res
        .set("Access-Control-Expose-Headers", "Location")
        .location(rutaEntrada)
        .status(201)
        .jsonp(entrada);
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
  const registros = req.app.db.get(colecciones[coincidencia[1].toLowerCase()]);
  if (!registros.getById(id).value()) return res.status(404).jsonp({});

  try {
    await registros.removeById(id).write();
    return res.jsonp({});
  } catch (error) {
    return next(error);
  }
};
