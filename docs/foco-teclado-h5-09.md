# H5-09 — Foco, teclado y modales

[Issue #55](https://github.com/ifonlob/Syntia/issues/55). Base apilada: [H5-08 · PR #57](https://github.com/ifonlob/Syntia/pull/57), `69c039de32cb87cbf864503b1618f9c4594c0dac`.

## Plan, aceptación y error

1. Reutilizar los recorridos de teclado y zoom de H5-02 a H5-08. Comparar destinos al navegar, abrir y cerrar, validar, filtrar, eliminar y recuperar errores.
2. Retener respuestas con Playwright. Si durante una espera se mueve el foco, terminar la operación no debe devolverlo a la acción original ni abrir un modal que interrumpa la nueva interacción. Si desaparece la acción que se estaba usando, se mantiene un destino estable.
3. Contrastar la auditoría independiente y validar clon limpio y CI del SHA exacto. Los controles de sesión, cancelación y diarios se verifican con la suite acumulada.

## Criterio × vista × estado × evidencia

| WCAG 2.2            | Vista                                                                   | Estado o acción                                                                                            | Evidencia                                                                                                              |
| ------------------- | ----------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| 2.4.1, 2.4.3        | Inicio y rutas SPA                                                      | Salto sin cambiar el hash, enlace actual, navegación, vuelta, 404 y recuperación del arranque              | `interaccion.spec.mjs`, `errores-vista.spec.mjs` y `presentacion.spec.mjs`                                             |
| 2.1.1, 2.1.2, 2.4.3 | Historial                                                               | Enter abre, Tab/Mayús+Tab recorren el diálogo, Escape cierra y recupera el botón                           | `interaccion.spec.mjs`                                                                                                 |
| 2.4.3               | Historial y router                                                      | Detalle o montaje retenido; la persona mueve el foco antes del resultado                                   | `foco-teclado.spec.mjs`: resultado correcto y error HTTP con foco fuera de la vista, detalle tardío                    |
| 2.4.3               | Historial, Mensajes y Nueva entrada                                     | Paginar, limpiar filtros, borrar el último mensaje, reintentar una fecha y cambiar Fecha durante la espera | `auditoria.spec.mjs`, `estados-vacios.spec.mjs`, `estados-carga.spec.mjs`                                              |
| 2.1.1, 2.4.3        | Contacto, Registro, Editar perfil, Medicación, Síntomas y Nueva entrada | Etiquetas, errores, envíos y confirmaciones                                                                | `interaccion.spec.mjs`, `recorridos.spec.mjs` y `errores-http.spec.mjs`                                                |
| 2.4.7, 2.4.11       | Las 13 rutas del recorrido general                                      | Tab y Mayús+Tab, claro/oscuro, zoom nativo al 200 % y 400 %                                                | `zoom.spec.mjs`: contorno, foco no totalmente oculto y retorno; prueba con colores forzados en `presentacion.spec.mjs` |

## Auditoría independiente y regresiones

Se reprodujeron las pérdidas de foco con Chromium y API ficticia, sin esperas arbitrarias. En Historial el indicador recibe el foco antes de deshabilitar la paginación; la respuesta no lo toma de vuelta. Si se cambia de cuenta mientras un diálogo está abierto, se cierra, se retiran los resultados anteriores y el foco pasa al buscador de la cuenta vigente.

Mensajes enfoca el aviso antes de deshabilitar el botón, restaura el botón en error o se mueve a la tarjeta vecina tras confirmar el borrado. Si se elimina la última, enfoca el título. Si la persona salió del aviso, conserva el foco elegido. La comprobación de duplicados en Síntomas y el fallo al borrar una cuenta solo trasladan el foco si el aviso sigue enfocado. En Nueva entrada, el último elemento de un selector lleva al campo recién añadido; las consultas de fecha comprueban vigencia, secuencia y foco antes de enfocar el resumen. Una escritura tardía sigue sin reenviarse.

El router distingue el origen del montaje de un control elegido durante la espera. Si no puede enfocar el encabezado del error sin interrumpir, lo anuncia mediante el estado existente. El diálogo de Historial conserva su comportamiento normal con Enter, Tab, Mayús+Tab y Escape, pero no se abre tras la comprobación si el foco ya se desplazó.

## Límites

El teclado y los árboles automatizados comprueban los destinos y roles especificados, sin acreditar conformidad WCAG completa. Se mantiene la limitación documentada en H5-08 para reproducir una sesión auditiva aislada de Orca/Firefox. Siguen pendientes Langfuse y la Parte 3 del enunciado; no cambia el diagnóstico de `ERR_NETWORK_CHANGED`, el alcance del aviso de `minimatch` ni la obsolescencia de `connect-pause`. El arranque depende del documento y su script, la sesión sigue siendo simulada y los diarios de escrituras inciertas viven en la vista montada.
