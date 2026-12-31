"use strict";

import { mostrarAviso } from "./aviso.js";
import { crearEstadoCarga } from "./estado-carga.js";

import {
  validarNombreUsuario,
  validarEmail,
  validarPassword,
  validarConfirmacionPassword,
  validarFechaNacimiento,
  validarCondiciones,
} from "./validacion.js";

import { crearComprobandoId, obtenerPorId, actualizar } from "./almacen.js";
import {
  EVENTO_SESION,
  iniciarSesion,
  obtenerSesion,
  permitirFlujoLegado,
  urlApi,
} from "./sesion.js";
import {
  escrituraPuedeLlegarTarde,
  avisoEscrituraPendiente,
  MENSAJE_COMPROBAR_ENVIO,
  mensajeError,
} from "./peticiones.js";
import { enfocarEstadoDeFormulario } from "./ui.js";

const montarFormularioRegistro = async (
  formulario,
  { signal, navegar, modoEdicion = false } = {}
) => {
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

  const estadoRegistro = formulario.querySelector("#estado-registro");
  const botonEnviar = formulario.querySelector("#boton-enviar-registro");
  const gruposFormulario = formulario.querySelectorAll("fieldset");
  const cargaRegistro = crearEstadoCarga(estadoRegistro, gruposFormulario, {
    signal,
  });
  let formularioBloqueado = false;

  const bloquearFormulario = (bloqueado) => {
    formularioBloqueado = bloqueado;
    if (bloqueado) botonEnviar.disabled = true;
    gruposFormulario.forEach(
      (grupo) => (grupo.disabled = bloqueado || verificarAlta)
    );
  };

  const camposTocados = new Set();
  let altaPendiente = null;
  let verificarAlta = false;

  const usuarioId = modoEdicion ? obtenerSesion()?.id : undefined;

  const comprobarSesionEdicion = () => {
    if (usuarioId && obtenerSesion()?.id === usuarioId) return true;

    cargaRegistro.limpiar();
    formulario.reset();
    bloquearFormulario(true);
    mostrarAviso(
      estadoRegistro,
      "warning",
      "Inicia sesión para editar tu perfil."
    );
    return false;
  };

  if (modoEdicion) {
    campoPassword.disabled = true;
    campoConfirmacionPassword.disabled = true;
    formulario.querySelector("#grupo-seguridad").hidden = true;

    if (!comprobarSesionEdicion()) return;
    document.addEventListener(EVENTO_SESION, comprobarSesionEdicion, {
      signal,
    });

    bloquearFormulario(true);
    const terminarCarga = cargaRegistro.iniciar(
      "Cargando los datos de tu perfil…"
    );
    let usuarioEnEdicion;
    try {
      usuarioEnEdicion = await obtenerPorId("usuarios", usuarioId, { signal });
    } catch (error) {
      if (signal?.aborted || !comprobarSesionEdicion()) return;
      if (error.status !== 404) throw error;
      mostrarAviso(
        estadoRegistro,
        "error",
        "No se ha encontrado el usuario que quieres editar."
      );
      return;
    } finally {
      terminarCarga();
    }

    if (signal?.aborted || !comprobarSesionEdicion()) return;

    botonEnviar.textContent = "Actualizar Perfil";
    campoNombreUsuario.value = usuarioEnEdicion.nombreUsuario;
    campoEmail.value = usuarioEnEdicion.email;
    campoFechaNacimiento.value = usuarioEnEdicion.fechaNacimiento;
    campoAceptaCondiciones.checked = usuarioEnEdicion.aceptaCondiciones;

    campoAceptaCondiciones.disabled = true;

    estadoRegistro.textContent = "";
    bloquearFormulario(false);
  }

  const campos = [
    ...formulario.querySelectorAll(
      'input:not([type="hidden"]), select, textarea'
    ),
  ].filter((campo) => !campo.disabled);

  const mostrarError = (campo, mensajeError) => {
    const identificador = campo
      .getAttribute("aria-describedby")
      ?.split(/\s+/)
      .find((referencia) => referencia.startsWith("error-"));
    const elementoError = document.getElementById(identificador ?? "");

    if (!elementoError) return;

    elementoError.textContent = mensajeError ?? "";

    campo.setAttribute("aria-invalid", String(Boolean(mensajeError)));
  };

  const obtenerErrorCampo = (campo) => {
    switch (campo.name) {
      case "nombreUsuario":
        return validarNombreUsuario(campo.value);

      case "email":
        return validarEmail(campo.value);

      case "password":
        return validarPassword(campo.value, campo.minLength);

      case "confirmacionPassword":
        return validarConfirmacionPassword(campoPassword.value, campo.value);

      case "fechaNacimiento":
        return validarFechaNacimiento(campo.value);

      case "aceptaCondiciones":
        return validarCondiciones(campo.checked);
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
    botonEnviar.disabled =
      formularioBloqueado || campos.some(obtenerErrorCampo);
  };

  actualizarBotonEnvio();
  formulario.addEventListener("focusin", actualizarBotonEnvio, { signal });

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

  formulario.addEventListener("input", (evento) => {
    const campo = evento.target;

    if (estadoRegistro && !verificarAlta) {
      estadoRegistro.textContent = "";
    }

    if (camposTocados.has(campo)) validarCampo(campo);

    if (
      campo === campoPassword &&
      camposTocados.has(campoConfirmacionPassword)
    ) {
      validarCampo(campoConfirmacionPassword);
    }
    actualizarBotonEnvio();
  });

  formulario.addEventListener("change", (evento) => {
    const campo = evento.target;

    if (campos.includes(campo) && camposTocados.has(campo)) {
      validarCampo(campo);
    }
    actualizarBotonEnvio();
  });

  formulario.addEventListener(
    "submit",
    async (evento) => {
      evento.preventDefault();

      if (formularioBloqueado || signal?.aborted) return;
      if (modoEdicion && !comprobarSesionEdicion()) return;

      if (estadoRegistro) {
        estadoRegistro.textContent = "";
      }
      campos.forEach((campo) => camposTocados.add(campo));

      const camposInvalidos = campos.filter((campo) => !validarCampo(campo));

      if (camposInvalidos.length > 0) {
        actualizarBotonEnvio();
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

      const terminarCarga = cargaRegistro.iniciar(
        modoEdicion ? "Guardando los cambios…" : "Creando tu cuenta…"
      );
      enfocarEstadoDeFormulario(formulario, estadoRegistro);
      bloquearFormulario(true);

      let usuarioGuardado;
      try {
        if (modoEdicion) {
          usuarioGuardado = await actualizar(
            "usuarios",
            usuarioId,
            datosPerfil
          );
        } else if (campoPassword.value) {
          const respuesta = await fetch(`${urlApi()}/auth/registro`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            credentials: "omit",
            referrerPolicy: "no-referrer",
            body: JSON.stringify({
              nombreUsuario: datosPerfil.nombreUsuario,
              email: datosPerfil.email,
              password: campoPassword.value,
              fechaNacimiento: datosPerfil.fechaNacimiento,
              aceptaCondiciones: campoAceptaCondiciones.checked,
            }),
            signal,
          });
          if (respuesta.status === 404 && permitirFlujoLegado()) {
            // Sin endpoint de autenticación (desarrollo local), flujo anterior.
            altaPendiente ??= {
              ...datosPerfil,
              id: generarIdUsuario(),
              aceptaCondiciones: campoAceptaCondiciones.checked,
              creadoEn: ahora,
            };
            usuarioGuardado = await crearComprobandoId(
              "usuarios",
              altaPendiente,
              verificarAlta
            );
          } else if (!respuesta.ok) {
            throw new Error("El registro no se pudo completar.");
          } else {
            usuarioGuardado = await respuesta.json();
            const acceso = await fetch(`${urlApi()}/auth/login`, {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              credentials: "same-origin",
              referrerPolicy: "no-referrer",
              body: JSON.stringify({
                email: datosPerfil.email,
                password: campoPassword.value,
              }),
              signal,
            });
            if (!acceso.ok)
              throw new Error("No se pudo iniciar sesión tras el registro.");
          }
        } else {
          altaPendiente ??= {
            ...datosPerfil,
            id: generarIdUsuario(),
            aceptaCondiciones: campoAceptaCondiciones.checked,
            creadoEn: ahora,
          };
          usuarioGuardado = await crearComprobandoId(
            "usuarios",
            altaPendiente,
            verificarAlta
          );
        }
      } catch (error) {
        if (signal?.aborted) return;
        if (modoEdicion && !comprobarSesionEdicion()) return;

        verificarAlta = !modoEdicion && Boolean(error.resultadoIncierto);
        if (!verificarAlta) altaPendiente = null;
        console.error("No se pudo guardar el perfil:", error);
        const edicionPendiente =
          modoEdicion && escrituraPuedeLlegarTarde(error);
        mostrarAviso(
          estadoRegistro,
          verificarAlta || edicionPendiente ? "warning" : "error",
          edicionPendiente
            ? avisoEscrituraPendiente(error)
            : verificarAlta
              ? MENSAJE_COMPROBAR_ENVIO
              : mensajeError(
                  error,
                  modoEdicion
                    ? "No se han podido guardar los cambios. Inténtalo de nuevo."
                    : "No se ha podido crear la cuenta. Inténtalo de nuevo."
                )
        );
        bloquearFormulario(false);
        actualizarBotonEnvio();
        return;
      } finally {
        terminarCarga();
      }

      if (signal?.aborted) return;
      if (modoEdicion && !comprobarSesionEdicion()) return;
      if (!modoEdicion && obtenerSesion()) return;
      try {
        iniciarSesion(usuarioGuardado);
      } catch (error) {
        console.error("No se pudo guardar la sesión:", error);
        mostrarAviso(
          estadoRegistro,
          "warning",
          "Los datos se han guardado, pero no se pudo actualizar la sesión. Puedes volver a intentarlo."
        );
        verificarAlta = !modoEdicion;
        bloquearFormulario(false);
        actualizarBotonEnvio();
        return;
      }

      if (!modoEdicion) limpiarFormulario();
      altaPendiente = null;
      verificarAlta = false;
      mostrarAviso(
        estadoRegistro,
        "success",
        modoEdicion
          ? "Tu perfil se ha actualizado correctamente. Redirigiendo..."
          : "Tu cuenta se ha creado correctamente. Redirigiendo..."
      );

      const temporizador = setTimeout(() => {
        if (obtenerSesion()?.id !== String(usuarioGuardado.id)) return;

        navegar(modoEdicion ? "#/perfil" : "#/inicio");
      }, 3000);
      signal?.addEventListener("abort", () => clearTimeout(temporizador), {
        once: true,
      });
    },
    { signal }
  );
};

export const montarRegistro = async (
  contenedor,
  { signal, navegar, modoEdicion = false } = {}
) => {
  const plantilla = document.querySelector("#plantilla-registro");
  if (!contenedor || !plantilla || signal?.aborted) return;
  contenedor.replaceChildren(plantilla.content.cloneNode(true));
  if (modoEdicion) {
    contenedor.querySelector("#titulo-registro").textContent = "Editar perfil";
    contenedor.querySelector(".registro__descripcion").textContent =
      "Revisa los datos de tu cuenta.";
    contenedor.querySelector("#titulo-formulario-registro").textContent =
      "Datos personales";
    contenedor.querySelector(".registro__texto-formulario").textContent =
      "Actualiza los campos que hayan cambiado.";
  }
  await montarFormularioRegistro(
    contenedor.querySelector("#formulario-registro"),
    { signal, navegar, modoEdicion }
  );
};
