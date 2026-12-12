import {
  crearEntradaConSintomas,
  limpiarIntentoEntrada,
  obtenerTodos,
} from "./almacen.js";
import { EVENTO_SESION, obtenerSesion } from "./sesion.js";
import {
  obtenerFechaHoy,
  validarFechaEntrada,
  validarHorasSueno,
  validarHoraToma,
  validarIntensidadSintoma,
  validarNivelDiario,
  validarTomaDuplicada,
} from "./validacion.js";

export const inicializarNuevaEntrada = async (verHistorial) => {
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

  avisoSesion.hidden = true;
  const [catalogo, tratamientos, medicamentos] = await Promise.all([
    obtenerTodos("definicionesSintomas"),
    obtenerTodos("tratamientos"),
    obtenerTodos("medicamentos"),
  ]);
  if (obtenerSesion()?.id !== sesionInicial.id) {
    avisoSesion.hidden = false;
    return;
  }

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
      <section class="entrada-sintomas campo-entrada campo-entrada--ancho">
        <h3>Síntomas del día</h3>
        <label for="entrada-sintoma">Añadir un síntoma (opcional)</label>
        <select id="entrada-sintoma" aria-describedby="ayuda-entrada-sintomas"></select>
        <p id="ayuda-entrada-sintomas">
          Selecciona un síntoma e indica su intensidad de 0 a 10.
          Puedes quitarlo antes de guardar.
        </p>
        <p class="entrada-sintomas__estado" role="status"></p>
        <ul class="entrada-sintomas__lista"></ul>
      </section>
      <section class="entrada-medicacion campo-entrada campo-entrada--ancho">
        <h3>Tomas de tratamientos</h3>
        <p>Revisa las horas y confirma solo las tomas realizadas.
          Sin confirmar significa únicamente «sin tomas registradas».</p>
        <p class="entrada-medicacion__estado" role="status"></p>
        <ul class="entrada-medicacion__lista"></ul>
      </section>
      <section class="entrada-medicacion-puntual campo-entrada campo-entrada--ancho">
        <h3>Medicación puntual</h3>
        <label for="entrada-medicamento-puntual">Añadir un medicamento puntual (opcional)</label>
        <select id="entrada-medicamento-puntual" aria-describedby="ayuda-entrada-medicamento-puntual"></select>
        <p id="ayuda-entrada-medicamento-puntual">
          Los medicamentos con tratamiento vigente en la fecha aparecen
          en la sección anterior. Aquí solo se guardan las tomas confirmadas.
        </p>
        <p class="entrada-medicacion-puntual__estado" role="status"></p>
        <ul class="entrada-medicacion-puntual__lista entrada-medicacion__lista"></ul>
      </section>
    </fieldset>
    <button class="boton boton--principal formulario-entrada__enviar" type="submit">
      Guardar entrada
    </button>
    <p class="formulario-entrada__estado" role="status"></p>
  `;
  const grupo = formulario.querySelector("fieldset");
  const camposBase = [...formulario.querySelectorAll("input")];
  const fecha = formulario.querySelector('[name="fecha"]');
  const horasSueno = formulario.querySelector('[name="horasSueno"]');
  const nivelEnergia = formulario.querySelector('[name="nivelEnergia"]');
  const nivelEstres = formulario.querySelector('[name="nivelEstres"]');
  const notas = formulario.querySelector('[name="notas"]');
  const botonGuardar = formulario.querySelector('button[type="submit"]');
  const estado = formulario.querySelector(".formulario-entrada__estado");
  const selectorSintomas = formulario.querySelector("#entrada-sintoma");
  const listaSintomas = formulario.querySelector(".entrada-sintomas__lista");
  const avisoSintomas = formulario.querySelector(".entrada-sintomas__estado");
  const seleccionados = new Map();
  const listaMedicacion = formulario.querySelector(
    ".entrada-medicacion__lista"
  );
  const avisoMedicacion = formulario.querySelector(
    ".entrada-medicacion__estado"
  );
  const selectorPuntual = formulario.querySelector(
    "#entrada-medicamento-puntual"
  );
  const listaPuntual = formulario.querySelector(
    ".entrada-medicacion-puntual__lista"
  );
  const avisoPuntual = formulario.querySelector(
    ".entrada-medicacion-puntual__estado"
  );
  const tarjetasPuntuales = new Map();
  let tomasPendientes = [];
  let medicacionModificada = false;
  let contadorSintomas = 0;
  const obtenerCampos = () => [
    ...camposBase,
    ...[...seleccionados.values()].map((item) => item.campo),
    ...tomasPendientes
      .filter((toma) => toma.confirmacion.checked)
      .map((toma) => toma.campo),
  ];
  const botonHistorial = document.createElement("button");
  botonHistorial.classList.add("boton", "boton--principal");
  botonHistorial.type = "button";
  botonHistorial.textContent = "Ver Historial";
  botonHistorial.hidden = true;
  const botonLimpiar = document.createElement("button");
  botonLimpiar.type = "button";
  botonLimpiar.classList.add("boton", "boton--principal");
  botonLimpiar.textContent = "Reintentar limpieza";
  botonLimpiar.hidden = true;
  formulario.append(botonHistorial, botonLimpiar);
  contenedor.append(formulario);

  fecha.value = obtenerFechaHoy();
  fecha.max = obtenerFechaHoy();
  let fechaAplicada = fecha.value;
  const tocados = new Set();
  let enviando = false;
  let guardado = false;
  let fechaDuplicada = null;
  let limpiezaPendiente = null;

  const sesionValida = () => obtenerSesion()?.id === sesionInicial.id;

  const obtenerTomasConfirmadas = () =>
    tomasPendientes
      .filter((toma) => toma.confirmacion.checked)
      .map(({ medicamento, campo }) => ({
        medicamentoId: medicamento.id,
        nombreMedicamentoRegistrado: medicamento.nombre,
        dosisTexto: medicamento.dosisPrescritaTexto,
        hora: campo.value,
      }));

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
      case "intensidad":
        return validarIntensidadSintoma(campo.value);
      case "horaToma": {
        const toma = tomasPendientes.find((item) => item.campo === campo);
        return (
          validarHoraToma(campo.value) ||
          validarTomaDuplicada(
            toma.medicamento.id,
            campo.value,
            obtenerTomasConfirmadas()
          )
        );
      }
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
    grupo.disabled =
      !valida || enviando || guardado || Boolean(limpiezaPendiente);
    botonGuardar.disabled =
      !valida ||
      enviando ||
      guardado ||
      Boolean(limpiezaPendiente) ||
      fecha.value !== fechaAplicada ||
      obtenerCampos().some(obtenerError);
    botonLimpiar.hidden = !limpiezaPendiente;
    botonLimpiar.disabled = enviando || !limpiezaPendiente;
    if (listaMedicacion.childElementCount) {
      const confirmadas = tomasPendientes.filter(
        (toma) => toma.confirmacion.checked
      ).length;
      avisoMedicacion.textContent =
        `Tratamientos vigentes el ${fechaAplicada}. ` +
        `Tomas confirmadas: ${confirmadas}.`;
    }
  };

  const mostrarEstado = (mensaje, error = false) => {
    estado.textContent = mensaje;
    estado.dataset.error = String(error);
  };

  const actualizarErroresTomas = () => {
    tomasPendientes.forEach(({ campo, confirmacion }) => {
      if (confirmacion.checked) mostrarError(campo);
    });
  };

  const crearToma = (
    tarjeta,
    medicamento,
    indiceTratamiento,
    indice,
    hora = "",
    origen = "tratamiento"
  ) => {
    const fila = document.createElement("div");
    fila.classList.add("entrada-medicacion__toma");
    const campo = document.createElement("input");
    campo.type = "time";
    campo.name = "horaToma";
    campo.id = `entrada-toma-${indiceTratamiento}-${indice}`;
    campo.value = hora;
    campo.setAttribute("aria-invalid", "false");
    const etiqueta = document.createElement("label");
    etiqueta.htmlFor = campo.id;
    etiqueta.textContent = `Hora de ${medicamento.nombre}, toma ${indice + 1}`;
    const error = document.createElement("p");
    error.id = `error-${campo.id}`;
    error.classList.add("campo-entrada__error");
    campo.setAttribute("aria-describedby", error.id);
    const contenedorHora = document.createElement("div");
    contenedorHora.classList.add("campo-entrada");
    contenedorHora.append(etiqueta, campo, error);
    const confirmacion = document.createElement("input");
    confirmacion.type = "checkbox";
    confirmacion.id = `confirmar-${campo.id}`;
    const etiquetaConfirmacion = document.createElement("label");
    etiquetaConfirmacion.classList.add("entrada-medicacion__confirmacion");
    etiquetaConfirmacion.htmlFor = confirmacion.id;
    etiquetaConfirmacion.append(
      confirmacion,
      `Confirmo la toma ${indice + 1} de ${medicamento.nombre}`
    );
    campo.addEventListener("input", () => {
      medicacionModificada = true;
      actualizarErroresTomas();
    });
    confirmacion.addEventListener("change", () => {
      medicacionModificada = true;
      campo.required = confirmacion.checked;
      if (!confirmacion.checked) {
        tocados.delete(campo);
        error.textContent = "";
        campo.setAttribute("aria-invalid", "false");
      }
      actualizarErroresTomas();
      actualizarSesion();
    });
    fila.append(contenedorHora, etiquetaConfirmacion);
    tarjeta.insertBefore(
      fila,
      tarjeta.querySelector(":scope > .entrada-medicacion__acciones") ??
        tarjeta.querySelector(":scope > button")
    );
    tomasPendientes.push({ medicamento, campo, confirmacion, origen });
    return campo;
  };

  const obtenerTratamientosVigentes = () =>
    tratamientos.filter(
      (tratamiento) =>
        tratamiento.fechaInicio <= fechaAplicada &&
        (!tratamiento.fechaFin || fechaAplicada <= tratamiento.fechaFin)
    );

  const actualizarSelectorPuntual = () => {
    const medicamentosVigentes = new Set(
      obtenerTratamientosVigentes().map((tratamiento) =>
        String(tratamiento.medicamentoId)
      )
    );
    const disponibles = medicamentos.filter(
      (medicamento) =>
        !medicamentosVigentes.has(String(medicamento.id)) &&
        !tarjetasPuntuales.has(String(medicamento.id))
    );
    selectorPuntual.replaceChildren(
      new Option(
        disponibles.length
          ? "Selecciona un medicamento"
          : "No hay medicamentos puntuales disponibles",
        ""
      ),
      ...disponibles.map(
        (medicamento) =>
          new Option(
            `${medicamento.nombre} — ${medicamento.dosisPrescritaTexto}`,
            String(medicamento.id)
          )
      )
    );
    selectorPuntual.disabled = disponibles.length === 0;
  };

  const crearTarjetaPuntual = (medicamento) => {
    const id = String(medicamento.id);
    if (tarjetasPuntuales.has(id)) return null;

    const tarjeta = document.createElement("li");
    tarjeta.classList.add(
      "entrada-medicacion__tratamiento",
      "entrada-medicacion-puntual__tarjeta"
    );
    const nombre = document.createElement("h4");
    nombre.textContent = medicamento.nombre;
    const dosis = document.createElement("p");
    dosis.textContent = `Dosis: ${medicamento.dosisPrescritaTexto}`;
    const acciones = document.createElement("div");
    acciones.classList.add("entrada-medicacion__acciones");
    const quitar = document.createElement("button");
    quitar.type = "button";
    quitar.classList.add("boton", "boton--principal");
    quitar.textContent = "Quitar";
    quitar.setAttribute("aria-label", `Quitar ${medicamento.nombre}`);
    const botonAnadir = document.createElement("button");
    botonAnadir.type = "button";
    botonAnadir.classList.add("boton", "boton--principal");
    botonAnadir.textContent = "Añadir toma";
    botonAnadir.setAttribute(
      "aria-label",
      `Añadir toma de ${medicamento.nombre}`
    );
    acciones.append(quitar, botonAnadir);
    tarjeta.append(nombre, dosis, acciones);
    listaPuntual.append(tarjeta);
    tarjetasPuntuales.set(id, { medicamento, tarjeta });

    let siguienteIndice = 0;
    crearToma(
      tarjeta,
      medicamento,
      `puntual-${id}`,
      siguienteIndice++,
      "",
      "puntual"
    );
    botonAnadir.addEventListener("click", () => {
      if (!sesionValida() || enviando || guardado || limpiezaPendiente) return;
      const campo = crearToma(
        tarjeta,
        medicamento,
        `puntual-${id}`,
        siguienteIndice++,
        "",
        "puntual"
      );
      medicacionModificada = true;
      actualizarSesion();
      campo.focus();
    });
    quitar.addEventListener("click", () => {
      if (!sesionValida() || enviando || guardado || limpiezaPendiente) return;
      tomasPendientes
        .filter(
          (toma) =>
            toma.origen === "puntual" && String(toma.medicamento.id) === id
        )
        .forEach(({ campo }) => tocados.delete(campo));
      tomasPendientes = tomasPendientes.filter(
        (toma) =>
          !(toma.origen === "puntual" && String(toma.medicamento.id) === id)
      );
      tarjetasPuntuales.delete(id);
      tarjeta.remove();
      medicacionModificada = true;
      actualizarSelectorPuntual();
      actualizarErroresTomas();
      actualizarSesion();
      avisoPuntual.textContent = `${medicamento.nombre} quitado de la entrada.`;
      selectorPuntual.focus();
    });
    return tarjeta;
  };

  const cargarTratamientos = () => {
    tomasPendientes.forEach(({ campo }) => tocados.delete(campo));
    tomasPendientes = [];
    tarjetasPuntuales.clear();
    medicacionModificada = false;
    listaMedicacion.replaceChildren();
    listaPuntual.replaceChildren();
    avisoPuntual.textContent = "Sin medicamentos puntuales añadidos.";
    const vigentes = obtenerTratamientosVigentes();
    actualizarSelectorPuntual();
    avisoMedicacion.textContent = vigentes.length
      ? `Tratamientos vigentes el ${fechaAplicada}. Ninguna toma confirmada.`
      : "No hay tratamientos vigentes para esta fecha.";

    vigentes.forEach((tratamiento, indiceTratamiento) => {
      const medicamento = medicamentos.find(
        (item) => item.id === tratamiento.medicamentoId
      );
      const tarjeta = document.createElement("li");
      tarjeta.classList.add("entrada-medicacion__tratamiento");
      const nombre = document.createElement("h4");
      nombre.textContent = medicamento?.nombre ?? "Medicamento no disponible";
      const dosis = document.createElement("p");
      dosis.textContent = medicamento
        ? `Dosis: ${medicamento.dosisPrescritaTexto}`
        : "No se pueden registrar tomas sin el medicamento asociado.";
      tarjeta.append(nombre, dosis);
      listaMedicacion.append(tarjeta);
      if (!medicamento) return;

      const horas = tratamiento.horas ?? [];
      const cantidad = Math.max(horas.length, tratamiento.vecesAlDia);
      for (let indice = 0; indice < cantidad; indice++) {
        crearToma(
          tarjeta,
          medicamento,
          indiceTratamiento,
          indice,
          horas[indice] ?? ""
        );
      }
      let siguienteIndice = cantidad;
      const botonAnadir = document.createElement("button");
      botonAnadir.type = "button";
      botonAnadir.classList.add("boton", "boton--principal");
      botonAnadir.textContent = "Añadir toma";
      botonAnadir.setAttribute(
        "aria-label",
        `Añadir toma de ${medicamento.nombre}`
      );
      botonAnadir.addEventListener("click", () => {
        if (!sesionValida() || enviando || guardado || limpiezaPendiente)
          return;
        const campo = crearToma(
          tarjeta,
          medicamento,
          indiceTratamiento,
          siguienteIndice++
        );
        medicacionModificada = true;
        actualizarSesion();
        campo.focus();
      });
      tarjeta.append(botonAnadir);
    });
  };

  const aplicarFecha = () => {
    if (validarFechaEntrada(fecha.value)) return false;
    if (fecha.value === fechaAplicada) return true;
    if (
      medicacionModificada &&
      !window.confirm(
        "Cambiar la fecha descartará los datos de medicación pendientes. " +
          "Se conservarán los síntomas y los demás campos. ¿Quieres cambiar la fecha?"
      )
    ) {
      fecha.value = fechaAplicada;
    } else {
      fechaAplicada = fecha.value;
      cargarTratamientos();
    }
    fechaDuplicada = null;
    mostrarError(fecha);
    actualizarSesion();
    return true;
  };

  fecha.addEventListener("change", () => {
    if (!enviando && !guardado && !limpiezaPendiente) aplicarFecha();
  });

  selectorPuntual.addEventListener("change", () => {
    if (!sesionValida() || enviando || guardado || limpiezaPendiente) return;
    const medicamento = medicamentos.find(
      (item) => String(item.id) === selectorPuntual.value
    );
    if (!medicamento || tarjetasPuntuales.has(String(medicamento.id))) return;

    crearTarjetaPuntual(medicamento);
    medicacionModificada = true;
    actualizarSelectorPuntual();
    actualizarErroresTomas();
    actualizarSesion();
    avisoPuntual.textContent = `${medicamento.nombre} añadido a la entrada.`;
  });

  const actualizarSelectorSintomas = () => {
    const disponibles = catalogo.filter(
      (sintoma) => !seleccionados.has(String(sintoma.id))
    );
    selectorSintomas.replaceChildren(
      new Option(
        disponibles.length
          ? "Selecciona un síntoma"
          : "No hay más síntomas disponibles",
        ""
      ),
      ...disponibles.map(
        (sintoma) => new Option(sintoma.nombre, String(sintoma.id))
      )
    );
    selectorSintomas.disabled = disponibles.length === 0;
  };

  selectorSintomas.addEventListener("change", () => {
    if (enviando || guardado || limpiezaPendiente) return;
    const id = selectorSintomas.value;
    const sintoma = catalogo.find((item) => String(item.id) === id);
    if (!sintoma || seleccionados.has(id)) return;

    contadorSintomas++;
    const elemento = document.createElement("li");
    elemento.classList.add("entrada-sintomas__seleccion");
    const nombre = document.createElement("h4");
    nombre.textContent = sintoma.nombre;
    const campo = document.createElement("input");
    campo.type = "number";
    campo.name = "intensidad";
    campo.min = "0";
    campo.max = "10";
    campo.step = "1";
    campo.required = true;
    campo.id = `entrada-intensidad-${contadorSintomas}`;
    campo.setAttribute("aria-invalid", "false");
    const etiqueta = document.createElement("label");
    etiqueta.htmlFor = campo.id;
    etiqueta.textContent = `Intensidad de ${sintoma.nombre} (0–10)`;
    const error = document.createElement("p");
    error.id = `error-${campo.id}`;
    error.classList.add("campo-entrada__error");
    campo.setAttribute("aria-describedby", error.id);
    const campoContenedor = document.createElement("div");
    campoContenedor.classList.add("campo-entrada");
    campoContenedor.append(etiqueta, campo, error);
    const quitar = document.createElement("button");
    quitar.type = "button";
    quitar.classList.add("boton", "boton--principal");
    quitar.textContent = "Quitar";
    quitar.setAttribute("aria-label", `Quitar ${sintoma.nombre}`);
    quitar.addEventListener("click", () => {
      if (enviando || guardado || limpiezaPendiente) return;
      seleccionados.delete(id);
      tocados.delete(campo);
      elemento.remove();
      actualizarSelectorSintomas();
      actualizarSesion();
      avisoSintomas.textContent = `${sintoma.nombre} quitado de la entrada.`;
      selectorSintomas.focus();
    });
    elemento.append(nombre, campoContenedor, quitar);
    seleccionados.set(id, { sintoma, campo });
    listaSintomas.append(elemento);
    actualizarSelectorSintomas();
    actualizarSesion();
    avisoSintomas.textContent = `${sintoma.nombre} añadido a la entrada.`;
  });

  document.addEventListener(EVENTO_SESION, actualizarSesion);
  botonHistorial.addEventListener("click", () => {
    document.removeEventListener(EVENTO_SESION, actualizarSesion);
    verHistorial();
  });

  botonLimpiar.addEventListener("click", async () => {
    if (!limpiezaPendiente || enviando) return;
    enviando = true;
    actualizarSesion();
    mostrarEstado("Reintentando la limpieza…");
    try {
      await limpiarIntentoEntrada(limpiezaPendiente);
      limpiezaPendiente = null;
      mostrarEstado(
        "Limpieza completada. Se conserva el formulario para reintentar el guardado."
      );
    } catch (error) {
      console.error("No se pudo completar la limpieza:", error);
      mostrarEstado(
        "La limpieza sigue pendiente. Puede haber datos parciales. No cierres esta vista y vuelve a reintentar la limpieza.",
        true
      );
    } finally {
      enviando = false;
      actualizarSesion();
    }
  });

  formulario.addEventListener("focusout", ({ target }) => {
    if (
      !obtenerCampos().includes(target) ||
      enviando ||
      guardado ||
      limpiezaPendiente
    )
      return;
    tocados.add(target);
    mostrarError(target);
    actualizarSesion();
  });

  formulario.addEventListener("input", ({ target }) => {
    if (enviando || guardado || limpiezaPendiente) return;
    fecha.max = obtenerFechaHoy();
    if (target === fecha) fechaDuplicada = null;
    mostrarEstado("");
    botonHistorial.hidden = true;
    if (tocados.has(target)) mostrarError(target);
    actualizarSesion();
  });

  formulario.addEventListener("submit", async (evento) => {
    evento.preventDefault();
    if (enviando || guardado || limpiezaPendiente) return;
    if (!sesionValida()) {
      actualizarSesion();
      return;
    }

    if (!aplicarFecha()) {
      mostrarError(fecha);
      actualizarSesion();
      return;
    }
    fecha.max = obtenerFechaHoy();
    obtenerCampos().forEach((campo) => tocados.add(campo));
    const invalidos = obtenerCampos().filter((campo) => mostrarError(campo));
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
      await crearEntradaConSintomas(
        {
          fecha: fecha.value,
          horasSueno: Number(horasSueno.value),
          nivelEnergia: Number(nivelEnergia.value),
          nivelEstres: Number(nivelEstres.value),
          notas: notas.value.trim(),
          creadoEn: ahora,
          actualizadoEn: ahora,
        },
        [...seleccionados.values()].map(({ sintoma, campo }) => ({
          id: sintoma.id,
          nombre: sintoma.nombre,
          intensidad: Number(campo.value),
        })),
        sesionValida,
        obtenerTomasConfirmadas()
      );
      guardado = true;
      mostrarEstado("Entrada guardada correctamente.");
      botonHistorial.hidden = false;
    } catch (error) {
      console.error("No se pudo guardar la entrada:", error);
      limpiezaPendiente = error.intentoPendiente ?? null;
      mostrarEstado(
        comprobandoFecha
          ? "No se ha podido comprobar si existe una entrada para ese día. Inténtalo de nuevo."
          : limpiezaPendiente
            ? "No se ha podido guardar la entrada completa ni terminar la limpieza. Puede haber datos parciales. No cierres esta vista y pulsa Reintentar limpieza."
            : "No se ha podido guardar la entrada completa. Se ha completado la limpieza del intento. Se conserva el formulario para reintentar.",
        true
      );
    } finally {
      enviando = false;
      actualizarSesion();
      if (fechaDuplicada) fecha.focus();
    }
  });

  actualizarSelectorSintomas();
  cargarTratamientos();
  actualizarSesion();
};
