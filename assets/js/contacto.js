"use strict";

import {
  validarNombreContacto,
  validarEmail,
  validarTelefono,
  validarMotivo,
  validarMensaje,
} from "./validacion.js";

import { crear } from "./almacen.js";
import { obtenerSesion } from "./sesion.js";

const montarFormularioContacto = async (formulario, { signal } = {}) => {
  if (!formulario) return;

  const campos = [
    ...formulario.querySelectorAll(
      'input:not([type="hidden"]):not([type="checkbox"]), select, textarea'
    ),
  ];

  const campoNombre = formulario.elements.namedItem("nombre");
  const campoEmail = formulario.elements.namedItem("email");
  const campoTelefono = formulario.elements.namedItem("telefono");
  const casillaPrefiereLlamada =
    formulario.elements.namedItem("prefiereLlamada");
  const campoMensaje = formulario.elements.namedItem("mensaje");

  const contadorMensaje = formulario.querySelector("#contador-mensaje");
  const estadoContacto = formulario.querySelector("#estado-contacto");
  const botonEnviar = formulario.querySelector("#boton-enviar-contacto");
  const gruposFormulario = formulario.querySelectorAll("fieldset");

  const camposTocados = new Set();
  let enviando = false;

  const usuarioId = obtenerSesion()?.id;
  const nombreCookie = usuarioId
    ? `syntia_contacto_${encodeURIComponent(usuarioId)}`
    : "syntia_contacto_invitado";

  const obtenerCookie = (nombre) => {
    const prefijo = `${nombre}=`;

    const cookieEncontrada = document.cookie
      .split(";")
      .map((cookie) => cookie.trim())
      .find((cookie) => cookie.startsWith(prefijo));

    if (!cookieEncontrada) return null;

    try {
      return decodeURIComponent(cookieEncontrada.slice(prefijo.length));
    } catch {
      return null;
    }
  };

  const cargarDatosRecordados = () => {
    const valorCookie = obtenerCookie(nombreCookie);

    if (!valorCookie) return;

    try {
      const datosContacto = JSON.parse(valorCookie);

      campoNombre.value =
        typeof datosContacto.nombre === "string" ? datosContacto.nombre : "";

      campoEmail.value =
        typeof datosContacto.email === "string" ? datosContacto.email : "";
    } catch (error) {
      console.warn("No se pudieron recuperar los datos de contacto:", error);
    }
  };

  const guardarDatosRecordados = (nombre, email) => {
    const datosContacto = encodeURIComponent(JSON.stringify({ nombre, email }));

    const fechaCaducidad = new Date();
    fechaCaducidad.setDate(fechaCaducidad.getDate() + 30);

    const seguridad = window.location.protocol === "https:" ? "; Secure" : "";

    document.cookie =
      `${nombreCookie}=${datosContacto}; ` +
      `expires=${fechaCaducidad.toUTCString()}; ` +
      `path=/; SameSite=Lax${seguridad}`;
  };

  const mostrarError = (campo, mensajeError) => {
    const elementoError = document.getElementById(`error-${campo.id}`);

    if (!elementoError) return;

    elementoError.textContent = mensajeError ?? "";

    campo.setAttribute("aria-invalid", String(Boolean(mensajeError)));
  };
  const obtenerErrorCampo = (campo) => {
    switch (campo.name) {
      case "nombre":
        return validarNombreContacto(campo.value);

      case "email":
        return validarEmail(campo.value);

      case "telefono":
        return validarTelefono(campo.value, casillaPrefiereLlamada.checked);

      case "motivo":
        return validarMotivo(campo.value);

      case "mensaje":
        return validarMensaje(campo.value, campo.minLength, campo.maxLength);
      default:
        return null;
    }
  };

  const validarCampo = (campo) => {
    const mensajeError = obtenerErrorCampo(campo);
    mostrarError(campo, mensajeError);

    return !mensajeError;
  };

  const actualizarBotonEnvio = () => {
    campoTelefono.required = casillaPrefiereLlamada.checked;
    botonEnviar.disabled = enviando || campos.some(obtenerErrorCampo);
  };

  const actualizarContador = () => {
    contadorMensaje.textContent = `${campoMensaje.value.length} / ${campoMensaje.maxLength} caracteres`;
  };
  cargarDatosRecordados();

  actualizarContador();
  actualizarBotonEnvio();

  formulario.addEventListener("focusin", actualizarBotonEnvio, { signal });

  formulario.addEventListener("focusout", (evento) => {
    const campo = evento.target;

    if (!campos.includes(campo)) return;

    camposTocados.add(campo);

    validarCampo(campo);
    actualizarBotonEnvio();
  });

  formulario.addEventListener("input", (evento) => {
    const campo = evento.target;

    if (campo === campoMensaje) {
      actualizarContador();
    }

    if (estadoContacto) {
      estadoContacto.textContent = "";
    }

    if (camposTocados.has(campo)) validarCampo(campo);
    actualizarBotonEnvio();
  });

  formulario.addEventListener("change", (evento) => {
    const campo = evento.target;

    if (campo === casillaPrefiereLlamada) {
      camposTocados.add(campoTelefono);

      validarCampo(campoTelefono);
    } else if (camposTocados.has(campo)) {
      validarCampo(campo);
    }
    actualizarBotonEnvio();
  });

  formulario.addEventListener(
    "submit",
    async (evento) => {
      evento.preventDefault();

      if (enviando || signal?.aborted) return;

      if (estadoContacto) {
        estadoContacto.textContent = "";
      }

      campos.forEach((campo) => camposTocados.add(campo));

      const camposInvalidos = campos.filter((campo) => !validarCampo(campo));

      if (camposInvalidos.length > 0) {
        actualizarBotonEnvio();
        camposInvalidos[0].focus();
        return;
      }

      const nuevoMensaje = {
        ...(usuarioId ? { usuarioId } : {}),
        id: globalThis.crypto?.randomUUID?.() ?? `mensaje-${Date.now()}`,
        nombre: campoNombre.value.trim(),
        email: campoEmail.value.trim(),
        telefono: campoTelefono.value.trim(),
        prefiereLlamada: casillaPrefiereLlamada.checked,
        motivo: formulario.elements.namedItem("motivo").value,
        mensaje: campoMensaje.value.trim(),
        creadoEn: new Date().toISOString(),
      };

      enviando = true;
      estadoContacto.textContent = "Guardando el mensaje…";
      if (formulario.contains(document.activeElement)) {
        estadoContacto.tabIndex = -1;
        estadoContacto.focus();
      }
      actualizarBotonEnvio();
      gruposFormulario.forEach((grupo) => (grupo.disabled = true));

      try {
        await crear("mensajes", nuevoMensaje);
        if (signal?.aborted) return;
      } catch (error) {
        if (signal?.aborted) return;
        console.error("No se pudo guardar el mensaje:", error);

        if (estadoContacto) {
          estadoContacto.textContent =
            "No se ha podido guardar el mensaje. Inténtalo de nuevo.";
        }

        return;
      } finally {
        gruposFormulario.forEach((grupo) => (grupo.disabled = false));
        enviando = false;
        actualizarBotonEnvio();
      }

      guardarDatosRecordados(nuevoMensaje.nombre, nuevoMensaje.email);

      formulario.reset();

      camposTocados.clear();

      campos.forEach((campo) => mostrarError(campo, null));

      campoNombre.value = nuevoMensaje.nombre;
      campoEmail.value = nuevoMensaje.email;

      actualizarContador();
      actualizarBotonEnvio();

      if (estadoContacto) {
        estadoContacto.textContent = "Tu mensaje se ha guardado correctamente.";
      }
    },
    { signal }
  );

  const textoAyuda = document.querySelector("#texto-ayuda");
  textoAyuda.textContent = "Cargando la ayuda…";

  try {
    const respuesta = await fetch("./assets/ayuda.txt", { signal });

    if (!respuesta.ok) {
      throw new Error(`Error ${respuesta.status} al cargar la ayuda`);
    }

    textoAyuda.textContent = await respuesta.text();
  } catch (error) {
    if (signal?.aborted) return;
    console.error("No se pudo cargar la ayuda:", error);
    textoAyuda.textContent = "No se pudo cargar la ayuda. Inténtalo más tarde.";
  }
};

export const montarContacto = async (contenedor, { signal } = {}) => {
  const plantilla = document.querySelector("#plantilla-contacto");
  if (!contenedor || !plantilla || signal?.aborted) return;
  contenedor.replaceChildren(plantilla.content.cloneNode(true));
  await montarFormularioContacto(
    contenedor.querySelector("#formulario-contacto"),
    { signal }
  );
};
