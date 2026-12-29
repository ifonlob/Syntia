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

Langfuse sigue pendiente; no hay trazas verificables. Falta recuperar la Parte 3 del enunciado.
