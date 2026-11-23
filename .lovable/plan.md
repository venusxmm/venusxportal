# VenusX Focus — Cronómetro global, duración estimada y Focus Mode

## 1. Archivos
- **Nuevo** `src/lib/focus-timer.ts`: lógica pura (tiempo transcurrido/restante desde timestamps, pausa/reanudar, estado de urgencia) + tests.
- **Nuevo** `src/components/global-timer.tsx`: widget compacto (hora local Bogotá + `HH:MM:SS` rojo + Iniciar/Pausar/Reiniciar).
- **Nuevo** `src/components/focus-mode.tsx`: overlay inmersivo con círculo de progreso SVG (sin librerías).
- `src/routes/_authenticated/route.tsx`: montar el widget en el encabezado/barra lateral solo para roles administrativos (no en Mi Portal de creadoras) y montar el overlay de Focus una sola vez.
- `src/routes/_authenticated/tasks.tsx`: campo opcional "Duración estimada" (chips 15/30/45/60 + minutos personalizados) en crear/editar, etiqueta discreta "⏱ 30 min" en tarjetas, y acción **Iniciar Focus** en el menú/detalle de la tarea. Nada más cambia en esta pantalla.
- **Migración pequeña**: columna opcional `estimated_minutes` (1–600) en la tarea + función `set_task_estimate` (mismos permisos de edición actuales: solo Executive). No toca deadlines, horarios, bloques, ejecuciones, orden ni el guardado actual de tareas.

## 2. Timers y persistencia
- Todo basado en timestamps reales: `startedAt`, `accumulatedMs`, `pausedAt`. El tiempo se calcula como `ahora − startedAt + acumulado`, así no se desajusta al cambiar de pestaña.
- Guardado en el navegador por usuario (clave con su id): sobrevive navegación y recarga; independiente por usuario. Sincroniza entre pestañas con el evento `storage`.
- Cronómetro global y Focus son estados separados.
- Una sola sesión de Focus por usuario: iniciar otra pide confirmar reemplazar la actual.
- Completar tarea desde Focus usa la acción de completar existente (misma regla y permisos); nunca se completa sola.
- Limitación: la sesión vive en ese dispositivo/navegador (no se sincroniza entre computador y celular). Evita tablas y costo extra.

## 3. Cómo se verá el Focus Mode
```text
[ fondo del Portal desenfocado y oscurecido ]
            ┌───────────────────────┐
            │   ◯ círculo rojo/dorado │  se reduce con el tiempo
            │       24:13            │  cuenta regresiva grande
            │  Título de la tarea    │
            │  prioridad · bloque    │
            │ Pausar  Finalizar  ✓Completar │
            └───────────────────────┘
```
- Sin duración: primero pide elegir 15/30/45/60/personalizado (se guarda como estimado si el usuario puede editar; si no, solo para la sesión).
- Últimos 20%: el anillo y los números se vuelven rojos más intensos; último minuto: pulso suave. Sin sonido.
- En cero: **Tiempo terminado** con Completar tarea, +5 / +15 min, o Seguir (cuenta en positivo).
- Esc o "Finalizar enfoque" cierra sin completar.

## 4. Pruebas
- Unitarias: transcurrido con pausa/reanudar, restante tras recarga simulada, +minutos, umbrales de urgencia, una sola sesión.
- Navegador como Executive: crear tarea con 30 min, editar a 45, ver etiqueta; iniciar cronómetro, navegar y recargar (sigue contando); iniciar Focus, pausar, recargar (sigue pausado), llegar a cero, añadir minutos, completar (tarea completada en Tasks).
- Confirmar que Daily Schedule, Board/List/Overdue/Trash, orden y MCP siguen igual (tests existentes de tablero y orden).

## 5. Viabilidad (4 créditos)
- P0 (≈2–3): migración mínima, campo de duración, cronómetro global, Focus funcional.
- P1 (≈1): anillo animado, estados de urgencia y pulido visual.
- Riesgo principal: tasks.tsx es grande; los cambios se limitan a formulario, etiqueta y un botón.
