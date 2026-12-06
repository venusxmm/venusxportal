import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

async function assertExec(supabase: { rpc: (fn: "is_executive") => PromiseLike<{ data: boolean | null }> }) {
  const { data } = await supabase.rpc("is_executive");
  if (!data) throw new Error("Only executives can manage the Venuz connection.");
  // The Venuz connection belongs to VenusX only; other agencies are never synced from it.
  const ws = await (supabase as unknown as { rpc: (fn: "active_workspace") => PromiseLike<{ data: string | null }> }).rpc("active_workspace");
  if (ws.data !== "00000000-0000-0000-0000-00000000a001") throw new Error("Venuz is not connected for this workspace.");
}

export const getVenuzStatus = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await assertExec(context.supabase);
    const { venuzStatus, VenuzError } = await import("@/lib/venuz.server");
    try {
      return { ...(await venuzStatus()), error: null as string | null };
    } catch (e) {
      return { configured: true as const, error: e instanceof VenuzError ? e.message : "Could not reach Venuz.", accounts: [] };
    }
  });

export const syncVenuzNow = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await assertExec(context.supabase);
    const { runVenuzSync } = await import("@/lib/venuz.server");
    return runVenuzSync("manual", context.userId);
  });

export const setVenuzMapping = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) =>
    z.object({
      account_id: z.string().uuid(),
      name: z.string().max(200).nullable(),
      username: z.string().max(200).nullable(),
      creator_id: z.string().uuid().nullable(),
      agency_share_pct: z.number().min(0).max(100).nullable(),
    }).parse(d),
  )
  .handler(async ({ data, context }) => {
    await assertExec(context.supabase);
    if (!data.creator_id) {
      const { error } = await context.supabase.from("onlymonster_accounts").delete().eq("id", data.account_id).eq("platform", "venuz");
      if (error) throw new Error(error.message);
      return { ok: true };
    }
    const { error } = await context.supabase.from("onlymonster_accounts").upsert({
      id: data.account_id, platform: "venuz", platform_account_id: data.account_id, name: data.name,
      username: data.username, creator_id: data.creator_id, agency_share_pct: data.agency_share_pct, currency: "USD",
    });
    if (error) throw new Error(error.code === "23505" ? "That creator is already linked to another Venuz account." : error.message);
    return { ok: true };
  });
