create table public.daily_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null,
  log_date date not null,
  status text not null default 'draft' check (status in ('draft','submitted')),
  work_completed text,
  accomplishments text,
  blockers text,
  next_priorities text,
  creator_id uuid references public.creators(id) on delete set null,
  area public.work_area,
  metrics jsonb not null default '{}'::jsonb,
  focus_seconds_device integer check (focus_seconds_device is null or focus_seconds_device between 0 and 86400),
  submitted_at timestamptz,
  edited_at timestamptz,
  blocker_resolved_at timestamptz,
  blocker_resolved_by uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, log_date)
);
create index daily_logs_date_idx on public.daily_logs (log_date);
create index daily_logs_creator_idx on public.daily_logs (creator_id);
grant select on public.daily_logs to authenticated;
grant all on public.daily_logs to service_role;
alter table public.daily_logs enable row level security;
create policy "Own or executive read daily logs" on public.daily_logs for select to authenticated
  using (user_id = auth.uid() or public.is_executive());

create table public.daily_log_tasks (
  log_id uuid not null references public.daily_logs(id) on delete cascade,
  execution_id uuid not null references public.task_executions(id) on delete cascade,
  primary key (log_id, execution_id)
);
grant select on public.daily_log_tasks to authenticated;
grant all on public.daily_log_tasks to service_role;
alter table public.daily_log_tasks enable row level security;
create policy "Read links of visible logs" on public.daily_log_tasks for select to authenticated
  using (exists (select 1 from public.daily_logs l where l.id = log_id and (l.user_id = auth.uid() or public.is_executive())));

create table public.work_schedules (
  user_id uuid primary key,
  weekdays smallint[] not null default '{1,2,3,4,5,6}',
  updated_at timestamptz not null default now()
);
grant select, insert, update on public.work_schedules to authenticated;
grant all on public.work_schedules to service_role;
alter table public.work_schedules enable row level security;
create policy "Own or executive read schedules" on public.work_schedules for select to authenticated
  using (user_id = auth.uid() or public.is_executive());
create policy "Executive insert schedules" on public.work_schedules for insert to authenticated
  with check (public.is_executive() and weekdays <@ '{1,2,3,4,5,6,7}'::smallint[]);
create policy "Executive update schedules" on public.work_schedules for update to authenticated
  using (public.is_executive()) with check (public.is_executive() and weekdays <@ '{1,2,3,4,5,6,7}'::smallint[]);

create or replace function public.save_daily_log(_date date, _fields jsonb, _submit boolean, _execution_ids uuid[])
returns uuid language plpgsql security definer set search_path = public as $$
declare
  _uid uuid := auth.uid();
  _today date := (now() at time zone 'America/Bogota')::date;
  _creator uuid := nullif(_fields->>'creator_id','')::uuid;
  _area public.work_area := nullif(_fields->>'area','')::public.work_area;
  _metrics jsonb := coalesce(_fields->'metrics', '{}'::jsonb);
  _focus integer := nullif(_fields->>'focus_seconds_device','')::integer;
  _prev text;
  _id uuid;
  _k text; _v jsonb;
