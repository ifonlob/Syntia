"use strict";

import { obtenerTodos, borrar } from "./almacen.js";
import { cargarMensajes } from "./ui.js";

const actualizarListado = async () => {
  const mensajes = await obtenerTodos("mensajes");
  cargarMensajes(mensajes);
};

const gestionarAccionesMensaje = async (evento) => {
  const elementoPulsado = evento.target;

  const botonBorrar = elementoPulsado.closest('[data-accion="borrar-mensaje"]');

  if (!botonBorrar) return;

  const tarjeta = botonBorrar.closest("[data-mensaje-id]");

  if (!tarjeta) return;

  const id = tarjeta.dataset.mensajeId;

  const confirmarBorrado = confirm(
    "¿Estás segura de que quieres borrar este mensaje?"
  );

  if (!confirmarBorrado) return;

  try {
    await borrar("mensajes", id);
    await actualizarListado();
  } catch (error) {
    console.error("No se pudo borrar el mensaje o actualizar el listado:", error);
  }
};

export const inicializarMensajes = async () => {
  const contenedor = document.querySelector(".contenido-seccion");

  if (!contenedor) return;

  contenedor.addEventListener("click", gestionarAccionesMensaje);

  await actualizarListado();
};
