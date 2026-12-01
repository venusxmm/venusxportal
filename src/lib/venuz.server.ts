// Server-only Venuz v2 client + sync. Never import from client code.
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { syncDateFrom, toLedgerRow, type VenuzTxn } from "@/lib/venuz";

const BASE = "https://open.venuz.ai/v2";
const MAX_PAGES_PER_ACCOUNT = 60;

export class VenuzError extends Error {
  constructor(public code: string, message: string) {
    super(message);
  }
}

function key() {
  const k = process.env["VENUZ_API_KEY"];
  if (!k) throw new VenuzError("missing_key", "Venuz API key is not configured.");
  return k;
}

async function call<T>(path: string, attempt = 0): Promise<T> {
  const res = await fetch(BASE + path, { headers: { Authorization: `Bearer ${key()}`, Accept: "application/json" } });
  if (res.status === 429 && attempt < 3) {
    const wait = Math.min(Number(res.headers.get("retry-after")) || 2, 10);
    await new Promise((r) => setTimeout(r, wait * 1000));
    return call<T>(path, attempt + 1);
  }
  const body = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  if (!res.ok) {
    const err = (body["error"] ?? {}) as { code?: string; message?: string };
    const code = err.code ?? (typeof body["error"] === "string" ? body["error"] : `http_${res.status}`);
    console.error("Venuz API error", res.status, code);
    throw new VenuzError(code, res.status === 401 ? "Venuz key is invalid or expired." : `Venuz request failed (${code}).`);
  }
  return body as T;
}

export type VenuzAccount = { id: string; name: string; username: string | null; state: string };

export async function venuzStatus() {
  if (!process.env["VENUZ_API_KEY"]) return { configured: false as const };
  const who = await call<{ key: { mode: string; name: string; expires_at: string | null }; scopes: string[]; agency?: { name?: string } }>("/whoami");
  const list = await call<{ data: { id: string; name: string; username?: string | null; connection?: { state: string } }[] }>("/accounts");
  const accounts: VenuzAccount[] = (list.data ?? []).map((a) => ({
    id: a.id, name: a.name, username: a.username ?? null, state: a.connection?.state ?? "unknown",
  }));
  return {
    configured: true as const,
    mode: who.key.mode,
    keyName: who.key.name,
    expiresAt: who.key.expires_at,
    hasAnalytics: who.scopes.includes("analytics:read"),
    hasAccounts: who.scopes.includes("accounts:read"),
    accounts,
  };
}

export async function runVenuzSync(trigger: "manual" | "cron", actor: string | null) {
  const { data: runId, error: lockErr } = await supabaseAdmin.rpc("venuz_begin_sync", { _trigger: trigger, _actor: actor as string });
  if (lockErr) throw new Error(lockErr.message);
  if (!runId) return { skipped: true as const, reason: "Another sync is already running." };
  const totals = { inserted: 0, updated: 0, voided: 0, fetched: 0 };
  const finish = async (ok: boolean, error: string | null) => {
    await supabaseAdmin.from("integration_sync_runs").update({ finished_at: new Date().toISOString(), ok, error, ...totals }).eq("id", runId);
  };
  try {
    const who = await call<{ key: { mode: string }; scopes: string[] }>("/whoami");
    if (!who.scopes.includes("analytics:read")) throw new VenuzError("scope", "Venuz key lacks analytics:read permission.");
    const dryRun = who.key.mode !== "live" || key().startsWith("vzk_test_");
    const { data: maps } = await supabaseAdmin
      .from("onlymonster_accounts").select("id,creator_id,agency_share_pct,last_synced_at")
      .eq("platform", "venuz").not("creator_id", "is", null);
    const now = new Date();
    for (const m of maps ?? []) {
      const dateFrom = syncDateFrom(m.last_synced_at, now);
      let cursor: string | null = null;
      for (let page = 0; page < MAX_PAGES_PER_ACCOUNT; page++) {
        const q: string = `/accounts/${m.id}/analytics/transactions?date_from=${dateFrom}${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ""}`;
        const res: { data: VenuzTxn[]; next_cursor: string | null } = await call(q);
        const rows = (res.data ?? []).map((t: VenuzTxn) => toLedgerRow(t, m.id, m.creator_id!, m.agency_share_pct));
        totals.fetched += rows.length;
        if (rows.length && !dryRun) {
          const { data: r, error } = await supabaseAdmin.rpc("venuz_upsert_transactions", { _rows: rows as never });
          if (error) throw new Error(error.message);
          const c = r as { inserted: number; updated: number; voided: number };
          totals.inserted += c.inserted; totals.updated += c.updated; totals.voided += c.voided;
        }
        cursor = res.next_cursor;
        if (!cursor) break;
      }
      if (!dryRun && !cursor) await supabaseAdmin.from("onlymonster_accounts").update({ last_synced_at: now.toISOString() }).eq("id", m.id);
    }
    await finish(true, dryRun ? "Test key: dry run, nothing written to the ledger." : null);
    await supabaseAdmin.from("audit_events").insert({ actor_id: actor, entity: "venuz_sync", entity_id: runId, action: "sync", details: { trigger, dryRun, ...totals } });
    return { skipped: false as const, dryRun, ...totals };
  } catch (e) {
    const msg = e instanceof Error ? e.message : "Sync failed.";
    await finish(false, msg);
    return { skipped: false as const, failed: true, error: msg, ...totals };
  }
}
