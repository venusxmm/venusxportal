import { createFileRoute, Link, Outlet, redirect, useNavigate } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { Menu, Settings, X } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useMe, type Me } from "@/lib/me";
import { EmptyState, Loading } from "@/components/portal";
import { cn } from "@/lib/utils";
import { APP_VERSION_LABEL } from "@/lib/version";
import { GlobalTimer } from "@/components/global-timer";
import { FocusMode } from "@/components/focus-mode";
import { LanguageSwitcher, useI18n } from "@/lib/i18n";
import { WorkspacePicker } from "@/components/workspace-picker";
import {
  BRAND,
  applyBranding,
  forgetWorkspaceChoice,
  scopedUserKey,
  switchWorkspace,
  useWorkspaces,
  workspaceChosenThisSession,
  type Workspace,
} from "@/lib/workspace";

export const Route = createFileRoute("/_authenticated")({
  ssr: false,
  beforeLoad: async () => {
    const { data: sessionData, error } = await supabase.auth.getSession();
    if (error || !sessionData.session) {
      throw redirect({ to: "/auth" });
    }
    const { data: isActiveMember, error: memberError } = await supabase.rpc("is_active_member", {
      _user_id: sessionData.session.user.id,
    });
    if (memberError) throw memberError;
    if (!isActiveMember) {
      const { error: signOutError } = await supabase.auth.signOut();
      if (signOutError) throw signOutError;
      throw redirect({ to: "/auth" });
    }
  },
  component: Shell,
});

type NavItem = {
  to: "/dashboard" | "/portal" | "/creators" | "/tasks" | "/daily-logs" | "/finance" | "/team" | "/audit" | "";
  label: string;
  show: (m: Me) => boolean;
  soon?: boolean;
};
const NAV: NavItem[] = [
  { to: "/dashboard", label: "Overview", show: () => true },
  { to: "/portal", label: "My Portal", show: (m) => m.isCreator },
  { to: "/creators", label: "Creators", show: (m) => m.isStaff },
  { to: "/tasks", label: "Tasks", show: (m) => !(m.isCreator && !m.isStaff) },
  { to: "/daily-logs", label: "Daily Logs", show: (m) => m.isStaff },
  { to: "/finance", label: "Finance", show: (m) => m.isExec },
  { to: "/team", label: "Team & Access", show: (m) => m.isExec },
  { to: "/audit", label: "Audit Log", show: (m) => m.isExec },
];

