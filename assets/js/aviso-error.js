export const mostrarAvisoError = (
  contenedor,
  { titulo, descripcion, salida, accion }
) => {
  const aviso = document.createElement("section");
  aviso.className = "aviso-error";
  aviso.setAttribute("aria-labelledby", "titulo-aviso-error");
  aviso.setAttribute("aria-describedby", "descripcion-aviso-error");

  const encabezado = document.createElement("h1");
  encabezado.id = "titulo-aviso-error";
  encabezado.className = "aviso-error__titulo";
  encabezado.setAttribute("aria-describedby", "descripcion-aviso-error");
  encabezado.textContent = titulo;
  const texto = document.createElement("p");
  texto.id = "descripcion-aviso-error";
  texto.textContent = descripcion;

  const acciones = document.createElement("div");
  acciones.className = "aviso-error__acciones";
  if (accion) {
    const boton = document.createElement("button");
    boton.type = "button";
    boton.className = "boton boton--principal";
    boton.textContent = accion.texto;
    boton.addEventListener("click", accion.ejecutar, { once: true });
    acciones.append(boton);
  }
  const enlace = document.createElement("a");
  enlace.className = accion ? "enlace-texto" : "boton boton--principal";
  enlace.href = salida.href;
  enlace.textContent = salida.texto;
  acciones.append(enlace);

  aviso.append(encabezado, texto, acciones);
  contenedor.replaceChildren(aviso);
  return encabezado;
};
