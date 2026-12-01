import { useEffect, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { addMinutes, fmt, pause, remaining, start, urgency, type FocusSession } from "@/lib/focus-timer";
import { focusKey, useNow, useStored } from "./focus-store";

/** Immersive focus overlay; one session per user, restored after reload. Never completes automatically. */
export function FocusMode({ userId }: { userId: string }) {
  const [s, set] = useStored<FocusSession | null>(focusKey(userId), null);
  const now = useNow(250);
  const qc = useQueryClient();
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (!s) return;
    const k = (e: KeyboardEvent) => e.key === "Escape" && set(null);
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, [s, set]);
  if (!s) return null;
  const left = remaining(s, now);
  const u = urgency(s, now);
  const frac = Math.max(0, Math.min(1, left / s.durationMs));
  const R = 110, C = 2 * Math.PI * R;
  const running = s.clock.startedAt != null;
  const complete = async () => {
    setBusy(true);
    const t = s.task;
    const { error } = t.projected && t.scheduled_date
      ? await supabase.rpc("task_future_action", { _task_id: t.task_id, _date: t.scheduled_date, _action: "complete" })
      : await supabase.rpc("task_execution_action", { _id: t.id, _action: "complete" });
    setBusy(false);
    if (error) return void toast.error(error.message);
    qc.invalidateQueries({ queryKey: ["tasks"] });
    toast.success("¡Tarea completada!", { action: { label: "Add to today's log", onClick: () => { window.location.assign("/daily-logs"); } } });
    set(null);
  };
  const ring = u === "calm" ? "var(--color-gold)" : "var(--color-destructive)";
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-background/80 p-4 backdrop-blur-md" role="dialog" aria-label="Modo Focus">
      <div className="w-full max-w-md rounded-2xl border border-gold/30 bg-card p-6 text-center shadow-2xl">
        <p className="text-xs uppercase tracking-[0.3em] text-gold">VenusX Focus</p>
        <div className={"relative mx-auto my-6 h-64 w-64 " + (u === "final" ? "animate-pulse" : "")}>
          <svg viewBox="0 0 260 260" className="h-full w-full -rotate-90">
            <circle cx="130" cy="130" r={R} fill="none" stroke="var(--color-border)" strokeWidth="10" />
            <circle cx="130" cy="130" r={R} fill="none" stroke={ring} strokeWidth={u === "calm" ? 10 : 14} strokeLinecap="round"
              strokeDasharray={C} strokeDashoffset={C * (1 - frac)} style={{ transition: "stroke-dashoffset 0.25s linear, stroke 0.6s" }} />
          </svg>
          <div className="absolute inset-0 flex flex-col items-center justify-center">
            <span className={"font-mono text-5xl font-bold tabular-nums " + (u === "calm" ? "text-foreground" : "text-destructive")}>
              {u === "over" ? fmt(left, false) : fmt(left, false)}
            </span>
            <span className="mt-1 text-xs text-muted-foreground">{u === "over" ? "Tiempo terminado" : running ? "En foco" : "En pausa"}</span>
          </div>
        </div>
        <h2 className="break-words text-xl font-semibold">{s.task.title}</h2>
        <p className="mt-1 text-xs uppercase text-muted-foreground">{s.task.priority}{s.task.scheduled_date ? ` · ${s.task.scheduled_date}` : ""}</p>
        {u === "over" && (
          <div className="mt-4 flex justify-center gap-2">
            <Button variant="outline" size="sm" onClick={() => set(addMinutes(s, 5))}>+5 min</Button>
            <Button variant="outline" size="sm" onClick={() => set(addMinutes(s, 15))}>+15 min</Button>
          </div>
        )}
        <div className="mt-6 grid grid-cols-3 gap-2">
          <Button variant="outline" className="min-h-11" onClick={() => set({ ...s, clock: running ? pause(s.clock, Date.now()) : start(s.clock, Date.now()) })}>
            {running ? "Pausar" : u === "over" ? "Continuar" : "Reanudar"}
          </Button>
          <Button variant="outline" className="min-h-11" onClick={() => set(null)}>Finalizar</Button>
          <Button className="min-h-11" disabled={busy} onClick={() => void complete()}>Completar</Button>
        </div>
      </div>
    </div>
  );
}
