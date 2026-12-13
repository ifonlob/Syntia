const indicadores = ["intensidad", "estres", "energia", "sueno"];

const sinValor = (estado) => ({ valor: null, estado });
const valido = (valor) => ({ valor, estado: "valido" });

const leerIndicador = (valor, minimo, maximo, entero = true) => {
  if (valor === undefined || valor === null) return sinValor("ausente");
  if (
    !Number.isFinite(valor) ||
    (entero && !Number.isInteger(valor)) ||
    valor < minimo ||
    valor > maximo
  ) {
    return sinValor("invalido");
  }
  return valido(valor);
};

const media = (valores) =>
  valores.length
    ? valores.reduce((suma, valor) => suma + valor, 0) / valores.length
    : null;

const diaSinIndicadores = (fecha, estado) => ({
  fecha,
  estado,
  sintomasRegistrados: null,
  intensidadesValidas: null,
  intensidadesInvalidas: null,
  indicadores: Object.fromEntries(
    indicadores.map((nombre) => [nombre, sinValor("no-disponible")])
  ),
});

const procesarEntrada = (entrada, apariciones) => {
  const intensidades = apariciones
    .map(({ intensidad }) => leerIndicador(intensidad, 0, 10).valor)
    .filter((valor) => valor !== null);
  const cantidad = apariciones.length;
  const intensidad = cantidad === 0 ? 0 : media(intensidades);

  return {
    fecha: entrada.fecha,
    estado: "entrada-unica",
    sintomasRegistrados: cantidad,
    intensidadesValidas: intensidades.length,
    intensidadesInvalidas: cantidad - intensidades.length,
    indicadores: {
      intensidad:
        intensidad === null ? sinValor("invalido") : valido(intensidad),
      estres: leerIndicador(entrada.nivelEstres, 1, 10),
      energia: leerIndicador(entrada.nivelEnergia, 1, 10),
      sueno: leerIndicador(entrada.horasSueno, 0, 24, false),
    },
  };
};

// Las fechas son claves del calendario local; el origen entrega entradas de una sola cuenta.
export const calcularIndicadoresSemanales = ({
  fechas,
  hoy,
  entradas,
  apariciones,
}) => {
  const porFecha = new Map(
    fechas.filter((fecha) => fecha <= hoy).map((fecha) => [fecha, []])
  );
  entradas.forEach((entrada) => porFecha.get(entrada.fecha)?.push(entrada));

  const porEntrada = new Map();
  for (const candidatas of porFecha.values()) {
    if (candidatas.length === 1) porEntrada.set(candidatas[0].id, []);
  }
  apariciones.forEach((aparicion) =>
    porEntrada.get(aparicion.entradaId)?.push(aparicion)
  );

  const dias = fechas.map((fecha) => {
    if (fecha > hoy) return diaSinIndicadores(fecha, "futuro");
    const candidatas = porFecha.get(fecha);
    if (!candidatas.length) return diaSinIndicadores(fecha, "sin-entrada");
    if (candidatas.length > 1) return diaSinIndicadores(fecha, "duplicados");
    const entrada = candidatas[0];
    return procesarEntrada(entrada, porEntrada.get(entrada.id));
  });

  const diasConEntradaUnica = dias.filter(
    (dia) => dia.estado === "entrada-unica"
  ).length;
  const diasConDuplicados = dias.filter(
    (dia) => dia.estado === "duplicados"
  ).length;
  const medias = Object.fromEntries(
    indicadores.map((nombre) => {
      // Cada día aporta como máximo un valor, también en la intensidad.
      const valores = dias
        .map((dia) => dia.indicadores[nombre].valor)
        .filter((valor) => valor !== null);
      return [
        nombre,
        { valor: media(valores), diasContribuyentes: valores.length },
      ];
    })
  );

  return {
    dias,
    resumen: {
      diasRegistrados: diasConEntradaUnica + diasConDuplicados,
      diasConEntradaUnica,
      diasConDuplicados,
      medias,
    },
  };
};
