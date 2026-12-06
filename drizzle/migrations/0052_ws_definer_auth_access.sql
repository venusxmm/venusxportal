DO $$ DECLARE f record; BEGIN
 BEGIN
  GRANT authenticated TO ws_definer;
 EXCEPTION WHEN others THEN
  RAISE WARNING 'grant authenticated failed: %', SQLERRM;
 END;
 IF NOT has_schema_privilege('ws_definer','auth','USAGE') THEN
  FOR f IN SELECT p.oid::regprocedure AS sig FROM pg_proc p WHERE pg_get_userbyid(p.proowner)='ws_definer' LOOP
   EXECUTE format('ALTER FUNCTION %s OWNER TO postgres', f.sig);
  END LOOP;
 END IF;
END $$;