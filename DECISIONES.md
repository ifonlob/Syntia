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

## 2026-12-10 · #15 · Preferencias en Mi perfil

- Elección: Retirar Preferencias como pantalla independiente.
- Motivo expresado por la estudiante: Los ajustes previstos se pueden incorporar a Mi perfil.
- Alternativas consideradas: Mantener Preferencias como pantalla independiente.
- Consecuencias y limitaciones: Mi perfil será la ubicación de los futuros ajustes; este cambio no los implementa.
- Ayuda de la IA: Identificó los accesos existentes y comprobó que no había una vista funcional que migrar.

## 2026-12-10 · #11 · Paginar el historial en la API

- Elección: Paginar siempre en `json-server`, incluso con filtros activos.
- Motivo expresado por la estudiante: Evitar transferencias innecesarias aunque cada cambio de página requiera otra petición.
- Alternativas consideradas: Descargar todas las coincidencias al filtrar y paginarlas en el navegador.
- Consecuencias y limitaciones: Un filtro amplio no obliga a transferir todas las coincidencias; cambiar de página requiere consultar la API.
- Ayuda de la IA: Comparó ambos flujos y explicó cómo calcular las páginas a partir del total filtrado.

## 2026-12-12 · #19 · Medicamentos independientes y horarios de tratamientos

- Elección: Medicamento con identificador, nombre y dosis; tratamiento con referencia al medicamento, veces al día, horas y vigencia. Alta independiente y regeneración de horarios vacíos al cambiar la frecuencia.
- Motivo expresado por la estudiante: Separar medicamentos puntuales de tratamientos, evitar inconsistencias y permitir un mismo nombre con dosis diferentes.
- Alternativas consideradas: Formulario único, dosis duplicada en tratamientos y conservación parcial de horarios.
- Consecuencias y limitaciones: Sustituye la decisión de #17 sobre dónde guardar la dosis; modificar un medicamento afecta a sus tratamientos asociados. Los medicamentos guardan solo `id`, `nombre` y `dosisPrescritaTexto`. La migración conserva el medicamento original y crea una variante con la dosis del tratamiento existente; este conserva su identificador y fechas, elimina la dosis duplicada y usa `horas: []` con el aviso «Horarios no registrados», sin inventar horas ni alterar tomas históricas. Los tratamientos nuevos deben completar todas las horas. Edición y registro automático de tomas quedan fuera del incremento.
- Ayuda de la IA: Inspección del código y los datos, comparación de alternativas y propuesta de migración y verificaciones.

## 2026-12-12 · #19 · Mostrar únicamente tratamientos vigentes

- Elección: Incluir un tratamiento si `fechaInicio <= hoy` y no tiene fecha de fin o `hoy <= fechaFin`, usando la fecha local actual.
- Motivo expresado por la estudiante: No descartar los que se registran y comienzan el mismo día.
- Alternativas consideradas: Exigir una fecha de inicio estrictamente anterior a hoy.
- Consecuencias y limitaciones: Inicio y fin incluidos; futuros y finalizados permanecen guardados, pero no aparecen en tarjetas. El filtro se recalcula al cargar y tras guardar, sin actualización automática al cambiar de día. Los medicamentos sueltos siguen disponibles en el desplegable y no generan tarjetas.
- Ayuda de la IA: Aclaración de los límites de fechas y propuesta de comprobaciones.

## 2026-12-12 · #20 · Normalización de nombres de síntomas

- Elección: Guardar los nombres nuevos con `trim().toLowerCase()` y rechazar duplicados en cualquier categoría comparando ambos nombres normalizados.
- Motivo expresado por la estudiante: Mantener los datos homogéneos.
- Alternativas consideradas: Conservar las mayúsculas originales y normalizar únicamente al comparar.
- Consecuencias y limitaciones: No se migran registros antiguos. La comprobación del formulario no constituye una restricción de unicidad real en `json-server` frente a escrituras simultáneas de distintos clientes.
- Ayuda de la IA: Aclaración del método de JavaScript y comparación de alternativas.

## 2026-12-12 · #3 · Fecha y unicidad de la entrada diaria

- Elección: Fecha local de hoy por defecto, admitiendo días anteriores y rechazando futuros. Una entrada por fecha; ante un duplicado, avisar sin sobrescribir.
- Motivo expresado por la estudiante: Lo habitual será registrar al final del día; las fechas futuras no describen un día vivido. El usuario decidirá explícitamente si quiere editar una entrada existente.
- Alternativas consideradas: Fecha inicialmente vacía y apertura automática de la edición.
- Consecuencias y limitaciones: La edición queda para otro incremento. `json-server` no garantiza unicidad frente a escrituras simultáneas de distintos clientes.
- Ayuda de la IA: Aclaración de alternativas, alcance y comprobaciones.

## 2026-12-12 · #3 · Síntomas seleccionados y compensación del guardado

- Elección: Ocultar las opciones seleccionadas y restaurarlas al quitarlas. Mantener las colecciones separadas y compensar los fallos borrando los registros creados en el intento.
- Motivo expresado por la estudiante: Reducir la carga visual y aproximarse al comportamiento de no guardar la entrada si falla un síntoma.
- Alternativas consideradas: Opciones visibles deshabilitadas y un único registro con los datos agrupados.
- Consecuencias y limitaciones: La compensación también puede fallar; no es una transacción ni garantiza «todo o nada». Se conservan el formulario y los identificadores del intento en memoria para reintentar la limpieza antes de permitir otro guardado. No se debe abandonar la vista si la limpieza está pendiente. Se retiran únicamente las 18 notas individuales de apariciones de síntomas, sin crear una copia local adicional por indicación de la estudiante; se mantienen notas personales, descripciones del catálogo y notas de medicación.
- Ayuda de la IA: Comparación de alternativas y delimitación de recuperación y pruebas.

## 2026-12-12 · #3 · Confirmación de tomas y fecha del registro

