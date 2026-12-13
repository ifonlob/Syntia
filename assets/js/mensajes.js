"use strict";

import { obtenerTodos, borrar } from "./almacen.js";
import { cargarMensajes } from "./ui.js";

const montarMensajesEn = async (contenedor, { signal, estadoSeccion }) => {
  if (!contenedor || signal?.aborted) return;

  let mensajes = await obtenerTodos("mensajes");
  if (signal?.aborted) return;
  cargarMensajes(mensajes);
  contenedor.append(estadoSeccion);

  const selectorBorrar = '[data-accion="borrar-mensaje"]';

  contenedor.addEventListener(
    "click",
    async (evento) => {
      const botonBorrar = evento.target.closest(selectorBorrar);
      if (!botonBorrar || botonBorrar.disabled || signal?.aborted) return;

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
        if (signal?.aborted) return;
        estadoSeccion.textContent =
          error.status === 404
            ? "El mensaje ya no existe. Recarga la página para actualizar el listado."
            : "No se ha podido borrar el mensaje. Inténtalo de nuevo.";
        botonesBorrar.forEach((boton) => (boton.disabled = false));
        return;
      }

      if (signal?.aborted) return;
      mensajes = mensajes.filter((mensaje) => String(mensaje.id) !== id);
      cargarMensajes(mensajes);
      contenedor.append(estadoSeccion);
      estadoSeccion.textContent = "Mensaje borrado.";
    },
    { signal }
  );
};

export const montarMensajes = async (contenedor, { signal } = {}) => {
  if (!contenedor) return;
  const estadoSeccion = document.createElement("p");
  estadoSeccion.id = "estado-seccion";
  estadoSeccion.setAttribute("role", "status");
  await montarMensajesEn(contenedor, { signal, estadoSeccion });
};

export const inicializarMensajes = async (estadoSeccion) => {
  const contenedor = document.querySelector(".contenido-seccion");
  if (!contenedor || !estadoSeccion) return;
  const controlador = new AbortController();
  await montarMensajesEn(contenedor, {
    signal: controlador.signal,
    estadoSeccion,
  });
};
