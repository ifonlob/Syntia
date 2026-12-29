# Avisos de error y página no encontrada — H5-05

Base: `hito5@a54f3b405a1cc4f554167b0257823698d35b731a`. Issue: [#48](https://github.com/ifonlob/Syntia/issues/48).

## Auditoría inicial

| Situación                      | Representación en la base                                                                                                                                                                    |
| ------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Ruta desconocida               | `mostrar404` en `router.js`: título, texto, enlace dependiente de la sesión y foco en el encabezado. La prueba existente cubre un cambio de hash; no abre una ruta desconocida directamente. |
| Fallo al montar una vista      | `resolverRuta` crea manualmente un título y un botón para volver a montar la ruta. Su `catch` solo funciona una vez cargado el router.                                                       |
| Fallo de lectura               | `peticiones.js` clasifica HTTP, red, timeout y cancelación. Las vistas presentan los avisos localmente o dejan que el error llegue al router, como la lectura inicial de Mensajes.           |
| Fallo de escritura             | Los formularios muestran avisos propios y conservan sus borradores o diarios cuando corresponde. El componente de error general no debe reemplazarlos ni repetir escrituras.                 |
| Fallo de módulo en el arranque | Si falla `main.js` o una dependencia estática, no arranca el router y queda el HTML inicial, aunque el hash apunte a otra vista.                                                             |

## Incremento 1: recuperación del arranque

`index.html` carga `main.js` mediante `import()` desde un módulo en el propio documento. Si la importación falla, el aviso se puede construir sin descargar otra dependencia: se retira la navegación inoperativa, se sustituye el contenido de Inicio, se enfoca el título y el botón «Recargar página» vuelve a pedir el documento conservando el hash. La recarga es explícita y no repite ninguna escritura.

Playwright bloquea por separado `main.js` y `medicacion.js` al abrir `/#/contacto`, confirma el fallo del recurso y comprueba el título, el foco, Tab y Enter. Las dos pruebas fallaron en la base porque el aviso no existía, y la traza mostraba el encabezado de Inicio. Tras el cambio, ambas recuperan Contacto al retirar el bloqueo y accionar el botón.

El bloqueo es una reproducción controlada del arranque incompleto, no una confirmación de la causa de los fallos históricos con `ERR_NETWORK_CHANGED`. Si el propio documento no llega o no se permite ejecutar su script, este mecanismo no puede detectar el fallo. La recuperación también requiere que el módulo vuelva a estar disponible.

La revisión independiente detectó que el enlace de salto cambiaba el hash a `#main-content` al fallar el router, y que en escritorio el aviso quedaba en una columna de 264 px. La regresión verificó los dos fallos. El salto se enlaza ahora en el documento antes de importar módulos y el contenido de emergencia ocupa toda la cuadrícula. La prueba comprueba que, después de usar el salto y accionar la recarga, se abre Contacto.

## Incremento 2: avisos del router

`aviso-error.js` construye la región con un encabezado, una descripción y acciones explícitas. El router conserva el título y el enlace de salida de la 404. Para un fallo de montaje, usa el mensaje público de `peticiones.js` y ofrece reintentar únicamente una lectura clasificada como reintentable. Un recurso ausente conserva la ruta de la vista, explica el fallo y ofrece una salida en vez de volver a consultar automáticamente. El router enfoca el encabezado del error; el estado anunciado de carga se retira al terminar. Las vistas que gestionan formularios conservan sus propios avisos, datos y diarios.

El aviso de arranque comparte los estilos BEM y los tokens del componente, pero su marcado básico vive en el documento para no depender de una descarga adicional. No se convirtieron las rutas en módulos de carga diferida: el alcance de esta recuperación es detectar un fallo del grafo inicial y ofrecer una recarga deliberada.

Las pruebas abren directamente la 404 y la recargan con y sin sesión; comprueban el foco, el enlace de salida, un ancho de 320 px y axe en tema claro y oscuro. Para Mensajes se inyectan un 404 de recurso, un 503, un fallo de red y un timeout acelerado con el reloj de Playwright. Las lecturas recuperables se repiten solo al pulsar «Reintentar». Otra prueba cancela la lectura al navegar y verifica que no se muestra un error ni se pierde el foco de destino.

La segunda revisión independiente detectó que el encabezado enfocado no tenía descripción accesible y que un 401 ofrecía volver a Inicio pese a pedir una sesión nueva. Las comprobaciones fallaron con descripción vacía o con el botón ausente. El encabezado y la región se asocian ahora con el texto del aviso. Para un 401 de lectura con sesión activa, la acción «Volver a iniciar sesión» cierra la sesión simulada y abre Login. No lo hace automáticamente. La prueba de cancelación congela el reloj del navegador para que el vencimiento del plazo no pueda producir el mismo `requestfailed` que espera la prueba.

Langfuse sigue pendiente; no hay trazas verificables. Falta recuperar la Parte 3 del enunciado.
