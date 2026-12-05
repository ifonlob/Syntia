"use strict";

import { cargarHistorial, cargarListadoDeSintomas } from "./ui.js";
import { obtenerTodos } from "./almacen.js";
import { inicializarFormularioRegistro } from "./registro.js";
import { inicializarFormularioLogin } from "./login.js";
import { inicializarFormularioContacto } from "./contacto.js";
import { inicializarMensajes } from "./mensajes.js";
import { inicializarPerfil } from "./perfil.js";

const paginaActual = document.body.dataset.page;

const cargarSeccion = async (seccionActual) => {
  const estadoSeccion = document.querySelector("#estado-seccion");
  estadoSeccion.textContent = "Cargando…";

  try {
    switch (seccionActual) {
      case "historial": {
        const [
          entradasDiarias,
          definicionesSintomas,
          aparicionesSintomas,
          medicamentos,
          tomasMedicacion,
        ] = await Promise.all([
          obtenerTodos("entradasDiarias"),
          obtenerTodos("definicionesSintomas"),
          obtenerTodos("aparicionesSintomas"),
          obtenerTodos("medicamentos"),
          obtenerTodos("tomasMedicacion"),
        ]);
        cargarHistorial(entradasDiarias, {
          definicionesSintomas,
          aparicionesSintomas,
          medicamentos,
          tomasMedicacion,
        });
        break;
      }

      case "sintomas": {
        const [entradasDiarias, definicionesSintomas, aparicionesSintomas] =
          await Promise.all([
            obtenerTodos("entradasDiarias"),
            obtenerTodos("definicionesSintomas"),
            obtenerTodos("aparicionesSintomas"),
          ]);
        cargarListadoDeSintomas(
          entradasDiarias,
          definicionesSintomas,
          aparicionesSintomas
        );
        break;
      }

      case "perfil":
        await inicializarPerfil();
        break;

      case "mensajes":
        await inicializarMensajes(estadoSeccion);
        break;
    }

    estadoSeccion.textContent = "";
  } catch (error) {
    console.error(`No se pudo cargar la sección ${seccionActual}:`, error);
    estadoSeccion.textContent =
      seccionActual === "perfil" && error.status === 404
        ? "No se ha encontrado la información de tu perfil."
        : "No se pudo cargar esta sección. Comprueba que el servidor esté disponible y vuelve a intentarlo.";
  }
};

switch (paginaActual) {
  case "registro":
    await inicializarFormularioRegistro();
    break;
  case "login":
    inicializarFormularioLogin();
    break;
  case "contacto":
    await inicializarFormularioContacto();
    break;

  case "seccion": {
    const parametros = new URLSearchParams(window.location.search);
    const seccionActual = parametros.get("seccion");

    await cargarSeccion(seccionActual);
    break;
  }
}
