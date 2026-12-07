# Auditoría final E2E: VenusX y Solstice

Cada fase corrige solo los errores reales que encuentre y repite las pruebas afectadas antes de pasar a la siguiente. No se añaden funciones ni rediseños.

## Fase 0: preparación y respaldo
- Exportar a CSV los usuarios, membresías, roles, áreas, tareas, ejecuciones, movimientos financieros y creadoras de ambas agencias.
- Crear cuentas temporales con prefijo `qa-audit-` y registrar sus UUID:
  - Executive solo de VenusX.
  - Executive solo de Solstice.
  - Empleado de las dos agencias, con roles distintos en cada una.
  - Creadora de Solstice.
  - Cuenta revocada.
- Las cuentas reales no se usan para escribir datos.

## Fase 1: pruebas automáticas
- Ejecutar el build, la comprobación de TypeScript y todas las pruebas, con un máximo de 2 procesos en paralelo.
- Analizar las 12 pruebas de calendario que ya fallaban: si solo dependen de fechas fijas, actualizar su fecha de referencia; si revelan un error real, corregir el código.
- Ejecutar el escáner de seguridad de la base de datos y el linter.

## Fase 2: aislamiento y seguridad (base de datos y API)
- Con las cuentas temporales, llamar a las tablas y funciones reales y confirmar que:
  - Ninguna cuenta lee, crea, edita ni borra datos de la otra agencia: creadoras, tareas, finanzas, registros diarios, auditoría, notificaciones y archivos privados.
  - Ninguna cuenta puede usar el ID de otra agencia para entrar en ella.
  - Una cuenta revocada no conserva acceso.
  - Un empleado o una creadora no pueden darse más permisos.
- Revisar las funciones de servidor que comprueban permisos de forma explícita: MCP, Venuz, recordatorios push e invitaciones.
- Confirmar que las tareas programadas y las sincronizaciones escriben en la agencia correcta.

## Fase 3: recorrido en el navegador (desarrollo)
- Recorrer cada sección con las cuentas temporales: Overview, Creators, Tasks, Daily Logs, Finance, Team & Access, Audit Log, Settings, My Portal, Timer y Focus, y notificaciones.
- Probar las acciones principales: crear, editar, completar, mover, papelera y restaurar, filtrar y ordenar.
- Prestar atención a las tareas recurrentes, los bloques horarios, la zona horaria de Bogotá y los balances.
- Probar el selector de agencia, el cambio entre agencias, la recarga, la navegación directa por URL, varias pestañas y el cierre de sesión. Confirmar que no se ven datos de la otra agencia ni siquiera un instante.
- Revisar las pantallas en escritorio (1280), tableta (820) y móvil (390): textos cortados, desbordes, ventanas fuera de pantalla, mezcla de español e inglés, y restos de una marca dentro de la otra.
- Leer los errores de consola y las peticiones fallidas.

## Fase 4: producción (solo lectura)
- Confirmar que la versión publicada es el último commit y que las migraciones están aplicadas.
- Revisar en los registros de producción los errores de servidor y de base de datos.
- Abrir la app publicada sin sesión: página de acceso, marca y respuestas no autorizadas de /mcp y de las rutas de sincronización.
- No escribir datos en producción.

## Fase 5: limpieza y regresión final
- Eliminar solo las cuentas y los registros temporales con los UUID anotados.
- Comprobar que los recuentos coinciden con el respaldo.
- Repetir las pruebas y el build.

## Límites declarados de antemano
- No puedo iniciar sesión con las cuentas reales de Ángel, Daniela ni las creadoras, porque no tengo sus contraseñas.
- No puedo recibir correos reales (invitaciones y recuperación de contraseña), recibir notificaciones push en un dispositivo real ni hacer una llamada real desde Grok.
- Lo comprobaré hasta donde el sistema lo permite y lo marcaré como no verificado.

## Informe final
- Qué se verificó, separando desarrollo y producción.
- Errores encontrados y corregidos.
- Resultados de las pruebas, estado del aislamiento, estado visual e integraciones.
- Pendientes y flujos no verificados.
