# Cancelación de peticiones y tiempos de espera — H5-04

Base: `hito5@eb974cd7bad45892ac4fa23835bd50511e4762d8`. Issue: [#46](https://github.com/ifonlob/Syntia/issues/46).

## Arquitectura y política

`peticiones.js` es el único lugar que llama a `fetch` en la aplicación. `solicitarRespuesta` combina la señal del consumidor con un controlador interno y un plazo total configurable (`timeoutMs`, por defecto 8000 ms). El plazo empieza antes de las cabeceras y sigue activo mientras se lee el cuerpo; no se reinicia en cada fase. `AbortSignal.timeout` no se usa como única pieza porque el transporte necesita liberar el temporizador y el listener al terminar. Al finalizar, `clearTimeout` y `removeEventListener` retiran ambos recursos.

`almacen.js` acepta `{ signal, timeoutMs }` en las lecturas y en las operaciones de bajo nivel. Las operaciones de dominio reutilizan ese transporte, pero las vistas no pasan la señal de navegación a las escrituras. Cambiar de vista no cancela un POST, PATCH, PUT o DELETE ya iniciado: la operación puede continuar con su diario y la vista descartará el resultado al volver si el intento ya no está vigente.

| Caso                                                      | Clasificación                           | Tratamiento                                                                                              |
| --------------------------------------------------------- | --------------------------------------- | -------------------------------------------------------------------------------------------------------- |
| La vista se desmonta o sustituye la consulta              | `cancelada`, `esCancelacion: true`      | La petición de lectura se aborta. Los guardas de token, sesión y secuencia evitan pintar datos antiguos. |
| Vence el plazo antes de las cabeceras o durante el cuerpo | `tiempo-espera`, `esTiempoEspera: true` | Mensaje en español. Las lecturas son reintentables; un POST queda incierto.                              |
| Falla la red sin abortar                                  | `red`                                   | Comportamiento de H5-03.                                                                                 |
| La escritura se cancela o agota el tiempo                 | `cancelada` o `tiempo-espera`           | No se confirma éxito. El diario conserva la incertidumbre y no reenvía automáticamente.                  |

Abortar `fetch` no cancela en el servidor una operación que ya entró: puede aplicarse después de que el cliente haya dejado de esperarla. Por eso el transporte no declara por sí solo que un POST no se guardó ni que una edición se restauró.

## Consumidores

- Inicio, Login, Mensajes, Perfil, Registro y Síntomas/Medicación pasan la señal de la ruta a sus lecturas iniciales o de catálogo.
- Historial abre un controlador por búsqueda o página. Al programar otra consulta aborta la anterior; el temporizador de búsqueda y ese controlador se limpian al cambiar de sesión o desmontar. El detalle reutiliza la señal de la vista.
- Evolución y Nueva entrada sustituyen su controlador local al empezar otra semana o búsqueda. Los catálogos compartidos usan la señal de la ruta, no la de una búsqueda sustituida.
- Contacto ya pasaba la señal a la ayuda de texto; ahora también recibe el plazo común.
- Las escrituras y las compensaciones no reciben la señal de navegación. Sí reciben el timeout por defecto, y los nuevos códigos se integran en los diarios de H5-03.

## Evidencia TDD

La batería nueva `tests/cancelacion-timeout.spec.mjs` falló contra la base por ausencia de timeout, clasificación y abortado al navegar. Tras la corrección cubre:

- timeout antes de las cabeceras y durante la lectura;
- cancelación voluntaria durante el cuerpo, sin confundirla con timeout;
- liberación del temporizador tras una respuesta completa;
- navegación durante una lectura y consultas consecutivas desordenadas en Historial, Evolución y Nueva entrada;
- timeout en POST, PATCH, PUT y DELETE;
- un POST retenido antes de llegar a `json-server` real: el cliente agota el plazo, pero la fila aparece después porque abortar el `fetch` no detiene la entrega ya aceptada por el intermediario.

Las 137 pruebas anteriores se conservan; las regresiones de escrituras tardías de H5-03 permanecen en `tests/recorridos.spec.mjs`.

La auditoría independiente posterior señaló tres fugas de esa política: una cabecera de paginación inválida no liberaba el temporizador, la búsqueda de Nueva entrada no se enlazaba al desmontaje ni al cambio de sesión y un error al cambiar de página dejaba el foco en el documento. También detectó que una comprobación previa a un reenvío podía perder la incertidumbre si fallaba su lectura. Las regresiones correspondientes comprueban la liberación, el abortado, el foco en el indicador y la conservación de `resultadoIncierto`; un conflicto de catálogo sigue siendo el rechazo definitivo.

## Incidencia intermitente de navegación

En H5-03 se observaron dos fallos en los que la vista no llegó a mostrar el contenido esperado y una ejecución equivalente registró `ERR_NETWORK_CHANGED` al cargar módulos básicos, con el HTML estático de Inicio aunque la URL indicaba otra ruta. Bloquear un módulo reproduce ese arranque incompleto, pero no demuestra la causa de los fallos históricos. No se añadieron reintentos a las pruebas para ocultarlo; se mantiene como limitación de verificación. La batería focalizada de sesión y contraste se ejecutó 45 veces en H5-04 sin reproducirlo.

## Límites y siguiente paso

- Timeout de 8 segundos para la API local. Es configurable en la capa de datos, pero la interfaz no expone un ajuste para la persona usuaria.
- Una escritura cancelada o con timeout puede aplicarse después. El diario conserva la incertidumbre mientras la vista está montada; al recargar o salir, esa memoria se pierde.
- H5-05 deberá ofrecer el componente global de errores y la vista 404; H5-06, los indicadores de carga más allá de los textos actuales; H5-07, los estados vacíos homogéneos.
- Langfuse sigue sin una integración configurada y autorizada en el repositorio.
