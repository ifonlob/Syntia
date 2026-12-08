"use strict";

import { obtenerPorId, borrar } from "./almacen.js";
import { cerrarSesion, EVENTO_SESION, obtenerSesion } from "./sesion.js";
import { mostrarDatosPerfil } from "./ui.js";

export const inicializarPerfil = async (estadoSeccion) => {
  const contenedorPrincipal = document.querySelector(".contenido-seccion");
  if (!contenedorPrincipal) return;

  let ultimoUsuarioId;
  const cargarPerfil = async () => {
    const usuarioId = obtenerSesion()?.id ?? null;
    if (usuarioId === ultimoUsuarioId) return;
    ultimoUsuarioId = usuarioId;
    contenedorPrincipal.replaceChildren();

    if (!usuarioId) {
      estadoSeccion.textContent =
        "Inicia sesión para consultar, editar o eliminar tu perfil.";
      return;
    }

    estadoSeccion.textContent = "Cargando…";
    let usuario;
    try {
      usuario = await obtenerPorId("usuarios", usuarioId);
    } catch (error) {
      if (obtenerSesion()?.id !== usuarioId) return;

      console.error("No se pudo cargar el perfil:", error);
      estadoSeccion.textContent =
        error.status === 404
          ? "No se ha encontrado la información de tu perfil."
          : "No se pudo cargar el perfil. Comprueba que el servidor esté disponible y vuelve a intentarlo.";
      return;
    }

    if (obtenerSesion()?.id !== usuarioId) return;

    mostrarDatosPerfil(usuario);
    estadoSeccion.textContent = "";

    const botonDeBorrado = contenedorPrincipal.querySelector(
      ".tarjeta-perfil__boton--eliminar"
    );
    const estadoPerfil = contenedorPrincipal.querySelector(
      ".tarjeta-perfil__estado"
    );

    botonDeBorrado.addEventListener("click", async () => {
      if (obtenerSesion()?.id !== usuarioId) return;

      const confirmacion = window.confirm(
        "¿Estás seguro de que quieres eliminar tu cuenta? Esta acción no se puede deshacer."
      );
      if (!confirmacion) return;

      botonDeBorrado.disabled = true;
      estadoPerfil.textContent = "Eliminando la cuenta…";

      try {
        await borrar("usuarios", usuarioId);
      } catch (error) {
        estadoPerfil.textContent =
          error.status === 404
            ? "No se ha podido encontrar la cuenta que quieres eliminar."
            : "No se ha podido eliminar la cuenta. Inténtalo de nuevo.";
        botonDeBorrado.disabled = false;
        return;
      }

      if (obtenerSesion()?.id !== usuarioId) return;
      cerrarSesion();
      window.location.href = "./registro.html";
    });
  };

  document.addEventListener(EVENTO_SESION, cargarPerfil);
  await cargarPerfil();
};
