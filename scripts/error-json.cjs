// Express reconoce un manejador de errores por sus cuatro parámetros.
module.exports = (error, _req, res, next) => {
  if (res.headersSent) return next(error);
  const estado = error.status >= 400 && error.status < 500 ? error.status : 500;
  res.set({ "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" });
  res.status(estado).json({});
};
