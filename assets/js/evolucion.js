// Date trabaja aquí con el calendario local. Cada salto usa días, no horas.
export const obtenerDiasSemana = (referencia, desplazamiento = 0) => {
  const lunes = new Date(referencia);
  lunes.setHours(12, 0, 0, 0);
  const diasDesdeLunes = (lunes.getDay() + 6) % 7;
  lunes.setDate(lunes.getDate() - diasDesdeLunes + desplazamiento * 7);

  return Array.from({ length: 7 }, (_, indice) => {
    const dia = new Date(lunes);
    dia.setDate(lunes.getDate() + indice);
    return dia;
  });
};

const formatoRango = new Intl.DateTimeFormat("es-ES", {
  day: "numeric",
  month: "long",
  year: "numeric",
});
const formatoDia = new Intl.DateTimeFormat("es-ES", { weekday: "short" });
const formatoFechaCompleta = new Intl.DateTimeFormat("es-ES", {
  dateStyle: "full",
});

export const formatearRangoSemana = (dias) =>
  formatoRango.formatRange(dias[0], dias[6]);

const claveFechaLocal = (fecha) => {
  const mes = String(fecha.getMonth() + 1).padStart(2, "0");
  const dia = String(fecha.getDate()).padStart(2, "0");
  return `${fecha.getFullYear()}-${mes}-${dia}`;
};

export const inicializarEvolucion = () => {
  const contenedor = document.querySelector(".contenido-seccion");
  const panel = document.createElement("section");
  panel.classList.add("evolucion");
  panel.setAttribute("aria-labelledby", "evolucion-titulo");
  panel.innerHTML = `
    <header class="seccion-introduccion__cabecera">
      <span class="seccion-introduccion__icono seccion-introduccion__icono--calendario"
        aria-hidden="true"></span>
      <h2 class="seccion-introduccion__titulo" id="evolucion-titulo">Evolución</h2>
      <p class="seccion-introduccion__subtitulo">Consulta tu bienestar semana a semana.</p>
    </header>
    <section class="evolucion__semana" aria-labelledby="evolucion-rango">
      <div class="evolucion__cabecera-semana">
        <div class="evolucion__periodo" aria-live="polite" aria-atomic="true">
          <h3 class="evolucion__rango" id="evolucion-rango"></h3>
          <p class="evolucion__referencia"></p>
        </div>
        <nav class="evolucion__controles" aria-label="Navegación semanal">
          <button type="button" class="boton" aria-label="Semana anterior">Anterior</button>
          <button type="button" class="boton" aria-label="Semana siguiente">Siguiente</button>
        </nav>
      </div>
      <ol class="evolucion__dias" aria-label="Días de la semana"></ol>
    </section>
  `;
  contenedor.replaceChildren(panel);

  const hoy = new Date();
  const hoyLocal = claveFechaLocal(hoy);
  const semana = panel.querySelector(".evolucion__semana");
  const rango = panel.querySelector(".evolucion__rango");
  const referencia = panel.querySelector(".evolucion__referencia");
  const listaDias = panel.querySelector(".evolucion__dias");
  const [anterior, siguiente] = panel.querySelectorAll("button");
  let desplazamiento = 0;

  const mostrarSemana = () => {
    const dias = obtenerDiasSemana(hoy, desplazamiento);
    const actual = desplazamiento === 0;
    semana.toggleAttribute("data-actual", actual);
    rango.textContent = formatearRangoSemana(dias);
    referencia.textContent = actual
      ? "Semana actual"
      : desplazamiento === -1
        ? "Hace 1 semana"
        : `Hace ${-desplazamiento} semanas`;

    listaDias.replaceChildren(
      ...dias.map((dia) => {
        const elemento = document.createElement("li");
        const tiempo = document.createElement("time");
        const nombre = document.createElement("span");
        const numero = document.createElement("span");
        tiempo.dateTime = claveFechaLocal(dia);
        tiempo.setAttribute("aria-label", formatoFechaCompleta.format(dia));
        if (tiempo.dateTime === hoyLocal) {
          tiempo.setAttribute("aria-current", "date");
        }
        nombre.classList.add("evolucion__nombre-dia");
        nombre.textContent = formatoDia.format(dia);
        numero.classList.add("evolucion__numero-dia");
        numero.textContent = String(dia.getDate());
        tiempo.append(nombre, numero);
        elemento.append(tiempo);
        return elemento;
      })
    );
    if (actual && document.activeElement === siguiente) anterior.focus();
    siguiente.disabled = actual;
  };

  const cambiarSemana = (paso) => {
    if (desplazamiento + paso > 0) return;
    desplazamiento += paso;
    mostrarSemana();
  };

  anterior.addEventListener("click", () => cambiarSemana(-1));
  siguiente.addEventListener("click", () => cambiarSemana(1));
  mostrarSemana();
};
