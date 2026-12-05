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
  switch (seccionActual) {
    case "historial": {
      const entradasDiarias = await obtenerTodos("entradasDiarias");
      cargarHistorial(entradasDiarias);
      break;
    }

    case "nuevo-registro": {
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

    case "medicacion": {
      break;
    }

    case "calendario": {
      break;
    }

    case "evolucion": {
      break;
    }

    case "informes": {
      break;
    }

    case "preferencias": {
      break;
    }
    case "perfil": {
      inicializarPerfil();
      break;
    }
    case "mensajes": {
      await inicializarMensajes();
      break;
    }
  }
};

switch (paginaActual) {
  case "registro":
    inicializarFormularioRegistro();
    break;
  case "login":
    inicializarFormularioLogin();
    break;
  case "contacto":
    inicializarFormularioContacto();
    break;

  case "seccion": {
    const parametros = new URLSearchParams(window.location.search);
    const seccionActual = parametros.get("seccion");

    cargarSeccion(seccionActual).catch((error) => {
      console.error(`No se pudo cargar la sección ${seccionActual}:`, error);
    });
    break;
  }
}
