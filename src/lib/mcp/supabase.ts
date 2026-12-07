import { createClient } from "@supabase/supabase-js";
import { ToolError, type ToolContext } from "@lovable.dev/mcp-js";
import { z } from "zod";

type RuntimeGlobals = typeof globalThis & {
  process?: { env?: Record<string, string | undefined> };
};

function env(names: string[]): string | undefined {
  const e = (globalThis as RuntimeGlobals).process?.env ?? {};
  for (const n of names) {
    const v = e[n]?.trim();
    if (v) return v;
  }
  return undefined;
}

export const WORKSPACES = { venusx: "00000000-0000-0000-0000-00000000a001", solstice: "00000000-0000-0000-0000-00000000a002" } as const;
export type WorkspaceKey = keyof typeof WORKSPACES;
export const workspaceField = {
  workspace: z.enum(["venusx", "solstice"]).optional().describe("Agency to act in: venusx (default) or solstice."),
};

export function supabaseForUser(ctx: ToolContext, workspace: WorkspaceKey = "venusx") {
  const token = ctx.getToken();
  if (!ctx.isAuthenticated() || !token) throw new ToolError("Not authenticated");
  const url = env(["SUPABASE_URL", "VITE_SUPABASE_URL"]) ?? import.meta.env["VITE_SUPABASE_URL"];
  const key =
    env(["SUPABASE_PUBLISHABLE_KEY", "VITE_SUPABASE_PUBLISHABLE_KEY", "SUPABASE_ANON_KEY"]) ??
    import.meta.env["VITE_SUPABASE_PUBLISHABLE_KEY"];
  if (!url || !key) throw new ToolError("Backend configuration missing");
  return createClient(url, key, {
    // Every request is pinned to one agency; RLS isolates rows by it.
    global: { headers: { Authorization: `Bearer ${token}`, "x-workspace-id": WORKSPACES[workspace] } },
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

/** Client for one agency, after confirming the caller is an active member (never a silent fallback). */
export async function wsClient(ctx: ToolContext, workspace: WorkspaceKey = "venusx") {
  const sb = supabaseForUser(ctx, workspace);
  const { data, error } = await sb.rpc("my_workspaces");
  if (error) throw new ToolError(error.message);
  const ids = ((data as { id: string }[] | null) ?? []).map((w) => w.id);
  if (!ids.includes(WORKSPACES[workspace])) throw new ToolError(`You do not have access to the ${workspace} agency.`);
  return sb;
}

export function fail(message: string): never {
  throw new ToolError(message);
}

export function ok<T extends Record<string, unknown>>(data: T) {
  return { content: [{ type: "text" as const, text: JSON.stringify(data) }], structuredContent: data };
}
