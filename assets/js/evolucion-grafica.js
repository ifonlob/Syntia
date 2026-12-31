import { mostrarAviso } from "./aviso.js";
import { crearEstadoCarga } from "./estado-carga.js";
import { TIEMPO_ESPERADO_MS } from "./peticiones.js";

const series = [
  { clave: "intensidad", etiqueta: "Intensidad", punto: "circle", radio: 3 },
  { clave: "estres", etiqueta: "Estrés", punto: "rectRot", radio: 5 },
  { clave: "energia", etiqueta: "Energía", punto: "triangle", radio: 5 },
  { clave: "sueno", etiqueta: "Sueño", punto: "rectRounded", radio: 4 },
];

const fechaEje = new Intl.DateTimeFormat("es-ES", {
  weekday: "short",
  day: "numeric",
});

let intentosChart = 0;

const cargarChart = (signal) => {
  if (signal.aborted) return Promise.resolve(null);
  if (window.Chart) return Promise.resolve(window.Chart);

  return new Promise((resolve, reject) => {
    const script = document.createElement("script");
    const url = new URL("../vendor/chart.js/chart.umd.min.js", import.meta.url);
    // Quitar un script no garantiza que el navegador abandone su descarga.
    // Un reintento no debe reutilizar una descarga anterior aún pendiente.
    if (++intentosChart > 1)
      url.searchParams.set("intento", String(intentosChart));
    script.src = url.href;

    const limpiar = () => {
      clearTimeout(plazo);
      signal.removeEventListener("abort", cancelar);
      script.removeEventListener("load", terminar);
      script.removeEventListener("error", terminar);
      script.remove();
    };
    const cancelar = () => {
      limpiar();
      resolve(null);
    };
    const terminar = () => {
      limpiar();
      if (window.Chart) resolve(window.Chart);
      else reject(new Error("No se pudo cargar Chart.js."));
    };

    const plazo = setTimeout(() => {
      limpiar();
      reject(new DOMException("La gráfica tardó demasiado.", "TimeoutError"));
    }, TIEMPO_ESPERADO_MS);
    signal.addEventListener("abort", cancelar, { once: true });
    script.addEventListener("load", terminar, { once: true, signal });
    script.addEventListener("error", terminar, { once: true, signal });
    document.head.append(script);
  });
};

const configurarGrafica = (
  formatoValor,
  formatoFechaCompleta,
  mostrarLectura
) => ({
  type: "line",
  data: {
    labels: [],
    datasets: series.map(({ clave, etiqueta, punto, radio }) => ({
      label: etiqueta,
      data: [],
      yAxisID: clave === "sueno" ? "horas" : "puntos",
      borderDash: clave === "sueno" ? [6, 4] : [],
      pointStyle: punto,
      pointRadius: radio,
      pointHoverRadius: radio + 2,
      pointBorderWidth: 1.5,
      borderWidth: 2,
      clip: false,
    })),
  },
  options: {
    responsive: true,
    maintainAspectRatio: false,
    layout: { padding: { top: 8 } },
    spanGaps: false,
    tension: 0,
    animation: false,
    animations: { x: { duration: 0 }, y: { duration: 0 } },
    interaction: { mode: "index", intersect: false },
    plugins: {
      legend: { display: false },
      tooltip: {
        enabled: false,
        external: ({ tooltip }) => mostrarLectura(tooltip),
        callbacks: {
          title: ([{ chart, dataIndex }]) =>
            formatoFechaCompleta.format(chart.data.fechas[dataIndex]),
          label: ({ dataset, parsed }) => {
            const unidad = dataset.yAxisID === "horas" ? " h" : " / 10";
            return `${dataset.label}: ${formatoValor.format(parsed.y)}${unidad}`;
          },
        },
      },
    },
    scales: {
      x: {
        grid: { display: false },
        ticks: {
          maxRotation: 0,
          callback(valor) {
            const etiqueta = this.getLabelForValue(valor);
            return this.chart.width < 380 ? etiqueta.split(" ") : etiqueta;
          },
        },
      },
      puntos: {
        axis: "y",
        position: "left",
        min: 0,
        max: 10,
        title: { display: true, text: "Puntuación (0–10)" },
        ticks: { stepSize: 2 },
      },
      horas: {
        axis: "y",
        position: "right",
        min: 0,
        max: 24,
        title: { display: true, text: "Sueño (h)" },
        ticks: { stepSize: 6 },
        grid: { drawOnChartArea: false },
      },
    },
  },
});

