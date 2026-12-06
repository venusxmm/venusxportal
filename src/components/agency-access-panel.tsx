import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { SOLSTICE_WORKSPACE_ID, VENUSX_WORKSPACE_ID } from "@/lib/workspace";
import { useI18n } from "@/lib/i18n";
import { toast } from "sonner";

type Row = { user_id: string; name: string | null; email: string | null; access: Record<string, boolean> };
const COLS = [
  { slug: "venusx", id: VENUSX_WORKSPACE_ID, label: "VenusX Portal" },
  { slug: "solstice", id: SOLSTICE_WORKSPACE_ID, label: "Solstice Portal" },
];

/** Cross-agency access. Only platform admins see it; the backend enforces the same rule. */
export function AgencyAccessPanel() {
  const { t } = useI18n();
  const qc = useQueryClient();
  const admin = useQuery({
    queryKey: ["platform-admin"],
    queryFn: async () => {
      const { data, error } = await supabase.rpc("is_platform_admin");
      if (error) throw error;
      return Boolean(data);
    },
  });
  const matrix = useQuery({
    queryKey: ["workspace-access-matrix"],
    enabled: admin.data === true,
    queryFn: async () => {
      const { data, error } = await supabase.rpc("workspace_access_matrix");
      if (error) throw error;
      return (data as unknown as Row[]) ?? [];
    },
  });
  const toggle = useMutation({
    mutationFn: async (v: { user_id: string; ws: string; on: boolean }) => {
      if (!v.on && !window.confirm(t("Remove this person's access to this agency? Their account and other agency access stay intact."))) return;
      const { error } = await supabase.rpc("set_workspace_access", { _user_id: v.user_id, _workspace_id: v.ws, _enabled: v.on });
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["workspace-access-matrix"] }),
    onError: (e: Error) => toast.error(e.message),
  });
  if (admin.data !== true) return null;
  return (
    <section className="mt-8 rounded-lg border bg-card p-4">
      <h2 className="text-sm font-semibold uppercase tracking-widest">{t("Agency access")}</h2>
      <p className="mb-4 text-xs text-muted-foreground">{t("Roles and work areas are managed separately inside each agency.")}</p>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[520px] text-sm">
          <thead className="text-left text-xs uppercase tracking-widest text-muted-foreground">
            <tr><th className="p-2">{t("Person")}</th>{COLS.map((c) => <th key={c.slug} className="p-2">{c.label}</th>)}</tr>
          </thead>
          <tbody>
            {(matrix.data ?? []).map((r) => (
              <tr key={r.user_id} className="border-t">
                <td className="p-2"><div className="font-medium">{r.name ?? r.email}</div><div className="text-xs text-muted-foreground">{r.email}</div></td>
                {COLS.map((c) => (
                  <td key={c.slug} className="p-2">
                    <input
                      type="checkbox"
                      aria-label={`${c.label} ${r.name ?? r.email ?? ""}`}
                      checked={Boolean(r.access[c.slug])}
                      disabled={toggle.isPending}
                      onChange={(e) => toggle.mutate({ user_id: r.user_id, ws: c.id, on: e.target.checked })}
                      className="h-4 w-4 accent-[var(--primary)]"
                    />
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
