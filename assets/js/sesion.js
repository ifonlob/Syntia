"use strict";

const claveSesion = "usuarioActivo";

export const EVENTO_SESION = "cambio-sesion";

export const obtenerSesion = () => {
  const sesion = sessionStorage.getItem(claveSesion);
  return sesion === null ? null : JSON.parse(sesion);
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
  document.dispatchEvent(new Event(EVENTO_SESION));
};

export const inicializarCabeceraSesion = () => {
  const cabecera = document.querySelector("[data-sesion-cabecera]");
  if (!cabecera) return;

  const enlaceAcceso = document.createElement("a");
  enlaceAcceso.classList.add("enlace-texto");
  enlaceAcceso.href = document.body.dataset.page ? "./login.html" : "#/login";
  enlaceAcceso.textContent = "Iniciar sesión";

  const nombre = document.createElement("span");

  const botonCerrar = document.createElement("button");
  botonCerrar.type = "button";
  botonCerrar.classList.add("enlace-texto", "sesion-cabecera__cerrar");
  botonCerrar.textContent = "Cerrar sesión";
  botonCerrar.addEventListener("click", cerrarSesion);

  const mostrarSesion = () => {
    const usuario = obtenerSesion();

    if (usuario) {
      nombre.textContent = usuario.nombreUsuario ?? "Sesión iniciada";
      cabecera.replaceChildren(nombre, botonCerrar);
    } else if (document.body.dataset.page === "login") {
      cabecera.replaceChildren();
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
