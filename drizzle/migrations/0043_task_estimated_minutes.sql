ALTER TABLE public.tasks ADD COLUMN IF NOT EXISTS estimated_minutes integer CHECK (estimated_minutes IS NULL OR estimated_minutes BETWEEN 1 AND 600);
CREATE OR REPLACE FUNCTION public.set_task_estimate(_task_id uuid, _minutes integer) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NOT public.is_executive() THEN RAISE EXCEPTION 'Executive required'; END IF;
  IF _minutes IS NOT NULL AND (_minutes < 1 OR _minutes > 600) THEN RAISE EXCEPTION 'Invalid duration'; END IF;
  PERFORM set_config('venusx.task_configuration','saving',true);
  UPDATE public.tasks SET estimated_minutes = _minutes WHERE id = _task_id AND trashed_at IS NULL;
  IF NOT FOUND THEN RAISE EXCEPTION 'Task not found'; END IF;
END $$;
REVOKE ALL ON FUNCTION public.set_task_estimate(uuid, integer) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.set_task_estimate(uuid, integer) TO authenticated;