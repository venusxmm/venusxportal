ALTER TABLE public.transactions
  ADD COLUMN IF NOT EXISTS gross_amount numeric,
  ADD COLUMN IF NOT EXISTS fee_amount numeric,
  ADD COLUMN IF NOT EXISTS external_synced_at timestamptz;

COMMENT ON TABLE public.onlymonster_accounts IS 'Generic provider account -> creator mapping (platform venuz). OnlyMonster rows retired.';
CREATE UNIQUE INDEX IF NOT EXISTS provider_accounts_one_creator
  ON public.onlymonster_accounts (platform, creator_id) WHERE creator_id IS NOT NULL;
GRANT DELETE ON public.onlymonster_accounts TO authenticated;
CREATE POLICY "provider accounts exec insert" ON public.onlymonster_accounts FOR INSERT TO authenticated WITH CHECK (public.is_executive());
CREATE POLICY "provider accounts exec delete" ON public.onlymonster_accounts FOR DELETE TO authenticated USING (public.is_executive());

-- Serialized start of a sync run; refuses to start while another run is active (<10 min).
CREATE OR REPLACE FUNCTION public.venuz_begin_sync(_trigger text, _actor uuid)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE _id uuid;
BEGIN
  PERFORM pg_advisory_xact_lock(hashtext('venuz_sync'));
  IF EXISTS (SELECT 1 FROM integration_sync_runs WHERE provider='venuz' AND finished_at IS NULL AND started_at > now() - interval '10 minutes') THEN
    RETURN NULL;
  END IF;
  INSERT INTO integration_sync_runs(provider, trigger, actor_id) VALUES ('venuz', _trigger, _actor) RETURNING id INTO _id;
  RETURN _id;
END $$;

-- Idempotent upsert of Venuz transactions. Only touches source='venuz' rows; only complete rows count.
CREATE OR REPLACE FUNCTION public.venuz_upsert_transactions(_rows jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE r jsonb; _ins int := 0; _upd int := 0; _void int := 0; _new boolean; _status text;
BEGIN
  FOR r IN SELECT * FROM jsonb_array_elements(_rows) LOOP
    _status := r->>'status';
    INSERT INTO transactions AS t (kind, amount, gross_amount, fee_amount, currency, occurred_on, occurred_at, category, description,
      creator_id, agency_share_pct, external_ref, source, external_platform, external_account_id, external_status, external_type,
      archived_at, external_synced_at, shared_with_creator)
    VALUES ('revenue', (r->>'net')::numeric, (r->>'gross')::numeric, (r->>'fee')::numeric, coalesce(r->>'currency','USD'),
      (r->>'occurred_on')::date, (r->>'occurred_at')::timestamptz, 'OnlyFans ' || coalesce(r->>'type','other'), NULL,
      (r->>'creator_id')::uuid, (r->>'agency_share_pct')::numeric, r->>'external_ref', 'venuz', 'onlyfans', r->>'account_id',
      _status, r->>'type', CASE WHEN _status = 'complete' THEN NULL ELSE now() END, now(), false)
    ON CONFLICT (source, external_platform, external_account_id, external_ref) WHERE source <> 'manual'
    DO UPDATE SET amount = excluded.amount, gross_amount = excluded.gross_amount, fee_amount = excluded.fee_amount,
      external_status = excluded.external_status, creator_id = excluded.creator_id, agency_share_pct = excluded.agency_share_pct,
      archived_at = CASE WHEN excluded.external_status = 'complete' THEN NULL ELSE coalesce(t.archived_at, now()) END,
      external_synced_at = now(), updated_at = now()
    WHERE t.amount IS DISTINCT FROM excluded.amount OR t.external_status IS DISTINCT FROM excluded.external_status
      OR t.creator_id IS DISTINCT FROM excluded.creator_id OR t.agency_share_pct IS DISTINCT FROM excluded.agency_share_pct
      OR t.fee_amount IS DISTINCT FROM excluded.fee_amount
    RETURNING (xmax = 0) INTO _new;
    IF FOUND THEN
      IF _new THEN _ins := _ins + 1; ELSE _upd := _upd + 1; END IF;
      IF _status <> 'complete' THEN _void := _void + 1; END IF;
    END IF;
  END LOOP;
  RETURN jsonb_build_object('inserted', _ins, 'updated', _upd, 'voided', _void);
END $$;

REVOKE ALL ON FUNCTION public.venuz_begin_sync(text, uuid) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.venuz_upsert_transactions(jsonb) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.venuz_begin_sync(text, uuid) TO service_role;
GRANT EXECUTE ON FUNCTION public.venuz_upsert_transactions(jsonb) TO service_role;