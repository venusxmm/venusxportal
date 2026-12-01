// Pure translation lookup (tested in src/lib/i18n-core.test.ts).
import { es } from "@/lib/locales/es";

export type Locale = "en" | "es";

export function translate(locale: Locale, key: string, vars?: Record<string, string | number>): string {
  let s = locale === "es" ? (es[key] ?? key) : key;
  if (vars) for (const [k, v] of Object.entries(vars)) s = s.split(`{${k}}`).join(String(v));
  return s;
}
