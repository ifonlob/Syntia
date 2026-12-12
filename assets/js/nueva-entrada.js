import { crear, obtenerTodos } from "./almacen.js";
import { EVENTO_SESION, obtenerSesion } from "./sesion.js";
import {
  obtenerFechaHoy,
  validarFechaEntrada,
  validarHorasSueno,
  validarNivelDiario,
} from "./validacion.js";

export const inicializarNuevaEntrada = (verHistorial) => {
  const contenedor = document.querySelector(".contenido-seccion");
  if (!contenedor) return;

  const titulo = document.createElement("h2");
  titulo.classList.add("seccion-introduccion__titulo");
  titulo.textContent = "Nueva entrada diaria";

  const avisoSesion = document.createElement("p");
  avisoSesion.classList.add("estado-vacio", "aviso-sesion-entrada");
  avisoSesion.append(
    "Para guardar una entrada, inicia sesión y vuelve a abrir esta sección. "
  );
  const enlaceSesion = document.createElement("a");
  enlaceSesion.href = "./login.html";
  enlaceSesion.textContent = "Iniciar sesión";
  avisoSesion.append(enlaceSesion);
  contenedor.replaceChildren(titulo, avisoSesion);

  const sesionInicial = obtenerSesion();
  if (!sesionInicial) return;

  const formulario = document.createElement("form");
  formulario.classList.add("formulario-entrada");
  formulario.method = "post";
  formulario.noValidate = true;
  // Plantilla estática: ningún dato del usuario o de la API se interpola en HTML.
  formulario.innerHTML = `
    <fieldset class="formulario-entrada__grupo">
      <legend class="formulario-entrada__leyenda">Cómo ha ido tu día</legend>
      <div class="campo-entrada">
        <label for="entrada-fecha">Fecha</label>
        <input id="entrada-fecha" name="fecha" type="date" required
          aria-invalid="false" aria-describedby="error-entrada-fecha">
        <p id="error-entrada-fecha" class="campo-entrada__error"></p>
      </div>
      <div class="campo-entrada">
        <label for="entrada-horasSueno">Horas de sueño</label>
        <input id="entrada-horasSueno" name="horasSueno" type="number"
          min="0" max="24" step="any" required
          aria-invalid="false" aria-describedby="error-entrada-horasSueno">
        <p id="error-entrada-horasSueno" class="campo-entrada__error"></p>
      </div>
      <div class="campo-entrada">
        <label for="entrada-nivelEnergia">Energía (1–10)</label>
        <input id="entrada-nivelEnergia" name="nivelEnergia" type="number"
          min="1" max="10" step="1" required
          aria-invalid="false" aria-describedby="error-entrada-nivelEnergia">
        <p id="error-entrada-nivelEnergia" class="campo-entrada__error"></p>
      </div>
      <div class="campo-entrada">
        <label for="entrada-nivelEstres">Estrés (1–10)</label>
        <input id="entrada-nivelEstres" name="nivelEstres" type="number"
          min="1" max="10" step="1" required
          aria-invalid="false" aria-describedby="error-entrada-nivelEstres">
        <p id="error-entrada-nivelEstres" class="campo-entrada__error"></p>
      </div>
      <div class="campo-entrada campo-entrada--ancho">
        <label for="entrada-notas">Nota personal (opcional)</label>
        <textarea id="entrada-notas" name="notas" rows="4"></textarea>
      </div>
    </fieldset>
    <button class="boton boton--principal formulario-entrada__enviar" type="submit">
      Guardar entrada
    </button>
    <p class="formulario-entrada__estado" role="status"></p>
  `;
  const grupo = formulario.querySelector("fieldset");
  const campos = [...formulario.querySelectorAll("input")];
  const fecha = formulario.querySelector('[name="fecha"]');
  const horasSueno = formulario.querySelector('[name="horasSueno"]');
  const nivelEnergia = formulario.querySelector('[name="nivelEnergia"]');
  const nivelEstres = formulario.querySelector('[name="nivelEstres"]');
  const notas = formulario.querySelector('[name="notas"]');
  const botonGuardar = formulario.querySelector('button[type="submit"]');
  const estado = formulario.querySelector('[role="status"]');
  const botonHistorial = document.createElement("button");
  botonHistorial.classList.add("boton", "boton--principal");
  botonHistorial.type = "button";
  botonHistorial.textContent = "Ver Historial";
  botonHistorial.hidden = true;
  formulario.append(botonHistorial);
  contenedor.append(formulario);

  fecha.value = obtenerFechaHoy();
  fecha.max = obtenerFechaHoy();
  const tocados = new Set();
  let enviando = false;
  let guardado = false;
  let fechaDuplicada = null;

  const sesionValida = () => obtenerSesion()?.id === sesionInicial.id;

  const obtenerError = (campo) => {
    switch (campo.name) {
      case "fecha":
        return (
          validarFechaEntrada(campo.value) ||
          (campo.value === fechaDuplicada
            ? "Ya existe una entrada para ese día."
            : null)
        );
      case "horasSueno":
        return validarHorasSueno(campo.value);
      default:
        return validarNivelDiario(campo.value);
    }
  };

  const mostrarError = (campo) => {
    const error = obtenerError(campo);
    formulario.querySelector(`#error-${campo.id}`).textContent = error ?? "";
    campo.setAttribute("aria-invalid", String(Boolean(error)));
    return error;
  };

  const actualizarSesion = () => {
    const valida = sesionValida();
    avisoSesion.hidden = valida;
    grupo.disabled = !valida || enviando || guardado;
    botonGuardar.disabled =
      !valida || enviando || guardado || campos.some(obtenerError);
  };

  const mostrarEstado = (mensaje, error = false) => {
    estado.textContent = mensaje;
    estado.dataset.error = String(error);
  };

  document.addEventListener(EVENTO_SESION, actualizarSesion);
  botonHistorial.addEventListener("click", () => {
    document.removeEventListener(EVENTO_SESION, actualizarSesion);
    verHistorial();
  });

  formulario.addEventListener("focusout", ({ target }) => {
    if (!campos.includes(target) || enviando || guardado) return;
    tocados.add(target);
    mostrarError(target);
    actualizarSesion();
  });

  formulario.addEventListener("input", ({ target }) => {
    if (enviando || guardado) return;
    fecha.max = obtenerFechaHoy();
    if (target === fecha) fechaDuplicada = null;
    mostrarEstado("");
    botonHistorial.hidden = true;
    if (tocados.has(target)) mostrarError(target);
    actualizarSesion();
  });

  formulario.addEventListener("submit", async (evento) => {
    evento.preventDefault();
    if (enviando || guardado) return;
    if (!sesionValida()) {
      actualizarSesion();
      return;
    }

    fecha.max = obtenerFechaHoy();
    campos.forEach((campo) => tocados.add(campo));
    const invalidos = campos.filter((campo) => mostrarError(campo));
    actualizarSesion();
    if (invalidos.length) {
      invalidos[0].focus();
      return;
    }

    enviando = true;
    actualizarSesion();
    mostrarEstado("Comprobando la fecha…");
    let comprobandoFecha = true;

    try {
      const existentes = await obtenerTodos("entradasDiarias", {
        fecha: fecha.value,
      });
      if (!sesionValida()) {
        mostrarEstado(
          "La sesión ha cambiado. Vuelve a abrir esta sección.",
          true
        );
        return;
      }
      if (existentes.length > 0) {
        fechaDuplicada = fecha.value;
        mostrarError(fecha);
        mostrarEstado(
          "Ya existe una entrada para ese día. No se ha creado otra entrada.",
          true
        );
        botonHistorial.hidden = false;
        return;
      }

      comprobandoFecha = false;
      mostrarEstado("Guardando la entrada…");
      const ahora = new Date().toISOString();
      await crear("entradasDiarias", {
        fecha: fecha.value,
        horasSueno: Number(horasSueno.value),
        nivelEnergia: Number(nivelEnergia.value),
        nivelEstres: Number(nivelEstres.value),
        notas: notas.value.trim(),
        creadoEn: ahora,
        actualizadoEn: ahora,
      });
      guardado = true;
      mostrarEstado("Entrada guardada correctamente.");
      botonHistorial.hidden = false;
    } catch (error) {
      console.error("No se pudo guardar la entrada:", error);
      mostrarEstado(
        comprobandoFecha
          ? "No se ha podido comprobar si existe una entrada para ese día. Inténtalo de nuevo."
          : "No se ha podido guardar la entrada. Inténtalo de nuevo.",
        true
      );
    } finally {
      enviando = false;
      actualizarSesion();
      if (fechaDuplicada) fecha.focus();
    }
  });

  actualizarSesion();
};
