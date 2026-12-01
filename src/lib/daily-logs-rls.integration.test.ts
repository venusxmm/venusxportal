// @vitest-environment node

import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { beforeEach, describe, expect, it } from "vitest";

const migration = readFileSync(resolve(process.cwd(), "drizzle/migrations/0044_daily_logs.sql"), "utf8");
const exec = "00000000-0000-0000-0000-000000000001";
const empA = "00000000-0000-0000-0000-000000000002";
const empB = "00000000-0000-0000-0000-000000000003";
const creator = "00000000-0000-0000-0000-000000000004";
const doneA = "10000000-0000-0000-0000-000000000001";
const openA = "10000000-0000-0000-0000-000000000002";
const doneB = "10000000-0000-0000-0000-000000000003";

let db: PGlite;
async function as<T>(uid: string, q: () => Promise<T>): Promise<T> {
  await db.exec("begin");
  await db.exec(`select set_config('request.jwt.claim.sub','${uid}',true); set local role authenticated;`);
  try {
    const r = await q();
    await db.exec("commit");
    return r;
  } catch (e) {
    await db.exec("rollback");
    throw e;
  } finally {
    await db.exec("reset role");
  }
}
const today = "(now() at time zone 'America/Bogota')::date";
const save = (fields = "{}", submit = false, ids = "'{}'::uuid[]", date = today) =>
  db.query<{ save_daily_log: string }>(`select public.save_daily_log(${date}, '${fields}'::jsonb, ${submit}, ${ids})`);

describe("daily logs permissions", () => {
  beforeEach(async () => {
    db = new PGlite();
    await db.exec(`
      create role authenticated nologin; create role anon nologin; create role service_role nologin;
      create schema auth;
      create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true),'')::uuid $$;
      create type public.app_role as enum ('executive','employee','creator','partner');
      create type public.work_area as enum ('marketing','sharing','operations','creator_management','chatting','creator_manager','admin');
      create table public.profiles (id uuid primary key, full_name text, nickname text, email text, membership_removed_at timestamptz, access_revoked_at timestamptz);
      create table public.user_roles (user_id uuid, role public.app_role);
      create table public.user_areas (user_id uuid, area public.work_area);
      create table public.creators (id uuid primary key);
      create table public.task_executions (id uuid primary key, owner_id uuid, status text, archived_at timestamptz, purged_at timestamptz);
      create table public.audit_events (actor_id uuid, entity text, entity_id uuid, action text, details jsonb);
      grant usage on schema auth, public to authenticated;
      grant select on public.task_executions, public.user_roles to authenticated;
      create function public.has_role(_u uuid, _r public.app_role) returns boolean language sql stable security definer as $$ select exists(select 1 from public.user_roles where user_id=_u and role=_r) $$;
      create function public.is_executive() returns boolean language sql stable security definer as $$ select public.has_role(auth.uid(),'executive') $$;
      create function public.is_active_member(_u uuid) returns boolean language sql stable as $$ select true $$;
      create function public.has_area(_a public.work_area) returns boolean language sql stable security definer as $$ select exists(select 1 from public.user_areas where user_id=auth.uid() and area=_a) $$;
      create function public.can_access_creator(_c uuid) returns boolean language sql stable as $$ select public.is_executive() $$;
      insert into public.profiles(id, full_name) values ('${exec}','Exec'),('${empA}','A'),('${empB}','B'),('${creator}','C');
      insert into public.user_roles values ('${exec}','executive'),('${empA}','employee'),('${empB}','employee'),('${creator}','creator');
      insert into public.user_areas values ('${empA}','chatting');
      insert into public.task_executions values ('${doneA}','${empA}','done',null,null),('${openA}','${empA}','todo',null,null),('${doneB}','${empB}','done',null,null);
    `);
    await db.exec(migration);
  });

  it("keeps one log per person per day across repeated saves", async () => {
    await as(empA, () => save('{"work_completed":"one"}'));
    await as(empA, () => save('{"work_completed":"two"}', true));
    await as(empA, () => save('{"work_completed":"three"}'));
    const r = await db.query<{ n: number; status: string; w: string }>(`select count(*)::int n, max(status) status, max(work_completed) w from public.daily_logs`);
    expect(r.rows[0]).toEqual({ n: 1, status: "submitted", w: "three" });
  });

  it("hides other employees' logs but shows all to executives", async () => {
    await as(empA, () => save('{"work_completed":"a"}'));
    await as(empB, () => save('{"work_completed":"b"}'));
    const b = await as(empB, () => db.query(`select * from public.daily_logs`));
    expect(b.rows).toHaveLength(1);
    const e = await as(exec, () => db.query(`select * from public.daily_logs`));
    expect(e.rows).toHaveLength(2);
  });

  it("blocks direct writes and creators", async () => {
    await expect(as(empA, () => db.query(`insert into public.daily_logs(user_id, log_date) values ('${empB}', current_date)`))).rejects.toThrow();
    await expect(as(creator, () => save())).rejects.toThrow(/Executives and employees/);
  });

  it("only links the person's own completed tasks", async () => {
    await expect(as(empA, () => save("{}", false, `array['${doneB}']::uuid[]`))).rejects.toThrow(/own completed/);
    await expect(as(empA, () => save("{}", false, `array['${openA}']::uuid[]`))).rejects.toThrow(/own completed/);
    await as(empA, () => save("{}", false, `array['${doneA}','${doneA}']::uuid[]`));
    const r = await db.query(`select * from public.daily_log_tasks`);
    expect(r.rows).toHaveLength(1);
  });

  it("rejects future dates, dates older than 7 days, unassigned areas and negative metrics", async () => {
    await expect(as(empA, () => save("{}", false, "'{}'::uuid[]", `${today} + 1`))).rejects.toThrow(/previous 7 days/);
    await expect(as(empA, () => save("{}", false, "'{}'::uuid[]", `${today} - 8`))).rejects.toThrow(/previous 7 days/);
    await expect(as(empA, () => save('{"area":"marketing"}'))).rejects.toThrow(/Area/);
    await expect(as(empA, () => save('{"metrics":{"sales":-1}}'))).rejects.toThrow(/Invalid metric/);
  });

  it("restricts team view and blocker resolution to executives", async () => {
    await expect(as(empA, () => db.query(`select public.daily_log_team()`))).rejects.toThrow(/Executives only/);
    const t = await as(exec, () => db.query<{ daily_log_team: unknown[] }>(`select public.daily_log_team()`));
    expect(t.rows[0]?.daily_log_team).toHaveLength(3);
    await expect(as(empA, () => db.query(`insert into public.work_schedules(user_id) values ('${empA}')`))).rejects.toThrow();
  });
});
