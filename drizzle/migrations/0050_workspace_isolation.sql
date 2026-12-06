-- ===== Phase 2: workspace isolation =====
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS active_workspace_id uuid REFERENCES public.workspaces(id);

DO $$ DECLARE t text; BEGIN
 FOREACH t IN ARRAY ARRAY['task_executions','task_revisions','task_comments','task_execution_events','creator_assignments','creator_private_details','daily_log_tasks'] LOOP
  EXECUTE format('ALTER TABLE public.%I ADD COLUMN IF NOT EXISTS workspace_id uuid NOT NULL DEFAULT %L REFERENCES public.workspaces(id)', t, '00000000-0000-0000-0000-00000000a001');
  EXECUTE format('CREATE INDEX IF NOT EXISTS %I ON public.%I(workspace_id)', t||'_workspace_idx', t);
 END LOOP;
END $$;

CREATE OR REPLACE FUNCTION public.active_workspace() RETURNS uuid LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=public AS $$
DECLARE g text := nullif(current_setting('venusx.ws', true), ''); h text; c uuid;
BEGIN
 IF g IS NOT NULL THEN RETURN g::uuid; END IF;
 IF auth.uid() IS NULL THEN RETURN '00000000-0000-0000-0000-00000000a001'::uuid; END IF;
 BEGIN h := nullif(current_setting('request.headers', true), '')::json->>'x-workspace-id'; EXCEPTION WHEN others THEN h := NULL; END;
 IF h ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' THEN c := h::uuid;
 ELSE SELECT active_workspace_id INTO c FROM public.profiles WHERE id = auth.uid(); END IF;
 IF c IS NOT NULL AND EXISTS (SELECT 1 FROM public.workspace_members WHERE user_id = auth.uid() AND workspace_id = c) THEN RETURN c; END IF;
 SELECT workspace_id INTO c FROM public.workspace_members WHERE user_id = auth.uid() AND membership_removed_at IS NULL AND access_revoked_at IS NULL
  ORDER BY (workspace_id = '00000000-0000-0000-0000-00000000a001') DESC LIMIT 1;
 RETURN coalesce(c, '00000000-0000-0000-0000-00000000a001'::uuid);
END $$;