- Elección: Mostrar los tratamientos vigentes en la fecha de la entrada, sin confirmar ninguna toma automáticamente. Si faltan horarios, no inventarlos. Guardar únicamente las tomas confirmadas.
- Motivo expresado por la estudiante: Facilitar el registro sin asumir consumo ni incumplimiento y mantener la coherencia temporal.
- Alternativas consideradas: Añadir la medicación desde el selector, registrar explícitamente que no hubo tomas y usar la fecha actual.
- Consecuencias y limitaciones: Ausencia de tomas significa exclusivamente «sin tomas registradas». Cambiar de fecha con medicación modificada exige confirmación: aceptar descarta solo esa medicación pendiente; cancelar conserva fecha y formulario. Los tratamientos no se modifican.
- Ayuda de la IA: Comparación de alternativas y preparación de criterios y pruebas.

## 2026-12-12 · #3 · Tomas adicionales y prevención de duplicados

- Elección: Botón «Añadir toma» dentro del tratamiento; cada nueva fila comienza con hora vacía y confirmación desmarcada.
- Motivo expresado por la estudiante: Mantener las tomas agrupadas y evitar búsquedas innecesarias, sin modificar el tratamiento.
- Alternativas consideradas: Añadir desde el selector de medicación puntual.
- Consecuencias y limitaciones: Dos tomas confirmadas del mismo medicamento y hora bloquean el guardado, mostrando el error y conservando los datos. La comprobación se aplica a la entrada en el formulario, no constituye una restricción de la API.
- Ayuda de la IA: Comparación de alternativas y preparación de validaciones y pruebas.

## 2026-12-12 · #3 · Medicación puntual complementaria

- Elección: Sección separada de tratamientos, compartiendo entrada, validación de duplicados y compensación. Excluir del selector los medicamentos con tratamiento vigente en la fecha.
- Motivo expresado por la estudiante: Mantener visibles medicación habitual y ocasional sin que una modifique la otra.
- Alternativas consideradas: Una única sección de medicación.
- Consecuencias y limitaciones: No se crean ni modifican tratamientos. Dos medicamentos con el mismo nombre y distinta dosis son opciones diferentes por identificador.
- Ayuda de la IA: Comparación de alternativas y delimitación de validación, fecha y recuperación.

## 2026-12-12 · #3 · Edición por diferencias y resumen por fecha

- Elección: Buscar la entrada al abrir, al cambiar la fecha y antes de guardar. Si existe una sola, mostrar su resumen sin abrir automáticamente la edición. Actualizar por diferencias conservando identificadores, `creadoEn` y campos no modificados; bloquear la fecha durante la edición.
- Motivo expresado por la estudiante: Evitar trabajo innecesario y duplicados, proteger la información histórica y poder restaurar el estado original ante fallos.
- Alternativas consideradas: Buscar solo al enviar, sustituir todos los registros relacionados, permitir cambiar la fecha y confirmar siempre la cancelación.
- Consecuencias y limitaciones: La unicidad sigue dependiendo del formulario, no de la API. La restauración se conserva en memoria y tampoco equivale a una transacción. Las tomas históricas no modificadas permanecen intactas en este incremento.
- Ayuda de la IA: Comprobación del modelo actual y comparación de alternativas.

## 2026-12-12 · #3 · Edición de tomas por diferencias

- Elección: Al guardar, desmarcar una toma registrada elimina ese registro por su identificador. Volver a marcarla antes de guardar conserva su identificador; cancelar no realiza escrituras. Las tomas históricas de solo lectura y los tratamientos quedan intactos.
- Motivo expresado por la estudiante: «Sin toma registrada» no implica que se haya omitido una dosis.
- Alternativa considerada: Cambiar el estado a `omitida`.
- Consecuencias y limitaciones: Si falla el guardado tras un borrado, la restauración intentará recuperar la toma con todos sus campos originales. El diario de recuperación sigue en memoria y no equivale a una transacción.
- Ayuda de la IA: Comparación de alternativas, reutilización de la actualización por diferencias y comprobación de la restauración.

## 2026-12-12 · #3 · Borrados por identificador en la API simulada

- Elección: Cargar `borrado-registros.cjs` desde `npm run api` para que los borrados de apariciones de síntomas y tomas de medicación afecten solo al identificador solicitado. El resto de operaciones sigue usando el router de `json-server`.
- Motivo expresado por la estudiante: Conservar las tomas históricas aunque su medicamento ya no exista, sin alterar los datos para ocultar el problema.
- Alternativas consideradas: Mantener el borrado nativo o reparar las referencias históricas. El borrado nativo de `json-server` 0.17.4 también purga registros con referencias rotas ajenos a la operación; reparar las referencias alteraría los datos históricos.
- Consecuencias y limitaciones: Se conserva la compatibilidad con los recursos existentes y no se añaden dependencias. La protección se aplica a los dos endpoints de borrado al arrancar con `npm run api`; no convierte la restauración en una transacción.
- Ayuda de la IA: Reproducción del borrado colateral en datos ficticios y verificación del guardado y la restauración con el middleware.

## 2026-12-12 · #3 · Borrado exacto al limpiar un alta fallida

- Elección: Extender el middleware a `DELETE /entradasDiarias/:id`. La limpieza mantiene el orden: primero las apariciones de síntomas y las tomas del intento, después su entrada.
- Motivo expresado por la estudiante: La limpieza debe eliminar exclusivamente los registros creados durante el intento y conservar la información histórica ajena.
- Alternativa considerada: Mantener el borrado nativo para la entrada. La comprobación integral mostró que ese último paso podía purgar una toma histórica con una referencia rota.
- Consecuencias y limitaciones: Los tres endpoints usados por la compensación borran solo el identificador solicitado. El middleware no borra dependencias automáticamente; el orden de limpieza sigue siendo responsabilidad de `almacen.js`.
- Ayuda de la IA: Localización del borrado colateral y comprobación con un alta fallida y su reintento en datos ficticios aislados.

## 2026-12-13 · #22 · Desarrollo de Evolución antes de conectar la API

