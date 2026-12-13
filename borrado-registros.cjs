const colecciones = {
  aparicionessintomas: "aparicionesSintomas",
  tomasmedicacion: "tomasMedicacion",
  entradasdiarias: "entradasDiarias",
  usuarios: "usuarios",
};

module.exports = async (req, res, next) => {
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
