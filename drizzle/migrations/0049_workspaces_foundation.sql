CREATE TABLE IF NOT EXISTS public.workspaces (
  id uuid PRIMARY KEY,
  slug text NOT NULL UNIQUE,
  name text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.workspaces TO authenticated;
GRANT ALL ON public.workspaces TO service_role;
ALTER TABLE public.workspaces ENABLE ROW LEVEL SECURITY;
INSERT INTO public.workspaces(id,slug,name) VALUES
 ('00000000-0000-0000-0000-00000000a001','venusx','VenusX'),
 ('00000000-0000-0000-0000-00000000a002','solstice','Solstice Private Management')
ON CONFLICT (id) DO NOTHING;

CREATE TABLE IF NOT EXISTS public.workspace_members (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id uuid NOT NULL REFERENCES public.workspaces(id),
  user_id uuid NOT NULL,
  membership_removed_at timestamptz,
  access_revoked_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (workspace_id, user_id)
);
GRANT SELECT ON public.workspace_members TO authenticated;
GRANT ALL ON public.workspace_members TO service_role;
ALTER TABLE public.workspace_members ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Own memberships readable" ON public.workspace_members FOR SELECT TO authenticated USING (user_id = auth.uid());
CREATE POLICY "Member workspaces readable" ON public.workspaces FOR SELECT TO authenticated
  USING (EXISTS (SELECT 1 FROM public.workspace_members m WHERE m.workspace_id = id AND m.user_id = auth.uid()));

CREATE TABLE IF NOT EXISTS public.platform_admins (
  user_id uuid PRIMARY KEY,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.platform_admins TO authenticated;
GRANT ALL ON public.platform_admins TO service_role;
ALTER TABLE public.platform_admins ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Own platform admin row readable" ON public.platform_admins FOR SELECT TO authenticated USING (user_id = auth.uid());

INSERT INTO public.workspace_members(workspace_id,user_id,membership_removed_at,access_revoked_at)
SELECT '00000000-0000-0000-0000-00000000a001', p.id, p.membership_removed_at, p.access_revoked_at FROM public.profiles p
ON CONFLICT (workspace_id,user_id) DO NOTHING;

DO $$ DECLARE t text; BEGIN
 FOREACH t IN ARRAY ARRAY['user_roles','user_areas','invitations','creators','tasks','task_time_blocks','work_schedules','daily_logs','transactions','audit_events','notifications','onlymonster_accounts','integration_sync_runs'] LOOP
  EXECUTE format('ALTER TABLE public.%I ADD COLUMN IF NOT EXISTS workspace_id uuid NOT NULL DEFAULT %L REFERENCES public.workspaces(id)', t, '00000000-0000-0000-0000-00000000a001');
  EXECUTE format('CREATE INDEX IF NOT EXISTS %I ON public.%I(workspace_id)', t||'_workspace_idx', t);
 END LOOP;
END $$;