import { queryOptions, useQuery, type QueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import solsticeLogo from "@/assets/solstice-logo.png.asset.json";

export const VENUSX_WORKSPACE_ID = "00000000-0000-0000-0000-00000000a001";
export const SOLSTICE_WORKSPACE_ID = "00000000-0000-0000-0000-00000000a002";

export type WorkspaceSlug = "venusx" | "solstice";
export interface Workspace { id: string; slug: WorkspaceSlug; name: string }

export const BRAND: Record<WorkspaceSlug, { name: string; short: string; logo: string; favicon: string; title: string }> = {
  venusx: { name: "VenusX", short: "VenusX", logo: "/venusx-logo.jpeg", favicon: "/favicon.png", title: "VenusX Portal" },
  solstice: { name: "Solstice Private Management", short: "Solstice", logo: solsticeLogo.url, favicon: "/solstice-favicon.png", title: "Solstice Portal" },
};

const CHOSEN_KEY = "vx-workspace-chosen";

export const workspacesQuery = queryOptions({
  queryKey: ["workspaces"],
  queryFn: async () => {
    const [list, active] = await Promise.all([supabase.rpc("my_workspaces"), supabase.rpc("active_workspace")]);
    if (list.error) throw list.error;
    if (active.error) throw active.error;
    const workspaces = (list.data as unknown as Workspace[]) ?? [];
    const current = workspaces.find((w) => w.id === active.data) ?? workspaces[0] ?? null;
    return { workspaces, current };
  },
});

export const useWorkspaces = () => useQuery(workspacesQuery);

export function workspaceChosenThisSession(): boolean {
  try { return sessionStorage.getItem(CHOSEN_KEY) === "1"; } catch { return true; }
}
export function forgetWorkspaceChoice() {
  try { sessionStorage.removeItem(CHOSEN_KEY); } catch { /* storage blocked */ }
}

/** Switch agency: persist server-side, then drop every cached query so nothing from the previous agency is shown. */
export async function switchWorkspace(qc: QueryClient, id: string) {
  await qc.cancelQueries();
  const { error } = await supabase.rpc("set_active_workspace", { _workspace_id: id });
  if (error) throw error;
  try { sessionStorage.setItem(CHOSEN_KEY, "1"); } catch { /* storage blocked */ }
  await qc.resetQueries();
}

/** Apply agency branding tokens, tab title and favicon. */
export function applyBranding(slug: WorkspaceSlug) {
  const root = document.documentElement;
  root.dataset["workspace"] = slug;
  const b = BRAND[slug];
  document.title = b.title;
  let link = document.querySelector<HTMLLinkElement>("link[rel~='icon']");
  if (!link) { link = document.createElement("link"); link.rel = "icon"; document.head.appendChild(link); }
  link.href = b.favicon;
}

/** Local timer/focus keys: VenusX keeps the original per-user key so existing sessions survive. */
export function scopedUserKey(userId: string, slug: WorkspaceSlug) {
  return slug === "venusx" ? userId : `${userId}:${slug}`;
}
