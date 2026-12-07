# Reparación: usuarios ocultos en Team & Access y acceso a Solstice

## Hallazgos confirmados (producción, solo lectura)

- Ningún usuario fue eliminado: hay 7 cuentas, 7 perfiles, 8 roles, 6 áreas y 9 membresías VenusX con sus IDs y estados originales (ninguna revocada ni eliminada).
- Causa 1 (usuarios "desaparecidos"): la regla restrictiva `workspace profile visibility` de perfiles consulta `workspace_members`, pero esa tabla solo deja leer las membresías propias. Resultado: cada persona solo ve su propio perfil, y Team & Access aparece vacío.
- Ángel (angel.venusx@gmail.com) y Daniela (danilolas2121@gmail.com) ya son Executive en VenusX y Solstice y administradores globales.
- La versión publicada corresponde al último commit (6ade973) y usa la misma base de datos; las llamadas de agencias responden correctamente.
- Causa 2 (Solstice invisible): los dos inicios de sesión de hoy en producción fueron con la cuenta venusxcontact@gmail.com, que solo pertenece a VenusX. Con una sola agencia no se muestra selector. El selector sí debería aparecer con las cuentas de Ángel o Daniela, pero no está comprobado en producción.
- La cabecera oculta en silencio un error al cargar agencias (lista vacía), lo que incumple tu requisito.

## Cambios

1. Respaldo previo: exportar a CSV perfiles, membresías, roles, áreas y administradores globales.
2. Una migración correctiva no destructiva: crear una función auxiliar segura `is_ws_member_of(profile, workspace)` y usarla en la regla de visibilidad de perfiles, en lugar de leer la tabla de membresías directamente. Los perfiles de otras agencias siguen ocultos.
3. Dar a venusxcontact@gmail.com (misma cuenta, mismo ID) membresía activa y rol Executive en Solstice, sin tocar su acceso a VenusX. No recibe permiso global.
4. Mostrar un mensaje de error visible cuando falla la carga de agencias, en lugar de ocultarlo.

## Verificación

- Consultas simulando cada cuenta: un Executive de VenusX ve a los 9 miembros de VenusX; en Solstice ve solo a los miembros de Solstice; una creadora sigue viendo solo su propio perfil.
- Navegador contra la app publicada después de publicar: Team & Access con todos los miembros, y Solstice si la cuenta lo tiene. No tengo las contraseñas de Ángel ni Daniela, así que te diré qué parte del flujo de producción no pude comprobar con sus cuentas.
- Comprobar que el número de tareas, movimientos financieros, creadoras y eventos del historial no cambia.