CREATE OR REPLACE FUNCTION public.is_ws_active_member(_user_id uuid, _ws uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$
 SELECT EXISTS (SELECT 1 FROM auth.users u JOIN public.workspace_members m ON m.user_id = u.id
  WHERE u.id = _user_id AND u.email_confirmed_at IS NOT NULL AND m.workspace_id = _ws AND m.membership_removed_at IS NULL AND m.access_revoked_at IS NULL)
$$;
CREATE OR REPLACE FUNCTION public.is_active_member(_user_id uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$
 SELECT public.is_ws_active_member(_user_id, public.active_workspace())
$$;
CREATE OR REPLACE FUNCTION public.has_role(_user_id uuid, _role app_role) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$
 SELECT public.is_active_member(_user_id) AND EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = _user_id AND role = _role AND workspace_id = public.active_workspace())
$$;
CREATE OR REPLACE FUNCTION public.has_area(_area work_area) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$
 SELECT EXISTS (SELECT 1 FROM public.user_areas WHERE user_id = auth.uid() AND area = _area AND workspace_id = public.active_workspace())
  AND public.has_role(auth.uid(), 'employee')
$$;
CREATE OR REPLACE FUNCTION public.is_platform_admin() RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$
 SELECT auth.uid() IS NOT NULL AND EXISTS (SELECT 1 FROM public.platform_admins WHERE user_id = auth.uid())
$$;

DO $$ DECLARE t text; BEGIN
 FOR t IN SELECT c.table_name FROM information_schema.columns c WHERE c.table_schema='public' AND c.column_name='workspace_id' AND c.table_name <> 'workspace_members' LOOP
  EXECUTE format('ALTER TABLE public.%I ALTER COLUMN workspace_id SET DEFAULT public.active_workspace()', t);
 END LOOP;
END $$;

ALTER TABLE public.user_roles DROP CONSTRAINT IF EXISTS user_roles_user_id_role_key;
ALTER TABLE public.user_roles ADD CONSTRAINT user_roles_user_role_ws_key UNIQUE (user_id, role, workspace_id);
ALTER TABLE public.user_areas DROP CONSTRAINT IF EXISTS user_areas_user_id_area_key;
ALTER TABLE public.user_areas ADD CONSTRAINT user_areas_user_area_ws_key UNIQUE (user_id, area, workspace_id);
ALTER TABLE public.daily_logs DROP CONSTRAINT IF EXISTS daily_logs_user_id_log_date_key;
ALTER TABLE public.daily_logs ADD CONSTRAINT daily_logs_ws_user_date_key UNIQUE (workspace_id, user_id, log_date);

CREATE OR REPLACE FUNCTION public._ws_inherit() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE w uuid; BEGIN
 IF tg_table_name IN ('task_executions','task_revisions','task_comments') THEN SELECT workspace_id INTO w FROM public.tasks WHERE id = new.task_id;
 ELSIF tg_table_name = 'task_execution_events' THEN SELECT workspace_id INTO w FROM public.task_executions WHERE id = new.execution_id;
 ELSIF tg_table_name IN ('creator_assignments','creator_private_details') THEN SELECT workspace_id INTO w FROM public.creators WHERE id = new.creator_id;
 ELSIF tg_table_name = 'daily_log_tasks' THEN SELECT workspace_id INTO w FROM public.daily_logs WHERE id = new.log_id;
 END IF;
 IF w IS NOT NULL THEN new.workspace_id := w; END IF;
 RETURN new; END $$;
CREATE OR REPLACE FUNCTION public._ws_check_refs() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE j jsonb := to_jsonb(new); w uuid; BEGIN
 IF j ? 'creator_id' AND j->>'creator_id' IS NOT NULL THEN
  SELECT workspace_id INTO w FROM public.creators WHERE id = (j->>'creator_id')::uuid;
  IF w IS DISTINCT FROM new.workspace_id THEN RAISE EXCEPTION USING errcode='42501', message='Creator belongs to another workspace'; END IF; END IF;
 IF j ? 'block_id' AND j->>'block_id' IS NOT NULL THEN
  SELECT workspace_id INTO w FROM public.task_time_blocks WHERE id = (j->>'block_id')::uuid;
  IF w IS DISTINCT FROM new.workspace_id THEN RAISE EXCEPTION USING errcode='42501', message='Time block belongs to another workspace'; END IF; END IF;
 IF tg_table_name = 'daily_log_tasks' THEN
  SELECT workspace_id INTO w FROM public.task_executions WHERE id = new.execution_id;
  IF w IS DISTINCT FROM new.workspace_id THEN RAISE EXCEPTION USING errcode='42501', message='Task belongs to another workspace'; END IF; END IF;
 RETURN new; END $$;
DO $$ DECLARE t text; BEGIN
 FOREACH t IN ARRAY ARRAY['task_executions','task_revisions','task_comments','task_execution_events','creator_assignments','creator_private_details','daily_log_tasks'] LOOP
  EXECUTE format('DROP TRIGGER IF EXISTS a0_ws_inherit ON public.%I', t);
  EXECUTE format('CREATE TRIGGER a0_ws_inherit BEFORE INSERT OR UPDATE ON public.%I FOR EACH ROW EXECUTE FUNCTION public._ws_inherit()', t);
 END LOOP;
 FOREACH t IN ARRAY ARRAY['tasks','task_executions','task_revisions','transactions','daily_logs','onlymonster_accounts','invitations','daily_log_tasks'] LOOP
  EXECUTE format('DROP TRIGGER IF EXISTS a1_ws_refs ON public.%I', t);
  EXECUTE format('CREATE TRIGGER a1_ws_refs BEFORE INSERT OR UPDATE ON public.%I FOR EACH ROW EXECUTE FUNCTION public._ws_check_refs()', t);
 END LOOP;
END $$;

DO $$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname='ws_definer') THEN CREATE ROLE ws_definer NOLOGIN NOBYPASSRLS; END IF; END $$;
GRANT ws_definer TO postgres;
GRANT USAGE, CREATE ON SCHEMA public TO ws_definer;
GRANT ALL ON ALL TABLES IN SCHEMA public TO ws_definer;
GRANT ALL ON ALL SEQUENCES IN SCHEMA public TO ws_definer;
GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA public TO ws_definer;
GRANT USAGE ON SCHEMA auth TO ws_definer;
GRANT SELECT ON auth.users TO ws_definer;
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public GRANT ALL ON TABLES TO ws_definer;

