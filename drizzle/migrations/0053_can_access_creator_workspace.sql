CREATE OR REPLACE FUNCTION public.can_access_creator(_creator_id uuid)
 RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $function$
  select public.is_active_member(auth.uid())
    and exists (select 1 from public.creators where id = _creator_id and workspace_id = public.active_workspace())
    and (
      public.is_executive()
      or exists (select 1 from public.creator_assignments where creator_id = _creator_id and user_id = auth.uid())
      or public.has_area('creator_management')
    )
$function$;
ALTER FUNCTION public.can_access_creator(uuid) OWNER TO ws_definer;