- Elección: Adelantar la navegación, los indicadores, la gráfica y el panel de Evolución. La conexión con la API se hará cuando #23 y #24 estén integradas.
- Motivo expresado por la estudiante: Poder avanzar con la interfaz y la gráfica sin esperar a la resolución de #24, y reutilizar las fechas del calendario para las consultas, los cálculos y la gráfica.
- Alternativa considerada: Conectar las lecturas después de la navegación y antes de desarrollar los indicadores y la interfaz.
- Consecuencias y limitaciones: Los datos ficticios respetarán el contrato previsto para las entradas y apariciones. La conexión posterior sustituirá el origen de prueba sin rehacer los cálculos ni los componentes. Los datos ficticios no se guardarán en `db.json` ni ocultarán fallos de la API.
- Ayuda de la IA: Revisión de las dependencias, actualización de la planificación y propuesta de comprobaciones para la navegación semanal.

## 2026-12-13 · #22 · Indicadores semanales y calidad de los datos

- Elección: Calcular la intensidad media diaria solo con intensidades válidas, conservar el recuento total de síntomas registrados e indicar cuántas intensidades se usaron. Una entrada sin síntomas aporta una intensidad de 0; si hay síntomas pero todas las intensidades son inválidas, la media es `null`. Distinguir ambos casos de una media válida igual a 0.
- Motivo expresado por la estudiante: Aprovechar los valores válidos y comunicar sus limitaciones sin descartar todo un día por un único valor incorrecto. Distinguir la frecuencia de registro de la calidad de los datos.
- Alternativas consideradas: Invalidar toda la media diaria si falla una intensidad y excluir las fechas duplicadas también del recuento de días registrados.
- Consecuencias y limitaciones: Una fecha duplicada cuenta una sola vez como día registrado, se marca como inconsistente y deja en `null` sus indicadores y su recuento de síntomas. Se excluye de las medias y no impide mostrar el resto de la semana. El modelo compartido separa el estado del día, la validez de cada indicador y su valor. Cada media semanal conserva cuántos días contribuyeron a calcularla. El redondeo se aplica solo al presentar.
- Ayuda de la IA: Comparación de alternativas, propuesta del modelo compartido y preparación de los casos de verificación.

## 2026-12-13 · #22 · Escalas y visibilidad de la gráfica semanal

- Elección: Mostrar una única gráfica de líneas con dos ejes fijos: 0–10 para la intensidad media de síntomas, el estrés y la energía; 0–24 h para el sueño. Identificar ambos ejes, representar el sueño con un trazo discontinuo y mostrar las unidades al consultar los puntos. Usar los controles accesibles como leyenda interactiva.
- Motivo expresado por la estudiante: Conservar las unidades originales y ver juntas las cuatro tendencias. Mantener la selección entre semanas permite examinar un indicador sin volver a configurar la gráfica; no es necesario guardar esa preferencia entre visitas.
- Alternativas consideradas: Separar las magnitudes en dos gráficas, normalizar el sueño a 0–10, restablecer las series en cada cambio de semana o guardar la selección entre visitas.
- Consecuencias y limitaciones: Las cuatro series se muestran al entrar. La selección se mantiene al cambiar de semana y se restablece al volver a Evolución, sin persistencia. Los dos ejes requieren títulos y trazos claros porque dos puntos a la misma altura pueden representar valores distintos. La gráfica consume el modelo compartido: dibuja los ceros, deja huecos en los valores `null` y conserva la tabla como alternativa accesible.
- Ayuda de la IA: Comparación de alternativas, propuesta de la leyenda interactiva y preparación de las comprobaciones de accesibilidad y ciclo de vida.

## 2026-12-13 · #22 · Resumen semanal y composición del panel de Evolución

- Elección: Situar el recuento de días registrados y las cuatro tarjetas entre el selector semanal y la gráfica, con la tabla al final. Mostrar cuatro tarjetas en una fila en escritorio y dos por fila en tablet y a 375 px. Pasar a una columna cuando el ancho disponible o la ampliación del texto impidan leer bien el contenido.
- Motivo expresado por la estudiante: Poder consultar las cuatro medias y llegar a la gráfica sin desplazamiento innecesario, dando prioridad a la legibilidad. Explicar las fechas duplicadas antes de que el usuario interprete las medias, sin obligarle a buscar esa explicación en la tabla.
- Alternativas consideradas: Usar una sola columna en todos los móviles y mostrar el aviso de duplicados únicamente en la tabla.
- Consecuencias y limitaciones: Las tarjetas destacan el valor y comparten los colores identificativos de la gráfica, sin asociarlos a valoraciones de salud. El aviso aparece bajo el recuento solo si hay fechas duplicadas, adapta el singular y el plural y no bloquea la consulta. Cada fecha duplicada cuenta una vez como día registrado y queda excluida de las medias. La tabla identifica las fechas concretas. Las tarjetas leen el resumen ya calculado y son independientes de las series visibles.
- Ayuda de la IA: Comparación de alternativas, propuesta de composición y preparación de las comprobaciones visuales, funcionales y de accesibilidad.

## 2026-12-13 · #23 · Propiedad de las entradas diarias

- Elección: Las entradas nuevas guardan el `usuarioId` activo y la comprobación de duplicados usa el par `usuarioId`–`fecha`. Las apariciones y tomas conservan su vínculo por `entradaId`.
- Motivo expresado por la estudiante: Conservar intactas las entradas históricas y excluirlas de las vistas personales porque no hay evidencia para atribuirlas.
- Alternativas consideradas: Asignación mediante correspondencias verificadas y retirada del conjunto histórico del fichero activo.
- Consecuencias y limitaciones: Las comprobaciones usan datos ficticios con propietarios explícitos. La separación se aplica en la aplicación; no equivale a autorización en la API.
- Ayuda de la IA: Revisión del modelo y del recorrido de alta, consulta y edición.

## 2026-12-13 · #24 · Recuperación segura de la eliminación de cuentas

