-- 무한의 탑 온라인 순위(Supabase). 2026-12-24에 프로젝트 abyss-bell에 올린 것과 같다
-- 표는 노출되지 않는 tower 스키마에 두고, 아래 함수 셋으로만 읽고 쓴다
-- 순위에서 가리기: update tower.player set hidden = true where nick = '...';
create schema if not exists tower;
revoke all on schema tower from public, anon, authenticated;

create table tower.player (
  id uuid primary key,
  secret text not null,
  nick text not null check (char_length(nick) between 1 and 10),
  hidden boolean not null default false,
  made timestamptz not null default now(),
  seen timestamptz not null default now()
);
comment on column tower.player.secret is '기기가 만든 비밀값의 sha256. 이 값을 아는 기기만 자기 기록을 고친다';
comment on column tower.player.hidden is '운영자가 순위에서 가릴 때 true';

create table tower.record (
  player uuid not null references tower.player(id) on delete cascade,
  cls text not null check (cls in ('knight','mage','rogue','gunner','witch','lancer')),
  level int not null check (level between 1 and 200),
  floor int not null check (floor between 1 and 9999),
  ms int check (ms between 100 and 35999000),
  at timestamptz not null default now(),
  primary key (player, cls)
);
create index record_order on tower.record (floor desc, ms asc nulls last);
alter table tower.player enable row level security;
alter table tower.record enable row level security;

-- p_nick이 null이면 저절로 올리는 것: 서버의 이름을 그대로 두고, 이미 지운 사람이면 되살리지 않는다(gone)
create function public.tower_submit(p_player uuid, p_secret text, p_nick text, p_rows jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_nick text; v_hash text; v_old tower.player; r jsonb; n int := 0; v_floor int; v_ms int; v_level int; v_cls text;
begin
  if p_nick is not null then
    v_nick := btrim(regexp_replace(regexp_replace(p_nick, '[[:cntrl:]\u00ad\u034f\u115f\u1160\u17b4\u17b5\u180b-\u180f\u200b-\u200f\u2028-\u202e\u2060-\u206f\u2800\u3164\ufe00-\ufe0f\ufeff\uffa0]', '', 'g'), '\s+', ' ', 'g'));
    if char_length(v_nick) not between 1 and 10 then raise exception 'nick'; end if;
  end if;
  if p_player is null or char_length(coalesce(p_secret, '')) not between 24 and 200 then raise exception 'secret'; end if;
  if jsonb_typeof(p_rows) is distinct from 'array' or jsonb_array_length(p_rows) > 6 then raise exception 'rows'; end if;
  v_hash := encode(sha256(convert_to(p_secret, 'UTF8')), 'hex');
  select * into v_old from tower.player where id = p_player for update;
  if not found then
    if v_nick is null then raise exception 'gone'; end if;
    if (select count(*) from tower.player) >= 50000 then raise exception 'full'; end if;
    insert into tower.player (id, secret, nick) values (p_player, v_hash, v_nick) on conflict (id) do nothing;
    if not found then raise exception 'slow'; end if;
  else
    if v_old.secret <> v_hash then raise exception 'secret'; end if;
    if clock_timestamp() - v_old.seen < interval '1 second' then raise exception 'slow'; end if;
    v_nick := coalesce(v_nick, v_old.nick);
    update tower.player set nick = v_nick, seen = clock_timestamp() where id = p_player;
  end if;
  for r in select value from jsonb_array_elements(p_rows) loop
    v_cls := r->>'cls'; v_floor := (r->>'floor')::int; v_ms := nullif((r->>'ms')::int, 0); v_level := (r->>'level')::int;
    insert into tower.record as t (player, cls, level, floor, ms) values (p_player, v_cls, v_level, v_floor, v_ms)
    on conflict (player, cls) do update set level = excluded.level, floor = excluded.floor, ms = excluded.ms, at = now()
      where excluded.floor > t.floor or (excluded.floor = t.floor and excluded.ms is not null and (t.ms is null or excluded.ms < t.ms));
    if found then n := n + 1; end if;
  end loop;
  return jsonb_build_object('nick', v_nick, 'changed', n);
end $$;

create function public.tower_top(p_player uuid default null, p_cls text default null)
returns jsonb language sql stable security definer set search_path = '' as $$
  with a as (
    select p.nick, r.cls, r.level, r.floor, r.ms, r.at, r.player is not distinct from p_player as me,
           rank() over (order by r.floor desc, r.ms asc nulls last) as rank
    from tower.record r join tower.player p on p.id = r.player
    where not p.hidden and (p_cls is null or r.cls = p_cls)
  ), t as (select * from a order by rank, at limit 100)
  select jsonb_build_object(
    'total', (select count(*) from a),
    'rows', coalesce((select jsonb_agg(jsonb_build_object('rank', rank, 'nick', nick, 'cls', cls, 'level', level, 'floor', floor, 'ms', ms, 'me', me) order by rank, at) from t), '[]'::jsonb),
    'mine', case when p_player is null then '[]'::jsonb else coalesce((select jsonb_agg(jsonb_build_object('rank', rank, 'nick', nick, 'cls', cls, 'level', level, 'floor', floor, 'ms', ms, 'me', true) order by rank, at) from a where me), '[]'::jsonb) end)
$$;

create function public.tower_forget(p_player uuid, p_secret text)
returns boolean language plpgsql security definer set search_path = '' as $$
begin
  delete from tower.player where id = p_player and secret = encode(sha256(convert_to(coalesce(p_secret, ''), 'UTF8')), 'hex');
  return found;
end $$;

revoke all on function public.tower_submit(uuid, text, text, jsonb), public.tower_top(uuid, text), public.tower_forget(uuid, text) from public;
grant execute on function public.tower_submit(uuid, text, text, jsonb), public.tower_top(uuid, text), public.tower_forget(uuid, text) to anon, authenticated;
