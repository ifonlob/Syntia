import { mostrarAviso } from "./aviso.js";

// El aviso debe quedar fuera de las zonas ocupadas para anunciar la espera.
export const crearEstadoCarga = (aviso, destino, { signal } = {}) => {
  const zonas = destino instanceof Element ? [destino] : [...destino];
  aviso.setAttribute("role", "status");
  aviso.setAttribute("aria-atomic", "true");
  aviso.setAttribute("aria-live", "polite");
  let operacion;

  const limpiar = () => {
    if (!operacion) return;
    const { mensaje } = operacion;
    operacion = undefined;
    aviso.classList.remove("estado-carga--activo");
    zonas.forEach((zona) => zona.removeAttribute("aria-busy"));
    if (aviso.textContent === mensaje) aviso.textContent = "";
  };
  signal?.addEventListener("abort", limpiar, { once: true });

  const iniciar = (mensaje) => {
    if (signal?.aborted) return () => {};
    const actual = { mensaje };
    operacion = actual;
    aviso.classList.add("estado-carga--activo");
    zonas.forEach((zona) => zona.setAttribute("aria-busy", "true"));
    mostrarAviso(aviso, "info", mensaje);

    return () => {
      if (operacion === actual) limpiar();
    };
  };

  return { iniciar, limpiar };
};
