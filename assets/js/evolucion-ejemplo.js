// Origen temporal de demostración. Nunca se escribe ni se usa como respaldo de la API.
export const crearEjemploEvolucion = (semanaActual, semanaAnterior, hoy) => {
  const entradas = [];
  const apariciones = [];

  const agregar = (fecha, valores, intensidades = []) => {
    if (fecha > hoy) return;
    const id = `ejemplo-${entradas.length + 1}`;
    entradas.push({ id, usuarioId: "usuario-ejemplo", fecha, ...valores });
    intensidades.forEach((intensidad, indice) => {
      apariciones.push({
        id: `${id}-sintoma-${indice + 1}`,
        entradaId: id,
        definicionSintomaId: `sintoma-ejemplo-${indice + 1}`,
        intensidad,
      });
    });
  };

  const completa = { nivelEstres: 5, nivelEnergia: 6, horasSueno: 7.5 };
  agregar(semanaActual[0], completa, [2, 8, "inválida"]);
  agregar(semanaActual[1], { ...completa, horasSueno: 6.25 });
  agregar(semanaActual[2], { ...completa, nivelEnergia: 0 }, [0]);
  agregar(semanaActual[3], completa, [null]);
  agregar(semanaActual[4], completa, [3]);
  agregar(semanaActual[4], completa, [6]);
  agregar(semanaActual[6], { nivelEstres: 3, nivelEnergia: 8 }, [1, 2, 2]);

  agregar(semanaAnterior[0], completa, [3, 5]);
  agregar(semanaAnterior[2], completa, [2]);
  agregar(semanaAnterior[5], { ...completa, horasSueno: 8.25 });

  return { entradas, apariciones };
};
