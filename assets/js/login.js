"use strict";

import { mostrarAviso } from "./aviso.js";
import { crearEstadoCarga } from "./estado-carga.js";

import { obtenerTodos } from "./almacen.js";
import {
  EVENTO_SESION,
  iniciarSesion,
  obtenerSesion,
  permitirFlujoLegado,
  urlApi,
} from "./sesion.js";
import { enfocarEstadoDeFormulario } from "./ui.js";
import { validarEmail, validarNombreUsuario } from "./validacion.js";

const montarFormularioLogin = (formulario, { signal, navegar } = {}) => {
  if (!formulario) return;

  const campoNombre = formulario.elements.namedItem("nombreUsuario");
  const campoEmail = formulario.elements.namedItem("email");
  const campoPassword = formulario.elements.namedItem("password");
  const campos = campoPassword
    ? [campoNombre, campoEmail, campoPassword]
    : [campoNombre, campoEmail];
  const camposTocados = new Set();
  const grupoAcceso = formulario.querySelector("fieldset");
  const botonEnviar = formulario.querySelector("#boton-enviar-login");
  const estadoLogin = formulario.querySelector("#estado-login");
  const cargaAcceso = crearEstadoCarga(estadoLogin, grupoAcceso, { signal });
  let comprobandoAcceso = false;

  const obtenerErrorCampo = (campo) =>
    campo === campoNombre
      ? validarNombreUsuario(campo.value)
      : campo === campoEmail
        ? validarEmail(campo.value)
        : null;

  const actualizarBotonEnvio = () => {
    botonEnviar.disabled =
      grupoAcceso.disabled || campos.some(obtenerErrorCampo);
  };

  const actualizarBloqueo = (sesion) => {
    grupoAcceso.disabled = comprobandoAcceso || Boolean(sesion);
    actualizarBotonEnvio();
  };

  const actualizarEstadoSesion = (sesion) => {
    actualizarBloqueo(sesion);
    mostrarAviso(
      estadoLogin,
      "success",
      sesion
        ? sesion.nombreUsuario
          ? `Has iniciado sesión como ${sesion.nombreUsuario}.`
          : "Ya has iniciado sesión."
        : "Has cerrado sesión."
    );
  };

  const sesion = obtenerSesion();
  if (sesion) actualizarEstadoSesion(sesion);
  else actualizarBloqueo(sesion);

  document.addEventListener(
    EVENTO_SESION,
    () => {
      const sesionActual = obtenerSesion();
      actualizarEstadoSesion(sesionActual);
      if (!sesionActual) campoNombre.focus();
    },
    { signal }
  );

  const mostrarError = (campo, mensajeError) => {
    const identificador = campo.getAttribute("aria-describedby");

    if (!identificador) return;

    const elementoError = document.getElementById(identificador);

    if (!elementoError) return;

    elementoError.textContent = mensajeError ?? "";
    campo.setAttribute("aria-invalid", String(Boolean(mensajeError)));
  };

  const validarCampo = (campo) => {
    const mensajeError = obtenerErrorCampo(campo);

    mostrarError(campo, mensajeError);

    return !mensajeError;
  };

  formulario.addEventListener(
    "focusout",
    (evento) => {
      const campo = evento.target;

      if (!campos.includes(campo)) return;

      camposTocados.add(campo);

      validarCampo(campo);
      actualizarBotonEnvio();
    },
    { signal }
  );

  const actualizarAlEditar = (evento) => {
    const campo = evento.target;

    estadoLogin.textContent = "";

    if (camposTocados.has(campo)) validarCampo(campo);
    actualizarBotonEnvio();
  };
  formulario.addEventListener("input", actualizarAlEditar, { signal });
  formulario.addEventListener("change", actualizarAlEditar, { signal });
  formulario.addEventListener("focusin", actualizarBotonEnvio, { signal });
  formulario.addEventListener(
    "submit",
    async (evento) => {
      evento.preventDefault();
      if (grupoAcceso.disabled || signal?.aborted) return;

      estadoLogin.textContent = "";
      campos.forEach((campo) => camposTocados.add(campo));

      const camposInvalidos = campos.filter((campo) => !validarCampo(campo));

      if (camposInvalidos.length > 0) {
        actualizarBotonEnvio();
        camposInvalidos[0].focus();
        return;
      }

      const parametros = new URLSearchParams({
        nombreUsuario: campoNombre.value.trim(),
        email: campoEmail.value.trim(),
      });

      comprobandoAcceso = true;
      const terminarCarga = cargaAcceso.iniciar(
        "Comprobando los datos de acceso…"
      );
      enfocarEstadoDeFormulario(formulario, estadoLogin);
      actualizarBloqueo(null);

      try {
        if (!campoPassword?.value && !permitirFlujoLegado()) {
          mostrarError(campoPassword, "Introduce la contraseña de tu cuenta.");
          mostrarAviso(
            estadoLogin,
            "error",
            "Introduce la contraseña de tu cuenta."
          );
          return;
        }
        if (campoPassword?.value) {
          const respuesta = await fetch(`${urlApi()}/auth/login`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            credentials: "same-origin",
            referrerPolicy: "no-referrer",
            body: JSON.stringify({
              email: campoEmail.value.trim(),
              password: campoPassword.value,
            }),
            signal,
          });
          if (respuesta.status !== 404 || !permitirFlujoLegado()) {
            if (!respuesta.ok) {
              mostrarAviso(
                estadoLogin,
                "error",
                "El correo o la contraseña no coinciden con ninguna cuenta."
              );
              return;
            }
            const usuario = await respuesta.json();
            iniciarSesion(usuario);
            if (signal?.aborted) return;
            formulario.reset();
            camposTocados.clear();
            navegar?.("#/inicio");
            return;
          }
          // Sin endpoint de autenticación (desarrollo local), flujo anterior.
        }
        const [usuario] = await obtenerTodos("usuarios", parametros, {
          signal,
        });
        if (signal?.aborted || obtenerSesion()) return;
        if (
          !usuario ||
          usuario.nombreUsuario !== parametros.get("nombreUsuario") ||
          usuario.email !== parametros.get("email")
        ) {
          mostrarAviso(
            estadoLogin,
            "error",
            "El nombre de usuario y el correo no coinciden con ninguna cuenta."
          );
          return;
        }

        iniciarSesion(usuario);
        if (signal?.aborted) return;
        formulario.reset();
        camposTocados.clear();
        navegar?.("#/inicio");
      } catch (error) {
        if (signal?.aborted) return;
        console.error("No se pudo iniciar sesión:", error);
        mostrarAviso(
          estadoLogin,
          "error",
          "No se pudo iniciar sesión en este momento. Inténtalo de nuevo."
        );
      } finally {
        terminarCarga();
        comprobandoAcceso = false;
        if (!signal?.aborted) actualizarBloqueo(obtenerSesion());
      }
    },
    { signal }
  );
};

export const montarLogin = (contenedor, { signal, navegar } = {}) => {
  const plantilla = document.querySelector("#plantilla-login");
  if (!contenedor || !plantilla || signal?.aborted) return;
  contenedor.replaceChildren(plantilla.content.cloneNode(true));
  montarFormularioLogin(contenedor.querySelector("#formulario-login"), {
    signal,
    navegar,
  });
};
