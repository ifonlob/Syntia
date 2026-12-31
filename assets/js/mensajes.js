"use strict";

import { mostrarAviso } from "./aviso.js";
import { obtenerTodos, borrar } from "./almacen.js";
import { crearEstadoCarga } from "./estado-carga.js";
import {
  escrituraPuedeLlegarTarde,
  avisoEscrituraPendiente,
  mensajeError,
} from "./peticiones.js";
import { cargarMensajes, hacerAnunciable } from "./ui.js";
import { obtenerSesion } from "./sesion.js";

const montarMensajesEn = async (contenedor, { signal, estadoSeccion }) => {
  if (!contenedor || signal?.aborted) return;

  const usuarioId = obtenerSesion()?.id;
  if (!usuarioId) return;
  const datos = await obtenerTodos(
    "mensajes",
    { usuarioId, usuarioId_ne: "" },
    { signal }
  );
  if (signal?.aborted || obtenerSesion()?.id !== usuarioId) return;
  let mensajes = datos.filter(
    (mensaje) => String(mensaje.usuarioId ?? "") === usuarioId
  );
  const listado = document.createElement("div");
  listado.classList.add("mensajes");
  const cargaBorrado = crearEstadoCarga(estadoSeccion, listado, { signal });
  contenedor.replaceChildren(listado, estadoSeccion);
  cargarMensajes(listado, mensajes);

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
      if (
        obtenerSesion()?.id !== usuarioId ||
        !mensajes.some((mensaje) => String(mensaje.id) === id)
      )
        return;
      const botonesBorrar = [...listado.querySelectorAll(selectorBorrar)];
      const indice = botonesBorrar.indexOf(botonBorrar);
      const terminarCarga = cargaBorrado.iniciar("Borrando mensaje…");
      if (
        document.activeElement === botonBorrar ||
        document.activeElement === document.body
      ) {
        estadoSeccion.tabIndex = -1;
        estadoSeccion.focus();
      }
      botonesBorrar.forEach((boton) => (boton.disabled = true));

      try {
        await borrar("mensajes", id);
      } catch (error) {
        if (signal?.aborted) return;
        const pendiente = escrituraPuedeLlegarTarde(error);
        mostrarAviso(
          estadoSeccion,
          pendiente ? "warning" : "error",
          pendiente
            ? avisoEscrituraPendiente(error)
            : error.status === 404
              ? "El mensaje ya no existe. Recarga la página para actualizar el listado."
              : mensajeError(
                  error,
                  "No se ha podido borrar el mensaje. Inténtalo de nuevo."
                )
        );
        botonesBorrar.forEach((boton) => (boton.disabled = false));
        if (document.activeElement === estadoSeccion) botonBorrar.focus();
        return;
      } finally {
        terminarCarga();
      }

      if (signal?.aborted) return;
      mensajes = mensajes.filter((mensaje) => String(mensaje.id) !== id);
      cargarMensajes(listado, mensajes);
      mostrarAviso(estadoSeccion, "success", "Mensaje borrado.");
      if (document.activeElement === estadoSeccion) {
        const restantes = listado.querySelectorAll(selectorBorrar);
        const vecino = restantes[Math.min(indice, restantes.length - 1)];
        const destino = vecino ?? listado.querySelector("h1");
        if (!vecino) destino.tabIndex = -1;
        destino.focus();
      }
    },
    { signal }
  );
};

export const montarMensajes = async (contenedor, { signal } = {}) => {
  if (!contenedor) return;
  const estadoSeccion = document.createElement("p");
  estadoSeccion.id = "estado-seccion";
  hacerAnunciable(estadoSeccion);
  await montarMensajesEn(contenedor, { signal, estadoSeccion });
};