begin
  if _uid is null or not public.is_active_member(_uid)
     or not (public.has_role(_uid,'executive') or public.has_role(_uid,'employee')) then
    raise exception 'Daily Logs are available to Executives and employees only' using errcode = '42501';
  end if;
  if _date is null or _date > _today or _date < _today - 7 then
    raise exception 'Logs can be written for today or the previous 7 days';
  end if;
  if _creator is not null and not public.can_access_creator(_creator) then
    raise exception 'Creator not accessible' using errcode = '42501';
  end if;
  if _area is not null and not (public.is_executive() or public.has_area(_area)) then
    raise exception 'Area not assigned to you' using errcode = '42501';
  end if;
  if jsonb_typeof(_metrics) <> 'object' then raise exception 'Invalid metrics'; end if;
  for _k, _v in select * from jsonb_each(_metrics) loop
    if _k not in ('tasks_completed','reddit_posts','subscribers','revenue_usd','sales','content_pieces','outreach_contacts','other')
       or jsonb_typeof(_v) <> 'number' or (_v::text)::numeric < 0 or (_v::text)::numeric > 1000000 then
      raise exception 'Invalid metric %', _k;
    end if;
  end loop;

  select status into _prev from public.daily_logs where user_id = _uid and log_date = _date for update;

  insert into public.daily_logs as d (user_id, log_date, status, work_completed, accomplishments, blockers, next_priorities,
    creator_id, area, metrics, focus_seconds_device, submitted_at)
  values (_uid, _date, case when _submit then 'submitted' else 'draft' end,
    left(nullif(btrim(_fields->>'work_completed'),''), 4000), left(nullif(btrim(_fields->>'accomplishments'),''), 4000),
    left(nullif(btrim(_fields->>'blockers'),''), 4000), left(nullif(btrim(_fields->>'next_priorities'),''), 4000),
    _creator, _area, _metrics, _focus, case when _submit then now() end)
  on conflict (user_id, log_date) do update set
    status = case when d.status = 'submitted' or _submit then 'submitted' else 'draft' end,
    work_completed = excluded.work_completed, accomplishments = excluded.accomplishments,
    blockers = excluded.blockers, next_priorities = excluded.next_priorities,
    creator_id = excluded.creator_id, area = excluded.area, metrics = excluded.metrics,
    focus_seconds_device = excluded.focus_seconds_device,
    submitted_at = coalesce(d.submitted_at, excluded.submitted_at),
    edited_at = case when d.status = 'submitted' then now() else d.edited_at end,
    blocker_resolved_at = case when excluded.blockers is distinct from d.blockers then null else d.blocker_resolved_at end,
    updated_at = now()
  returning id into _id;

  delete from public.daily_log_tasks where log_id = _id;
  if _execution_ids is not null and array_length(_execution_ids,1) > 0 then
    if exists (select 1 from unnest(_execution_ids) x(eid)
               where not exists (select 1 from public.task_executions e where e.id = x.eid and e.owner_id = _uid
                                 and e.status = 'done' and e.archived_at is null and e.purged_at is null)) then
      raise exception 'Only your own completed tasks can be linked' using errcode = '42501';
    end if;
    insert into public.daily_log_tasks (log_id, execution_id)
    select distinct _id, eid from unnest(_execution_ids) eid on conflict do nothing;
  end if;

  if _submit or _prev = 'submitted' then
    insert into public.audit_events (actor_id, entity, entity_id, action, details)
    values (_uid, 'daily_logs', _id, case when _prev = 'submitted' then 'corrected' else 'submitted' end,
            jsonb_build_object('log_date', _date));
  end if;
  return _id;
end $$;

create or replace function public.resolve_daily_log_blocker(_id uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_executive() then raise exception 'Executives only' using errcode = '42501'; end if;
  update public.daily_logs set blocker_resolved_at = now(), blocker_resolved_by = auth.uid() where id = _id and blockers is not null;
  insert into public.audit_events (actor_id, entity, entity_id, action) values (auth.uid(), 'daily_logs', _id, 'blocker_resolved');
end $$;

create or replace function public.daily_log_team() returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_executive() then raise exception 'Executives only' using errcode = '42501'; end if;
  return coalesce((
    select jsonb_agg(jsonb_build_object(
      'user_id', p.id,
      'name', coalesce(p.nickname, p.full_name, p.email),
      'roles', (select coalesce(jsonb_agg(r.role), '[]') from public.user_roles r where r.user_id = p.id and r.role in ('executive','employee')),
      'areas', (select coalesce(jsonb_agg(a.area), '[]') from public.user_areas a where a.user_id = p.id),
      'weekdays', coalesce((select to_jsonb(w.weekdays) from public.work_schedules w where w.user_id = p.id), '[1,2,3,4,5,6]'::jsonb)
    ) order by coalesce(p.nickname, p.full_name, p.email))
    from public.profiles p
    where p.membership_removed_at is null and p.access_revoked_at is null
      and exists (select 1 from public.user_roles r where r.user_id = p.id and r.role in ('executive','employee'))
  ), '[]'::jsonb);
end $$;

revoke all on function public.save_daily_log(date, jsonb, boolean, uuid[]) from public, anon;
revoke all on function public.resolve_daily_log_blocker(uuid) from public, anon;
revoke all on function public.daily_log_team() from public, anon;
grant execute on function public.save_daily_log(date, jsonb, boolean, uuid[]) to authenticated;
grant execute on function public.resolve_daily_log_blocker(uuid) to authenticated;
grant execute on function public.daily_log_team() to authenticated;