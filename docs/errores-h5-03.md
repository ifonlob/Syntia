# Gestión centralizada de errores HTTP y de red — H5-03

Issue: [#44](https://github.com/ifonlob/Syntia/issues/44). Base: `hito5@c86d9d23c2eadc88d03c5e960d00bffe5157ca5d`.

## Arquitectura resultante

- `assets/js/peticiones.js` centraliza las peticiones: clasifica la respuesta o el rechazo de `fetch`, valida el JSON recibido y produce `ErrorPeticion` con `codigo`, `status`, `metodo`, `coleccion`, `operacion`, `reintentable` y `resultadoIncierto`. No incluye la URL, los parámetros ni el cuerpo en el mensaje.
- `assets/js/almacen.js` construye las URL y conserva las operaciones de dominio: lectura paginada, creación de entradas con su diario de limpieza, edición por diferencias con restauración y eliminación de cuenta que reconstruye el trabajo pendiente y vuelve a comprobar propiedad y sesión.
- Las vistas conservan sus mensajes contextuales, el estado de los formularios, la recuperación del foco y los anuncios. Para lecturas usan el mensaje clasificado; para creaciones de un solo registro, un resultado incierto sustituye al «Inténtalo de nuevo» por una advertencia de comprobación.

No hay reintentos automáticos. Un `POST` con resultado incierto no debe reenviarse a ciegas. Contacto, Registro, medicamento, tratamiento y síntoma conservan en memoria el ID y los datos originales. Durante la incertidumbre los campos permanecen bloqueados y el botón permite comprobar el envío: se consulta el ID, se confirma solo si los datos coinciden y se repite el POST con el mismo ID si la API devuelve 404. Si la comprobación vuelve a fallar, se conservan el intento y el aviso. La recuperación no persiste al recargar o abandonar la vista; no se guardan borradores ni datos de salud en el navegador.

## Matriz de errores

Contraste realizado contra `json-server` 0.17.4 y `borrado-registros.cjs` sobre una copia temporal de `db.json`.

| Caso                  | Contrato real observado                                                                                                                        | Clasificación y tratamiento                                                                                               |
| --------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------- |
| 400                   | JSON malformado e identificador mal codificado en el middleware de borrado.                                                                    | `solicitud-invalida`; no reintentable sin corregir la solicitud.                                                          |
| 401                   | La API simulada no produce 401: no hay autenticación real.                                                                                     | `sesion-invalida`; mensaje genérico de sesión, sin redirección nueva en H5-03.                                            |
| 403                   | La API simulada no produce 403.                                                                                                                | `sin-permiso`; no reintentable.                                                                                           |
| 404                   | Colección, recurso o identificador inexistente; el middleware responde `{}`.                                                                   | `no-encontrado`; solo `obtenerSiExiste` y los borrados idempotentes lo convierten en ausencia.                            |
| 409                   | El middleware rechaza un segundo `POST /entradasDiarias` para la misma cuenta y fecha. `json-server` nativo responde 500 ante un ID duplicado. | `conflicto`; Nueva entrada muestra el registro que ocupó la fecha después de completar la limpieza del intento rechazado. |
| 422                   | La API no valida el esquema; la validación vive en el cliente.                                                                                 | `datos-invalidos`; no reintentable sin corregir datos.                                                                    |
| 429                   | No lo produce la API local.                                                                                                                    | `demasiadas-solicitudes`; reintentable tras esperar.                                                                      |
| 500                   | Error interno, incluido ID duplicado en `json-server`.                                                                                         | `error-servidor`; en un `POST` se marca resultado incierto.                                                               |
| 502/503               | Propios de un proxy o servidor no disponible.                                                                                                  | `servidor-no-disponible`; lecturas reintentables, `POST` incierto.                                                        |
| Fallo de transporte   | Rechazo de `fetch` o corte de conexión durante la lectura del cuerpo.                                                                          | `red`; `POST` incierto y no reintentable a ciegas.                                                                        |
| JSON o forma inválida | El cuerpo no es JSON, una colección no es un array, un registro no es objeto con `id` o falta `X-Total-Count` válido.                          | `respuesta-invalida`; no se presenta como éxito.                                                                          |
| Cancelación           | `AbortError` en `fetch` o al leer el cuerpo. Hoy solo la ayuda de Contacto recibe señal.                                                       | `cancelada` en ambas fases; un `POST` abortado conserva el resultado incierto.                                            |

En un `DELETE` se acepta el `200 application/json` con `{}` que devuelven `json-server` y el middleware de borrado, o un `204` sin cuerpo. Otro `2xx` o un cuerpo fuera de ese contrato se clasifica como `respuesta-invalida`: la aplicación no anuncia la eliminación.

El alta requiere `201` y la edición o el reemplazo requieren `200`, además de la comprobación de los datos devueltos. Las escrituras no siguen redirecciones. En el navegador, una redirección manual se recibe como `opaqueredirect` (estado `0`, sin acceso a las cabeceras del salto) y se clasifica como `respuesta-invalida`. En un `POST` se conserva el resultado incierto: el servidor original pudo llegar a escribir.

Las respuestas HTTP fallidas se clasifican al recibir las cabeceras y su cuerpo se descarta sin esperarlo. La regresión de Perfil usa un servidor HTTP local que deja abierto un `503`: antes no aparecía el aviso; ahora se anuncia el fallo, se habilita el reintento y el perfil vuelve a cargar con el foco en el encabezado. La prueba no depende de un timeout de la aplicación.

El `PUT` de restauración se usa cuando debe volver a desaparecer un campo añadido por la edición. El diario conserva esa operación hasta recibir un JSON con el identificador y los datos del reemplazo, incluidos los campos que deben quedar ausentes. `tests/recorridos.spec.mjs` aplica una edición parcial y reproduce un `200` HTML y un `200` JSON que devuelve los datos sin restaurar. La recuperación sigue pendiente en ambos casos; un reintento válido restaura la entrada y el síntoma y conserva los valores del formulario.

Antes del `PUT`, se comprueba que la lectura actual incluya los campos conocidos ajenos a la edición. Si falta uno, se deja la recuperación pendiente sin enviar el reemplazo. La regresión reproduce la pérdida de una nota cuando el `GET` la omite y comprueba que, con una lectura completa, el reintento conserva su valor actual aunque haya cambiado desde el inicio de la edición.

Con `json-server` 0.17.4 real y un registro ficticio en memoria, tanto la respuesta del `PUT` como el `GET` posterior coincidieron con el reemplazo: el valor original quedó restaurado y `actualizadoEn` volvió a estar ausente.

Si los campos ya existían, la restauración por `PATCH` exige que la respuesta confirme los valores restaurados. Los demás campos del registro pueden aparecer en el JSON sin invalidarlo. La regresión reproduce un `200` con el ID correcto y valores aún editados: el diario conserva la operación, y un reintento válido restaura los valores originales, incluido `actualizadoEn`, sin perder el formulario.

La respuesta del `PATCH` y el `GET` posterior coinciden también con los valores restaurados en `json-server` real, manteniendo los campos ajenos a la edición en un registro ficticio en memoria.

El guardado normal y la restauración por `PATCH` comparten la comprobación en `actualizar()`: la respuesta debe devolver el ID solicitado y confirmar todos los campos enviados. La regresión de guardado devuelve `200`, el ID correcto y la nueva marca temporal, pero mantiene la energía anterior. Se informa del fallo, el formulario conserva la edición y el foco queda en el aviso; el reintento válido actualiza el registro existente y confirma el éxito.

Al recuperar una aparición de síntoma o una toma eliminada, se consulta su ID original antes de recrearla. Tanto un registro encontrado por `GET` como la respuesta al `POST` deben confirmar los valores originales. Si el mismo ID contiene datos incoherentes, la operación queda pendiente sin sobrescribir el registro ni volver a enviar el alta. La regresión provoca ese conflicto en el `POST` y después en el `GET`; al confirmar la ausencia del registro incoherente, el reintento restaura una sola fila con los valores originales.

La comprobación de campos se aplica en `crear()` a todos los `POST`. Las regresiones de edición reproducen un `201` con el ID esperado pero una intensidad de síntoma o una hora de toma incorrectas. El diario revierte el alta incoherente, el formulario conserva los valores elegidos y un reintento válido guarda una sola fila nueva.

## Cobertura previa de H5-02 y carencias encontradas

H5-02 ya probaba conservación de formularios, recuperación del foco y recuperación tras respuestas 503 en los recorridos principales. La auditoría inicial de H5-03 encontró estas carencias:

- El error de red llegaba a las vistas como un `TypeError` sin clasificar.
- El mensaje de un HTTP incluía la URL completa, con posibles correo y otros parámetros, y acababa en `console.error`.
- Un JSON inválido o una forma inesperada escapaban como errores sin clasificar y podían presentarse como fallos genéricos.
- `borrar` llegó a dar por válido cualquier `2xx`. La prueba con un `200 text/html` reprodujo el anuncio de éxito y la desaparición de la tarjeta mientras el mensaje seguía en la API ficticia. La validación conserva el mensaje y el foco ante ese fallo, y confirma tanto `200` con `{}` como `204`.
- Inicio, Evolución y la gráfica no registraban el error técnico al mostrar su mensaje.
- Varios mensajes atribuían cualquier fallo a que el servidor estaba caído.
- Un `POST` con la respuesta perdida invitaba a reenviar, con riesgo de duplicar escrituras simples. Revisión adversarial independiente posterior: además, el aviso desaparecía al teclear, la validación de forma aceptaba arrays con elementos nulos e IDs no escalares o distintos del solicitado, y la causa del error de análisis podía exponer un extracto del cuerpo en consola. Todo ello quedó corregido y cubierto por pruebas.

## Evidencia

- Contacto muestra el mensaje de la capa común cuando la API rechaza el envío. La regresión de `429` verifica que el aviso pide esperar, aparece en la región viva, conserva el foco y no borra el formulario; el reintento explícito guarda un solo mensaje. Si el resultado es incierto, Contacto mantiene el aviso de comprobación del envío.
- Registro y Medicación muestran el mismo aviso de espera ante un `429`. Las pruebas cubren el alta de cuenta, el medicamento puntual y el tratamiento, con el formulario y el foco conservados. Si ya se creó el medicamento, se informa de ese paso y el reintento solo guarda el tratamiento. El aviso de comprobación de una escritura incierta sigue teniendo prioridad.
- Al borrar en Mensajes, un `429` pide esperar en la región viva, conserva la tarjeta y devuelve el foco al botón. La tarjeta solo desaparece tras el reintento válido. Si el servidor devuelve `404`, se mantiene el aviso específico que pide recargar el listado.
- Nueva entrada añade el aviso clasificado al informe de limpieza o restauración completada cuando el fallo no implica incertidumbre. Si queda una recuperación pendiente, el mensaje sigue indicando qué botón usar antes de volver a guardar. La regresión devuelve `429` al guardar un síntoma: comprueba la limpieza de la entrada parcial, el aviso de espera con foco, el formulario conservado y una sola entrada con un solo síntoma tras reintentar.
- Al reintentar una limpieza o restauración, un `429` añade el aviso de espera al mensaje de operación pendiente y nombra el botón que debe usarse después. Los dos recorridos verifican que el foco se mantiene en el aviso, el guardado sigue bloqueado y el siguiente reintento válido completa la recuperación.

## Auditoría adversarial del SHA `940299bd5163b7f09b1c4d83f2647b2ab0ec8100`

Revisión independiente de solo lectura anclada al SHA, sobre la clasificación HTTP y los recorridos de escritura y recuperación. Los hallazgos de la tabla se reprodujeron antes de aplicar sus correcciones.

| Severidad | Escenario y resultado                                                                                                                                                                          | Estado                                                                                                                                                         |
| --------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Media     | `429` en un `DELETE` de limpieza o en un `PATCH` compensatorio. El diario y el foco se conservaban, pero faltaba la indicación de esperar.                                                     | Corregido y reproducido en Playwright. El aviso mantiene el nombre del botón de recuperación; también se aplica si el `429` ocurre en la primera compensación. |
| Alta      | En el `GET` que prepara un `PUT` de restauración, devolver el ID correcto sin `notas`. El reemplazo construido a partir de ese registro incompleto puede eliminar una nota ajena a la edición. | Reproducido y corregido en `restaurarCampos`: el diario sigue pendiente y no se envía el `PUT` si faltan campos conocidos ajenos a la edición.                 |
| Alta      | Retrasar la aplicación de un `POST` de entrada cuya respuesta se perdió. La limpieza y la consulta por fecha del reintento podían ver ausencia y dejar dos altas con IDs distintos.            | Reproducido con `json-server` real; el middleware rechaza el segundo `POST` de la misma cuenta y fecha en ambos órdenes de llegada.                            |
| Media     | Devolver `202` con un cuerpo que coincide con la escritura sin aplicarla, o responder a un `DELETE` con `303` seguido de un `GET 204`.                                                         | Reproducido y corregido. El `202` no confirma `POST`, `PATCH` ni `PUT`; un servidor HTTP local confirma que el navegador ya no consulta el destino del `303`.  |

La comprobación del día libre en el formulario sigue evitando intentos innecesarios. La garantía contra el `POST` tardío está en `borrado-registros.cjs`, en la misma instancia de `json-server` que inserta el registro. Las regresiones usan el router real con datos en memoria: la primera respuesta se pierde, el día se consulta todavía vacío y se entregan las dos escrituras en ambos órdenes. Solo una se aplica; la otra recibe `409` sin borrar ni sobrescribir la entrada ganadora. Esto no añade transacciones ni modifica entradas antiguas que ya estuvieran duplicadas.

Una primera versión comprobaba la fecha y delegaba la inserción mediante `next()`. Superó las pruebas secuenciales, pero dos `POST` concurrentes devolvieron `[201, 201]`. El middleware final comprueba e inserta en el mismo turno: la regresión obtiene `201` y `409` y verifica una sola fila. Una fecha distinta o una cuenta distinta siguen admitiendo el alta.

Con `json-server --watch` y un fichero temporal de datos ficticios se obtuvo también `201` y `409` ante dos altas concurrentes. El `GET` posterior y el fichero confirmaron la misma fila, y la respuesta `201` incluyó su `Location` absoluta.

La revisión independiente de estas correcciones encontró que «Editar entrada» podía reemplazar el borrador cuando ganaba el primer envío tardío. La prueba reproduce la pérdida de la nota y ahora comprueba que la edición conserva la nota, el síntoma y la toma; al guardar, los tres se aplican al mismo ID. El conflicto lleva el foco al resumen. Si el registro ganador ya tiene síntomas o tomas, se evita una mezcla implícita: cancelar el aviso conserva el borrador y aceptar abre los datos registrados. La revisión también detectó que el middleware devolvía una `Location` relativa; la prueba concurrente verifica ahora la URL absoluta del alta.

La comprobación final de la auditoría reprodujo un aviso de guardado para un borrador idéntico al registro ganador: el orden de las propiedades del estado de referencia difería del que se compara al guardar. Se reutiliza la misma forma de estado y la regresión exige «No hay cambios para guardar», con el registro intacto.

- Nuevas pruebas en `tests/errores-http.spec.mjs`: matriz 400/401/403/404/409/422/429/500/502/503 sin exposición de parámetros; red, JSON inválido y forma inválida; escritura incierta; perfil 503 con reintento y foco; contacto incierto con conservación de campos.
- `tests/reintentos-post.spec.mjs` pierde respuestas **después** de aplicar el POST en Contacto, Registro, medicamento puntual, tratamiento y síntoma. El recorrido de tratamiento pierde consecutivamente las respuestas del medicamento nuevo y del tratamiento. Contacto comprueba también que el formulario conserva los datos y que una respuesta con el mismo ID pero distinto contenido no produce éxito.
- Reproducción focalizada: `npx playwright test tests/errores-http.spec.mjs tests/reintentos-post.spec.mjs --reporter=list`. El doble devuelve 500 al repetir un identificador de POST, como `json-server` 0.17.4.
- Las regresiones de lectura parcial usan un servidor HTTP local. Tras recibir las cabeceras e iniciar la lectura, se aborta desde el navegador o se corta la conexión desde el servidor. El aborto se clasifica como `cancelada`; el corte, que antes daba `respuesta-invalida`, se clasifica como `red`. En ambos casos el POST conserva el resultado incierto. `JSON.parse` solo se ejecuta cuando el cuerpo se ha leído completo.
- Se probó el borrado en `json-server` 0.17.4 con datos ficticios en memoria: tanto la ruta nativa de mensajes como la ruta de usuarios del middleware devolvieron `200 application/json` con `{}`, seguido de `404` al consultar el registro borrado. El `204` sin cuerpo se prueba por separado en Playwright.
- La segunda revisión independiente aisló tres bordes: un `201` con ID correcto y contenido incorrecto, un `422` al reenviar después de un `404`, y un cambio de catálogo que impedía comprobar un síntoma. Ahora se valida también el contenido del `POST` de confirmación, se desbloquea el formulario ante un rechazo definitivo y se comprueba el identificador de Síntomas antes de volver a consultar el catálogo.
- Una sonda con `json-server` real, sobre cinco colecciones ficticias en memoria, comprobó `POST 201` sin consumir su cuerpo, `GET` posterior con los mismos datos, `POST` duplicado `500` y una única fila por colección. La pérdida de la respuesta en navegador se simula por separado en Playwright.
- Se conservan las 84 pruebas anteriores y los recorridos de edición, limpieza, restauración, borrado parcial y separación entre cuentas.
- Contrato real comprobado con `curl` contra `json-server` en una copia temporal: 200 con `X-Total-Count`, 201 al crear, 400 con JSON malformado, 404 en colección/recurso ausente y en `PATCH`/`PUT`/`DELETE` inexistentes, y 500 ante ID duplicado.
