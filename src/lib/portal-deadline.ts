/** Spanish (default) or English relative deadline label for the creator portal (dates are Bogotá YYYY-MM-DD). */
export function deadlineLabel(date: string, today: string, locale: "es" | "en" = "es") {
  const days = Math.round((Date.parse(date + "T00:00:00Z") - Date.parse(today + "T00:00:00Z")) / 86400000);
  const tone: "late" | "today" | "soon" | "later" = days < 0 ? "late" : days === 0 ? "today" : days <= 2 ? "soon" : "later";
  const rel = locale === "en"
    ? days < 0
      ? `Overdue by ${-days} ${days === -1 ? "day" : "days"}`
      : days === 0 ? "Today" : days === 1 ? "Tomorrow" : `Due in ${days} days`
    : days < 0
      ? `Vencida hace ${-days} ${days === -1 ? "día" : "días"}`
      : days === 0 ? "Hoy" : days === 1 ? "Mañana" : `Vence en ${days} días`;
  const full = new Date(date + "T00:00:00Z").toLocaleDateString(locale === "en" ? "en-US" : "es-CO", {
    weekday: "long", day: "numeric", month: "long", timeZone: "UTC",
  });
  return { days, rel, full: full.charAt(0).toUpperCase() + full.slice(1), tone };
}
