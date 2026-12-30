// La vista anuncia la transición mediante su región de estado existente.
export const crearEstadoVacio = (
  mensaje,
  { accion, etiqueta = "div" } = {}
) => {
  const aviso = document.createElement(etiqueta);
  aviso.className = "estado-vacio";
  const texto = document.createElement("p");
  texto.className = "estado-vacio__texto";
  texto.textContent = mensaje;
  aviso.append(texto);
  if (accion) {
    accion.classList.add("estado-vacio__accion");
    aviso.append(accion);
  }
  return aviso;
};
