"use strict";

import { obtenerTodos } from "./almacen.js";
import { EVENTO_SESION, iniciarSesion, obtenerSesion } from "./sesion.js";
import { validarEmail, validarNombreUsuario } from "./validacion.js";

export const inicializarFormularioLogin = () => {
  const formulario = document.querySelector("#formulario-login");

  if (!formulario) return;

  const campoNombre = formulario.elements.namedItem("nombreUsuario");
  const campoEmail = formulario.elements.namedItem("email");
  const campos = [campoNombre, campoEmail];
  const camposTocados = new Set();
  const grupoAcceso = formulario.querySelector("fieldset");
  const botonEnviar = formulario.querySelector("#boton-enviar-login");
  const estadoLogin = formulario.querySelector("#estado-login");

  const bloquearFormulario = (bloqueado) => {
    grupoAcceso.disabled = bloqueado;
    botonEnviar.disabled = bloqueado;
  };

  const actualizarEstadoSesion = (sesion) => {
    bloquearFormulario(Boolean(sesion));
    estadoLogin.textContent = sesion
      ? sesion.nombreUsuario
        ? `Has iniciado sesión como ${sesion.nombreUsuario}.`
        : "Ya has iniciado sesión."
      : "Has cerrado sesión.";
  };

  const sesion = obtenerSesion();
  if (sesion) actualizarEstadoSesion(sesion);

  document.addEventListener(EVENTO_SESION, () => {
    const sesionActual = obtenerSesion();
    actualizarEstadoSesion(sesionActual);
    if (!sesionActual) campoNombre.focus();
  });

  const mostrarError = (campo, mensajeError) => {
    const identificador = campo.getAttribute("aria-describedby");

    if (!identificador) return;

    const elementoError = document.getElementById(identificador);

    if (!elementoError) return;

    elementoError.textContent = mensajeError ?? "";
    campo.setAttribute("aria-invalid", String(Boolean(mensajeError)));
  };

  const validarCampo = (campo) => {
    const mensajeError =
      campo === campoNombre
        ? validarNombreUsuario(campo.value)
        : validarEmail(campo.value);

    mostrarError(campo, mensajeError);

    return !mensajeError;
  };

  formulario.addEventListener("focusout", (evento) => {
    const campo = evento.target;

    if (!campos.includes(campo)) return;

    camposTocados.add(campo);

    validarCampo(campo);
  });

  formulario.addEventListener("input", (evento) => {
    const campo = evento.target;

    estadoLogin.textContent = "";

    if (!camposTocados.has(campo)) return;

    validarCampo(campo);
  });

  formulario.addEventListener("submit", async (evento) => {
    evento.preventDefault();
    if (botonEnviar.disabled) return;

    estadoLogin.textContent = "";
    campos.forEach((campo) => camposTocados.add(campo));

    const camposInvalidos = campos.filter((campo) => !validarCampo(campo));

    if (camposInvalidos.length > 0) {
      camposInvalidos[0].focus();
      return;
    }

    const parametros = new URLSearchParams({
      nombreUsuario: campoNombre.value.trim(),
      email: campoEmail.value.trim(),
    });

    bloquearFormulario(true);
    estadoLogin.textContent = "Comprobando los datos de acceso…";

    try {
      const [usuario] = await obtenerTodos("usuarios", parametros);
      if (!usuario) {
        estadoLogin.textContent =
          "El nombre de usuario y el correo no coinciden con ninguna cuenta.";
        return;
      }

      iniciarSesion(usuario);
      formulario.reset();
      camposTocados.clear();
    } catch (error) {
      console.error("No se pudo iniciar sesión:", error);
      estadoLogin.textContent =
        "No se pudo iniciar sesión en este momento. Inténtalo de nuevo.";
    } finally {
      bloquearFormulario(Boolean(obtenerSesion()));
    }
  });
};
