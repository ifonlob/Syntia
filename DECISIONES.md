## 2026-12-10 · #5 · Habilitar el envío según la validez de los campos

- Elección: Habilitar el envío cuando todos los campos aplicables sean válidos, aunque el usuario no los haya tocado, y mantenerlo bloqueado durante una petición.
- Motivo expresado por la estudiante: Evitar problemas con los valores recuperados de cookies o introducidos por el autocompletado.
- Alternativas consideradas: Exigir interacción con cada campo obligatorio antes de habilitar el envío.
- Consecuencias y limitaciones: Los valores precargados se comprueban con las mismas reglas que los escritos a mano, sin mostrar errores al abrir un formulario vacío.
- Ayuda de la IA: Comparó la validación por interacción con la validación por valores.

## 2026-12-12 · #17 · Tratamientos como colección separada y premarcado confirmable

- Elección: Los tratamientos se guardarán en una colección propia que referencia al medicamento por medicamentoId, con su dosis, veces al día y vigencia. Al crear una entrada diaria, los tratamientos activos aparecerán premarcados y el usuario podrá desmarcarlos o ajustar las tomas antes de confirmar.
- Motivo expresado por la estudiante: Una colección separada evita inconsistencias si después se modifica el tratamiento aumentando la dosis, y mantiene todo más organizado. El premarcado evita registrar de cero, pero permite desmarcar una toma olvidada.
- Alternativas consideradas: Guardar la pauta dentro del medicamento; registrar las tomas como tomadas sin confirmar; crearlas como pendientes.
- Consecuencias y limitaciones: Se crea una colección nueva en db.json; las horas concretas de cada toma se resolverán en el trozo del premarcado, que depende de #3.
- Ayuda de la IA: Comparó las alternativas y comprobó las dependencias con #2 y #3 en el código actual.
