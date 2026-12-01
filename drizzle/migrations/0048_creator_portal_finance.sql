CREATE OR REPLACE FUNCTION public.creator_portal_finance()
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE cid uuid; totals jsonb; pays jsonb;
BEGIN
  IF auth.uid() IS NULL OR NOT public.is_active_member(auth.uid()) THEN RAISE EXCEPTION USING ERRCODE='42501', MESSAGE='Not authorized'; END IF;
  SELECT id INTO cid FROM public.creators WHERE user_id=auth.uid() AND archived_at IS NULL LIMIT 1;
  IF cid IS NULL THEN RETURN jsonb_build_object('totals','[]'::jsonb,'payments','[]'::jsonb); END IF;
  SELECT coalesce(jsonb_agg(jsonb_build_object('currency',currency,'earned',earned/100.0,'paid',paid/100.0,'outstanding',(earned-paid)/100.0) ORDER BY currency),'[]'::jsonb) INTO totals FROM (
    SELECT currency::text AS currency,
      sum(CASE WHEN kind='revenue' THEN round(amount*100)-round(round(amount*100)*coalesce(agency_share_pct,100)/100) ELSE 0 END) AS earned,
      sum(CASE WHEN kind='payout' THEN round(amount*100) ELSE 0 END) AS paid
    FROM public.transactions WHERE creator_id=cid AND archived_at IS NULL AND kind IN ('revenue','payout') GROUP BY currency) s;
  SELECT coalesce(jsonb_agg(p ORDER BY p->>'date' DESC),'[]'::jsonb) INTO pays FROM (
    SELECT jsonb_build_object('id',id,'date',occurred_on,'amount',amount,'currency',currency::text,'method',category,'reference',external_ref) p
    FROM public.transactions WHERE creator_id=cid AND archived_at IS NULL AND kind='payout' ORDER BY occurred_on DESC, created_at DESC LIMIT 10) q;
  RETURN jsonb_build_object('totals',totals,'payments',pays);
END $$;
REVOKE ALL ON FUNCTION public.creator_portal_finance() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.creator_portal_finance() TO authenticated;