DO $$ DECLARE t text; BEGIN
 FOR t IN SELECT tablename FROM pg_tables WHERE schemaname='public' AND rowsecurity LOOP
  EXECUTE format('DROP POLICY IF EXISTS "ws definer access" ON public.%I', t);
  EXECUTE format('CREATE POLICY "ws definer access" ON public.%I FOR ALL TO ws_definer USING (true) WITH CHECK (true)', t);
 END LOOP;
 FOR t IN SELECT c.table_name FROM information_schema.columns c JOIN pg_tables p ON p.tablename=c.table_name AND p.schemaname='public'
   WHERE c.table_schema='public' AND c.column_name='workspace_id' AND c.table_name NOT IN ('work_schedules','workspace_members') LOOP
  EXECUTE format('DROP POLICY IF EXISTS "workspace isolation" ON public.%I', t);
  EXECUTE format('CREATE POLICY "workspace isolation" ON public.%I AS RESTRICTIVE FOR ALL TO public USING (workspace_id = (SELECT public.active_workspace())) WITH CHECK (workspace_id = (SELECT public.active_workspace()))', t);
 END LOOP;
END $$;
DROP POLICY IF EXISTS "workspace isolation" ON public.workspace_members;
CREATE POLICY "workspace isolation" ON public.workspace_members AS RESTRICTIVE FOR ALL TO ws_definer USING (workspace_id = (SELECT public.active_workspace())) WITH CHECK (workspace_id = (SELECT public.active_workspace()));
DROP POLICY IF EXISTS "workspace profile visibility" ON public.profiles;
CREATE POLICY "workspace profile visibility" ON public.profiles AS RESTRICTIVE FOR ALL TO public
 USING (id = auth.uid() OR EXISTS (SELECT 1 FROM public.workspace_members m WHERE m.user_id = profiles.id AND m.workspace_id = (SELECT public.active_workspace())))
 WITH CHECK (id = auth.uid() OR EXISTS (SELECT 1 FROM public.workspace_members m WHERE m.user_id = profiles.id AND m.workspace_id = (SELECT public.active_workspace())));

CREATE OR REPLACE FUNCTION public.creator_in_active_ws(_folder text) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$
 SELECT EXISTS (SELECT 1 FROM public.creators WHERE id::text = _folder AND workspace_id = public.active_workspace())
$$;
DROP POLICY IF EXISTS "creator photos workspace" ON storage.objects;
CREATE POLICY "creator photos workspace" ON storage.objects AS RESTRICTIVE FOR ALL TO authenticated
 USING (bucket_id <> 'creator-photos' OR public.creator_in_active_ws((storage.foldername(name))[1]))
 WITH CHECK (bucket_id <> 'creator-photos' OR public.creator_in_active_ws((storage.foldername(name))[1]));

CREATE OR REPLACE FUNCTION public.prevent_ws_access_restoration() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE grant_text text := nullif(current_setting('venusx.restore_invitation', true), ''); ok boolean := false;
BEGIN
 IF (old.membership_removed_at IS NOT NULL AND new.membership_removed_at IS DISTINCT FROM old.membership_removed_at)
   OR (old.access_revoked_at IS NOT NULL AND new.access_revoked_at IS DISTINCT FROM old.access_revoked_at) THEN
  IF current_setting('venusx.platform_grant', true) = '1' THEN ok := true;
  ELSIF grant_text IS NOT NULL AND new.membership_removed_at IS NULL AND new.access_revoked_at IS NULL THEN
   SELECT EXISTS (SELECT 1 FROM public.invitations i JOIN auth.users u ON u.id = old.user_id
     WHERE i.id = grant_text::uuid AND i.workspace_id = old.workspace_id AND i.recovery_user_id IS NULL AND i.accepted_at IS NULL AND i.revoked_at IS NULL
       AND i.expires_at > now() AND u.email_confirmed_at IS NOT NULL
       AND public._normalize_email_address(u.email) = public._normalize_email_address(i.email)
       AND i.created_at > greatest(coalesce(old.membership_removed_at,'-infinity'::timestamptz), coalesce(old.access_revoked_at,'-infinity'::timestamptz))) INTO ok;
  END IF;
  IF NOT ok THEN RAISE EXCEPTION USING errcode='42501', message='Revoked or removed access cannot be restored'; END IF;
 END IF;
 RETURN new; END $$;
