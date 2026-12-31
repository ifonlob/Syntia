# H5-11 · Demostración con datos ficticios

Base `hito5@06ec62eedd5c79abc5aca498bf3ea3836770dd16` · [Issue #60](https://github.com/ifonlob/Syntia/issues/60).

## Plan y criterios

1. Generar entradas, relaciones y escenarios de demo coherentes con el día de inicio. Dos cuentas con datos diferenciados y una sin registros personales.
2. Servir la aplicación y su API ficticia por el mismo origen, solo en `127.0.0.1`. El proceso no recibe una ruta de datos ni lee o escribe `db.json`; al cerrarlo, se descartan sus cambios. Si el puerto está ocupado, la demo falla; no usa otra API.
3. Comprobar el flujo en navegador y la API real, con los mismos controles de integridad del servidor habitual. Validar clon limpio y CI del SHA exacto. Los resultados se enlazan desde la PR.

## Preparación y restauración

Con Node.js 24 y las dependencias de `npm ci`, ejecuta `npm run demo` y abre **`http://127.0.0.1:3300/`**. No hace falta arrancar `npm run api` ni un servidor estático adicional. Si el comando no muestra esa URL tras arrancar, no abras el puerto: podría pertenecer a otro servicio. No detengas un proceso ajeno para liberar el puerto.

Para recuperar el estado inicial, detén **la terminal de la demo** con `Ctrl+C` y vuelve a ejecutar `npm run demo`. Reiniciar el servidor restablece los datos de la API; cerrar sesión elimina `usuarioActivo`, pero ninguna de esas acciones borra las cookies de Contacto. Para empezar sin sesión ni datos recordados, cierra las ventanas privadas abiertas y abre una nueva, o usa un perfil limpio. Las cookies están vinculadas al host, no al puerto: usa un contexto separado si también desarrollas sobre `127.0.0.1` y envía solo datos ficticios.

El servidor usa `json-server.router(objeto)`, que conserva las escrituras únicamente en memoria. Sirve `index.html` y `assets/`; no publica el directorio del repositorio. Solo la copia de HTML servida por la demo lleva la marca `<meta name="syntia-api" content="/api" />`. `almacen.js` dirige entonces las consultas a `/api` en ese mismo origen; el HTML habitual conserva `http://localhost:3000`. Un error de la API de demo no provoca un reenvío a la API de trabajo.

## Recorrido sugerido

| Cuenta ficticia | Correo               | Contraseña ficticia | Escenario                                              |
| --------------- | -------------------- | ------------------- | ------------------------------------------------------ |
| `Demo Alba`     | `alba@example.test`  | `Demo-Alba-21`      | 14 entradas, dos páginas, síntomas, tomas y un mensaje |
| `Demo Bruno`    | `bruno@example.test` | `Demo-Bruno-21`     | 2 entradas y un mensaje distinto                       |
| `Demo Cero`     | `cero@example.test`  | `Demo-Cero-21`      | Sin registros personales ni mensajes                   |

1. Accede con el correo y la contraseña ficticios de Alba. Inicio muestra el registro más reciente; Evolución consulta la semana actual y permite ir a la anterior.
2. En Historial, pulsa **Siguiente**, filtra por `Paseo de demostración`, prueba una búsqueda sin coincidencias y pulsa **Limpiar filtros**. Abre detalles de una entrada con síntomas o tomas y cierra con Escape. El día de hoy tiene una entrada; el de ayer se deja libre para demostrar también un alta.
3. En Nueva entrada, selecciona ayer. Completa las métricas y añade un síntoma o una toma. Guarda, consulta la entrada en Historial y recarga para comprobar que sigue disponible durante el mismo proceso. Si revisas una fecha ocupada, puedes abrir la edición y cancelarla sin guardar.
4. En Síntomas y Medicación, revisa los catálogos y el tratamiento vigente. Los catálogos son compartidos por diseño; las tomas derivan de las entradas de cada cuenta. Los nombres y las dosis se crearon como ejemplos ficticios.
5. Desde Contacto envía un mensaje ficticio con sesión activa; ábrelo en Mensajes y comprueba su borrado. Cierra sesión, entra como Bruno y verifica que sus resultados son distintos. Entra como Cero para ver Inicio, Historial, Evolución y Mensajes sin registros personales.
6. Para demostrar Registro, alta o edición de perfil, crea una cuarta cuenta con correo `@example.test`. Al terminar, reinicia la demo para recuperar ambas cuentas con historial, la cuenta vacía y sus datos iniciales.

## TDD, auditoría y límites

El control inicial falla sin el módulo de demostración. `tests/demostracion.spec.mjs` comprueba reinicio tras un `PATCH`, recursos de trabajo no publicados, puerto ocupado, códigos `409` para duplicado y referencia huérfana, `201` con `Location`, fechas en lunes, sesión, paginación, separación de mensajes y ausencia de peticiones al origen habitual. La auditoría independiente también probó el router nativo como control negativo: sin el middleware de Syntia las dos altas inválidas daban `201` y un borrado podía dejar una aparición huérfana. La prueba de navegador intercepta únicamente peticiones de otros orígenes para bloquearlas y detectarlas; la API de demo responde con `json-server` real.

Los identificadores y las fechas son reproducibles para una fecha de referencia dada. El arranque habitual usa la fecha local; las pruebas también fijan una fecha para comprobar el calendario. La persistencia en disco pertenece al modo de trabajo habitual. La demo conserva el acceso simulado y los filtros de la interfaz; no convierte la API en autorización real. Se mantienen los límites registrados en las entregas anteriores: causa de `ERR_NETWORK_CHANGED` sin confirmar, dependencias de desarrollo (`minimatch` y `connect-pause`), accesibilidad manual pendiente, arranque dependiente del documento, diarios de la vista, resultados de escritura inciertos, Langfuse sin verificar y Parte 3 pendiente.
