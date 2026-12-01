ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS locale text CHECK (locale IN ('en','es'));

CREATE OR REPLACE FUNCTION public.set_my_locale(_locale text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'not authenticated'; END IF;
  IF _locale NOT IN ('en','es') THEN RAISE EXCEPTION 'invalid locale'; END IF;
  UPDATE profiles SET locale = _locale, updated_at = now() WHERE id = auth.uid();
END $$;

CREATE OR REPLACE FUNCTION public.get_my_locale()
RETURNS text LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT locale FROM profiles WHERE id = auth.uid()
$$;

REVOKE ALL ON FUNCTION public.set_my_locale(text) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.get_my_locale() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.set_my_locale(text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_my_locale() TO authenticated;