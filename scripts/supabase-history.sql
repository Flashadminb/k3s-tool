-- Device history on Supabase (worker/monitor.js). Paste once into the SQL Editor of the idata-history project; safe to run again.
-- The tables sit in schema "mon", which the Data API does not expose. Only the three functions below can be called, and
-- only with the project's secret key. One partition per day: an old day is dropped whole, so its space is free at once.
create schema if not exists mon;
revoke all on schema mon from public;
create table if not exists mon.ev(serial text not null, at bigint not null, kind text not null, v jsonb, primary key(serial, at, kind)) partition by range(at);
create table if not exists mon.snap(at bigint primary key, n int, v text) partition by range(at);

create or replace function public.mon_add(p jsonb) returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  day constant bigint := 86400000;
  cap constant bigint := 400 * 1024 * 1024;   -- the free plan turns read-only at 500 MB
  today int := floor(extract(epoch from now()) / 86400);
  keep int := least(30, greatest(7, coalesce((p->>'keep')::int, 30)));
  t text; d int; size bigint;
begin
  perform pg_catalog.pg_advisory_xact_lock(746101);
  for t in select c.relname from pg_catalog.pg_class c join pg_catalog.pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'mon' and c.relkind = 'r' and c.relname ~ '^(ev|snap)_[0-9]+$' and substring(c.relname from '[0-9]+$')::int < today - keep
  loop execute format('drop table mon.%I', t); end loop;
  size := pg_catalog.pg_database_size(pg_catalog.current_database());
  if size >= cap then return jsonb_build_object('ok', false, 'full', true, 'mb', size / 1048576); end if;
  for d in today - 2 .. today + 1 loop
    foreach t in array array['ev', 'snap'] loop
      if pg_catalog.to_regclass(format('mon.%I', t || '_' || d)) is null then
        execute format('create table mon.%I partition of mon.%I for values from (%s) to (%s)', t || '_' || d, t, d * day, (d + 1) * day);
      end if;
    end loop;
  end loop;
  insert into mon.ev(serial, at, kind, v)
    select e->>0, (e->>1)::bigint, e->>2, e->3 from jsonb_array_elements(coalesce(p->'evs', '[]')) e
    where (e->>1)::bigint >= (today - 2) * day and (e->>1)::bigint < (today + 2) * day
    on conflict do nothing;
  insert into mon.snap(at, n, v)
    select (s->>0)::bigint, (s->>1)::int, s->>2 from (select p->'snap' s) x
    where (s->>0)::bigint >= (today - 2) * day and (s->>0)::bigint < (today + 2) * day
    on conflict do nothing;
  return jsonb_build_object('ok', true, 'mb', size / 1048576);
end $$;

create or replace function public.mon_hist(p jsonb) returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('at', x.at, 'k', x.kind, 'v', x.v) order by x.at desc), '[]') from
    (select at, kind, v from mon.ev where serial = p->>'serial' and at < (p->>'before')::bigint and at >= (p->>'since')::bigint order by at desc limit 200) x
$$;

create or replace function public.mon_drop(p jsonb) returns jsonb language sql security definer set search_path = '' as $$
  delete from mon.ev where serial = p->>'serial';
  select '{"ok":true}'::jsonb
$$;

revoke all on function public.mon_add(jsonb), public.mon_hist(jsonb), public.mon_drop(jsonb) from public, anon, authenticated;
grant execute on function public.mon_add(jsonb), public.mon_hist(jsonb), public.mon_drop(jsonb) to service_role;
notify pgrst, 'reload schema';