DROP TRIGGER IF EXISTS prevent_ws_access_restoration ON public.workspace_members;
CREATE TRIGGER prevent_ws_access_restoration BEFORE UPDATE ON public.workspace_members FOR EACH ROW EXECUTE FUNCTION public.prevent_ws_access_restoration();

CREATE OR REPLACE FUNCTION public.restore_team_member_on_role_grant() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$ BEGIN
 IF EXISTS (SELECT 1 FROM public.workspace_members WHERE user_id = new.user_id AND workspace_id = new.workspace_id AND (membership_removed_at IS NOT NULL OR access_revoked_at IS NOT NULL)) THEN
  RAISE EXCEPTION USING errcode='42501', message='Role grants cannot restore revoked or removed access'; END IF;
 RETURN new; END $$;

CREATE OR REPLACE FUNCTION public.protect_last_executive() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$ BEGIN
 IF old.role = 'executive' THEN
  PERFORM pg_advisory_xact_lock(4242);
  IF NOT EXISTS (SELECT 1 FROM public.user_roles WHERE role = 'executive' AND id <> old.id AND workspace_id = old.workspace_id) THEN
   RAISE EXCEPTION 'Cannot remove the last executive account'; END IF;
 END IF;
 RETURN old; END $$;

CREATE OR REPLACE FUNCTION public.claim_first_executive() RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$ BEGIN
 IF auth.uid() IS NULL OR public.active_workspace() <> '00000000-0000-0000-0000-00000000a001'::uuid OR NOT public.is_active_member(auth.uid()) THEN RETURN false; END IF;
 PERFORM pg_advisory_xact_lock(4242);
 IF EXISTS (SELECT 1 FROM public.user_roles WHERE role = 'executive' AND workspace_id = public.active_workspace()) THEN RETURN false; END IF;
 INSERT INTO public.user_roles (user_id, role) VALUES (auth.uid(), 'executive');
 RETURN true; END $$;

CREATE OR REPLACE FUNCTION public.remove_team_member(_user_id uuid) RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE target_email text; ws uuid := public.active_workspace(); BEGIN
 IF NOT public.is_executive() THEN RAISE EXCEPTION USING errcode='42501', message='Only executives can remove team members'; END IF;
 IF _user_id = auth.uid() THEN RAISE EXCEPTION USING errcode='42501', message='You cannot remove your own account'; END IF;
 SELECT email INTO target_email FROM public.profiles WHERE id = _user_id;
 IF NOT FOUND THEN RAISE EXCEPTION USING errcode='22023', message='Member profile was not found'; END IF;
 IF EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = _user_id AND workspace_id = ws) OR EXISTS (SELECT 1 FROM public.user_areas WHERE user_id = _user_id AND workspace_id = ws) THEN
  RAISE EXCEPTION USING errcode='22023', message='Revoke all roles and work areas before removing this member'; END IF;
 IF NOT EXISTS (SELECT 1 FROM public.workspace_members WHERE user_id = _user_id AND workspace_id = ws AND access_revoked_at IS NOT NULL AND membership_removed_at IS NULL) THEN
  RAISE EXCEPTION USING errcode='22023', message='Revoke access before removing this member from the roster'; END IF;
 UPDATE public.workspace_members SET membership_removed_at = now() WHERE user_id = _user_id AND workspace_id = ws;
 INSERT INTO public.audit_events (actor_id, entity, entity_id, action, details) VALUES (auth.uid(), 'profiles', _user_id, 'remove_from_team', jsonb_build_object('membership_removed', true));
 UPDATE public.invitations SET revoked_at = now() WHERE workspace_id = ws AND public._normalize_email_address(email) = public._normalize_email_address(target_email) AND accepted_at IS NULL AND revoked_at IS NULL;
 RETURN true; END $$;