function Shell() {
  const { data: me, isLoading, error } = useMe();
  const ws = useWorkspaces();
  const [switching, setSwitching] = useState(false);
  const [chosen_ws, setChosenWs] = useState(() => workspaceChosenThisSession());
  const [open, setOpen] = useState(false);
  const qc = useQueryClient();
  const navigate = useNavigate();
  const { t, chosen, setLocale } = useI18n();
  // Creators without a saved choice keep the Spanish portal they had before the switcher existed.
  useEffect(() => {
    if (me && me.isCreator && !me.isStaff && !me.isExec && !chosen) setLocale("es", { persist: false });
  }, [me, chosen, setLocale]);

  const current = ws.data?.current ?? null;
  const slug = current?.slug ?? "venusx";
  useEffect(() => {
    applyBranding(slug);
  }, [slug]);

  async function pickWorkspace(w: Workspace) {
    setSwitching(true);
    try {
      await switchWorkspace(qc, w.id);
      setChosenWs(true);
      setOpen(false);
      navigate({ to: "/dashboard", replace: true });
    } finally {
      setSwitching(false);
    }
  }

  async function signOut() {
    forgetWorkspaceChoice();
    await qc.cancelQueries();
    qc.clear();
    await supabase.auth.signOut();
    navigate({ to: "/auth", replace: true });
  }

  if (isLoading || ws.isLoading || switching) return <Loading />;
  const list = ws.data?.workspaces ?? [];
  if (list.length > 1 && !chosen_ws)
    return <WorkspacePicker workspaces={list} onPick={pickWorkspace} busy={switching} />;
  if (ws.error)
    return (
      <EmptyState
        title={t("Agencies could not be loaded")}
        body={ws.error instanceof Error ? ws.error.message : String(ws.error)}
      />
    );
  if (error)
    return (
      <EmptyState
        title={t("Account access could not be resolved")}
        body={`${error.message} ${t("If the issue continues, ask an Executive to review your account and Creator invitation.")}`}
      />
    );
  if (!me) return <Loading />;
  const brand = BRAND[slug];
  const focusKeyId = scopedUserKey(me.id, slug);
  const items = NAV.filter((n) => n.show(me));
  const staff = me.isStaff || me.isExec;

  const nav = (
    <nav className="flex flex-col gap-1 uppercase">
      {items.map((n) =>
        n.soon ? (
          <span
            key={n.label}
            className="flex items-center justify-between rounded-md px-3 py-2 text-sm text-muted-foreground/60"
            title={t("Not available yet")}
          >
            {t(n.label)}
            <span className="text-[10px] uppercase tracking-widest">{t("Soon")}</span>
          </span>
        ) : (
          <Link
            key={n.label}
            to={n.to as "/dashboard"}
            onClick={() => setOpen(false)}
            className="rounded-md px-3 py-2 text-sm text-sidebar-foreground hover:bg-sidebar-accent"
            activeProps={{ className: "bg-sidebar-accent text-gold font-medium" }}
          >
            {t(n.label)}
          </Link>
        ),
      )}
    </nav>
  );

  return (
    <div className="flex min-h-screen">
      <aside
        className={cn(
          "fixed inset-y-0 left-0 z-40 w-64 border-r border-sidebar-border bg-sidebar p-4 transition-transform md:static md:translate-x-0",
          open ? "translate-x-0" : "-translate-x-full",
        )}
      >
        <div className="mb-8 flex items-center gap-3 px-2">
          <img src={brand.logo} alt="" className="h-9 w-9 rounded-full object-cover" />
          <span className="min-w-0 truncate text-lg font-bold uppercase tracking-[0.3em] text-gold-gradient">
            {brand.short}
          </span>
          <button
            className="ml-auto md:hidden"
            onClick={() => setOpen(false)}
            aria-label={t("Close menu")}
          >
            <X className="h-5 w-5" />
          </button>
        </div>
        {list.length > 1 && current && (
          <label className="mb-6 block px-2">
            <span className="sr-only">{t("Workspace")}</span>
            <select
              value={current.id}
              onChange={(e) => {
                const w = list.find((x) => x.id === e.target.value);
                if (w) void pickWorkspace(w);
              }}
              className="w-full rounded-md border border-sidebar-border bg-sidebar px-2 py-1.5 text-xs uppercase tracking-[0.15em] text-sidebar-foreground"
            >
              {list.map((w) => (
                <option key={w.id} value={w.id}>
                  {BRAND[w.slug].name}
                </option>
              ))}
            </select>
          </label>
        )}
        {staff && (
          <div className="mb-6 hidden md:block">
            <GlobalTimer key={focusKeyId} userId={focusKeyId} />
          </div>
        )}
        {nav}
        <div className="absolute inset-x-4 bottom-4 border-t border-sidebar-border pt-4 text-sm">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0 flex-1">
              <p className="truncate font-medium">{me.name ?? me.email}</p>
              <p className="truncate text-xs capitalize text-muted-foreground">
                {me.roles.map((r) => t(r)).join(", ") || t("No role yet")}
              </p>
            </div>
            <Link
              to="/settings"
              className="rounded-md border border-sidebar-border p-1.5 text-muted-foreground transition-colors hover:border-gold/70 hover:text-gold"
              aria-label={t("Open settings")}
            >
              <Settings className="h-4 w-4" />
            </Link>
          </div>
          <div className="mt-3 flex items-center justify-between gap-2">
            <button onClick={signOut} className="text-xs text-muted-foreground hover:text-gold">
              {t("Sign out")}
            </button>
            <LanguageSwitcher />
            <span className="text-[10px] uppercase tracking-[0.18em] text-muted-foreground">
              {APP_VERSION_LABEL}
            </span>
          </div>
        </div>
      </aside>
      {open && (
        <div
          className="fixed inset-0 z-30 bg-background/70 md:hidden"
          onClick={() => setOpen(false)}
        />
      )}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex items-center gap-3 border-b px-4 py-3 md:hidden">
          <button onClick={() => setOpen(true)} aria-label={t("Open menu")}>
            <Menu className="h-5 w-5" />
          </button>
          <span className="min-w-0 truncate text-lg font-bold uppercase tracking-[0.15em] text-gold-gradient">
            {brand.short}
          </span>
          {staff && (
            <div className="ml-auto shrink-0">
              <GlobalTimer key={focusKeyId} userId={focusKeyId} />
            </div>
          )}
        </header>
        <main className="mx-auto w-full max-w-7xl flex-1 p-4 md:p-8">
          <Outlet />
        </main>
        {staff && <FocusMode key={focusKeyId} userId={focusKeyId} />}
      </div>
    </div>
  );
}
