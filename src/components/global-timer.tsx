import { Pause, Play, RotateCcw } from "lucide-react";
import { elapsed, fmt, idle, pause, start, type Clock } from "@/lib/focus-timer";
import { timerKey, useNow, useStored } from "./focus-store";

export function GlobalTimer({ userId }: { userId: string }) {
  const [c, set] = useStored<Clock>(timerKey(userId), idle());
  const now = useNow(500);
  const clock = new Date(now).toLocaleTimeString("es-CO", { timeZone: "America/Bogota", hour: "numeric", minute: "2-digit" });
  const btn = "rounded p-1 text-muted-foreground hover:text-gold";
  return (
    <div className="flex items-center gap-2 rounded-md border border-gold/30 bg-card px-2 py-1 text-xs" aria-label="Cronómetro">
      <span className="whitespace-nowrap text-muted-foreground">{clock}</span>
      <span className="font-mono text-sm font-semibold tabular-nums text-destructive">{fmt(elapsed(c, now))}</span>
      {c.startedAt != null ? (
        <button className={btn} aria-label="Pausar cronómetro" onClick={() => set(pause(c, Date.now()))}><Pause className="h-3.5 w-3.5" /></button>
      ) : (
        <button className={btn} aria-label="Iniciar cronómetro" onClick={() => set(start(c, Date.now()))}><Play className="h-3.5 w-3.5" /></button>
      )}
      <button className={btn} aria-label="Reiniciar cronómetro" onClick={() => set(idle())}><RotateCcw className="h-3.5 w-3.5" /></button>
    </div>
  );
}