- Elección: Reconstruir el trabajo pendiente en cada reintento consultando de nuevo la API. Antes de cada borrado se comprobarán la sesión activa, la existencia de la cuenta y la propiedad de los registros. Los identificadores del intento anterior solo podrán usarse como referencia temporal, nunca como autorización suficiente. La eliminación se completará progresivamente sin restaurar datos ya borrados.
- Motivo expresado por la estudiante: Evitar depender de identificadores obsoletos, comprobar nuevamente la propiedad, facilitar reintentos idempotentes y reducir el riesgo de eliminar datos ajenos. La integridad tiene prioridad sobre el rendimiento en una operación destructiva y poco frecuente.
- Alternativas consideradas: Reutilizar la lista inicial de identificadores, reutilizarla con revalidaciones parciales y tratar cualquier ausencia de la cuenta como éxito de toda la operación.
- Consecuencias y limitaciones: Cada reintento realiza consultas adicionales. Si la cuenta desaparece antes de finalizar las fases anteriores, la operación se detendrá y comunicará una inconsistencia; si desaparece tras enviarse el borrado final y ya no quedan entradas propias, podrá confirmarse el éxito. Si la sesión sigue correspondiendo a la cuenta inexistente, se cerrará. Un cambio de sesión detiene nuevas peticiones y no podrá reanudarse automáticamente aunque vuelva la sesión original. No se garantiza atomicidad, aislamiento frente a clientes concurrentes ni autorización real en el servidor.
- Ayuda de la IA: Comparación de estrategias de recuperación y preparación de las comprobaciones de idempotencia, sesión y propiedad.

## 2026-12-13 · #29 · SPA: documento único y rutas hash

- Elección: Convertir `index.html` en el único documento de la aplicación, reutilizando la estructura de `seccion.html` como layout privado y manteniendo las vistas públicas existentes. Las rutas se expresarán con hash (`#/historial`, `#/evolucion`, etc.), sin framework ni store global.
- Motivo expresado por la estudiante: Syntia se despliega en GitHub Pages sin servidor de rewrites; las rutas hash permiten enlace directo, recarga y Atrás/Adelante sin configuración adicional, y expresan mejor los destinos que el parámetro `seccion` actual.
- Alternativas consideradas: Mantener `seccion.html` como shell con parámetros de consulta y utilizar History API con rutas limpias.
- Consecuencias y limitaciones: La URL conserva el `#` y el router debe gestionar título, foco y scroll. Los enlaces antiguos a documentos separados dejarán de funcionar cuando se retiren al final de la migración. La API seguirá sin estar disponible en GitHub Pages.
- Ayuda de la IA: Diagnóstico de la arquitectura actual y comparación de alternativas de shell, URL y guardas.

## 2026-12-13 · #29 · SPA: guardas de sesión en el router

- Elección: Centralizar el control de acceso en el router. Cada ruta declarará si es pública, privada o solo para invitados; sin sesión se redirigirá al login, con sesión se saldrá del login/registro hacia Inicio y las rutas inexistentes se resolverán de forma centralizada.
- Motivo expresado por la estudiante: Evitar duplicar comprobaciones en cada módulo y conseguir un comportamiento coherente en toda la aplicación.
- Alternativas consideradas: Mantener las guardas dentro de cada vista y aplicar un modelo híbrido en el que el router redirija y las vistas vuelvan a comprobar el acceso.
- Consecuencias y limitaciones: El router deberá reaccionar al cierre de sesión desmontando la vista privada activa. Las guardas de navegación no sustituyen las comprobaciones internas de propiedad y validez de las operaciones asíncronas, ni constituyen autorización real en el servidor.
- Ayuda de la IA: Comparación de estrategias de guardas y preparación del contrato de ciclo de vida de las vistas.

## 2026-12-14 · Documentación del Hito 4: cierre de issues y trabajo con el agente

