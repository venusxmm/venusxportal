// App-wide English/Spanish switcher. English source strings are the keys; Spanish lives in locales/es.ts.
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { supabase } from "@/integrations/supabase/client";
import { translate, type Locale } from "@/lib/i18n-core";

export type { Locale };

const STORAGE_KEY = "venusx.locale";

type Ctx = {
  locale: Locale;
  /** True once the user (or their saved profile) chose a language. */
  chosen: boolean;
  setLocale: (l: Locale, opts?: { persist?: boolean }) => void;
  t: (key: string, vars?: Record<string, string | number>) => string;
  /** Formats a date in Bogotá time for the current language. Values never change, only wording. */
  fmtDate: (d: string | Date, opts?: Intl.DateTimeFormatOptions) => string;
};

const I18nContext = createContext<Ctx | null>(null);

const isLocale = (v: unknown): v is Locale => v === "en" || v === "es";

export function I18nProvider({ children }: { children: ReactNode }) {
  const [locale, setLocaleState] = useState<Locale>("en");
  const [chosen, setChosen] = useState(false);

  useEffect(() => {
    const stored = window.localStorage.getItem(STORAGE_KEY);
    if (isLocale(stored)) {
      setLocaleState(stored);
      setChosen(true);
    }
    const loadSaved = async () => {
      const { data: s } = await supabase.auth.getSession();
      if (!s.session) return;
      const { data } = await supabase.rpc("get_my_locale");
      if (isLocale(data)) {
        setLocaleState(data);
        setChosen(true);
        window.localStorage.setItem(STORAGE_KEY, data);
      }
    };
    void loadSaved();
    const { data: sub } = supabase.auth.onAuthStateChange((event) => {
      if (event === "SIGNED_IN") void loadSaved();
    });
    return () => sub.subscription.unsubscribe();
  }, []);

  useEffect(() => {
    document.documentElement.lang = locale;
  }, [locale]);

  const setLocale = useCallback((l: Locale, opts?: { persist?: boolean }) => {
    setLocaleState(l);
    if (opts?.persist === false) return;
    setChosen(true);
    window.localStorage.setItem(STORAGE_KEY, l);
    void supabase.auth.getSession().then(({ data }) => {
      if (data.session) void supabase.rpc("set_my_locale", { _locale: l });
    });
  }, []);

  const value = useMemo<Ctx>(
    () => ({
      locale,
      chosen,
      setLocale,
      t: (key, vars) => translate(locale, key, vars),
      fmtDate: (d, opts) =>
        new Intl.DateTimeFormat(locale === "es" ? "es-CO" : "en-US", {
          timeZone: "America/Bogota",
          ...(opts ?? { dateStyle: "medium" }),
        }).format(typeof d === "string" ? new Date(d.length === 10 ? `${d}T12:00:00-05:00` : d) : d),
    }),
    [locale, chosen, setLocale],
  );
  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

const fallback: Ctx = {
  locale: "en",
  chosen: false,
  setLocale: () => {},
  t: (key, vars) => translate("en", key, vars),
  fmtDate: (d) => String(d),
};

export function useI18n(): Ctx {
  return useContext(I18nContext) ?? fallback;
}

export function LanguageSwitcher({ className }: { className?: string }) {
  const { locale, setLocale, t } = useI18n();
  return (
    <div role="group" aria-label={t("Language")} className={`inline-flex overflow-hidden rounded-md border border-sidebar-border text-[11px] font-medium ${className ?? ""}`}>
      {(["en", "es"] as const).map((l) => (
        <button
          key={l}
          type="button"
          aria-pressed={locale === l}
          onClick={() => setLocale(l)}
          className={locale === l ? "bg-gold/15 px-2 py-1 text-gold" : "px-2 py-1 text-muted-foreground hover:text-gold"}
        >
          {l === "en" ? "EN" : "ES"}
        </button>
      ))}
    </div>
  );
}
