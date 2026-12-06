CREATE OR REPLACE FUNCTION public.active_workspace() RETURNS uuid LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=public AS $$
DECLARE g text := nullif(current_setting('venusx.ws', true), ''); h text; c uuid;
BEGIN
 IF g IS NOT NULL THEN RETURN g::uuid; END IF;
 IF auth.uid() IS NULL THEN RETURN '00000000-0000-0000-0000-00000000a001'::uuid; END IF;
 BEGIN h := nullif(current_setting('request.headers', true), '')::json->>'x-workspace-id'; EXCEPTION WHEN others THEN h := NULL; END;
 IF h ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' THEN
  c := h::uuid;
  IF EXISTS (SELECT 1 FROM public.workspace_members WHERE user_id = auth.uid() AND workspace_id = c) THEN RETURN c; END IF;
  RETURN '00000000-0000-0000-0000-00000000a001'::uuid;
 END IF;
 SELECT active_workspace_id INTO c FROM public.profiles WHERE id = auth.uid();
 IF c IS NOT NULL AND EXISTS (SELECT 1 FROM public.workspace_members WHERE user_id = auth.uid() AND workspace_id = c AND membership_removed_at IS NULL AND access_revoked_at IS NULL) THEN RETURN c; END IF;
 SELECT workspace_id INTO c FROM public.workspace_members WHERE user_id = auth.uid() AND membership_removed_at IS NULL AND access_revoked_at IS NULL
  ORDER BY (workspace_id = '00000000-0000-0000-0000-00000000a001') DESC LIMIT 1;
 RETURN coalesce(c, '00000000-0000-0000-0000-00000000a001'::uuid);
END $$;