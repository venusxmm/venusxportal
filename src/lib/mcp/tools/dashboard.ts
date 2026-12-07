import { defineTool } from "@lovable.dev/mcp-js";
import { agencyDate } from "@/lib/task-executions";
import { summarize } from "@/lib/finance";
import { ok, supabaseForUser, workspaceField, wsClient } from "../supabase";
import { z } from "zod";
import { agenda, dateSchema, toExecutionJson } from "../tasks";

export default defineTool({
  name: "get_dashboard_summary",
  title: "Dashboard summary",
  description:
    "Task counts for a day plus Finance figures matching the Finance page (when your role allows): month totals (revenue = net after OnlyFans fees incl. pending, creator/agency shares, expenses, agency net profit, pending, gross/fees) and all-time outstanding creator balance.",
  inputSchema: { ...workspaceField, date: dateSchema.optional(), creator_id: z.string().uuid().optional().describe("Limit finance to one creator") },
  annotations: { readOnlyHint: true },
  handler: async ({ workspace, date, creator_id }, ctx) => {
    const sb = (await wsClient(ctx, workspace));
    const day = date ?? agencyDate();
    const rows = (await agenda(sb, day)).map(toExecutionJson);
    const open = rows.filter((r) => !["done", "skipped", "cancelled"].includes(r.status));
    const month = day.slice(0, 7);
    let q = sb
      .from("transactions")
      .select("kind, amount, gross_amount, fee_amount, external_status, currency, agency_share_pct, deduct_from_agency_cut, archived_at, occurred_on, creator_id")
      .is("archived_at", null)
      .limit(5000);
    if (creator_id) q = q.eq("creator_id", creator_id);
    const { data: all } = await q;
    const rowsAll = all ?? [];
    const monthRows = rowsAll.filter((r) => r.occurred_on >= `${month}-01` && r.occurred_on <= `${month}-31`);
    const cents = (n: number | null) => Math.round(Number(n ?? 0) * 100);
    const finance = summarize(monthRows as never).map((s) => {
      const cur = monthRows.filter((r) => r.currency === s.currency && r.kind === "revenue");
      const life = summarize(rowsAll.filter((r) => r.currency === s.currency) as never)[0];
      return {
        ...s,
        pending: cur.filter((r) => r.external_status === "pending").reduce((a, r) => a + cents(r.amount), 0) / 100,
        gross: cur.reduce((a, r) => a + cents(r.gross_amount ?? r.amount), 0) / 100,
        onlyfans_fees: cur.reduce((a, r) => a + cents(r.fee_amount), 0) / 100,
        outstanding_creator_balance_all_time: life?.creatorBalance ?? 0,
      };
    });
    return ok({
      date: day,
      tasks: {
        total: rows.length,
        open: open.length,
        overdue: open.filter((r) => r.overdue).length,
        critical: open.filter((r) => r.priority === "critical").length,
        completed: rows.filter((r) => r.status === "done").length,
      },
      finance_month: month,
      finance: JSON.parse(JSON.stringify(finance)) as { [k: string]: string | number | null }[],
    });
  },
});
