import { defineTool } from "@lovable.dev/mcp-js";
import { z } from "zod";
import { agencyDate } from "@/lib/task-executions";
import { fail, ok, supabaseForUser, workspaceField, wsClient } from "../supabase";
import { dateSchema } from "../tasks";

export default defineTool({
  name: "get_daily_logs",
  title: "Daily Logs",
  description: "Read Daily Logs for a Bogotá date (default today). Executives see the team; others only their own (enforced by the portal).",
  inputSchema: { ...workspaceField, date: dateSchema.optional(), user_id: z.string().uuid().optional() },
  annotations: { readOnlyHint: true, idempotentHint: true, openWorldHint: false },
  handler: async ({ workspace, date, user_id }, ctx) => {
    const sb = (await wsClient(ctx, workspace));
    let q = sb
      .from("daily_logs")
      .select("user_id, log_date, status, work_completed, accomplishments, blockers, next_priorities, creator_id, area, submitted_at, edited_at")
      .eq("log_date", date ?? agencyDate())
      .limit(200);
    if (user_id) q = q.eq("user_id", user_id);
    const { data, error } = await q;
    if (error) fail(error.message);
    return ok({ date: date ?? agencyDate(), logs: (data ?? []).map((l) => ({ ...l, area: l.area ?? null })) });
  },
});