CREATE OR REPLACE FUNCTION public.accept_invitation(_token_hash text) RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE invite public.invitations; current_email text; confirmed timestamptz; mem public.workspace_members;
BEGIN
 IF auth.uid() IS NULL THEN RAISE EXCEPTION USING errcode='42501', message='Sign in to accept an invitation'; END IF;
 SELECT * INTO invite FROM public.invitations WHERE token_hash = _token_hash FOR UPDATE;
 IF invite.id IS NULL THEN RAISE EXCEPTION 'Invitation is invalid or expired'; END IF;
 IF invite.recovery_user_id IS NOT NULL THEN RAISE EXCEPTION USING errcode='42501', message='This legacy access invitation is no longer supported'; END IF;
 PERFORM set_config('venusx.ws', invite.workspace_id::text, true);
 SELECT email, email_confirmed_at INTO current_email, confirmed FROM auth.users WHERE id = auth.uid();
 IF current_email IS NULL OR public._normalize_email_address(current_email) <> public._normalize_email_address(invite.email) THEN RAISE EXCEPTION 'Sign in with the invited email address'; END IF;
 IF confirmed IS NULL THEN RAISE EXCEPTION 'Confirm your email address before accepting the invitation'; END IF;
 IF NOT EXISTS (SELECT 1 FROM public.profiles WHERE id = auth.uid()) THEN RAISE EXCEPTION 'Account profile is missing'; END IF;
 SELECT * INTO mem FROM public.workspace_members WHERE user_id = auth.uid() AND workspace_id = invite.workspace_id FOR UPDATE;
 IF invite.accepted_at IS NOT NULL THEN
  IF invite.revoked_at IS NOT NULL OR mem.id IS NULL OR NOT public.is_active_member(auth.uid())
   OR NOT EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = auth.uid() AND role = invite.role AND workspace_id = invite.workspace_id) THEN
   RAISE EXCEPTION 'This invitation was already used, but its access is no longer active'; END IF;
 ELSE
  IF invite.revoked_at IS NOT NULL OR invite.expires_at <= now() THEN RAISE EXCEPTION 'Invitation is invalid or expired'; END IF;
  IF mem.id IS NULL THEN
   INSERT INTO public.workspace_members (workspace_id, user_id) VALUES (invite.workspace_id, auth.uid());
  ELSIF mem.membership_removed_at IS NOT NULL OR mem.access_revoked_at IS NOT NULL THEN
   IF invite.created_at <= greatest(coalesce(mem.membership_removed_at,'-infinity'::timestamptz), coalesce(mem.access_revoked_at,'-infinity'::timestamptz)) THEN
    RAISE EXCEPTION USING errcode='42501', message='This invitation predates the access removal. Ask an Executive for a new invitation.'; END IF;
   DELETE FROM public.user_areas WHERE user_id = auth.uid() AND workspace_id = invite.workspace_id;
   DELETE FROM public.user_roles WHERE user_id = auth.uid() AND workspace_id = invite.workspace_id;
   PERFORM set_config('venusx.restore_invitation', invite.id::text, true);
   UPDATE public.workspace_members SET membership_removed_at = NULL, access_revoked_at = NULL WHERE id = mem.id;
   PERFORM set_config('venusx.restore_invitation', '', true);
  END IF;
 END IF;
 IF invite.role = 'creator' THEN PERFORM public._link_creator_from_invitation(auth.uid(), invite.id); END IF;
 IF invite.accepted_at IS NOT NULL THEN RETURN true; END IF;
 INSERT INTO public.user_roles (user_id, role, workspace_id) VALUES (auth.uid(), invite.role, invite.workspace_id) ON CONFLICT DO NOTHING;
 INSERT INTO public.user_areas (user_id, area, workspace_id) SELECT auth.uid(), unnest(invite.areas), invite.workspace_id ON CONFLICT DO NOTHING;
 UPDATE public.invitations SET accepted_at = now() WHERE id = invite.id;
 UPDATE public.profiles SET active_workspace_id = coalesce(active_workspace_id, invite.workspace_id) WHERE id = auth.uid();
 RETURN true;
END $$;

