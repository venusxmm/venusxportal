# MCP para Solstice (mismas herramientas que VenusX)

## Estado actual (confirmado)
- El conector MCP fija la agencia VenusX en cada llamada (`src/lib/mcp/supabase.ts`). Grok no puede leer ni escribir nada de Solstice.
- Las 14 herramientas ya respetan los permisos y el aislamiento de la base de datos: solo falta poder elegir la agencia.

## Cambios
1. Añadir a cada herramienta un campo opcional `workspace` con dos valores: `venusx` (por defecto) o `solstice`.
   - Lo que Grok ya hace hoy sigue funcionando igual en VenusX, sin cambios.
2. Antes de cada llamada, comprobar que la persona conectada es miembro activo de esa agencia.
   - Si no lo es, devolver un error claro, nunca otra agencia en silencio.
3. Nueva herramienta de solo lectura `list_workspaces`, que devuelve las agencias a las que la persona tiene acceso.
4. En el resumen financiero de Solstice no aparecen los datos de Venuz, porque Venuz solo está conectado a VenusX. Se muestra el libro contable de Solstice.
5. Actualizar las descripciones de las herramientas para que Grok sepa cuándo indicar Solstice.

## Verificación
- Regenerar el catálogo MCP y confirmar 15 herramientas.
- Pruebas automáticas de la elección de agencia: VenusX por defecto, Solstice si es miembro, rechazo si no lo es.
- Prueba en desarrollo con una cuenta temporal miembro solo de Solstice: crear, listar, completar y mandar a la papelera una tarea en Solstice, y confirmar que pedir VenusX se rechaza. Después borrar los registros temporales.
- Build, tipos y todas las pruebas.

## Límites
- No puedo hacer una llamada real desde Grok. La versión nueva funcionará en Grok después de volver a publicar.
