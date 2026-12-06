# VenusX Portal — Multiagencia completa (VenusX + Solstice)

## Estado actual (verificado)
- Ya aplicado: tablas `workspaces` (VenusX, Solstice), `workspace_members` (7 miembros copiados a VenusX con sus estados revocado/eliminado), `platform_admins` (vacía) y `workspace_id` en 13 tablas operativas, todas las filas existentes = VenusX. VenusX funciona igual; el aislamiento todavía no se aplica.
- Pendiente: permisos por agencia, funciones, trabajos automáticos, MCP, interfaz, branding y pruebas.

## Fase 2 — Permisos y aislamiento en base de datos
- Funciones nuevas con agencia explícita: `is_ws_member(ws)`, `has_role_ws(uid, role, ws)`, `has_area_ws`, `is_executive_ws(ws)`, `is_platform_admin()`. La agencia se toma siempre de la fila, nunca del cliente.
- Las funciones actuales (`is_executive`, `has_role`, `has_area`, `is_active_member`, `can_access_creator`, `can_see_task`, `is_own_creator`) pasan a evaluar la agencia activa de la sesión (`profiles.active_workspace_id`, solo cambiable por RPC `set_active_workspace` que valida membresía), para no reescribir los ~89 policies de golpe y mantener VenusX intacto.
- Todas las políticas añaden `workspace_id = active_workspace()`; tablas hijas (ejecuciones, revisiones, comentarios, eventos, asignaciones, datos privados, daily_log_tasks) heredan por su padre, con triggers que rechazan vínculos entre agencias y fijan `workspace_id` al insertar.
- RPCs revisadas: task_agenda, save_task_configuration, materialize, creator_portal_*, daily logs, finanzas/payouts, Trash/restore/purge, invitaciones, revocación/eliminación (por membresía, sin tocar la cuenta global ni la otra agencia), protección del último Executive por agencia.
- Solstice: crea sus propios 6 bloques horarios iniciales; sin repartos por defecto (porcentaje obligatorio por creadora).
- Archivos privados: rutas con prefijo de agencia validado en políticas de almacenamiento.

## Fase 3 — Trabajos, integraciones y MCP
- Venuz sync y recordatorios push filtran por agencia; Venuz queda solo en VenusX, Solstice muestra "No conectado".
- MCP `/mcp`: por defecto VenusX; parámetro opcional `workspace`, validado contra membresía y rol de esa agencia.

## Fase 4 — Interfaz
- Tras login: una agencia → entra directo; ambas → pantalla de selección con ambos logos (se muestra en cada login nuevo, se conserva al recargar); ninguna → acceso restringido.
- Selector discreto junto al logo del sidebar solo para miembros de ambas.
- `useMe` y todas las query keys incluyen la agencia; al cambiar se cancelan consultas, se limpia caché y se reinician Focus/Timer por usuario+agencia.
- Team & Access: casillas VenusX Portal / Solstice Portal; roles y áreas por agencia; gestión entre agencias solo para platform admin. Invitaciones con agencia.

## Fase 5 — Branding Solstice
- Tokens en `src/styles.css` bajo `[data-workspace="solstice"]` con la paleta indicada; logo subido como logo, favicon y títulos; colores semánticos sin cambios; escritorio y móvil.

## Fase 6 — Validación
- Cuentas temporales aisladas: solo VenusX, solo Solstice, ambas, ninguna, revocada, roles distintos por agencia.
- Intentos de acceso cruzado por URL, IDs, RLS, RPC y servidor; CRUD + Trash; recurrencias, finanzas, logs, notificaciones; portal de creadoras; branding desktop/móvil; build y tests. Se eliminan los datos de prueba al final.

## Pregunta abierta
- ¿Qué cuenta recibe el permiso global de administración entre agencias? (por defecto: ninguna hasta que lo confirmes).

## Estimación
- Unos 12–18 créditos en total, por fases seguras.
