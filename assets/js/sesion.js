"use strict";

import { esIdValido } from "./validacion.js";

const claveSesion = "usuarioActivo";

export const urlApi = () =>
  globalThis.document?.querySelector('meta[name="syntia-api"]')?.content ===
  "/api"
    ? new URL("/api", window.location.origin).href
    : "http://localhost:3000";

// El flujo heredado solo existe contra la API de desarrollo sin
// autenticación; en la demo (meta /api) nunca se alcanza.
export const permitirFlujoLegado = () =>
  globalThis.document?.querySelector('meta[name="syntia-api"]')?.content !==
  "/api";

export const EVENTO_SESION = "cambio-sesion";
export const ANTES_DE_CERRAR = "antes-de-cerrar-sesion";

export const obtenerSesion = () => {
  const sesion = sessionStorage.getItem(claveSesion);
  if (!sesion) return null;
  try {
    const usuario = JSON.parse(sesion);
    if (
      typeof usuario?.id === "string" &&
      esIdValido(usuario.id) &&
      (usuario.nombreUsuario === undefined ||
        typeof usuario.nombreUsuario === "string")
    ) {
      return { id: usuario.id, nombreUsuario: usuario.nombreUsuario };
    }
  } catch {
    // Una sesión incompleta o corrupta no permite abrir vistas privadas.
  }
  sessionStorage.removeItem(claveSesion);
  return null;
};

export const iniciarSesion = ({ id, nombreUsuario }) => {
  sessionStorage.setItem(
    claveSesion,
    JSON.stringify({ id: String(id), nombreUsuario })
  );
  document.dispatchEvent(new Event(EVENTO_SESION));
};

export const cerrarSesion = () => {
  sessionStorage.removeItem(claveSesion);
  // Revocación en el servidor si la API la practica (demo); en desarrollo
  // sin autenticación esta petición puede fallar sin afectar al cierre local.
  void fetch(`${urlApi()}/auth/logout`, {
    method: "POST",
    credentials: "same-origin",
  }).catch(() => {});
  document.dispatchEvent(new Event(EVENTO_SESION));
};

export const inicializarCabeceraSesion = () => {
  const cabecera = document.querySelector("[data-sesion-cabecera]");
  if (!cabecera) return;

  const enlaceAcceso = document.createElement("a");
  enlaceAcceso.classList.add("enlace-texto");
  enlaceAcceso.href = "#/login";
  enlaceAcceso.textContent = "Iniciar sesión";

  const nombre = document.createElement("span");

  const botonCerrar = document.createElement("button");
  botonCerrar.type = "button";
  botonCerrar.classList.add("enlace-texto", "sesion-cabecera__cerrar");
  botonCerrar.textContent = "Cerrar sesión";
  botonCerrar.addEventListener("click", () => {
    const aviso = new Event(ANTES_DE_CERRAR, { cancelable: true });
    if (document.dispatchEvent(aviso)) cerrarSesion();
  });

  const mostrarSesion = () => {
    const usuario = obtenerSesion();

    if (usuario) {
      nombre.textContent = usuario.nombreUsuario ?? "Sesión iniciada";
      cabecera.replaceChildren(nombre, botonCerrar);
    } else {
      const focoEnCerrar = document.activeElement === botonCerrar;
      cabecera.replaceChildren(enlaceAcceso);
      if (focoEnCerrar) enlaceAcceso.focus();
    }
  };

  document.addEventListener(EVENTO_SESION, mostrarSesion);
  window.addEventListener("pageshow", ({ persisted }) => {
    if (persisted) document.dispatchEvent(new Event(EVENTO_SESION));
  });
  mostrarSesion();
};
