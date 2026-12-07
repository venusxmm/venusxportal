CREATE OR REPLACE FUNCTION public.is_ws_member_of(_user_id uuid, _ws uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM public.workspace_members m WHERE m.user_id = _user_id AND m.workspace_id = _ws)
$$;
REVOKE EXECUTE ON FUNCTION public.is_ws_member_of(uuid, uuid) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.is_ws_member_of(uuid, uuid) TO authenticated, service_role, ws_definer;

DROP POLICY IF EXISTS "workspace profile visibility" ON public.profiles;
CREATE POLICY "workspace profile visibility" ON public.profiles AS RESTRICTIVE FOR ALL
  USING (id = auth.uid() OR public.is_ws_member_of(id, (SELECT public.active_workspace())));

INSERT INTO public.workspace_members (workspace_id, user_id)
SELECT '00000000-0000-0000-0000-00000000a002', '3523ed9a-3f45-4150-a9cb-33a2fa3bbd72'
WHERE NOT EXISTS (SELECT 1 FROM public.workspace_members WHERE workspace_id='00000000-0000-0000-0000-00000000a002' AND user_id='3523ed9a-3f45-4150-a9cb-33a2fa3bbd72');
INSERT INTO public.user_roles (workspace_id, user_id, role)
SELECT '00000000-0000-0000-0000-00000000a002', '3523ed9a-3f45-4150-a9cb-33a2fa3bbd72', 'executive'
WHERE NOT EXISTS (SELECT 1 FROM public.user_roles WHERE workspace_id='00000000-0000-0000-0000-00000000a002' AND user_id='3523ed9a-3f45-4150-a9cb-33a2fa3bbd72' AND role='executive');