import { useCallback, useEffect, useState } from "react";

/** Per-user localStorage state synced across tabs. */
export function useStored<T>(key: string, initial: T) {
  const [v, setV] = useState<T>(initial);
  useEffect(() => {
    const read = () => {
      try { const raw = localStorage.getItem(key); setV(raw ? (JSON.parse(raw) as T) : initial); } catch { setV(initial); }
    };
    read();
    const on = (e: StorageEvent) => e.key === key && read();
    const local = (e: Event) => (e as CustomEvent).detail === key && read();
    window.addEventListener("storage", on);
    window.addEventListener("vx-store", local);
    return () => { window.removeEventListener("storage", on); window.removeEventListener("vx-store", local); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  const set = useCallback((next: T) => {
    if (next === null) localStorage.removeItem(key); else localStorage.setItem(key, JSON.stringify(next));
    window.dispatchEvent(new CustomEvent("vx-store", { detail: key }));
  }, [key]);
  return [v, set] as const;
}
export function useNow(ms = 250) {
  const [n, setN] = useState(() => Date.now());
  useEffect(() => { const t = setInterval(() => setN(Date.now()), ms); return () => clearInterval(t); }, [ms]);
  return n;
}
export const focusKey = (uid: string) => `vx-focus:${uid}`;
export const timerKey = (uid: string) => `vx-timer:${uid}`;

/** Starts a focus session; asks before replacing an existing one (one session per user). */
export function startFocusSession(uid: string, session: import("@/lib/focus-timer").FocusSession) {
  const key = focusKey(uid);
  if (localStorage.getItem(key) && !window.confirm("Ya tienes una sesión de Focus activa. ¿Reemplazarla?")) return false;
  localStorage.setItem(key, JSON.stringify(session));
  window.dispatchEvent(new CustomEvent("vx-store", { detail: key }));
  return true;
}