- Elección: Pedir al agente que cerrara los issues completados (aprobando su plan con la evidencia de PR/commits, incluidos #1, #2 y #4 vía #29) y, después, que añadiera el apartado de Hito 4 al README con el mapa de rutas de la SPA. Actualizar yo misma la rama local `hito4` antes de documentar.
- Motivo expresado por la estudiante: Dejar el backlog limpio y documentar el Hito 4 sobre la rama ya actualizada.
- Alternativas consideradas: Cerrar los issues sin contrastar la evidencia de cada PR/commit, y documentar sobre la rama local desactualizada con `db.json` modificado.
- Cambios realizados por la estudiante: Aprobé el plan de cierre tras revisar la evidencia, expliqué por qué #1, #2 y #4 se cerraban vía #29, y actualicé la rama local (54 commits) resolviendo el estado de `db.json`.
- Consecuencias y limitaciones: El backlog queda a cero; el cierre se apoyó en las PR fusionadas y los commits, sin reverificar la app en `origin/hito4`. La documentación se escribe sobre `origin/hito4` sincronizado.
- Ayuda de la IA: Inspeccionó issues, PR, commits y el router; propuso el plan de cierre y el mapa de rutas real desde `assets/js/router.js`; ejecutó los cierres tras mi aprobación.

## 2026-12-15 · #31 · Consultas de entradas con propietario

- Elección: Aplicar `usuarioId_ne=` junto a `usuarioId` en `almacen.js` para todas las lecturas filtradas de entradas, manteniendo la validación local.
- Motivo expresado por la estudiante: Conservar el filtro y la comprobación de propiedad y revisar consultas equivalentes.
- Alternativas consideradas: Limitar el filtro a Historial o descartar filas después de paginar, lo que no corrige el total.
- Consecuencias y limitaciones: JSON Server 0.17 excluye entradas sin propietario antes de contar. No proporciona autorización real.
- Ayuda de la IA: Trasladó el cambio local al acceso común y probó datos históricos y dos propietarios ficticios.

## 2026-12-15 · #35 · Ciclo de vida y aislamiento en la SPA

- Elección: Montar Inicio con su propia señal, limpiar al salir y validar la sesión antes de pintar. Aplicar las guardas también a Inicio y consultar la salida antes del cierre manual de sesión.
- Motivo expresado por la estudiante: Verificar actualización, aislamiento y respuestas obsoletas conservando recuperación y cambios pendientes.
- Alternativas consideradas: Mantener el panel estático o recargar el documento, perdiendo estado temporal.
- Consecuencias y limitaciones: Las lecturas tardías no actualizan una vista desmontada. Las escrituras no se cancelan a mitad de una compensación. La recuperación sigue en memoria.
- Ayuda de la IA: Reprodujo los fallos, implementó el montaje y ensayó errores de red y cancelación en Chrome.

## 2026-12-15 · #35 · Propiedad de los mensajes y recuentos

- Elección: Añadir `usuarioId` a los nuevos mensajes con sesión y limitar la consulta y el borrado en la interfaz a mensajes propios. Separar las cookies de contacto y calcular las apariciones del catálogo con entradas propias.
- Motivo expresado por la estudiante: Comprobar el aislamiento de usuarios y mantener intactos los datos históricos.
- Alternativas consideradas: Mostrar la colección completa expone consultas ajenas. Deducir la propiedad por email no acredita la sesión del envío.
- Consecuencias y limitaciones: Sin migración. Los mensajes anónimos o sin propietario no se muestran en listas privadas. La sesión simulada no protege la API.
- Ayuda de la IA: Identificó las lecturas globales, aplicó el filtro y comprobó el cambio entre cuentas ficticias.

## 2026-12-28 · #40 · Contraste del enlace Contacto y su indicador de foco

- Elección: Usar `--text-on-navigation-muted` para el texto de Contacto y `currentColor` para el color de su anillo de foco, conservando el grosor y la separación existentes.
- Motivo expresado por la estudiante: El token representa navegación secundaria, conserva la jerarquía visual y supera 7:1 en ambos temas sin añadir colores ni duplicar tokens. El indicador de foco forma parte del mismo incremento.
- Alternativas consideradas: `--text-on-navigation` da un énfasis innecesario al enlace; `--icon-navigation` está destinado a iconos y queda cerca del mínimo AA en claro. Para el anillo también se compararon el color de texto principal y `--border-navigation-accent`.
- Consecuencias y limitaciones: La regla afecta solo al enlace Contacto de la barra lateral y a su foco. El anillo sigue el color del enlace en cada tema, sin cambiar el indicador global de la aplicación.
- Ayuda de la IA: Inspeccionó los estilos computados en Chromium, calculó el contraste sobre los fondos compuestos y preparó las comprobaciones de teclado.

## 2026-12-28 · #44 · Clasificación central de errores de petición

- Elección: Centralizar `fetch`, la clasificación HTTP/de red y la validación JSON/forma en `peticiones.js`; `almacen.js` conserva las URL, las operaciones de dominio y los diarios de recuperación.
- Motivo expresado por la estudiante: Disponer de mensajes coherentes y seguros en español, distinguir fallos reales de cancelaciones y evitar escrituras duplicadas tras una respuesta perdida, sin adelantar H5-04 a H5-07.
- Alternativas consideradas: Mantener el mensaje técnico en cada consumidor o crear un componente global de errores. Se prefirió una clasificación común y mensajes contextuales en cada vista; el componente visual queda para H5-05.
- Consecuencias y limitaciones: Un `POST` con fallo de red, 5xx o respuesta inválida se marca como resultado incierto y no reintentable a ciegas. Los POST simples conservan un ID estable por intento y, tras un resultado incierto, comprueban ese ID antes de volver a crear. La cancelación activa y los timeouts no se implementan en H5-03.
- Ayuda de la IA: Auditó `solicitar` y sus consumidores, comprobó el contrato real de `json-server` y reprodujo cada defecto con Playwright antes de corregirlo.

### Comunicación asíncrona con la API del Hito 3

Las lecturas y escrituras dependen de la red. Mientras espera, la vista puede seguir mostrando el formulario y avisar de que está cargando o guardando. `fetch` es nativo y devuelve una promesa de `Response`. `await` pausa la función asíncrona, de modo que se pueden leer en orden la petición, la lectura del cuerpo y su validación, sin bloquear la interfaz. Encadenar las mismas promesas con `.then()` también funcionaría, pero `async/await` permite seguir ese orden y tratar los fallos con `try/catch`.

- `almacen.js` construye la dirección con `URL` y los filtros con `URLSearchParams`. Pasa a `fetch` un objeto de opciones con `method` y, para `POST`, `PATCH` o `PUT`, añade `headers` con `Content-Type: application/json` y un `body` que obtiene con `JSON.stringify`.
- `peticiones.js` espera el `Response` y comprueba `ok` y `status`: un `404` o un `500` no rechazan por sí solos la promesa de `fetch`. Las cabeceras se consultan con `headers.get`, por ejemplo `X-Total-Count` para paginar o `Content-Type` para confirmar un borrado con cuerpo. La lectura del cuerpo con `text()` devuelve otra promesa. Para la API se usa después `JSON.parse` y se comprueba la forma del dato: un array de registros o un objeto con el ID esperado, según la operación. Separar la lectura y el análisis permite distinguir un corte durante la lectura de un texto que llegó completo pero no era JSON válido. La ayuda de Contacto es texto plano y se muestra con `textContent`.
- La clasificación común evita repetir comprobaciones en cada vista y permite dar avisos coherentes en español. `ErrorPeticion` conserva información como código, estado, método y colección. El mensaje de diagnóstico omite la URL, los parámetros y el cuerpo.
- La espera asíncrona obliga a manejar estados de carga y error y a descartar respuestas de vistas que ya no están activas. La API puede aplicar una escritura cuya respuesta se pierde: no basta con repetirla ni con darla por hecha. El diario de recuperación y la comprobación por ID permiten decidir qué hacer. Abortar `fetch` puede interrumpir la espera o la lectura del cliente, pero no garantiza que el servidor cancele o deshaga la escritura.

## 2026-12-28 · #42 · Pruebas de accesibilidad con datos aislados

- Elección: Ejecutar Playwright, Chromium y axe-core con escenarios ficticios por prueba y publicar los resultados de la CI de las PR a `hito5`.
- Motivo expresado por la estudiante: Verificación reproducible desde un clon limpio, en ambos temas y con datos ficticios aislados, sin alterar el despliegue existente.
- Alternativas consideradas: Usar el `db.json` de trabajo o limitar la auditoría a la inspección manual. Se prefirió interceptar la API para probar estados de error de forma determinista y conservar las comprobaciones manuales como complemento.
- Consecuencias y limitaciones: Las pruebas cubren la interfaz y el contrato HTTP reproducido por los casos; una prueba con API interceptada no sustituye una integración completa con `json-server` ni una revisión con lector de pantalla.
- Ayuda de la IA: Preparó la batería, las mediciones independientes de contraste y la matriz de evidencias.

## 2026-12-28 · #42 · Confirmaciones y foco tras fallos parciales

- Elección: Conservar los datos introducidos ante un fallo, permitir el reintento desde la misma vista y devolver el foco al botón de borrado o al aviso de estado cuando la acción en curso se deshabilita.
- Motivo expresado por la estudiante: Comprobar edición y borrado completos —confirmación, cancelación, recuperación tras fallo y reutilización de datos— dentro de H5-02.
- Alternativas consideradas: Cerrar o reiniciar el formulario tras un error, y dejar el foco en el documento cuando el control activo se deshabilita. Se prefirió conservar el trabajo y mantener una posición de teclado predecible.
- Consecuencias y limitaciones: Un borrado de cuenta puede quedar parcialmente aplicado si falla a mitad; el aviso lo indica y el reintento reconstruye el trabajo pendiente. La evidencia cubre los fallos simulados descritos en el informe.
- Ayuda de la IA: Añadió recorridos con API interceptada, reprodujo dos pérdidas de foco y las corrigió.

## 2026-12-28 · #42 · Semántica nativa y recuperación del foco

- Elección: Mantener `<dialog>` y los controles nativos, usar encabezados y nombres visibles coherentes con cada ruta y mover el foco antes de retirar una acción activa de reintento.
- Motivo expresado por la estudiante: Mantener la SPA y su diseño, priorizando HTML nativo y una navegación predecible mediante teclado y tecnologías de asistencia.
- Alternativas consideradas: Añadir roles a controles personalizados o confiar solo en axe-core para detectar pérdidas de foco. Se eligió verificar las transiciones con eventos de teclado y comprobar el destino del foco.
- Consecuencias y limitaciones: Se conserva Escape nativo y la restauración al botón de origen. El contenedor desplazable de la tabla tiene un nombre separado del título de la región y solo entra en la secuencia de Tab cuando se necesita.
- Ayuda de la IA: Revisó el recorrido por teclado, reprodujo los fallos de lectura y añadió casos de regresión.

## 2026-12-28 · #42 · Lectura de puntos, foco con zoom y avisos en Orca

- Elección: Mostrar la lectura por puntero de Evolución debajo del lienzo, conservar el contorno de los campos temporales al enfocar sus segmentos y usar regiones vivas explícitas para los avisos no urgentes.
- Motivo del incremento: Completar la revisión de contenido emergente, foco al 200 % y 400 % y avisos dinámicos pedida en H5-02.
- Alternativas consideradas: Mantener el dato dibujado sobre el lienzo o presentar una lectura de texto que no tape la gráfica. Mantener el rol implícito de barra de estado o usar los atributos de región viva equivalentes; Orca con Firefox distinguió estas dos representaciones.
- Consecuencias y limitaciones: La lectura mantiene los valores y los deja apuntar con el puntero; se puede cerrar con Escape y la tabla sigue siendo la vía por teclado. Se verifican el contorno y la visibilidad del objetivo en las rutas recorridas con zoom nativo.
- Ayuda de la IA: Reprodujo la ausencia de contorno en segmentos nativos, comprobó la traza de Orca y añadió pruebas de zoom, contraste y lectura emergente.

## 2026-12-29 · #46 · Cancelación de lecturas y timeout de peticiones

- Elección: `peticiones.js` combina la señal externa con un plazo total de 8 segundos configurable por petición; el temporizador cubre las cabeceras y la lectura del cuerpo, y se libera al terminar o fallar. Las vistas pasan su señal a las lecturas y a las consultas que sustituyen a otra abren un controlador local. Las escrituras de dominio no reciben la señal de navegación.
- Motivo expresado por la estudiante: Evitar que una respuesta obsoleta o tardía sobrescriba la vista, distinguir cancelación, timeout y error de red, y conservar los diarios y borradores de H5-03 sin cancelar indiscriminadamente escrituras.
- Alternativas consideradas: Reiniciar el plazo al leer el cuerpo, usar un timeout solo para las cabeceras o cancelar todas las operaciones al cambiar de vista. Se eligió un plazo total porque una lectura puede quedarse esperando entre cabeceras y cuerpo, y no cancelar escrituras porque el cliente no puede asegurar que el servidor detenga ni deshaga la operación.
- Consecuencias y limitaciones: Una cancelación o timeout de un POST se trata como resultado incierto; en PATCH, PUT y DELETE, el diario de edición conserva la incertidumbre. Abortar `fetch` interrumpe la espera del cliente, pero el servidor puede aplicar la escritura después. El aviso no persiste al salir de la vista.
- Ayuda de la IA: Auditó las peticiones, señales y temporizadores existentes; reprodujo la falta de timeout, cancelación y ordenación con Playwright y `json-server` real, y añadió las regresiones antes de implementar.

## 2026-12-29 · #48 · Recuperación del arranque y avisos del router

- Elección: Capturar en `index.html` el rechazo al importar el módulo de entrada. Una vez iniciado el router, reutilizar un aviso con título, descripción y acciones explícitas para la 404 y los fallos de montaje.
- Motivo del incremento: Una dependencia bloqueada puede impedir que se ejecute el propio router. El aviso de arranque debe seguir disponible y permitir recuperar la ruta original con el teclado.
- Alternativas consideradas: Mantener el aviso dentro del router dejaría sin respuesta los fallos previos a su ejecución. Convertir todas las vistas en importaciones diferidas cambiaría el momento de carga de cada módulo y no cubriría por sí solo un fallo del módulo de entrada.
- Consecuencias y limitaciones: El documento incorpora el marcado mínimo de emergencia. La acción recarga la URL actual; el aviso del router solo ofrece reintento para lecturas clasificadas como reintentables. Los formularios y los diarios conservan sus mecanismos locales.
- Ayuda de la IA: Reprodujo el fallo bloqueando el módulo inicial y una dependencia, añadió pruebas de recuperación y aplicó los hallazgos de la revisión independiente al foco y a la navegación.

## 2026-12-29 · #50 · Estados de carga ligados a cada operación

- Elección: Reutilizar los avisos de las vistas para el spinner textual y visual; aplicar `aria-busy` solo al contenido que cambia. El finalizador corresponde a la operación que lo inició, y el desmontaje retira su estado.
- Motivo del incremento: Hacer visible la espera y conservar el foco y el contexto sin duplicar anuncios ni perder borradores.
- Alternativas consideradas: Un contador global de peticiones mezclaría las lecturas parciales y el envío de formularios. Un indicador con retraso artificial añadiría temporizadores y casos de cancelación. Se usa el ciclo de vida real de cada operación.
- Consecuencias y limitaciones: El spinner es estático con movimiento reducido. No se altera el contrato de timeout ni la política de escrituras inciertas. El anuncio de una misma ráfaga de consultas puede mantenerse sin repetir idéntico texto.
- Ayuda de la IA: Inventarió operaciones, reprodujo fallos con Playwright, contrastó los hallazgos de la auditoría y añadió regresiones de concurrencia, sesión y foco.

## 2026-12-30 · #52 · Estados vacíos sin confundir presentación y datos

- Elección: Reutilizar un componente de texto y acción, manteniendo en cada vista la clasificación del resultado, los controles de sesión y el anuncio de la transición.
- Motivo del incremento: Distinguir resultados vacíos, datos insuficientes y errores, y orientar hacia una acción disponible en la pantalla.
- Alternativas consideradas: Mantener mensajes aislados repetiría marcado y estilos. Un gestor global de estados asumiría contratos y acciones distintos de cada vista.
- Consecuencias y limitaciones: El componente no valida respuestas ni controla peticiones. El catálogo inicial sigue siendo la fuente de categorías en Síntomas y la tabla sigue disponible aunque no haya gráfica.
- Ayuda de la IA: Inventarió las vistas, reprodujo defectos con Playwright, implementó el componente y contrastó los resultados con la auditoría independiente.

## 2026-12-30 · #54 · Marcas de navegación distinguibles en ambos temas

- Elección: Reutilizar el acento existente para la franja de navegación en claro y subrayar la página actual con colores forzados.
- Motivo del incremento: La franja distinguía el enlace activo con una forma, pero su contraste sobre el fondo activo quedaba por debajo de 3:1. En colores forzados el navegador elimina la sombra que dibuja la forma.
- Alternativas consideradas: Cambiar toda la superficie de navegación afectaría a otros pares ya medidos. Forzar la paleta propia en alto contraste anularía la elección del sistema.
- Consecuencias y limitaciones: Se conserva `aria-current`, el diseño en oscuro y la arquitectura de la SPA. La prueba mide el par realmente usado en la marca; no inspecciona todos los píxeles de la pantalla.
- Ayuda de la IA: Contrastó las pruebas existentes con los estados nuevos y reprodujo ambos fallos antes de corregirlos.

## 2026-12-30 · #55 · El resultado asíncrono respeta el foco que ya se movió

- Elección: Comprobar el foco al iniciar y al terminar la navegación o la comprobación de detalle. En paginación, mover el foco al indicador antes de deshabilitar el botón.
- Motivo del incremento: Una consulta tardía podía interrumpir la tabulación o dejar el foco en el documento durante la espera.
- Alternativas consideradas: Enfocar siempre al recibir la respuesta roba el foco después de una acción del usuario. Suprimir todo traslado dejaría sin destino a quien activó la navegación o abrió un detalle y siguió esperando.
- Consecuencias y limitaciones: El error de navegación usa el aviso de estado ya montado cuando no recibe foco. Las guardas de vista, sesión y escritura continúan independientes de la decisión de foco.
- Ayuda de la IA: Reprodujo las pérdidas con peticiones retenidas y comprobó los destinos junto a los recorridos de teclado previos.

## 2026-12-30 · #56 · Sin desplazamiento al hover con movimiento reducido

- Elección: Anular el `transform` de hover y activo en una única regla de la capa de componentes cuando se solicita movimiento reducido.
- Motivo del incremento: Las duraciones ya eran cero mediante tokens, pero el desplazamiento instantáneo seguía aplicándose al pasar el puntero.
- Alternativas consideradas: Reescribir cada bloque de hover duplicaría condiciones; situar la regla en la capa genérica perdía frente a las reglas de componentes, como demostró la regresión.
- Consecuencias y limitaciones: Se conservan cambios de color, borde y sombra al hover. La regla no altera animaciones, ya limitadas a `no-preference`, ni la identidad visual.
- Ayuda de la IA: Exploró orientación y anchos, midió duraciones y transformaciones computadas y reprodujo el desplazamiento antes de corregirlo.

## 2026-12-30 · #56 · El modal desplaza solo su contenido

- Elección: Convertir el diálogo abierto en columna flex, fijar su cabecera fuera del área desplazable y reservar margen de scroll en los campos de formulario.
- Motivo del incremento: Al desplazar todo el diálogo desaparecía el botón de cerrar y el contorno de la región enfocada quedaba recortado. Al tabular hasta el borde inferior se perdía el contorno del campo.
- Alternativas consideradas: Cabecera `position: sticky` seguiría dependiendo del scroll del diálogo. Reservar margen en todos los controles interfería con la barra lateral durante el recorrido de zoom.
- Consecuencias y limitaciones: La región de contenido conserva su nombre, tabulador y desplazamiento interno. El margen no garantiza el perímetro completo si otro elemento superior lo tapa; las pruebas de zoom siguen cubriendo foco no oculto.
- Ayuda de la IA: Reprodujo el recorte y la desaparición del cierre con Chromium y contrastó la corrección con los recorridos previos de teclado.

## 2026-12-30 · #60 · Demostración local en memoria y del mismo origen

- Elección: Crear una API de demostración en memoria, servir la página y `/api` en el mismo origen de loopback y restablecer las cuentas ficticias con un reinicio.
- Motivo del incremento: Reproducir el recorrido completo sin leer, reemplazar ni mezclar el `db.json` de trabajo.
- Alternativas consideradas: Copiar y restaurar el archivo habitual puede perder datos si se interrumpe el proceso; usar otro archivo de disco exige una limpieza posterior. Un objeto en memoria descarta los cambios al terminar.
- Consecuencias y limitaciones: Las escrituras de demostración persisten solo durante el proceso. Se conservan el middleware de integridad y los filtros de la interfaz; la sesión sigue siendo simulada.
- Ayuda de la IA: Revisó el contrato, implementó la semilla y el arranque, y verificó los escenarios de error y aislamiento con Playwright y `json-server`.

## 2026-12-30 · #61 · Persistencia real y matriz de acceso como regresiones

- Elección: Añadir pruebas de acceso directo, sesión corrupta, recarga, filtros de fecha/orden, paginación completa, consola limpia y escritura por UI contra `json-server` real con reinicio.
- Motivo del incremento: La batería interceptaba casi toda la API; el doble ya había ocultado comportamientos reales de `json-server` en H5-02.
- Alternativas consideradas: Reintentar ante `ERR_NETWORK_CHANGED` ocultaría su causa sin confirmarla. Extender la aserción de consola a toda la suite mezclaría errores intencionales ya clasificados.
- Consecuencias y limitaciones: La prueba real usa una copia temporal desechable y no toca el `db.json` de trabajo. El error de red del servidor estático local queda documentado sin cambios de recuperación.
- Ayuda de la IA: Contrastó requisitos y cobertura, ejecutó sondas de auditoría y añadió las regresiones de los huecos confirmados.

## 2026-12-30 · #62 · Evidencias de DevTools generadas por CDP

- Elección: Registrar consola, red, pila y almacenamiento mediante el protocolo de DevTools durante un recorrido real sobre la demo.
- Motivo del incremento: Sustituir transcripciones manuales por eventos comprobables de Chromium: pausa en breakpoint, POST 201 y un 503 recuperado.
- Alternativas consideradas: Capturar los paneles manualmente permite ver su interfaz, pero no ofrece la misma trazabilidad ni una repetición automática en CI.
- Consecuencias y limitaciones: Las capturas versionadas son de la página. El procedimiento manual permite reproducir los paneles. El 503 se induce de forma controlada y las ejecuciones normales adjuntan sus propias evidencias sin modificar las versionadas.
- Ayuda de la IA: Sondó el breakpoint, la pila, la variable `url` y los eventos de red antes de fijar las regresiones y los archivos de evidencia.

## 2026-12-30 · #63 · Una guía de ejecución y trazabilidad para Hito 5

- Elección: Mantener en `README.md` la puesta en marcha y el contrato vigente; enlazar desde allí el informe que contrasta el backlog con la demo, las pruebas y las PR. Conservar en este fichero los motivos y límites.
- Motivo expresado por la estudiante: No consta un motivo separado del encargo de contrastar la documentación con el código, el backlog y las evidencias.
- Alternativas consideradas: Un solo README con todos los resultados reduciría saltos pero mezclaría instrucciones duraderas con hashes y verificaciones de cada PR. Interpretar las referencias a la Parte 3 como si fueran el enunciado impediría comprobar requisitos que no están disponibles.
- Consecuencias y limitaciones: Las cuestiones de Langfuse y de la Parte 3 quedan explícitamente abiertas. El SHA verificado de H5-14 y el resultado de su CI se registran en su PR para que el informe versionado no tenga que referenciar su propio commit.
- Ayuda de la IA: Contrastó las instrucciones con scripts y código, corrigió el alcance atribuido a la regresión de consola y reunió las evidencias del hito.

## 2026-12-31 · #68 · Clasificación de los avisos según el resultado

- Elección: La vista pasa el tipo y el texto a `mostrarAviso`. El CSS usa `data-aviso` y los tokens de estado. La carga conserva su finalizador y el spinner. La presentación de una escritura pendiente comparte el criterio de llegada tardía de las compensaciones.
- Motivo expresado por la estudiante: Distinguir errores, información, incertidumbre y confirmaciones sin depender solo del color ni mostrar éxito prematuramente.
- Alternativas consideradas: Clasificar por palabras depende de la redacción; asignar colores dentro de cada vista duplica las reglas para cada tema.
- Consecuencias y limitaciones: La vista debe elegir explícitamente la categoría. El navegador controla el aspecto de las confirmaciones nativas. La incertidumbre de una escritura no se resuelve por cambiar el aviso ni se reenvía automáticamente.
- Ayuda de la IA: Reprodujo los fallos, adaptó componentes, contrastó la demo y añadió pruebas, capturas e informe.

## 2026-12-31 · #70 · Límites de la demo local y validación de la API

- Elección: Validar las referencias y los tipos antes de renderizar y de escribir. Limitar a 96 los controles horarios por pauta. Servir la demo en el mismo origen con CSP y permitir en desarrollo el frontal local del puerto 5500. Conservar los formatos mínimos históricos y la sesión simulada.
- Motivo expresado por la estudiante: Conservar la arquitectura, los datos personales fuera del entorno de prueba, las 244 pruebas y los caracteres legítimos, distinguiendo el filtrado de la autorización real.
- Alternativas consideradas: Filtrar solo en la interfaz deja escrituras sin validar. Cambiar a autenticación y almacenamiento transaccional exige otra decisión y autorización.
- Consecuencias y limitaciones: El límite de controles es técnico. Las cookies antiguas de cuenta no se importan. El servicio local y sus catálogos siguen siendo compartidos; solo se admiten datos ficticios.
- Ayuda de la IA: Eligió los límites técnicos en el alcance del objetivo, revisó el código, reprodujo fallos, implementó los controles y preparó las pruebas y el informe.
