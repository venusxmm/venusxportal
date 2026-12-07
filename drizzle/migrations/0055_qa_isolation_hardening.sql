CREATE POLICY "workspace isolation" ON public.work_schedules AS RESTRICTIVE FOR ALL TO authenticated
  USING (workspace_id = (SELECT public.active_workspace()))
  WITH CHECK (workspace_id = (SELECT public.active_workspace()));
REVOKE EXECUTE ON FUNCTION public.is_ws_active_member(uuid, uuid) FROM public, anon;
REVOKE EXECUTE ON FUNCTION public.is_platform_admin() FROM public, anon;
REVOKE EXECUTE ON FUNCTION public.creator_in_active_ws(text) FROM public, anon;