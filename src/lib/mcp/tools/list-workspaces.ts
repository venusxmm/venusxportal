import { defineTool } from "@lovable.dev/mcp-js";
import { fail, ok, supabaseForUser } from "../supabase";

export default defineTool({
  name: "list_workspaces",
  title: "List agencies",
  description: "List the agencies (venusx, solstice) the signed-in user can act in. Pass the slug as `workspace` to other tools.",
  inputSchema: {},
  annotations: { readOnlyHint: true, idempotentHint: true, openWorldHint: false },
  handler: async (_a, ctx) => {
    const { data, error } = await supabaseForUser(ctx).rpc("my_workspaces");
    if (error) fail(error.message);
    const workspaces = ((data as { slug: string; name: string }[] | null) ?? []).map((w) => ({ slug: w.slug, name: w.name }));
    return ok({ workspaces });
  },
});