CREATE OR REPLACE FUNCTION public.complete_pending_invitation() RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE normalized_email text; h text; any_ok boolean := false;
BEGIN
 IF auth.uid() IS NULL THEN RAISE EXCEPTION USING errcode='42501', message='Sign in to continue'; END IF;
 SELECT public._normalize_email_address(u.email) INTO normalized_email FROM auth.users u WHERE u.id = auth.uid() AND u.email_confirmed_at IS NOT NULL;
 IF normalized_email IS NULL THEN RAISE EXCEPTION USING errcode='42501', message='Confirm your email address before continuing'; END IF;
 FOR h IN SELECT token_hash FROM public.invitations WHERE public._normalize_email_address(email) = normalized_email AND accepted_at IS NULL AND revoked_at IS NULL AND expires_at > now() ORDER BY created_at LOOP
  any_ok := public.accept_invitation(h) OR any_ok;
 END LOOP;
 RETURN any_ok;
END $$;

DO $$ DECLARE d text; n text; BEGIN
 d := pg_get_functiondef('public.save_daily_log'::regproc);
 n := replace(d, 'on conflict (user_id, log_date)', 'on conflict (workspace_id, user_id, log_date)');
 IF n = d AND position('workspace_id, user_id, log_date' in d) = 0 THEN RAISE EXCEPTION 'save_daily_log patch failed'; END IF; EXECUTE n;
 d := pg_get_functiondef('public.daily_log_team'::regproc);
 n := replace(d, 'p.membership_removed_at is null and p.access_revoked_at is null', 'public.is_active_member(p.id)');
 IF n = d AND position('is_active_member(p.id)' in d) = 0 THEN RAISE EXCEPTION 'daily_log_team patch failed'; END IF; EXECUTE n;
 d := pg_get_functiondef('public.revoke_team_member_access'::regproc);
 n := replace(d, 'update public.profiles set access_revoked_at = now() where id = _user_id;', 'update public.workspace_members set access_revoked_at = now() where user_id = _user_id and workspace_id = public.active_workspace();');
 IF n = d AND position('workspace_members set access_revoked_at' in d) = 0 THEN RAISE EXCEPTION 'revoke patch failed'; END IF; EXECUTE n;
 d := pg_get_functiondef('public.push_reminder_candidates'::regproc);
 n := replace(d, 'public.is_active_member(e.owner_id)', 'public.is_ws_active_member(e.owner_id, e.workspace_id)');
 IF n = d AND position('is_ws_active_member' in d) = 0 THEN RAISE EXCEPTION 'push patch failed'; END IF; EXECUTE n;
END $$;

CREATE OR REPLACE FUNCTION public.my_workspaces() RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$
 SELECT coalesce(jsonb_agg(jsonb_build_object('id', w.id, 'slug', w.slug, 'name', w.name) ORDER BY w.created_at, w.slug), '[]'::jsonb)
 FROM public.workspaces w WHERE public.is_ws_active_member(auth.uid(), w.id)
$$;
CREATE OR REPLACE FUNCTION public.set_active_workspace(_workspace_id uuid) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$ BEGIN
 IF auth.uid() IS NULL OR NOT public.is_ws_active_member(auth.uid(), _workspace_id) THEN RAISE EXCEPTION USING errcode='42501', message='No access to this workspace'; END IF;
 UPDATE public.profiles SET active_workspace_id = _workspace_id WHERE id = auth.uid();
 RETURN _workspace_id; END $$;
CREATE OR REPLACE FUNCTION public.workspace_access_matrix() RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=public AS $$ BEGIN
 IF NOT public.is_platform_admin() THEN RAISE EXCEPTION USING errcode='42501', message='Platform admin required'; END IF;
 RETURN coalesce((SELECT jsonb_agg(jsonb_build_object('user_id', p.id, 'name', coalesce(p.nickname, p.full_name, p.email), 'email', p.email,
   'access', (SELECT coalesce(jsonb_object_agg(w.slug, public.is_ws_active_member(p.id, w.id)), '{}'::jsonb) FROM public.workspaces w),
   'roles', (SELECT coalesce(jsonb_object_agg(x.slug, x.roles), '{}'::jsonb) FROM (SELECT w.slug, jsonb_agg(r.role) roles FROM public.user_roles r JOIN public.workspaces w ON w.id = r.workspace_id WHERE r.user_id = p.id GROUP BY w.slug) x)
  ) ORDER BY coalesce(p.nickname, p.full_name, p.email)) FROM public.profiles p), '[]'::jsonb);
