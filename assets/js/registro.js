"use strict";

import {
  validarNombreUsuario,
  validarEmail,
  validarPassword,
  validarConfirmacionPassword,
  validarFechaNacimiento,
  validarCondiciones,
} from "./validacion.js";

import { crear, obtenerPorId, actualizar } from "./almacen.js";

export const inicializarFormularioRegistro = async () => {
  const formulario = document.querySelector("#formulario-registro");

  if (!formulario) return;

  const campoNombreUsuario = formulario.elements.namedItem("nombreUsuario");
  const campoEmail = formulario.elements.namedItem("email");
  const campoPassword = formulario.elements.namedItem("password");
  const campoConfirmacionPassword = formulario.elements.namedItem(
    "confirmacionPassword"
  );
  const campoFechaNacimiento = formulario.elements.namedItem("fechaNacimiento");
  const campoAceptaCondiciones =
    formulario.elements.namedItem("aceptaCondiciones");

  const campoUsuarioId = formulario.elements.namedItem("usuarioId");
  const estadoRegistro = formulario.querySelector("#estado-registro");
  const botonEnviar = formulario.querySelector("#boton-enviar-registro");
  const gruposFormulario = formulario.querySelectorAll("fieldset");

  const bloquearFormulario = (bloqueado) => {
    botonEnviar.disabled = bloqueado;
    gruposFormulario.forEach((grupo) => (grupo.disabled = bloqueado));
  };

  const camposTocados = new Set();

  const parametros = new URLSearchParams(window.location.search);
  const modoEdicion = parametros.get("modo") === "editar";

  if (modoEdicion) {
    const usuarioActivoId = sessionStorage.getItem("usuarioActivoId");
    bloquearFormulario(true);

    if (!usuarioActivoId) {
      estadoRegistro.textContent = "No hay ningún usuario activo para editar.";
      return;
    }

    estadoRegistro.textContent = "Cargando los datos de tu perfil…";
    let usuarioEnEdicion;
    try {
      usuarioEnEdicion = await obtenerPorId("usuarios", usuarioActivoId);
    } catch (error) {
      estadoRegistro.textContent =
        error.status === 404
          ? "No se ha encontrado el usuario que quieres editar."
          : "No se han podido cargar los datos de tu perfil. Recarga la página para volver a intentarlo.";
      return;
    }

    botonEnviar.textContent = "Actualizar Perfil";
    campoUsuarioId.value = usuarioEnEdicion.id;
    campoNombreUsuario.value = usuarioEnEdicion.nombreUsuario;
    campoEmail.value = usuarioEnEdicion.email;
    campoFechaNacimiento.value = usuarioEnEdicion.fechaNacimiento;
    campoAceptaCondiciones.checked = usuarioEnEdicion.aceptaCondiciones;

    campoPassword.disabled = true;
    campoConfirmacionPassword.disabled = true;
    campoAceptaCondiciones.disabled = true;

    const grupoContrasena = formulario.querySelector("#grupo-seguridad");

    if (grupoContrasena) {
      grupoContrasena.hidden = true;
    }

    estadoRegistro.textContent = "";
    bloquearFormulario(false);
  }

  const campos = [
    ...formulario.querySelectorAll(
      'input:not([type="hidden"]), select, textarea'
    ),
  ].filter((campo) => !campo.disabled);

  const mostrarError = (campo, mensajeError) => {
    const identificador = campo.getAttribute("aria-describedby");

    if (!identificador) return;

    const elementoError = document.getElementById(identificador);

    if (!elementoError) return;

    elementoError.textContent = mensajeError ?? "";

    campo.setAttribute("aria-invalid", String(Boolean(mensajeError)));
  };

  const validarCampo = (campo) => {
    let mensajeError = null;

    switch (campo.name) {
      case "nombreUsuario":
        mensajeError = validarNombreUsuario(campo.value);
        break;

      case "email":
        mensajeError = validarEmail(campo.value);
        break;

      case "password":
        mensajeError = validarPassword(campo.value, campo.minLength);
        break;

      case "confirmacionPassword":
        mensajeError = validarConfirmacionPassword(
          campoPassword.value,
          campo.value
        );
        break;

      case "fechaNacimiento":
        mensajeError = validarFechaNacimiento(campo.value);
        break;

      case "aceptaCondiciones":
        mensajeError = validarCondiciones(campo.checked);
        break;
    }

    mostrarError(campo, mensajeError);

    return !mensajeError;
  };

  const generarIdUsuario = () => {
    if (globalThis.crypto?.randomUUID) {
      return `usuario-${globalThis.crypto.randomUUID()}`;
    }

    return `usuario-${Date.now()}`;
  };

  const limpiarFormulario = () => {
    formulario.reset();

    camposTocados.clear();

    campos.forEach((campo) => {
      mostrarError(campo, null);
    });

    campoUsuarioId.value = "";
  };

  formulario.addEventListener("focusout", (evento) => {
    const campo = evento.target;

    if (!campos.includes(campo)) return;

    camposTocados.add(campo);

    validarCampo(campo);
  });

  formulario.addEventListener("input", (evento) => {
    const campo = evento.target;

    if (estadoRegistro) {
      estadoRegistro.textContent = "";
    }

    if (!camposTocados.has(campo)) return;

    validarCampo(campo);

    if (
      campo === campoPassword &&
      camposTocados.has(campoConfirmacionPassword)
    ) {
      validarCampo(campoConfirmacionPassword);
    }
  });

  formulario.addEventListener("change", (evento) => {
    const campo = evento.target;

    if (campos.includes(campo) && camposTocados.has(campo)) {
      validarCampo(campo);
    }
  });

  formulario.addEventListener("submit", async (evento) => {
    evento.preventDefault();

    if (botonEnviar.disabled) return;

    if (estadoRegistro) {
      estadoRegistro.textContent = "";
    }
    campos.forEach((campo) => camposTocados.add(campo));

    const camposInvalidos = campos.filter((campo) => !validarCampo(campo));

    if (camposInvalidos.length > 0) {
      camposInvalidos[0].focus();
      return;
    }

    const ahora = new Date().toISOString();
    const datosPerfil = {
      nombreUsuario: campoNombreUsuario.value.trim(),
      email: campoEmail.value.trim(),
      fechaNacimiento: campoFechaNacimiento.value,
      actualizadoEn: ahora,
    };

    bloquearFormulario(true);
    estadoRegistro.textContent = modoEdicion
      ? "Guardando los cambios…"
      : "Creando tu cuenta…";

    let usuarioCreado;
    try {
      if (modoEdicion) {
        await actualizar("usuarios", campoUsuarioId.value, datosPerfil);
      } else {
        usuarioCreado = await crear("usuarios", {
          ...datosPerfil,
          id: generarIdUsuario(),
          aceptaCondiciones: campoAceptaCondiciones.checked,
          creadoEn: ahora,
        });
      }
    } catch (error) {
      console.error("No se pudo guardar el perfil:", error);
      estadoRegistro.textContent = modoEdicion
        ? "No se han podido guardar los cambios. Inténtalo de nuevo."
        : "No se ha podido crear la cuenta. Inténtalo de nuevo.";
      bloquearFormulario(false);
      return;
    }

    if (modoEdicion) {
      estadoRegistro.textContent =
        "Tu perfil se ha actualizado correctamente. Redirigiendo...";
    } else {
      try {
        sessionStorage.setItem("usuarioActivoId", usuarioCreado.id);
      } catch (error) {
        console.error("No se pudo identificar al usuario activo:", error);
      }
      limpiarFormulario();
      estadoRegistro.textContent =
        "Tu cuenta se ha creado correctamente. Redirigiendo...";
    }

    setTimeout(() => {
      window.location.href = modoEdicion
        ? "./seccion.html?seccion=perfil"
        : "./index.html";
    }, 3000);
  });
};