const aplicarTema = (grafica, panel) => {
  const estilo = getComputedStyle(panel);
  const token = (nombre) => estilo.getPropertyValue(nombre).trim();
  const texto = token("--text-primary");
  const secundario = token("--text-secondary");
  const rejilla = token("--border-subtle");
  const superficie = token("--surface-card");
  const fuente = { family: estilo.fontFamily };

  grafica.data.datasets.forEach((dataset, indice) => {
    const color = token(`--evolucion-serie-${series[indice].clave}`);
    dataset.borderColor = color;
    dataset.pointBackgroundColor = color;
    dataset.pointBorderColor = superficie;
    dataset.pointHoverBackgroundColor = color;
    dataset.pointHoverBorderColor = superficie;
  });

  for (const eje of Object.values(grafica.options.scales)) {
    eje.border.color = rejilla;
    eje.grid.color = rejilla;
    eje.ticks.color = secundario;
    eje.ticks.font = fuente;
    eje.title.color = texto;
    eje.title.font = fuente;
  }
  grafica.options.scales.horas.title.color = token("--evolucion-serie-sueno");
};

export const prepararGraficaEvolucion = (
  panel,
  { signal, formatoValor, formatoFechaCompleta }
) => {
  const lienzo = panel.querySelector("canvas");
  const visualizacion = panel.querySelector(".evolucion__visualizacion");
  const lectura = panel.querySelector(".evolucion__lectura-puntero");
  const estado = panel.querySelector(".evolucion__estado-grafica");
  const cargaGrafica = crearEstadoCarga(estado, visualizacion, { signal });
  const reintentar = panel.querySelector(".evolucion__reintentar");
  const leyenda = panel.querySelector(".evolucion__leyenda");
  const temaSistema = matchMedia("(prefers-color-scheme: dark)");
  const movimientoReducido = matchMedia("(prefers-reduced-motion: reduce)");

  const controles = series.map(({ clave, etiqueta }) => {
    const opcion = document.createElement("label");
    opcion.classList.add("evolucion__serie");
    opcion.dataset.serie = clave;
    const control = document.createElement("input");
    control.type = "checkbox";
    control.checked = true;
    const muestra = document.createElement("span");
    muestra.classList.add("evolucion__muestra-serie");
    muestra.setAttribute("aria-hidden", "true");
    opcion.append(control, muestra, etiqueta);
    leyenda.append(opcion);
    return control;
  });

  let grafica;
  let datos;
  let mensajeCarga = null;
  let errorCarga = false;
  let mensajeExterno = null;
  let lecturaDescartada = false;

  const ocultarLectura = () => {
    lectura.hidden = true;
    lectura.textContent = "";
  };
  const mostrarLectura = (tooltip) => {
    if (lecturaDescartada || visualizacion.hidden || !tooltip.opacity) return;
    lectura.textContent = [
      ...tooltip.title,
      ...tooltip.body.flatMap(({ lines }) => lines),
    ].join(" · ");
    lectura.hidden = false;
  };

  const actualizarVisibilidad = () => {
    const seleccionadas = controles.map(({ checked }) => checked);
    let mensaje = mensajeExterno || mensajeCarga;
    if (!mensaje && !datos) mensaje = "Cargando tus registros…";
    if (!mensaje) {
      if (!seleccionadas.includes(true)) {
        mensaje = "Selecciona al menos un indicador para ver la gráfica.";
      } else if (
        !datos.valores.some((serie) => serie.some((v) => v !== null))
      ) {
        mensaje = "No hay valores válidos en esta semana.";
      } else if (
        !datos.valores.some(
          (serie, indice) =>
            seleccionadas[indice] && serie.some((v) => v !== null)
        )
      ) {
        mensaje = "Los indicadores seleccionados no tienen datos esta semana.";
      }
    }

    // Los datos de la semana ya disponen de su propio aviso.
    mostrarAviso(
      estado,
      errorCarga ? "error" : "info",
      mensajeExterno ? "" : mensaje
    );
    reintentar.hidden = Boolean(mensajeExterno) || !errorCarga;
    visualizacion.hidden = Boolean(mensaje);
    if (mensaje) ocultarLectura();
    if (grafica) {
      seleccionadas.forEach((visible, indice) =>
        grafica.setDatasetVisibility(indice, visible)
      );
      if (!mensaje) grafica.update("none");
    }
  };

  const actualizarDatos = () => {
    ocultarLectura();
    if (!datos) {
      actualizarVisibilidad();
      return;
    }
    if (grafica) {
      grafica.data.labels = datos.etiquetas;
      grafica.data.fechas = datos.fechas;
      grafica.data.datasets.forEach((dataset, indice) => {
        dataset.data = datos.valores[indice];
      });
    }
    actualizarVisibilidad();
  };

  const actualizarAspecto = () => {
    if (!grafica) return;
    grafica.stop();
    aplicarTema(grafica, panel);
    grafica.options.animation = movimientoReducido.matches
      ? false
      : { duration: 150 };
    // Chart.js conserva las opciones compartidas de los puntos con el modo "none".
    grafica.update();
  };

  const montar = async () => {
    if (!reintentar.hidden) controles[0].focus();
    errorCarga = false;
    mensajeCarga = "Cargando la gráfica…";
    actualizarVisibilidad();
    const terminarCarga = cargaGrafica.iniciar(mensajeCarga);
    let Chart;
    try {
      Chart = await cargarChart(signal);
      if (signal.aborted || !panel.isConnected) return;
      mensajeCarga = "";
      actualizarVisibilidad();
      grafica = new Chart(
        lienzo,
        configurarGrafica(formatoValor, formatoFechaCompleta, mostrarLectura)
      );
      actualizarAspecto();
      actualizarDatos();
    } catch (error) {
      if (signal.aborted || !panel.isConnected) return;
      console.error("No se pudo cargar la gráfica:", error);
      Chart?.getChart(lienzo)?.destroy();
      grafica = undefined;
      mensajeCarga =
        error.name === "TimeoutError"
          ? "No se pudo cargar la gráfica a tiempo. Puedes consultar la tabla."
          : "No se pudo cargar la gráfica. Puedes consultar la tabla.";
      errorCarga = true;
      actualizarVisibilidad();
    } finally {
      terminarCarga();
    }
  };

  leyenda.addEventListener(
    "change",
    () => {
      ocultarLectura();
      actualizarVisibilidad();
    },
    { signal }
  );
  visualizacion.addEventListener(
    "pointerleave",
    () => {
      lecturaDescartada = false;
      ocultarLectura();
    },
    { signal }
  );
  document.addEventListener(
    "keydown",
    (evento) => {
      if (evento.key !== "Escape" || lectura.hidden || evento.defaultPrevented)
        return;
      lecturaDescartada = true;
      ocultarLectura();
    },
    { signal }
  );
  reintentar.addEventListener("click", montar, { signal });
  temaSistema.addEventListener("change", actualizarAspecto, { signal });
  movimientoReducido.addEventListener("change", actualizarAspecto, { signal });
  const observarTema = new MutationObserver(actualizarAspecto);
  observarTema.observe(document.documentElement, {
    attributeFilter: ["data-theme"],
  });
  signal.addEventListener(
    "abort",
    () => {
      observarTema.disconnect();
      grafica?.destroy();
    },
    { once: true }
  );

  return {
    bloquear: (mensaje) => {
      mensajeExterno = mensaje;
      actualizarVisibilidad();
    },
    actualizar: ({ dias }, fechas) => {
      mensajeExterno = null;
      datos = {
        fechas,
        etiquetas: fechas.map((fecha) => fechaEje.format(fecha)),
        valores: series.map(({ clave }) =>
          dias.map((dia) => dia.indicadores[clave].valor)
        ),
      };
      if (mensajeCarga === null) void montar();
      else actualizarDatos();
    },
  };
};
