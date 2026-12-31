# Syntia

## 1. Descripción del proyecto

**Syntia** es una aplicación web diseñada para ayudar a personas con enfermedades crónicas a registrar y consultar su evolución diaria. Su objetivo es facilitar el seguimiento personal de síntomas, niveles de energía, descanso, estrés y medicación, permitiendo que el usuario observe cómo evoluciona su estado a lo largo del tiempo.

La aplicación pretende ofrecer un espacio sencillo y organizado en el que centralizar la información diaria, identificar posibles patrones y facilitar la consulta del historial personal.

Cabe destacar que la información registrada tendrá carácter de seguimiento personal y no sustituirá el diagnóstico ni las recomendaciones de los profesionales sanitarios.

### Demostración rápida

Con Node.js 24 y npm, desde la raíz:

```bash
npm ci
npm run demo
```

Abre **`http://127.0.0.1:3300/`** y entra con `Demo Alba` / `alba@example.test`. La [guía de demostración](docs/demostracion-h5-11.md) incluye otras cuentas, el alta de una entrada en una fecha libre y los estados vacíos. Detener la demo con `Ctrl+C` y volver a arrancarla restablece los datos ficticios en memoria sin abrir ni sobrescribir `db.json`. El reinicio no borra el almacenamiento del navegador: usa una ventana privada nueva para empezar sin sesión.

## 2. Backlog de funcionalidades

