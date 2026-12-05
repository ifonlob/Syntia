"use strict";

import { obtenerPorId, borrar } from "./almacen.js";
import { mostrarDatosPerfil } from "./ui.js";

export const inicializarPerfil = async () => {
  const usuarioActivoId = sessionStorage.getItem("usuarioActivoId");

  const contenedorPrincipal = document.querySelector(".contenido-seccion");

  if (!contenedorPrincipal) return;

  if (!usuarioActivoId) {
    contenedorPrincipal.textContent =
      "No hay ningún usuario con la sesión iniciada.";
    return;
  }

  const usuario = await obtenerPorId("usuarios", usuarioActivoId);
  mostrarDatosPerfil(usuario);

  const botonDeBorrado = contenedorPrincipal.querySelector(
    ".tarjeta-perfil__boton--eliminar"
  );

  const estadoPerfil = contenedorPrincipal.querySelector(
    ".tarjeta-perfil__estado"
  );

  botonDeBorrado.addEventListener("click", async () => {
    const confirmacion = window.confirm(
      "¿Estás seguro de que quieres eliminar tu cuenta? Esta acción no se puede deshacer."
    );

    if (!confirmacion) return;

    botonDeBorrado.disabled = true;
    estadoPerfil.textContent = "Eliminando la cuenta…";

    try {
      await borrar("usuarios", usuarioActivoId);
    } catch (error) {
      estadoPerfil.textContent =
        error.status === 404
          ? "No se ha podido encontrar la cuenta que quieres eliminar."
          : "No se ha podido eliminar la cuenta. Inténtalo de nuevo.";
      botonDeBorrado.disabled = false;
      return;
    }

    sessionStorage.removeItem("usuarioActivoId");
    window.location.href = "./registro.html";
  });
};
