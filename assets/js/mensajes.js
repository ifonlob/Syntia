"use strict";

import { obtenerTodos, borrar } from "./almacen.js";
import { cargarMensajes } from "./ui.js";

export const inicializarMensajes = async (estadoSeccion) => {
  const contenedor = document.querySelector(".contenido-seccion");

  if (!contenedor) return;

  let mensajes = await obtenerTodos("mensajes");
  cargarMensajes(mensajes);

  const selectorBorrar = '[data-accion="borrar-mensaje"]';

  contenedor.addEventListener("click", async (evento) => {
    const botonBorrar = evento.target.closest(selectorBorrar);
    if (!botonBorrar || botonBorrar.disabled) return;

    const tarjeta = botonBorrar.closest("[data-mensaje-id]");
    if (!tarjeta) return;

    if (!confirm("¿Estás seguro de que quieres borrar este mensaje?")) return;

    const id = tarjeta.dataset.mensajeId;
    const botonesBorrar = contenedor.querySelectorAll(selectorBorrar);
    botonesBorrar.forEach((boton) => (boton.disabled = true));
    estadoSeccion.textContent = "Borrando mensaje…";

    try {
      await borrar("mensajes", id);
    } catch (error) {
      estadoSeccion.textContent =
        error.status === 404
          ? "El mensaje ya no existe. Recarga la página para actualizar el listado."
          : "No se ha podido borrar el mensaje. Inténtalo de nuevo.";
      botonesBorrar.forEach((boton) => (boton.disabled = false));
      return;
    }

    mensajes = mensajes.filter((mensaje) => String(mensaje.id) !== id);
    cargarMensajes(mensajes);
    estadoSeccion.textContent = "Mensaje borrado.";
  });
};