END $$;
CREATE OR REPLACE FUNCTION public.set_workspace_access(_user_id uuid, _workspace_id uuid, _enabled boolean, _role app_role DEFAULT NULL) RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
BEGIN
 IF NOT public.is_platform_admin() THEN RAISE EXCEPTION USING errcode='42501', message='Platform admin required'; END IF;
 IF NOT EXISTS (SELECT 1 FROM public.workspaces WHERE id = _workspace_id) OR NOT EXISTS (SELECT 1 FROM public.profiles WHERE id = _user_id) THEN RAISE EXCEPTION 'Unknown workspace or user'; END IF;
 PERFORM set_config('venusx.ws', _workspace_id::text, true);
 IF _enabled THEN
  PERFORM set_config('venusx.platform_grant', '1', true);
  INSERT INTO public.workspace_members (workspace_id, user_id) VALUES (_workspace_id, _user_id)
   ON CONFLICT (workspace_id, user_id) DO UPDATE SET membership_removed_at = NULL, access_revoked_at = NULL;
  PERFORM set_config('venusx.platform_grant', '', true);
  IF _role IS NOT NULL THEN INSERT INTO public.user_roles (user_id, role, workspace_id) VALUES (_user_id, _role, _workspace_id) ON CONFLICT DO NOTHING; END IF;
 ELSE
  DELETE FROM public.user_areas WHERE user_id = _user_id AND workspace_id = _workspace_id;
  DELETE FROM public.user_roles WHERE user_id = _user_id AND workspace_id = _workspace_id;
  UPDATE public.workspace_members SET access_revoked_at = coalesce(access_revoked_at, now()) WHERE user_id = _user_id AND workspace_id = _workspace_id;
 END IF;
 INSERT INTO public.audit_events (actor_id, entity, entity_id, action, details, workspace_id)
  VALUES (auth.uid(), 'workspace_members', _user_id, CASE WHEN _enabled THEN 'grant_workspace' ELSE 'revoke_workspace' END, jsonb_build_object('role', _role), _workspace_id);
 RETURN true;
END $$;
REVOKE EXECUTE ON FUNCTION public.set_workspace_access(uuid, uuid, boolean, app_role), public.workspace_access_matrix(), public.set_active_workspace(uuid), public.my_workspaces() FROM public, anon;
GRANT EXECUTE ON FUNCTION public.set_workspace_access(uuid, uuid, boolean, app_role), public.workspace_access_matrix(), public.set_active_workspace(uuid), public.my_workspaces() TO authenticated;
GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA public TO ws_definer;

INSERT INTO public.task_time_blocks (label, start_time, end_time, position, sort_mode, workspace_id)
SELECT label, start_time, end_time, position, sort_mode, '00000000-0000-0000-0000-00000000a002' FROM public.task_time_blocks
WHERE workspace_id = '00000000-0000-0000-0000-00000000a001'
 AND NOT EXISTS (SELECT 1 FROM public.task_time_blocks WHERE workspace_id = '00000000-0000-0000-0000-00000000a002');

DO $$ DECLARE f record; BEGIN
 FOR f IN SELECT p.oid::regprocedure AS sig FROM pg_proc p WHERE p.pronamespace='public'::regnamespace AND p.prosecdef
   AND p.proname NOT IN ('active_workspace','is_ws_active_member','is_active_member','has_role','has_area','is_executive','is_platform_admin',
     'accept_invitation','complete_pending_invitation','get_invitation_status','handle_new_user','push_reminder_candidates','get_my_locale','set_my_locale',
     '_ws_inherit','_ws_check_refs','prevent_ws_access_restoration','restore_team_member_on_role_grant','protect_last_executive',
     'my_workspaces','set_active_workspace','workspace_access_matrix','set_workspace_access','creator_in_active_ws') LOOP
  EXECUTE format('ALTER FUNCTION %s OWNER TO ws_definer', f.sig);
 END LOOP;
END $$;