// La vista conoce el resultado. No deducimos el tipo a partir del texto.
export const mostrarAviso = (nodo, tipo, texto) => {
  nodo.dataset.aviso = tipo;
  if (nodo.textContent !== texto) nodo.textContent = texto;
};
