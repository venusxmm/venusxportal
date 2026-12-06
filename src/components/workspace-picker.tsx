import { BRAND, type Workspace } from "@/lib/workspace";
import { useI18n } from "@/lib/i18n";

export function WorkspacePicker({ workspaces, onPick, busy }: { workspaces: Workspace[]; onPick: (w: Workspace) => void; busy: boolean }) {
  const { t } = useI18n();
  return (
    <div className="flex min-h-screen items-center justify-center bg-[#08070B] p-6">
      <div className="w-full max-w-2xl">
        <p className="mb-8 text-center text-xs uppercase tracking-[0.35em] text-white/60">{t("Choose your workspace")}</p>
        <div className="grid gap-4 sm:grid-cols-2">
          {workspaces.map((w) => {
            const b = BRAND[w.slug];
            const sol = w.slug === "solstice";
            return (
              <button
                key={w.id}
                disabled={busy}
                onClick={() => onPick(w)}
                className={
                  "group flex flex-col items-center gap-4 rounded-xl border p-8 transition-colors disabled:opacity-60 " +
                  (sol
                    ? "border-[#8954D5]/30 bg-[#130E1C] hover:border-[#B78AF4]"
                    : "border-[oklch(0.8_0.14_85/0.25)] bg-[oklch(0.17_0_0)] hover:border-[oklch(0.8_0.14_85)]")
                }
              >
                <img src={b.logo} alt="" className="h-20 w-20 rounded-full object-cover" />
                <span className={"text-center text-sm font-semibold uppercase tracking-[0.25em] " + (sol ? "text-[#EBC18E]" : "text-[oklch(0.8_0.14_85)]")}>
                  {b.name}
                </span>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