Las tablas de prioridad recogen el alcance histórico. Los hitos indican lo que se entregó en su momento; [el contraste de Hito 5](docs/informe-consolidado-h5-11-h5-14.md#contraste-del-backlog) distingue lo que funciona hoy de las previsiones que no llegaron a la interfaz.

### Prioridad alta - Funcionalidades esenciales

| Funcionalidad                         | Descripción                                                                       | Criterio de comprobación                                                           |
| ------------------------------------- | --------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------- |
| Datos de ejemplo                      | Definir y exportar registros de entradas diarias y síntomas.                      | Existen al menos 10 registros por entidad y sus relaciones son correctas.          |
| Menú de navegación                    | Crear un menú con enlaces a todas las secciones principales.                      | Todos los enlaces permiten acceder a las páginas correspondientes.                 |
| Listado de registros diarios          | Generar dinámicamente un listado de entradas a partir de los datos de ejemplo.    | Las tarjetas se muestran desde JavaScript y no están escritas manualmente en HTML. |
| Información resumida de cada registro | Mostrar en cada tarjeta la fecha, el nivel de energía y los síntomas registrados. | Cada tarjeta presenta los datos correspondientes a su entrada.                     |
| Detalle de una entrada diaria         | Mostrar la información completa de un registro al seleccionarlo desde el listado. | Al pulsar una tarjeta se muestra su ficha y los síntomas asociados.                |
| Diseño responsive inicial             | Adaptar la estructura principal y la navegación a diferentes tamaños de pantalla. | La aplicación puede consultarse desde escritorio, tablet y móvil.                  |

### Prioridad media - Gestión de información personal

| Funcionalidad                   | Descripción                                                                                          | Criterio de comprobación                                                              |
| ------------------------------- | ---------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------- |
| Formulario de nueva entrada     | Crear un formulario para registrar una nueva entrada diaria.                                         | El formulario permite introducir los datos principales del día.                       |
| Validación de entradas          | Comprobar que los campos obligatorios y los valores numéricos sean válidos.                          | No se pueden guardar registros con datos incorrectos.                                 |
| Registro de síntomas            | Permitir añadir uno o varios síntomas a una entrada diaria, indicando su intensidad.                 | Los síntomas quedan asociados a la entrada correspondiente.                           |
| Edición de entradas             | Permitir modificar la información de una entrada ya registrada.                                      | Los cambios se reflejan al consultar nuevamente el registro.                          |
| Eliminación de entradas         | Incorporar una opción para eliminar una entrada diaria.                                              | La entrada desaparece del historial y sus datos asociados se gestionan correctamente. |
| Catálogo de síntomas            | Crear una sección para consultar y gestionar los síntomas disponibles.                               | Se pueden visualizar los síntomas registrados y sus categorías.                       |
| Catálogo de medicamentos        | Registrar medicamentos sin necesidad de crear un tratamiento.                                        | Se guardan nombre y dosis y aparecen inmediatamente en el selector de tratamientos.   |
| Registro de tomas de medicación | Permitir registrar las tomas realizadas u omitidas y la hora correspondiente.                        | Las tomas quedan relacionadas con su medicamento y entrada diaria.                    |
| Persistencia de datos (hecho)   | Guardar los datos en `db.json` a través de `json-server`.                                            | Los registros permanecen después de cerrar y volver a abrir la aplicación.            |
| Historial y filtros (parcial)   | Buscar por texto, filtrar por fechas y ordenar el historial. Queda el filtro específico por síntoma. | El listado muestra únicamente los registros que cumplen los criterios elegidos.       |

### Prioridad baja - Análisis y funcionalidades complementarias

| Funcionalidad                 | Descripción                                                                                | Criterio de comprobación                                                                                |
| ----------------------------- | ------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------- |
| Resumen de actividad          | Mostrar un resumen de los últimos registros, síntomas frecuentes y niveles de energía.     | Los indicadores se calculan a partir de los datos almacenados.                                          |
| Identificación de patrones    | Mostrar posibles relaciones temporales entre síntomas, descanso, estrés y energía.         | Se presentan tendencias descriptivas basadas en los registros disponibles, sin establecer diagnósticos. |
| Gráficas de evolución         | Representar visualmente la evolución de la intensidad de los síntomas y otros indicadores. | Las gráficas se actualizan según los registros disponibles.                                             |
| Generación de informes        | Permitir preparar un informe con el historial y los datos registrados durante un periodo.  | El informe recoge correctamente la información del intervalo seleccionado.                              |
| Impresión de informes         | Incorporar una vista preparada para imprimir los informes.                                 | El documento se presenta correctamente en la vista de impresión.                                        |
| Configuración de preferencias | Permitir modificar preferencias visuales, como el tema claro u oscuro, desde Mi perfil.    | La interfaz aplica y conserva la preferencia seleccionada.                                              |

### Hito 2 - Formularios, validación y persistencia

| Tarea                                                                                                   | Estado |
| ------------------------------------------------------------------------------------------------------- | ------ |
| Crear `almacen.js` y centralizar el acceso a `localStorage` mediante las operaciones CRUD.              | Hecho  |
| Crear `validacion.js` con las funciones de validación reutilizables.                                    | Hecho  |
| Implementar el registro de usuarios y guardar sus datos sin almacenar la contraseña.                    | Hecho  |
| Utilizar el mismo formulario para crear y editar el perfil, rellenándolo al entrar en modo edición.     | Hecho  |
| Permitir borrar el perfil con una confirmación previa.                                                  | Hecho  |
| Implementar las validaciones del formulario de registro.                                                | Hecho  |
| Implementar el formulario de contacto con sus motivos adaptados a Syntia.                               | Hecho  |
| Validar el teléfono cuando se introduce y hacerlo obligatorio si se marca "Prefiero que me llaméis".    | Hecho  |
| Añadir el contador de caracteres y validar la longitud del mensaje.                                     | Hecho  |
| Guardar los mensajes enviados y mostrarlos en la vista "Mensajes enviados".                             | Hecho  |
| Recordar el nombre y el correo del último envío mediante una cookie con caducidad.                      | Hecho  |
| Validar los campos al salir de ellos y volver a validarlos mientras se escribe cuando ya se han tocado. | Hecho  |
| Mostrar los errores junto a los campos y utilizar `aria-invalid` y `aria-describedby`.                  | Hecho  |
| Añadir el borrado individual de mensajes con confirmación y delegación de eventos.                      | Hecho  |

### Hito 3 - Asincronía, búsqueda e inicio de sesión

| Tarea                                                                                          | Estado |
| ---------------------------------------------------------------------------------------------- | ------ |
| Conectar las cinco operaciones CRUD a `json-server` con `fetch` y `async/await`.               | Hecho  |
| Mostrar estados de carga, lista vacía y error, y conservar el formulario si falla el guardado. | Hecho  |
| Cargar y mostrar un fichero de ayuda en texto plano desde Contacto.                            | Hecho  |
| Combinar búsqueda en directo, filtro por fechas y ordenación en el servidor.                   | Hecho  |
| Validar nombre y correo y comprobar el acceso simulado con una consulta a la API.              | Hecho  |
| Guardar la sesión en `sessionStorage` y actualizar la cabecera al entrar o salir sin recargar. | Hecho  |
| Mostrar las acciones de edición y borrado del perfil solo con una sesión activa.               | Hecho  |

### Hito 4 - SPA y cierre de funcionalidades

| Tarea                                                                                                                | Estado |
| -------------------------------------------------------------------------------------------------------------------- | ------ |
| Transformar la aplicación en una SPA con documento único y rutas hash (#29).                                         | Hecho  |
| Consultar el historial, la medicación y los síntomas sin recargar el documento (#1, #2, #4).                         | Hecho  |
| Guardar y editar entradas diarias con síntomas y medicación (#3).                                                    | Hecho  |
| Desactivar el envío de formularios con datos inválidos (#5).                                                         | Hecho  |
| Acceder a Nuevo Registro desde Inicio e Historial (#7).                                                              | Hecho  |
| Impedir que el historial se desplace con el detalle abierto (#9).                                                    | Hecho  |
| Consultar el historial en páginas de 10 entradas desde la API (#11).                                                 | Hecho  |
| Retirar Calendario y la sección independiente de Preferencias de la navegación (#13, #15).                           | Hecho  |
| Registrar el tratamiento actual desde Medicación (#17).                                                              | Hecho  |
| Registrar medicamentos independientes y configurar horarios de tratamientos (#19).                                   | Hecho  |
| Consultar síntomas por categorías y añadir nuevos al catálogo (#20).                                                 | Hecho  |
| Visualizar la evolución semanal, asociar las entradas a su usuario y eliminar cuentas con sus datos (#22, #23, #24). | Hecho  |

## 3. Mapa de pantallas

Syntia contará con diferentes vistas organizadas en torno a la consulta y gestión de la información diaria del usuario.

### 3.1. Inicio / Panel principal

**Objetivo:** ofrecer una visión general del estado y de la actividad reciente del usuario.

**Información mostrada:**

- Resumen del último registro diario.
- Nivel de energía y estrés más recientes.
- Síntomas registrados recientemente.
- Resumen de actividad de los últimos días.
- Accesos directos para crear una nueva entrada y consultar el historial.

### 3.2. Nueva entrada diaria

**Objetivo:** permitir registrar cómo se ha encontrado el usuario durante el día.

**Alta básica disponible:**

Desde «Nuevo registro» se puede crear una entrada con sesión simulada activa.
La fecha local de hoy aparece por defecto y se puede elegir un día anterior,
nunca futuro. Las horas de sueño son obligatorias, de 0 a 24 y con decimales;
energía y estrés son enteros obligatorios del 1 al 10. La nota personal es
opcional.

Cada entrada nueva guarda como `usuarioId` el identificador de la sesión activa.
Justo antes de guardar se vuelve a consultar el par `usuarioId`–`fecha`. Si
existe una entrada de esa cuenta, se informa sin crear otra ni sobrescribirla.
Dos cuentas pueden registrar el mismo día. El formulario conserva
los valores ante un fallo de consulta o guardado y bloquea envíos simultáneos.
Tras guardar, «Ver Historial» carga esa vista y actualiza la URL sin recargar
el documento. Historial filtra por cuenta antes de paginar y la entrada
permanece visible tras una recarga manual. Los registros históricos sin
propietario quedan intactos y no aparecen en las vistas personales.

La sesión solo controla la interfaz; no protege la API ni convierte los datos
del prototipo en privados por usuario. La comprobación del par no es una
restricción de unicidad real frente a escrituras simultáneas de varios clientes.

**Síntomas en la entrada:**

El selector permite añadir síntomas del catálogo a una previsualización, cada
uno con intensidad entera obligatoria de 0 a 10 y botón «Quitar». Las opciones
seleccionadas desaparecen y vuelven al quitarlas; no se borra el catálogo. Se
permite guardar sin síntomas.

La entrada y sus apariciones se guardan en colecciones separadas, con
identificadores propios anotados antes de cada envío. Si falla el guardado, se
intenta compensar borrando únicamente los registros del intento, primero las
apariciones y las tomas y después la entrada. El diario permite localizar
registros cuya respuesta de guardado se haya perdido.

Si cambia la sesión, se descarta el borrador y se detienen los envíos del
intento aunque vuelva a iniciar sesión la misma cuenta. Una petición ya
enviada puede aplicarse. La limpieza pendiente queda asociada a la cuenta
original, que puede reintentarla mientras mantenga abierta la vista y se
confirme la propiedad. El reintento reconoce los borrados que ya se aplicaron.
Si falla la limpieza con la misma sesión, se conserva el formulario y se
bloquea otro guardado hasta terminarla. El diario no sobrevive a una recarga.
La limpieza no es una transacción y no coordina accesos concurrentes.

Se ha retirado `nota` de las 18 apariciones de síntomas de los datos ficticios
y de los ejemplos, sin crear otra copia local por indicación de la estudiante.
Se mantienen las notas personales del día, las descripciones del catálogo y
las notas de las tomas de medicación.

**Tomas de tratamientos:**

Se muestran los tratamientos vigentes en la fecha de la entrada, incluyendo
los días de inicio y fin. Los horarios registrados se proponen como campos
editables, sin confirmar ninguna toma. Si no existen horarios, se ofrecen
campos vacíos según la frecuencia del tratamiento.

Solo se guardan las tomas marcadas como confirmadas, con hora válida y la dosis
del medicamento. Se permite guardar sin confirmar ninguna: esto significa
únicamente «sin tomas registradas», no ausencia de consumo ni incumplimiento.
Los tratamientos permanecen intactos.

«Añadir toma» incorpora otra fila dentro del tratamiento, con hora vacía y sin
confirmar. No modifica sus horarios habituales. Dos tomas confirmadas del mismo
medicamento (por identificador) a la misma hora bloquean el guardado y muestran
un error sin borrar datos. Cambiar la hora o desmarcar una toma resuelve el
duplicado; medicamentos distintos pueden compartir hora.

**Medicación puntual:**

El selector excluye los medicamentos con tratamiento vigente en la fecha de
la entrada. Al seleccionar otro, desaparece del selector y queda una tarjeta
con su dosis, botón «Quitar» y tomas con hora vacía y confirmación desmarcada.
Solo se guardan las tomas puntuales confirmadas. Añadir, modificar o quitar
una tarjeta puntual conserva todas las tomas de tratamientos. La validación
de duplicados, el cambio de fecha y la compensación abarcan ambos grupos.

Cambiar la fecha tras modificar cualquier medicación exige confirmar el
descarte de esa medicación pendiente. Aceptar carga los tratamientos de la
nueva fecha sin tomas confirmadas; cancelar restaura la fecha y conserva
todos los datos.
Los síntomas y demás campos se mantienen. Las tomas guardadas se consultan en
Historial. Ante un fallo, la compensación incluye las tomas del intento antes
de borrar la entrada, con los mismos límites de recuperación descritos arriba.

**Edición de datos generales y síntomas:**

Al abrir el formulario y al cambiar la fecha se comprueba si existe una
entrada de la cuenta activa para ese día. Con una sola, se muestra su resumen
y «Editar entrada» sin abrir automáticamente la edición. Antes de crear se
repite la comprobación. Si la búsqueda falla, el guardado queda bloqueado
hasta reintentarla; si hay varias entradas propias para la misma fecha, no se
crea ni edita ninguna desde ese formulario. El middleware comprueba la pareja
`usuarioId`–`fecha` al recibir un `POST` con ambos campos y devuelve `409` si
ya existe. No es una restricción general del almacenamiento.

Al editar, la fecha permanece visible pero bloqueada, se conserva el
`usuarioId` y el botón principal pasa a «Guardar cambios». Se actualizan solo
las diferencias: campos
generales modificados, intensidades, síntomas nuevos y eliminados. Los
registros que permanecen conservan su identificador, `creadoEn` y campos no
modificados. Sin cambios efectivos no se escribe en la API. Cancelar compara
una copia normalizada del estado original y solo pide confirmación si hay
cambios reales; cancelar no escribe en la API.

Ante un fallo se conservan en memoria la copia original y el diario de
operaciones para restaurar la entrada mediante operaciones inversas. Si la
restauración falla, se bloquean el guardado y la cancelación hasta
reintentarla; no debe abandonarse la vista mientras quede pendiente. No es
una transacción y no coordina ediciones simultáneas desde distintos clientes.

La edición busca por `usuarioId` y fecha y comprueba la propiedad antes de
escribir. Al cambiar de sesión se descarta el borrador y se invalidan las
respuestas pendientes, incluso si se vuelve a iniciar sesión con la misma
cuenta. Una escritura que ya salió puede haberse aplicado: en ese caso el
diario de restauración queda disponible solo para la cuenta original
mientras se mantenga abierta la vista. Antes de ejecutar una operación
inversa se vuelven a comprobar la sesión y la propiedad. Esto no sustituye
la autorización en el servidor ni garantiza una transacción.

**Edición de medicación:**

Las tomas editables se cargan confirmadas con su hora real. Se reutiliza un
horario previsto libre si coinciden medicamento y hora; las demás tomas se
muestran en el tratamiento vigente o en su tarjeta de medicación puntual.
Las tomas con nota, con otro estado, con hora no representable o sin
medicamento disponible se muestran en solo lectura.

Al guardar se crean las tomas nuevas, se actualiza la hora de las que cambian
y se eliminan las retiradas o desmarcadas. Desmarcar y volver a marcar con la
misma hora no genera cambios. No se modifican tratamientos ni historiales de
solo lectura. La validación y la restauración abarcan el guardado completo.
Arranca la API con `npm run api`: el script carga el middleware que limita los
borrados de síntomas, tomas, entradas y cuentas al identificador solicitado,
para evitar la purga de referencias rotas del borrado nativo de `json-server`.

**Información y campos del formulario:**

- Fecha del registro.
- Horas de sueño.
- Nivel de energía.
- Nivel de estrés.
- Síntomas experimentados.
- Intensidad de cada síntoma, de 0 a 10.
- Observaciones o notas personales.
- Tomas confirmadas y su hora. El formulario no da de alta tomas omitidas.

### 3.3. Historial de registros

**Objetivo:** consultar las entradas diarias guardadas anteriormente.

**Información mostrada:**

- Listado de entradas ordenadas cronológicamente.
- Fecha de cada registro.
- Nivel de energía.
- Número de síntomas registrados.
- Síntomas principales e intensidad.
- Búsqueda por texto, rango de fechas, orden y paginación de 10 registros.

Cada elemento del listado permitirá acceder a su ficha de detalle.

### 3.4. Detalle de entrada diaria

**Objetivo:** consultar toda la información correspondiente a un día concreto.

**Información mostrada:**

- Fecha de la entrada.
- Horas de sueño.
- Nivel de energía y estrés.
- Listado de síntomas asociados.
- Intensidad de cada síntoma.
- Medicación registrada y estado de cada toma.
- Notas personales.

El detalle es de consulta. Para editar, abre Nueva entrada, selecciona la fecha del registro y pulsa **Editar entrada**. La interfaz no ofrece un borrado individual de entradas.

### 3.5. Síntomas

**Objetivo:** consultar y organizar los síntomas que el usuario puede registrar.

El catálogo agrupa las tarjetas por categoría. Cada tarjeta muestra el nombre,
la descripción (o «Sin descripción»), el número de apariciones y la última
fecha disponible.

El formulario **Nuevo síntoma** pide una categoría existente y un nombre; la
descripción es opcional. El nombre se guarda en minúsculas y sin espacios en
los extremos. La comprobación de duplicados aplica la misma regla a todos los
nombres del catálogo, con independencia de su categoría. Tras guardar, la
tarjeta aparece sin recargar la página. Si falla la API, el formulario
conserva los datos para reintentar.

### 3.6. Medicación

**Objetivo:** registrar medicamentos de uso puntual y configurar tratamientos.

- **Nuevo medicamento:** pide nombre y dosis obligatorios, sin crear un tratamiento.
- **Nuevo tratamiento:** permite seleccionar un medicamento existente o crear uno
  con su nombre y dosis. El desplegable muestra ambos datos para distinguir
  medicamentos con el mismo nombre y dosis diferentes.
- La dosis pertenece al medicamento; al seleccionarlo se muestra en un campo de
  solo lectura. Cambiar su dosis en el futuro afectaría a todos sus tratamientos.
- El tratamiento pide un número entero de veces al día (1 o más), fecha de inicio
  obligatoria y fecha de fin opcional, nunca anterior a la de inicio.
- Al introducir un número válido se generan tantos campos de hora obligatorios
  como veces al día. Cambiar ese número los regenera vacíos para revisar toda la
  pauta antes de guardar.
- Tras guardar se actualizan el selector o las tarjetas sin recargar la página.
  Los botones se bloquean durante el envío y los formularios conservan los datos
  si falla la API. Si se crea un medicamento pero falla su tratamiento, el
  reintento reutiliza el medicamento creado.
- **Tratamientos actuales:** solo muestra tarjetas si `fechaInicio <= hoy` y,
  cuando hay fecha de fin, `hoy <= fechaFin`. Se usa la fecha local y se incluyen
  los días de inicio y fin. El filtro se aplica al cargar y tras guardar.
  Los futuros y finalizados permanecen guardados, pero no se muestran. Si no
  hay vigentes aparece «No tienes tratamientos vigentes». Los medicamentos
  sueltos solo aparecen en el desplegable, nunca generan tarjetas propias.

**Datos guardados:**

- `medicamentos`: `id`, `nombre` y `dosisPrescritaTexto`, sin fechas, horario,
  estado, notas ni marcas temporales.
- `tratamientos`: `id`, `medicamentoId`, `vecesAlDia`, `horas` (array de textos
  `HH:mm`), `fechaInicio`, `fechaFin` (`null` si no se conoce) y `creadoEn`.
  La dosis se consulta en el medicamento, no se duplica.
- `tomasMedicacion` mantiene la dosis y la hora históricas de cada toma.

La migración de los datos ficticios conserva el medicamento `medicamento-003`
con su dosis original y añade `medicamento-013` con «2 comprimidos», que es la
dosis del tratamiento existente. Ese tratamiento referencia ahora a la variante,
conserva sus fechas y tiene `horas: []`: la tarjeta indica «Horarios no
registrados» porque no se conocen horas concretas. Esta excepción de los datos
antiguos no permite guardar tratamientos nuevos sin completar sus horarios.

La edición, el borrado y el registro automático de tomas no forman parte de este
incremento.

### 3.7. Evolución y estadísticas

**Objetivo:** facilitar la observación de la evolución personal a lo largo del tiempo.

**Comportamiento actual:**

La pantalla muestra la semana local actual, de lunes a domingo, y permite
retroceder a semanas anteriores y regresar a la actual sin permitir semanas
futuras. Cada semana se calcula una sola vez en
`calcularIndicadoresSemanales` y el mismo modelo `{ dias, resumen }` alimenta
las tarjetas de resumen, la gráfica y la tabla de detalle diario, sin que
ninguna vista recalcule las medias.

Para cada día se representa la intensidad media de los síntomas registrados,
calculada solo con las intensidades válidas (0–10) pero conservando el recuento
total de síntomas; el estrés y la energía (1–10); y las horas de sueño
(0–24 h, con decimales). Las tarjetas muestran además cuántos días válidos han
contribuido a cada media semanal, y el resumen indica cuántos de los siete días
han quedado registrados. Una entrada sin síntomas aporta intensidad 0; un día
sin entrada, un valor ausente o inválido, una fecha duplicada y un día futuro
se distinguen sin convertirlos en cero. Los días con registros duplicados
cuentan una vez como registrados, se avisan en el resumen y en la tabla, y no
aportan valores a las medias.

La gráfica de líneas usa dos ejes fijos —0–10 a la izquierda y 0–24 h para el
sueño a la derecha, con trazo discontinuo— y deja huecos donde falta un valor
válido en lugar de unir los puntos. Sus series se activan y desactivan con una
leyenda accesible que conserva la selección entre semanas. La tabla con
encabezados de fila y columna es la alternativa accesible al lienzo.

Los datos se leen de forma acotada en `almacen.js`: solo las entradas del
usuario activo comprendidas entre el lunes y el domingo seleccionados, y las
apariciones asociadas a esas entradas. Sin sesión no se consulta la API. La
pantalla distingue la carga, una semana vacía y un fallo de la API —con botón
de reintento y sin mostrar estadísticas parciales ni datos de otra semana—;
las respuestas obsoletas o de otra sesión se descartan. La demostración completa
requiere la API local (`npm run api`); la copia estática de Chart.js se sirve
desde `assets/vendor/chart.js/` con ruta relativa, sin CDN, pero GitHub Pages
no ejecuta `json-server`, así que allí no hay datos que cargar.

**Limitaciones:**

Los valores mostrados son descriptivos: una media más alta o más baja no es una
valoración clínica ni una recomendación. La sesión es simulada y el filtrado
por `usuarioId` se aplica en la aplicación; `json-server` no ofrece
autorización real, transacciones ni aislamiento frente a clientes concurrentes,
por lo que las comprobaciones del cliente no sustituyen a un servidor seguro.

### 3.9. Mi perfil

**Objetivo:** consultar y gestionar los datos de la cuenta.

Los ajustes de visualización previstos, como el tema claro u oscuro, se incorporarán a esta pantalla.

**Eliminación de la cuenta:**

Perfil pide una única confirmación y deshabilita el botón mientras la operación
está en curso. La lógica de persistencia, `eliminarCuenta` en `almacen.js`, no
conoce el DOM ni la navegación: localiza las entradas cuyo `usuarioId` coincide
con la sesión activa, comprueba antes de cada borrado la sesión, la existencia
de la cuenta, la entrada propietaria y el `entradaId` del propio registro, y
elimina en este orden: apariciones de síntomas y tomas, entradas y finalmente
la cuenta. El endpoint `DELETE /usuarios/:id` está protegido por el middleware
de `borrado-registros.cjs`, que borra solo el identificador solicitado.

Solo se eliminan registros cuya propiedad puede comprobarse. Se conservan las
entradas históricas sin `usuarioId`, los datos de otros usuarios, los catálogos
de síntomas y medicamentos, los tratamientos y los mensajes de contacto, cuya
pertenencia a una cuenta no puede acreditarse.

La operación no es atómica y no restaura nada. Si un borrado falla o se pierde
su respuesta, la eliminación puede quedar parcialmente aplicada; la interfaz
avisa de ello sin afirmar que los datos sigan intactos. Reintentarlo vuelve a
consultar la API y reconstruye el trabajo pendiente: un `404` significa
únicamente que ese registro concreto ya no existe. La sesión se invalida de
forma irreversible para el intento si cambia durante la operación; el intento
antiguo no continúa, no modifica la nueva interfaz ni cierra la nueva sesión.

Si la cuenta ya no existe antes de completar las fases anteriores, Perfil
muestra un aviso que la persona debe aceptar antes de cerrar la sesión y salir;
ese aviso no se presenta como una eliminación completada correctamente.

**Limitaciones de la API simulada:**

- `json-server` no ofrece transacciones: entre la última comprobación y cada
  `DELETE`, otro cliente podría modificar o añadir registros. En ese caso la
  operación se detiene o lo detecta en una comprobación posterior, y el
  reintento parte del estado actual.
- La sesión guardada en `sessionStorage` es simulada y no equivale a
  autorización: cualquier cliente puede llamar directamente a la API. La
  separación por `usuarioId` es funcional en la aplicación, no una garantía
  del servidor.
- Solo los endpoints incluidos en el middleware utilizan el borrado exacto;
  el borrado nativo de otros recursos puede purgar registros con referencias
  rotas. Tampoco se garantiza el aislamiento frente a peticiones concurrentes.

## 4. Organización de la navegación

El menú principal permitirá acceder a las diferentes secciones de Syntia:

| Sección del menú | Pantalla de destino          |
| ---------------- | ---------------------------- |
| Inicio           | Panel principal              |
| Nuevo registro   | Nueva entrada diaria         |
| Historial        | Historial de registros       |
| Síntomas         | Catálogo de síntomas         |
| Medicación       | Catálogo de medicamentos     |
| Evolución        | Estadísticas y patrones      |
| Mi perfil        | Acceso a los datos de sesión |

Syntia es una SPA de JavaScript nativo: `index.html` es el único documento y
el router de `assets/js/router.js` muestra cada vista en su contenedor según la
ruta hash (`#/inicio`, `#/historial`, `#/nuevo-registro`, `#/sintomas`,
`#/medicacion`, `#/evolucion`, `#/perfil` y `#/mensajes` son privadas;
`#/login` y `#/registro` son para invitados —con `?editar=1` para editar el
perfil— y `#/contacto` es pública). Las rutas inexistentes muestran una vista
404 centralizada. Cada vista se monta con una señal de ciclo de vida que
retira sus listeners y descarta sus respuestas tardías al desmontarla, y puede
impedir la salida mientras haya una escritura o una recuperación pendiente —con
protección adicional `beforeunload` frente a recargas accidentales, que no
garantiza la persistencia del diario de recuperación en memoria—. Las rutas
hash permiten enlazar y recargar cualquier vista en GitHub Pages sin rewrites
de servidor, aunque los datos siguen requiriendo la API local.

## 5. Hito 2

En este hito he trabajado sobre todo en la gestión de los usuarios y en el formulario de contacto, adaptando las funcionalidades a Syntia. También he reorganizado la forma de guardar los datos para que el acceso a `localStorage` esté centralizado y no tenga que utilizarlo directamente desde todos los módulos.

### 5.1. Qué he hecho

He creado `almacen.js` para gestionar los datos de la aplicación, puesto que desde este módulo puedo recuperar todos los elementos de una colección, buscar uno por su identificador, crear registros nuevos, actualizar los existentes y borrarlos. Así, el resto de módulos utiliza estas funciones en lugar de acceder directamente a `localStorage`.

También he creado `validacion.js`, donde tengo las funciones que comprueban los datos de los formularios. De esta forma, puedo reutilizar las validaciones y mantener separada esa lógica de la parte que se encarga de mostrar los formularios.

En el registro he implementado la creación de usuarios y la edición del perfil utilizando el mismo formulario. Cuando entro en modo edición, recupero los datos del usuario y relleno los campos correspondientes. También he añadido la opción de borrar el perfil con confirmación. La contraseña no se guarda en `localStorage`, ya que no se deben almacenar contraseñas en texto plano.

En el formulario de contacto he añadido los campos de nombre, correo, teléfono, motivo y mensaje, con opciones relacionadas con la aplicación. El teléfono es opcional, pero pasa a ser obligatorio cuando se marca la opción "Prefiero que me llaméis". También he incorporado el contador de caracteres y las comprobaciones de longitud del mensaje.

Los mensajes enviados se guardan en la colección `mensajes` y después se muestran dinámicamente en la sección "Mensajes enviados". Para que el usuario no tenga que volver a escribir sus datos de contacto cada vez, guardo el nombre y el correo del último envío en una cookie que caduca a los 30 días.

En los dos formularios he trabajado las validaciones para que los errores aparezcan junto a cada campo. Los campos se validan al salir de ellos y, cuando ya se han tocado, vuelven a comprobarse mientras se escribe. También utilizo `aria-invalid` y `aria-describedby` para relacionar los campos con sus mensajes de error.

### 5.2. Qué me falta

Aún me queda por implementar diversas funcionalidades de mi aplicación, entre ellas, la creación de entradas, un resumen de la evolución junto con la generación de informes entre otros, que se desarrollarán a lo largo de los hitos correspondientes.

### 5.3. Qué me ha costado más

Lo que más me ha costado ha sido organizar las validaciones, sobre todo cuando una depende de otro campo. Por ejemplo, el teléfono normalmente es opcional, pero deja de serlo si se marca que se prefiere una llamada. También me ha llevado un poco de trabajo controlar cuándo se debe mostrar un error y cuándo hay que volver a comprobar el campo para que el mensaje desaparezca al corregirlo.

Otra parte que he tenido que entender mejor es cómo conectar los elementos HTML con la lógica de JavaScript. Al trabajar con los mensajes, he aprendido a utilizar la delegación de eventos y los atributos `data-*` para que un mismo listener pueda detectar qué botón se ha pulsado y sobre qué mensaje tiene que actuar.

También me ha resultado importante separar las responsabilidades de los módulos: `almacen.js` se ocupa de los datos, `validacion.js` de comprobar los valores y los módulos de cada funcionalidad de coordinar el comportamiento de sus formularios y vistas. Al principio cuesta organizarlo, pero después es más fácil localizar dónde hay que hacer cada cambio.

### 5.4. Mapa de validación

Los mensajes indicados en esta tabla describen los errores que debe mostrar cada campo cuando no cumple su regla de validación.

#### Formulario de registro

| Campo               | Regla de validación                                                                   | Mensaje de error                                                           |
| ------------------- | ------------------------------------------------------------------------------------- | -------------------------------------------------------------------------- |
| Nombre de usuario   | Es obligatorio y debe cumplir las condiciones de validación definidas para el nombre. | Introduce un nombre de usuario válido.                                     |
| Correo electrónico  | Es obligatorio y debe cumplir el formato establecido mediante una expresión regular.  | Introduce un correo electrónico válido.                                    |
| Contraseña          | Debe tener al menos 8 caracteres, una letra mayúscula y un número.                    | La contraseña debe tener al menos 8 caracteres, una mayúscula y un número. |
| Repetir contraseña  | Debe coincidir con la contraseña introducida.                                         | Las contraseñas no coinciden.                                              |
| Fecha de nacimiento | No puede ser una fecha futura y el usuario debe tener al menos 16 años.               | Debes tener al menos 16 años y la fecha no puede ser futura.               |
| Aceptar condiciones | La casilla debe estar marcada para completar el registro.                             | Debes aceptar las condiciones para registrarte.                            |

#### Formulario de contacto

| Campo                  | Regla de validación                                                                               | Mensaje de error                                    |
| ---------------------- | ------------------------------------------------------------------------------------------------- | --------------------------------------------------- |
| Nombre                 | Es obligatorio y no puede superar los 80 caracteres.                                              | Introduce tu nombre.                                |
| Correo electrónico     | Es obligatorio y debe cumplir el formato establecido mediante una expresión regular.              | Introduce un correo electrónico válido.             |
| Teléfono               | Es opcional. Si se introduce, debe cumplir el formato establecido mediante una expresión regular. | Introduce un número de teléfono válido.             |
| Preferencia de llamada | Si se marca "Prefiero que me llaméis", el teléfono pasa a ser obligatorio.                        | Introduce un teléfono si prefieres que te llamemos. |
| Motivo                 | Es obligatorio seleccionar uno de los motivos disponibles.                                        | Selecciona un motivo de contacto.                   |
| Mensaje                | Debe tener un mínimo de 20 y un máximo de 1000 caracteres.                                        | El mensaje debe tener entre 20 y 1000 caracteres.   |

## 6. Hito 3

### 6.1. Qué ha cambiado al cargar los datos

Antes tenía los datos de ejemplo en JavaScript y guardaba los cambios en el navegador. Ahora los datos están en `db.json` y los leo o modifico a través de `json-server`. Así puedo cambiar los datos sin tocar el código, y el historial puede pedir solo los registros que coinciden con la búsqueda. El único problema es que para que la aplicación funcione hay que arrancar el servidor con `npm run api`.

Por eso tuve que adaptar los formularios y los listados para que esperen la respuesta. Ahora muestro "Cargando…", distingo una lista vacía de un error y, si falla el envío de un mensaje, conservo lo escrito. Si no se sabe si el envío se guardó, primero compruebo el intento antes de volver a enviarlo.

### 6.2. Por qué elegí `fetch` con `async/await`

`XMLHttpRequest` también me habría servido, pero tendría que configurar la petición y manejar eventos para seguir el resultado. `fetch` devuelve una promesa y `async/await` me permite leer los pasos en orden y tratar los errores con `try/catch` mientras la interfaz sigue respondiendo. En H5-03, `almacen.js` sigue construyendo las peticiones y `peticiones.js` comprueba la respuesta. Este fragmento de `solicitarRespuesta` clasifica los fallos HTTP:

```js
if (!respuesta.ok) {
  // El estado ya es definitivo; el descarte del cuerpo no debe retrasarlo.
  finalizarOperacion(operacion);
  void respuesta.body?.cancel().catch(() => {});
  throw errorHttp(respuesta, contexto);
}
```

Una promesa representa un resultado futuro: puede estar pendiente, cumplirse con un valor o rechazarse con un error. Una función `async` devuelve una promesa; `await` pausa esa función mientras espera el resultado, y un rechazo entra en su `catch` si lo hay. `fetch` puede cumplirse con cabeceras y estado `404` o `500`: por eso se comprueba `respuesta.ok` antes de leer el cuerpo. `errorHttp` conserva el código, estado, método y colección sin incluir URL, parámetros ni cuerpo en el mensaje. Los fallos de red, la cancelación y el timeout se clasifican aparte. La [decisión #44](DECISIONES.md#comunicación-asíncrona-con-la-api-del-hito-3) recoge el recorrido y sus límites.

### 6.3. Qué protege mi inicio de sesión simulado

Compruebo que el nombre de usuario y el correo coincidan con una cuenta y guardo su `id` y su nombre en `sessionStorage`. Esto me sirve para mostrar quién ha entrado y para que la interfaz solo permita consultar, editar o borrar el perfil de la cuenta activa. Al cerrar sesión, actualizo la cabecera y retiro el perfil de la pantalla.

Eso no prueba que la persona sea dueña de la cuenta ni protege la API. Alguien puede cambiar el `sessionStorage` o llamar a `json-server` directamente. En una app real comprobaría las credenciales en el servidor, guardaría las contraseñas con un hash seguro y usaría una sesión segura. El servidor también tendría que comprobar en cada petición si esa cuenta tiene permiso para leer o cambiar ese registro.

### 6.4. Una petición JSON y otra de texto

Al enviar Contacto, la vista prepara un objeto JavaScript con los datos del formulario. El objeto vive en memoria; JSON es el texto que puede viajar por HTTP. `almacen.js` convierte el objeto con `JSON.stringify()` y envía `POST /mensajes` con `Content-Type: application/json`. En `peticiones.js`, `leerJson` espera el cuerpo con `respuesta.text()` y usa `JSON.parse()` para obtener el valor JavaScript. Separar la lectura y el análisis permite distinguir un fallo de transporte durante el cuerpo de un texto completo que no es JSON válido. Que el texto sea JSON válido tampoco demuestra que tenga la forma esperada: se comprueban el tipo, el identificador cuando procede y, en el alta, los campos devueltos.

En cambio, para mostrar la ayuda hago un `GET` a `./assets/ayuda.txt`. La URL apunta al fichero, no envío cuerpo y la respuesta es texto plano. La leo con `respuesta.text()` y la pongo en la página con `textContent`.

## 7. Hito 4

### 7.1. Qué ha cambiado al pasar a una SPA

Antes cada pantalla era un documento HTML separado y navegar recargaba el documento. Ahora `index.html` es el único documento y el router de `assets/js/router.js` escucha el evento `hashchange`: al cambiar la parte `#/...` de la URL monta la vista correspondiente en el contenedor `#vista-router` sin recargar la página. Así funcionan el enlace directo, la recarga manual y los botones Atrás y Adelante del navegador, y cada vista se monta llamando a su función (`montarHistorial`, `montarMedicacion`, etc.) con un contexto `{ signal, navegar }`.

Elegí rutas hash porque la aplicación se despliega en GitHub Pages, donde no hay rewrites de servidor que resuelvan rutas limpias. La contrapartida es que la URL conserva el `#` y que el router tiene que gestionar el título de la pestaña, el foco y el enlace activo de la navegación.

### 7.2. Mapa de rutas

| Ruta                       | Vista                                       | Acceso                                                              |
| -------------------------- | ------------------------------------------- | ------------------------------------------------------------------- |
| Sin `#`, `#/` o `#/inicio` | Inicio                                      | Privada: sin sesión redirige a `#/login`                            |
| `#/login`                  | Iniciar sesión                              | Invitados: con sesión redirige a `#/inicio`                         |
| `#/registro`               | Crear cuenta                                | Invitados: con sesión redirige a `#/inicio`                         |
| `#/registro?editar=1`      | Editar perfil                               | Privada                                                             |
| `#/contacto`               | Contacto                                    | Pública                                                             |
| `#/historial`              | Historial de registros                      | Privada                                                             |
| `#/medicacion`             | Medicación                                  | Privada                                                             |
| `#/mensajes`               | Mensajes enviados                           | Privada                                                             |
| `#/nuevo-registro`         | Nueva entrada diaria                        | Privada                                                             |
| `#/perfil`                 | Mi perfil                                   | Privada                                                             |
| `#/sintomas`               | Síntomas                                    | Privada                                                             |
| `#/evolucion`              | Evolución                                   | Privada                                                             |
| Cualquier otra ruta        | Página no encontrada (vista 404 del router) | El enlace de vuelta va a `#/inicio` o a `#/login` según haya sesión |

### 7.3. Guardas de sesión en el router

Cada ruta declara su acceso (`publica`, `invitados` o `privada`) en la tabla del router, y `resolverRuta` aplica las guardas de forma centralizada: una ruta privada sin sesión redirige a `#/login`, y una ruta de invitados con sesión redirige a `#/inicio`. La ruta `#/registro?editar=1` se trata como privada porque editar el perfil solo tiene sentido con la sesión iniciada. El router también escucha el cierre de sesión: si la vista activa es privada, aborta su controlador y navega a `#/login`, salvo que la vista declare que no puede salir todavía (por ejemplo, si conserva un diario de recuperación).

Estas guardas solo controlan la navegación. Como ya expliqué en el apartado 6.3, la sesión guardada en `sessionStorage` es simulada y no constituye autorización real: quien llamara directamente a la API seguiría pudiendo leer o modificar datos, porque `json-server` no comprueba ninguna sesión.

### 7.4. Ciclo de vida de las vistas

Al entrar en una ruta, el router aborta el controlador de la visita anterior y crea uno nuevo con un token de intento. Las vistas usan `signal` para retirar listeners, temporizadores y observadores. Las lecturas que terminan después del desmontaje se descartan antes de actualizar la vista. Abortar el controlador no deshace una escritura en la API.

Si una vista devuelve `puedeSalir`, el router la consulta antes de navegar o cerrar sesión. Una respuesta negativa conserva la vista y su URL. Si declara estar `bloqueado`, `beforeunload` solicita al navegador que avise antes de cerrar o recargar la pestaña.

### 7.5. Datos personales en la SPA

Inicio consulta las entradas de la cuenta activa al entrar y al cambiar de cuenta. Muestra el último registro con sus síntomas, los últimos siete días y tres registros recientes. El catálogo de síntomas es común, pero sus recuentos se calculan con entradas propias.

Contacto sigue siendo público. Los nuevos mensajes enviados con sesión incluyen `usuarioId`; solo esa cuenta los ve en Mensajes. Los envíos sin sesión y los históricos sin propietario no se asignan por correo ni aparecen en listados privados. Los datos de contacto recordados se separan por cuenta y para invitados.

### 7.6. Recorrido del dato y responsabilidades

`index.html` proporciona la estructura; `main.js` arranca el router y `styles.css` adapta la presentación. Los módulos de vista gestionan eventos y estados de interfaz; `validacion.js` comparte comprobaciones; `sesion.js` mantiene y limpia `usuarioActivo` en `sessionStorage`.

Por ejemplo: formulario de Nueva entrada → validación de métricas y fecha → `almacen.js` prepara el objeto y coordina las operaciones → `peticiones.js` aplica `fetch`, cancelación, timeout y validación de la respuesta → `json-server` persiste los cambios → Historial vuelve a consultar y renderiza los registros de la cuenta activa. El middleware `borrado-registros.cjs` interviene en ciertas altas y borrados; los `PATCH` y `PUT` de edición pasan al router de `json-server`. Centralizar la comunicación evita diferencias entre pantallas; una operación con varias escrituras sigue necesitando comprobar resultados y compensar pasos parciales.

## 8. Puesta en marcha

El entorno validado usa Node.js 24 y npm. Para una revisión con datos ficticios basta la demostración rápida. El modo de desarrollo habitual se ejecuta en dos terminales:

### 8.1. Instalar las dependencias

```bash
npm ci
```

`npm ci` instala las versiones del lockfile, incluido `json-server` 0.17.4, sin actualizar las dependencias.

### 8.2. Arrancar la API falsa

```bash
npm run api
```

Deja esta terminal abierta. La API estará disponible en
`http://localhost:3000` y utilizará el `db.json` del directorio de trabajo. Las escrituras de este modo se guardan en disco. Para probar escrituras con datos ficticios, usa la demo o un clon limpio; un `db.json` de trabajo puede contener datos locales.

Cada colección tiene su propia ruta:

- `http://localhost:3000/entradasDiarias`
- `http://localhost:3000/definicionesSintomas`
- `http://localhost:3000/aparicionesSintomas`
- `http://localhost:3000/medicamentos`
- `http://localhost:3000/tratamientos`
- `http://localhost:3000/tomasMedicacion`
- `http://localhost:3000/usuarios`
- `http://localhost:3000/mensajes`

Para consultar un registro concreto, añade su identificador a la ruta. Por
ejemplo: `http://localhost:3000/entradasDiarias/entrada-001`.

| Método   | Uso en Syntia                                                                                                                                                                                              |
| -------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `GET`    | Leer colección o registro. Historial añade filtros, orden, `_page` y `_limit`; `almacen.js` valida `X-Total-Count` y el array antes de devolver un objeto `{ entradas, total }`.                           |
| `POST`   | Crear, por ejemplo, una entrada. La evidencia de DevTools recoge un `201` con el objeto creado. Duplicados de fecha y cuenta, o altas de apariciones/tomas sin entrada, pueden dar `409` en el middleware. |
| `PATCH`  | Aplicar solo cambios del objeto, por ejemplo al editar una entrada.                                                                                                                                        |
| `PUT`    | Reemplazar el registro al compensar una edición cuando `PATCH` no puede devolver un campo al estado ausente y se dispone del registro original completo.                                                   |
| `DELETE` | Borrar el recurso identificado. El middleware comprueba los dependientes antes de borrar una entrada y responde `409` si todavía los tiene.                                                                |

En la demo, las mismas colecciones van bajo `http://127.0.0.1:3300/api/`. `scripts/demostracion.cjs` sirve la aplicación y la API por el mismo origen, con `json-server.router(objeto)` y el mismo middleware. Solo el HTML servido por la demo lleva la marca `<meta name="syntia-api" content="/api" />` que lee `almacen.js`.

### 8.3. Abrir la web

Para enseñar la aplicación, usa `npm run demo` con datos ficticios. La [auditoría de seguridad](docs/auditoria-seguridad.md) describe sus límites. La API de desarrollo admite el frontal por HTTP en `localhost:5500` o `127.0.0.1:5500`, además de su propio origen. No publiques los puertos ni sirvas un directorio con datos personales o secretos.

En VS Code, abre `index.html` con la extensión Live Server. La configuración
de `.vscode/settings.json` ignora `db.json` para que las escrituras de la API
no provoquen recargas automáticas de la página.

Como alternativa, si tienes Python 3, abre otra terminal en la carpeta del
proyecto y ejecuta:

```bash
python3 -m http.server 5500 --bind 127.0.0.1
```

Después visita `http://localhost:5500`. No abras los HTML directamente mediante
`file://`, porque la aplicación utiliza módulos JavaScript.

Para detener cada servidor, pulsa `Ctrl+C` en su terminal.

## 9. Hito 5 — Calidad, pruebas y depuración

Las vistas tienen un título principal y la navegación de la SPA le entrega el
foco al cambiar de ruta. En Historial, cada acción de detalle identifica su
registro; el diálogo se puede recorrer con Tab y Mayús+Tab, y Escape devuelve
el foco al botón que lo abrió. En Evolución, la tabla ofrece los mismos valores
que la gráfica y su desplazamiento horizontal tiene un nombre propio cuando
la tabla no cabe.

Para ejecutar las comprobaciones desde un clon limpio, con Node.js 24:

```bash
npm ci
npx playwright install chromium
npm run lint
npm run format:check
npm test
```

En Linux, `npx playwright install --with-deps chromium` instala también las
bibliotecas de sistema necesarias. Playwright inicia un servidor local en
`127.0.0.1:5531`. Muchas pruebas interceptan la API para controlar respuestas;
las de demostración y DevTools inician `json-server` real en memoria, y una
regresión de persistencia usa un fichero temporal y reinicia el servidor. Todas
usan datos ficticios; no requieren una API manual ni escriben en el `db.json` de trabajo.

La [auditoría del Hito 5](docs/accesibilidad-hito5.md) contiene el procedimiento
para repetir la línea base, los resultados y la matriz WCAG 2.2 A/AA. GitHub
Actions ejecuta la suite sobre el SHA exacto de las PR a `hito5` y a las bases
apiladas configuradas. GitHub Pages sirve la parte estática; no despliega esta API local.

Los errores HTTP y de red se clasifican en `assets/js/peticiones.js` y la capa
de datos conserva los diarios de recuperación existentes. La matriz de códigos,
el contrato comprobado de `json-server` y las limitaciones están en
[errores H5-03](docs/errores-h5-03.md).

### Evidencias y límites

- [H5-11 · Demo aislada](docs/demostracion-h5-11.md): datos, recorrido y restauración.
- [H5-12 · Regresión](docs/regresion-h5-12.md): contraste de requisitos, controles de persistencia y el fallo local `ERR_NETWORK_CHANGED`, cuya causa sigue sin confirmar.
- [H5-13 · DevTools](docs/devtools-h5-13.md): Console, Sources, Network y Application; JSON y capturas reales de la página, más pasos para abrir los paneles gráficos.
- [H5-14 · Informe consolidado](docs/informe-consolidado-h5-11-h5-14.md): backlog contrastado, PR, validaciones y requisitos académicos pendientes.
- [H5-15 · Auditoría y avisos](docs/auditoria-h5-15.md): matriz de requisitos y backlog de revisión, capturas, controles negativos y límites. En desarrollo `npm audit` identifica dos paquetes transitivos con avisos moderados: `minimatch` y `@isaacs/nonrecursive-glob-match`.

La sesión es simulada; la API no autoriza peticiones. Si se pierde la respuesta de una escritura, abortar o reintentar una lectura no confirma que la escritura se deshiciera: los diarios de recuperación viven en la vista montada y no se reenvía automáticamente una escritura incierta. El arranque depende de que se carguen el documento y sus scripts. `npm ci` informa del aviso moderado de `minimatch` en desarrollo y de la obsolescencia de `connect-pause`. Las pruebas de teclado, contraste, zoom y axe y las comprobaciones parciales con lector documentan escenarios concretos, sin acreditar conformidad WCAG completa ni una revisión manual completa del estado final.
