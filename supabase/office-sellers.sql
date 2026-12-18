-- 공구 오피스 (/office) · 셀러 모듈 (office/mod-sellers.js) — 2026-12-10
-- 공구 제안관 Supabase(jyrguzogbuurfuopvrvl) SQL 편집기에 그대로 실행. 여러 번 실행해도 안전하다.
-- 먼저 supabase/schema.sql (+ office-catalog.sql 이 있으면 링크 만들기 · 사람마다 링크가 됨) 이 실행돼 있어야 한다.
--
-- 표
--   cat_sellers_master      셀러 · 인플루언서 한 명단 (인스타 아이디 기준으로 합침, 없으면 이름)
--   cat_sellers_master_log  이력 (사람이 고친 칸 · DM 보냄 · 답장 · 그룹 담기)
--   cat_sm_groups / cat_sm_group_members   인플루언서 그룹 (최대 인원 · 이미 있는 사람 건너뜀)
--   cat_sm_offers           협업 제안 (그룹 + 문구 틀)
--   cat_sm_dm               인스타 DM 발송 대기열 — 같은 사람에게 같은 제안 · 같은 문구 틀은 한 번만 (유일 색인으로 막음)
--   cat_sm_settings         보내기 스위치 · 하루 한도 · 간격 · 발송기 살아 있음
--   cat_sm_bridge           맥미니 수집기 · 발송기 열쇠 (해시만 저장 — 열쇠 원문은 맥미니 .env 에만)
-- 권한: 표는 전부 cat_is_admin() 만. 맥미니는 열쇠가 맞을 때만 도는 함수(cat_sm_import · cat_sm_dm_claim · cat_sm_dm_report …)로만 들어온다.

-- ── 1) 셀러 명단 ─────────────────────────────────────────
create table if not exists public.cat_sellers_master (
  id uuid primary key default gen_random_uuid(),
  key text not null unique,                        -- 'ig:<아이디>' 또는 'nm:<이름>'
  ig text,                                         -- 인스타 아이디 (소문자, @ 없음)
  name text,                                       -- 셀러명 · 활동명
  contact_name text,                               -- 실명 · 담당자
  phone text,
  email text,
  platform text not null default 'instagram' check (platform in ('instagram','youtube','tiktok','blog','etc')),
  youtube text,
  youtube_subs int,
  followers int,
  er numeric(6,2),                                 -- 참여율 %
  gender text,
  bio text,
  category text,                                   -- 사람이 고른 카테고리 (있으면 이것)
  category_auto text,                              -- 수집기가 소개 글로 짐작한 카테고리
  cat text generated always as (coalesce(category, category_auto, '기타')) stored,
  tier text not null default 'influencer' check (tier in ('seller','influencer')),   -- seller = 우리와 거래 · 신청 · 링크 받은 사람
  status text not null default '대기' check (status in ('대기','거래중','보류','거래종료')),
  status_set boolean not null default false,       -- 사람이 상태를 고쳤으면 수집기가 안 바꿈
  name_set boolean not null default false,
  manager text,                                    -- 우리 담당자
  memo text,
  tags text[] not null default '{}',
  sources text[] not null default '{}',            -- 시트 셀러 · 인플루언서 리스트 · 공구 수집 · 시딩 · 셀러 신청 · 공구 신청 · 링크 · 직접 등록
  deals int not null default 0,                    -- 공구 진행 횟수 (시트 공구진행)
  last_deal text,                                  -- 마지막 공구 달 'YYYY.MM'
  last_contact_at timestamptz,
  link_id uuid,                                    -- 이 사람 카탈로그 링크 (cat_links)
  src_meta jsonb not null default '{}',
  deleted_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  updated_by text
);
create index if not exists cat_sm_ig on public.cat_sellers_master (ig);
create index if not exists cat_sm_list on public.cat_sellers_master (tier, status) where deleted_at is null;
create index if not exists cat_sm_cat on public.cat_sellers_master (cat, followers desc) where deleted_at is null;
create index if not exists cat_sm_fol on public.cat_sellers_master (followers desc nulls last) where deleted_at is null;
-- 12-10 오푸스 분석: 분야 꼬리표(리빙 · 육아 · 음식 · 건기식 …) + 특징 한 줄 — 맥미니 gonggu-analyze 가 채움
alter table public.cat_sellers_master add column if not exists fields text[] not null default '{}';
alter table public.cat_sellers_master add column if not exists traits text;
alter table public.cat_sellers_master add column if not exists analyzed_at timestamptz;
create index if not exists cat_sm_fields on public.cat_sellers_master using gin (fields) where deleted_at is null;

create table if not exists public.cat_sellers_master_log (
  id bigserial primary key,
  seller_id uuid references public.cat_sellers_master(id) on delete cascade,
  at timestamptz not null default now(),
  by text,
  action text not null,
  changes jsonb not null default '{}'
);
create index if not exists cat_sm_log_seller on public.cat_sellers_master_log (seller_id, at desc);

-- 사람이 고친 칸 표시 + 이력 (수집기가 고친 팔로워 수 같은 것은 이력에 안 남김)
create or replace function public.cat_sm_before() returns trigger language plpgsql set search_path = public as $$
begin
  new.updated_at := now();
  if tg_op = 'UPDATE' and coalesce(new.updated_by, '') <> '수집기' then
    if new.status is distinct from old.status then new.status_set := true; end if;
    if new.name is distinct from old.name then new.name_set := true; end if;
  end if;
  return new;
end $$;

create or replace function public.cat_sm_after() returns trigger language plpgsql security definer set search_path = public as $$
declare d jsonb := '{}'; f text;
begin
  if tg_op = 'INSERT' then
    insert into public.cat_sellers_master_log (seller_id, by, action, changes) values (new.id, new.updated_by, '등록', jsonb_build_object('sources', new.sources));
    return new;
  end if;
  foreach f in array array['name','status','manager','memo','phone','email','category','contact_name','tags','deleted_at','tier'] loop
    if (to_jsonb(new) -> f) is distinct from (to_jsonb(old) -> f) then
      d := d || jsonb_build_object(f, jsonb_build_array(to_jsonb(old) -> f, to_jsonb(new) -> f));
    end if;
  end loop;
  if d <> '{}' then
    insert into public.cat_sellers_master_log (seller_id, by, action, changes)
    values (new.id, new.updated_by, case when new.deleted_at is not null and old.deleted_at is null then '삭제' when new.deleted_at is null and old.deleted_at is not null then '되살림' else '수정' end, d);
  end if;
  return new;
end $$;

drop trigger if exists cat_sm_before on public.cat_sellers_master;
create trigger cat_sm_before before insert or update on public.cat_sellers_master for each row execute function public.cat_sm_before();
drop trigger if exists cat_sm_after on public.cat_sellers_master;
create trigger cat_sm_after after insert or update on public.cat_sellers_master for each row execute function public.cat_sm_after();

-- ── 2) 그룹 ─────────────────────────────────────────────
create table if not exists public.cat_sm_groups (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 1 and 60),
  max_members int not null default 100 check (max_members between 1 and 5000),
  memo text,
  deleted_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index if not exists cat_sm_groups_name on public.cat_sm_groups (name) where deleted_at is null;

create table if not exists public.cat_sm_group_members (
  group_id uuid not null references public.cat_sm_groups(id) on delete cascade,
  seller_id uuid not null references public.cat_sellers_master(id) on delete cascade,
  added_at timestamptz not null default now(),
  primary key (group_id, seller_id)
);

-- ── 3) 협업 제안 · DM 대기열 ─────────────────────────────
create table if not exists public.cat_sm_offers (
  id uuid primary key default gen_random_uuid(),
  title text not null check (char_length(title) between 1 and 80),
  group_id uuid references public.cat_sm_groups(id) on delete set null,
  brand text,
  template text not null check (char_length(template) between 1 and 1500),
  link_mode text not null default 'none' check (link_mode in ('none','fixed','each')),   -- each = 사람마다 카탈로그 링크 새로
  link_url text,
  status text not null default '초안' check (status in ('초안','보내는 중','멈춤','끝')),
  confirmed_at timestamptz,
  confirmed_by text,
  deleted_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.cat_sm_dm (
  id bigserial primary key,
  offer_id uuid not null references public.cat_sm_offers(id) on delete cascade,
  seller_id uuid not null references public.cat_sellers_master(id) on delete cascade,
  ig text not null,
  tpl_hash text not null,                          -- md5(문구 틀) — 다른 제안이라도 같은 틀이면 같은 사람에게 다시 안 감
  text text not null,
  status text not null default '대기' check (status in ('대기','보내는 중','보냄','실패','답장','취소')),
  tries int not null default 0,
  error text,
  thread text,
  claimed_at timestamptz,
  sent_at timestamptz,
  reply_at timestamptz,
  reply_text text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
-- 5번 규칙: 같은 사람에게 같은 제안 한 번 · 같은 문구 틀 한 번
create unique index if not exists cat_sm_dm_once on public.cat_sm_dm (offer_id, seller_id);
create unique index if not exists cat_sm_dm_tpl_once on public.cat_sm_dm (lower(ig), tpl_hash);
create index if not exists cat_sm_dm_status on public.cat_sm_dm (status, id);

-- 12-10 사장님 "dm에 첨부할 사진" — 제안마다 사진 1장 (글을 보낸 뒤 같은 대화방에 사진)
alter table public.cat_sm_offers add column if not exists image_url text;
alter table public.cat_sm_dm add column if not exists image_url text;

-- 12-18 사장님 "협업 제안 예약 발송" — 보낼 때를 정해 두면 그 시각 전에는 발송기가 안 꺼냄 (비우면 바로)
alter table public.cat_sm_offers add column if not exists send_at timestamptz;

create table if not exists public.cat_sm_settings (
  id int primary key default 1 check (id = 1),
  send_on boolean not null default false,          -- 처음은 꺼짐 — 사장님이 켜야 실제로 나감
  day_max int not null default 20 check (day_max between 0 and 200),
  gap_min int not null default 12 check (gap_min between 1 and 240),
  cooldown_days int not null default 7 check (cooldown_days between 0 and 365),   -- 다른 제안이라도 이 기간 안에 받은 사람은 건너뜀
  sender_ig text,                                  -- 발송 계정 (발송기가 알려 줌)
  beat_at timestamptz,                             -- 발송기 마지막 신호
  beat_msg text,
  import_at timestamptz,                           -- 수집기 마지막 가져옴
  import_msg text
);
insert into public.cat_sm_settings (id) values (1) on conflict (id) do nothing;

create table if not exists public.cat_sm_bridge (
  id int primary key default 1 check (id = 1),
  key_hash text not null
);
-- 맥미니 .env GONGGU_BRIDGE_KEY 의 sha256 (원문은 저장소에 없음). 열쇠를 바꾸면 이 값만 바꾼다.
insert into public.cat_sm_bridge (id, key_hash) values (1, '8a8d35bff33ed542fdcda433632a230dfe832e71e8f0accb9aa169c02ed67f1a')
  on conflict (id) do nothing;

do $$ begin
  if not exists (select 1 from pg_trigger where tgname = 'cat_sm_groups_touch') then
    create trigger cat_sm_groups_touch before update on public.cat_sm_groups for each row execute function public.cat_touch();
  end if;
  if not exists (select 1 from pg_trigger where tgname = 'cat_sm_offers_touch') then
    create trigger cat_sm_offers_touch before update on public.cat_sm_offers for each row execute function public.cat_touch();
  end if;
  if not exists (select 1 from pg_trigger where tgname = 'cat_sm_dm_touch') then
    create trigger cat_sm_dm_touch before update on public.cat_sm_dm for each row execute function public.cat_touch();
  end if;
end $$;

-- ── 4) 권한 ─────────────────────────────────────────────
alter table public.cat_sellers_master enable row level security;
alter table public.cat_sellers_master_log enable row level security;
alter table public.cat_sm_groups enable row level security;
alter table public.cat_sm_group_members enable row level security;
alter table public.cat_sm_offers enable row level security;
alter table public.cat_sm_dm enable row level security;
alter table public.cat_sm_settings enable row level security;
alter table public.cat_sm_bridge enable row level security;   -- 정책 없음 = 아무도 직접 못 읽음

do $$
declare t text;
begin
  foreach t in array array['cat_sellers_master','cat_sellers_master_log','cat_sm_groups','cat_sm_group_members','cat_sm_offers','cat_sm_dm','cat_sm_settings'] loop
    execute format('drop policy if exists %I on public.%I', t || '_admin', t);
    execute format('create policy %I on public.%I for all to authenticated using (public.cat_is_admin()) with check (public.cat_is_admin())', t || '_admin', t);
  end loop;
end $$;

-- ── 5) 함수 — 화면(관리자) ───────────────────────────────
create or replace function public._cat_sm_admin() returns void language plpgsql stable set search_path = public as $$
begin
  if not public.cat_is_admin() then raise exception '관리자만 쓸 수 있어요' using errcode = '42501'; end if;
end $$;

-- 그룹에 담기: 이미 있는 사람 · 최대 인원 넘는 사람은 건너뜀
create or replace function public.cat_sm_group_add(p_group uuid, p_ids uuid[]) returns jsonb
language plpgsql security definer set search_path = public as $$
declare g public.cat_sm_groups; n_now int; room int; added int := 0; exist int; total int;
begin
  perform public._cat_sm_admin();
  select * into g from public.cat_sm_groups where id = p_group and deleted_at is null;
  if g.id is null then raise exception '그룹이 없어요'; end if;
  total := coalesce(array_length(p_ids, 1), 0);
  select count(*) into exist from public.cat_sm_group_members where group_id = p_group and seller_id = any(p_ids);
  select count(*) into n_now from public.cat_sm_group_members where group_id = p_group;
  room := greatest(g.max_members - n_now, 0);
  with pick as (
    select x.id, x.ord from unnest(p_ids) with ordinality as x(id, ord)
    join public.cat_sellers_master m on m.id = x.id and m.deleted_at is null
    where not exists (select 1 from public.cat_sm_group_members gm where gm.group_id = p_group and gm.seller_id = x.id)
    order by x.ord limit room
  ), ins as (
    insert into public.cat_sm_group_members (group_id, seller_id) select p_group, id from pick on conflict do nothing returning seller_id
  ), lg as (
    insert into public.cat_sellers_master_log (seller_id, by, action, changes)
    select seller_id, '관리자', '그룹 담기', jsonb_build_object('group', g.name) from ins returning 1
  )
  select count(*) into added from lg;
  return jsonb_build_object('added', added, 'exist', exist, 'full', greatest(total - exist - added, 0), 'max', g.max_members, 'now', n_now + added);
end $$;

-- 문구 틀 채우기: {이름} {아이디} {브랜드} {링크}
create or replace function public._cat_sm_fill(p_tpl text, m public.cat_sellers_master, p_brand text, p_link text) returns text
language sql immutable as $$
  select replace(replace(replace(replace(p_tpl,
    '{이름}', coalesce(nullif(trim(m.name), ''), m.ig, '')),
    '{아이디}', coalesce('@' || m.ig, '')),
    '{브랜드}', coalesce(p_brand, '')),
    '{링크}', coalesce(p_link, ''));
$$;

-- 미리보기: 누구에게 무슨 글이 가는지 · 누가 왜 빠지는지 (아무것도 저장 안 함)
create or replace function public.cat_sm_offer_preview(p_offer uuid) returns table (seller_id uuid, ig text, name text, followers int, text text, skip text)
language plpgsql security definer set search_path = public as $$
declare o public.cat_sm_offers; s public.cat_sm_settings; h text;
begin
  perform public._cat_sm_admin();
  select * into o from public.cat_sm_offers where id = p_offer and deleted_at is null;
  if o.id is null then raise exception '제안이 없어요'; end if;
  select * into s from public.cat_sm_settings where id = 1;
  h := md5(o.template);
  return query
  select m.id, m.ig, m.name, m.followers,
    public._cat_sm_fill(o.template, m, o.brand, case o.link_mode when 'fixed' then o.link_url when 'each' then '(보낼 때 이 분 전용 카탈로그 링크)' else '' end),
    case
      when m.ig is null or m.ig = '' then '인스타 아이디 없음'
      when m.status in ('보류','거래종료') then '상태 ' || m.status
      when exists (select 1 from public.cat_sm_dm d where d.offer_id = o.id and d.seller_id = m.id) then '이미 이 제안을 받음'
      when exists (select 1 from public.cat_sm_dm d where lower(d.ig) = lower(m.ig) and d.tpl_hash = h) then '같은 문구를 이미 받음'
      when s.cooldown_days > 0 and exists (select 1 from public.cat_sm_dm d where lower(d.ig) = lower(m.ig) and d.status <> '취소'
             and coalesce(d.sent_at, d.created_at) > now() - make_interval(days => s.cooldown_days)) then s.cooldown_days || '일 안에 다른 제안을 받음'
      when exists (select 1 from public.cat_sm_dm d where lower(d.ig) = lower(m.ig) and d.status = '답장') then '이미 답장한 분 (직접 이어서)'
      else null end
  from public.cat_sm_group_members gm
  join public.cat_sellers_master m on m.id = gm.seller_id and m.deleted_at is null
  where gm.group_id = o.group_id
  order by gm.added_at, m.followers desc nulls last;
end $$;

-- [보내기] 확정: 미리보기에서 빠지지 않은 사람만 대기열에 넣음. 사람마다 링크면 cat_links 를 새로 만듦(이미 있으면 그 링크)
create or replace function public.cat_sm_offer_send(p_offer uuid, p_by text default '관리자') returns jsonb
language plpgsql security definer set search_path = public as $$
declare o public.cat_sm_offers; r record; m public.cat_sellers_master; lnk text; tok text; added int := 0; skipped int := 0; h text;
begin
  perform public._cat_sm_admin();
  select * into o from public.cat_sm_offers where id = p_offer and deleted_at is null for update;
  if o.id is null then raise exception '제안이 없어요'; end if;
  if o.group_id is null then raise exception '그룹을 먼저 골라 주세요'; end if;
  if o.link_mode = 'fixed' and coalesce(o.link_url, '') = '' then raise exception '링크 주소가 비어 있어요'; end if;
  if o.link_mode = 'each' and to_regclass('public.cat_links') is null then raise exception '링크 표(cat_links)가 아직 없어요 — office-catalog.sql 먼저'; end if;
  h := md5(o.template);
  for r in select * from public.cat_sm_offer_preview(p_offer) loop
    if r.skip is not null then skipped := skipped + 1; continue; end if;
    select * into m from public.cat_sellers_master where id = r.seller_id;
    lnk := case o.link_mode when 'fixed' then o.link_url else null end;
    if o.link_mode = 'each' then
      tok := null;
      if m.link_id is not null then
        execute 'select token from public.cat_links where id = $1 and deleted_at is null' into tok using m.link_id;
      end if;
      if tok is null then
        execute 'insert into public.cat_links (recipient_name, memo) values ($1, $2) returning id, token'
          into m.link_id, tok
          using left(coalesce(nullif(trim(m.name), ''), m.ig) || ' (@' || m.ig || ')', 100), left('협업 제안 · ' || o.title, 500);
        update public.cat_sellers_master set link_id = m.link_id, updated_by = '수집기' where id = m.id;
      end if;
      lnk := 'https://brightbeed.kr/c/?t=' || tok;
    end if;
    insert into public.cat_sm_dm (offer_id, seller_id, ig, tpl_hash, text, image_url)
      values (o.id, m.id, lower(m.ig), h, public._cat_sm_fill(o.template, m, o.brand, lnk), nullif(trim(o.image_url), ''))
      on conflict do nothing;
    if found then added := added + 1; else skipped := skipped + 1; end if;
  end loop;
  update public.cat_sm_offers set status = '보내는 중', confirmed_at = coalesce(confirmed_at, now()), confirmed_by = coalesce(confirmed_by, p_by) where id = o.id;
  return jsonb_build_object('queued', added, 'skipped', skipped);
end $$;

-- 사람에게 카탈로그 링크 만들기 (이미 있으면 그 링크) → 토큰
create or replace function public.cat_sm_make_link(p_seller uuid) returns text
language plpgsql security definer set search_path = public as $$
declare m public.cat_sellers_master; tok text; lid uuid;
begin
  perform public._cat_sm_admin();
  if to_regclass('public.cat_links') is null then raise exception '링크 표(cat_links)가 아직 없어요 — office-catalog.sql 먼저'; end if;
  select * into m from public.cat_sellers_master where id = p_seller and deleted_at is null;
  if m.id is null then raise exception '셀러가 없어요'; end if;
  if m.link_id is not null then
    execute 'select token from public.cat_links where id = $1 and deleted_at is null' into tok using m.link_id;
    if tok is not null then return tok; end if;
  end if;
  execute 'insert into public.cat_links (recipient_name, manager_name, memo) values ($1, $2, $3) returning id, token'
    into lid, tok
    using left(coalesce(nullif(trim(m.name), ''), m.ig, '셀러') || coalesce(' (@' || m.ig || ')', ''), 100), left(m.manager, 50), '셀러 명단에서 만듦';
  update public.cat_sellers_master set link_id = lid, updated_by = '관리자' where id = m.id;
  return tok;
end $$;

-- 공구 사이트 안 출처(셀러 신청 · 공구 신청 · 링크 수신자)를 명단에 합침 — 화면 [새로 합치기] 와 수집기가 부름
create or replace function public._cat_sm_pull_site() returns int
language plpgsql security definer set search_path = public as $$
declare n int := 0; k int;
begin
  -- 셀러 신청 (cat_sellers)
  with src as (
    select distinct on (key) * from (
      select coalesce('ig:' || lower(substring(channel_url from 'instagram\.com/([A-Za-z0-9_.]+)')), 'nm:' || lower(regexp_replace(coalesce(name, contact_name, ''), '\s', '', 'g'))) as key,
        lower(substring(channel_url from 'instagram\.com/([A-Za-z0-9_.]+)')) as ig, coalesce(name, contact_name) as name, contact_name, phone, email, memo, status, created_at
      from public.cat_sellers where coalesce(name, contact_name, channel_url) is not null
    ) x where key not in ('nm:') order by key, created_at desc
  )
  insert into public.cat_sellers_master as m (key, ig, name, contact_name, phone, email, memo, tier, status, sources, updated_by, src_meta)
  select key, ig, name, contact_name, phone, email, memo, 'seller',
    case status when 'approved' then '거래중' when 'rejected' then '보류' else '대기' end, array['셀러 신청'], '수집기', jsonb_build_object('apply_status', status)
  from src
  on conflict (key) do update set
    tier = 'seller',
    name = case when m.name_set then m.name else coalesce(excluded.name, m.name) end,
    sources = (select array_agg(distinct s) from unnest(m.sources || array['셀러 신청']) s),
    contact_name = coalesce(m.contact_name, excluded.contact_name), phone = coalesce(m.phone, excluded.phone), email = coalesce(m.email, excluded.email),
    status = case when not m.status_set and m.status = '대기' then excluded.status else m.status end,
    updated_by = '수집기';
  get diagnostics k = row_count; n := n + k;

  -- 공구 신청 (cat_requests) — 업체명 기준
  with src as (
    select distinct on (key) * from (
      select 'nm:' || lower(regexp_replace(coalesce(company, contact_name, ''), '\s', '', 'g')) as key, coalesce(company, contact_name) as name, contact_name, phone, email, created_at
      from public.cat_requests where coalesce(company, contact_name) is not null
    ) x where key <> 'nm:' order by key, created_at desc
  )
  insert into public.cat_sellers_master as m (key, name, contact_name, phone, email, tier, sources, updated_by)
  select key, name, contact_name, phone, email, 'seller', array['공구 신청'], '수집기' from src
  on conflict (key) do update set
    tier = 'seller', sources = (select array_agg(distinct s) from unnest(m.sources || array['공구 신청']) s),
    contact_name = coalesce(m.contact_name, excluded.contact_name), phone = coalesce(m.phone, excluded.phone), email = coalesce(m.email, excluded.email),
    updated_by = '수집기';
  get diagnostics k = row_count; n := n + k;

  -- 링크 수신자 (cat_links) — '이름 (인스타 @abc)' 처럼 적혀 있으면 아이디로 합침
  if to_regclass('public.cat_links') is not null then
    execute $q$
      with src as (
        select distinct on (key) * from (
          select coalesce('ig:' || lower(substring(recipient_name from '@([A-Za-z0-9_.]+)')), 'nm:' || lower(regexp_replace(recipient_name, '\s', '', 'g'))) as key,
            lower(substring(recipient_name from '@([A-Za-z0-9_.]+)')) as ig,
            nullif(trim(regexp_replace(recipient_name, '\s*\(?(인스타)?\s*@[A-Za-z0-9_.]+\)?', '', 'g')), '') as name, id, created_at
          from public.cat_links where deleted_at is null
        ) x order by key, created_at desc
      )
      insert into public.cat_sellers_master as m (key, ig, name, tier, sources, link_id, updated_by)
      select key, ig, coalesce(name, ig), 'seller', array['링크'], id, '수집기' from src
      on conflict (key) do update set
        tier = 'seller', sources = (select array_agg(distinct s) from unnest(m.sources || array['링크']) s),
        link_id = coalesce(m.link_id, excluded.link_id), updated_by = '수집기'
    $q$;
    get diagnostics k = row_count; n := n + k;
  end if;
  return n;
end $$;
revoke all on function public._cat_sm_pull_site() from public, anon, authenticated;

create or replace function public.cat_sm_pull_site() returns int
language plpgsql security definer set search_path = public as $$
begin
  perform public._cat_sm_admin();
  return public._cat_sm_pull_site();
end $$;

-- ── 6) 함수 — 맥미니 (열쇠 확인) ─────────────────────────
create or replace function public._cat_sm_key_ok(p_key text) returns void language plpgsql stable security definer set search_path = public as $$
begin
  if p_key is null or length(p_key) < 20 or not exists (select 1 from public.cat_sm_bridge where id = 1 and key_hash = encode(sha256(convert_to(p_key, 'UTF8')), 'hex')) then
    raise exception '열쇠가 맞지 않아요' using errcode = '42501';
  end if;
end $$;
revoke all on function public._cat_sm_key_ok(text) from public, anon, authenticated;

-- 수집기: 여러 출처를 한 번에 합침. p_rows = [{ig, name, contact_name, phone, email, platform, youtube, youtube_subs, followers, er, gender, bio,
--   category_auto, tier, sources:[…], deals, last_deal, last_contact_at, src_meta:{…}}]
--   지운 사람은 되살리지 않음 · 사람이 고친 이름 · 상태 · 카테고리 · 연락처는 덮지 않음
create or replace function public.cat_sm_import(p_key text, p_rows jsonb, p_note text default null) returns jsonb
language plpgsql security definer set search_path = public as $$
declare n int; site int;
begin
  perform public._cat_sm_key_ok(p_key);
  with raw as (
    select r.*, coalesce('ig:' || nullif(lower(trim(both '@' from r.ig)), ''), 'nm:' || nullif(lower(regexp_replace(coalesce(r.name, ''), '\s', '', 'g')), '')) as key
    from jsonb_to_recordset(coalesce(p_rows, '[]')) as r(ig text, name text, contact_name text, phone text, email text, platform text, youtube text, youtube_subs int,
      followers int, er numeric, gender text, bio text, category_auto text, fields text[], traits text, analyzed_at timestamptz, tier text, sources text[], deals int, last_deal text, last_contact_at timestamptz, src_meta jsonb)
  ), src as (
    select distinct on (key) * from raw where key is not null order by key, coalesce(tier = 'seller', false) desc, followers desc nulls last
  )
  insert into public.cat_sellers_master as m (key, ig, name, contact_name, phone, email, platform, youtube, youtube_subs, followers, er, gender, bio, category_auto,
    fields, traits, analyzed_at, tier, status, sources, deals, last_deal, last_contact_at, src_meta, updated_by)
  select key, nullif(lower(trim(both '@' from ig)), ''), left(name, 100), left(contact_name, 50), left(phone, 50), left(email, 120),
    case when platform in ('instagram','youtube','tiktok','blog','etc') then platform else 'instagram' end,
    youtube, youtube_subs, followers, er, gender, left(bio, 600), category_auto,
    coalesce(fields, '{}'), left(traits, 80), analyzed_at, case when tier = 'seller' then 'seller' else 'influencer' end,
    case when coalesce(deals, 0) > 0 then '거래중' else '대기' end,
    coalesce(sources, '{}'), coalesce(deals, 0), last_deal, last_contact_at, coalesce(src_meta, '{}'), '수집기'
  from src
  on conflict (key) do update set
    ig = coalesce(m.ig, excluded.ig),
    name = case when m.name_set then m.name when excluded.tier = 'seller' and excluded.name is not null then excluded.name else coalesce(m.name, excluded.name) end,
    contact_name = coalesce(m.contact_name, excluded.contact_name),
    phone = coalesce(m.phone, excluded.phone),
    email = coalesce(m.email, excluded.email),
    youtube = coalesce(excluded.youtube, m.youtube),
    youtube_subs = coalesce(excluded.youtube_subs, m.youtube_subs),
    followers = coalesce(excluded.followers, m.followers),
    er = coalesce(excluded.er, m.er),
    gender = coalesce(excluded.gender, m.gender),
    bio = coalesce(excluded.bio, m.bio),
    category_auto = coalesce(excluded.category_auto, m.category_auto),
    fields = case when excluded.analyzed_at is not null or m.analyzed_at is null then excluded.fields else m.fields end,
    traits = coalesce(excluded.traits, m.traits),
    analyzed_at = coalesce(excluded.analyzed_at, m.analyzed_at),
    tier = case when m.tier = 'seller' or excluded.tier = 'seller' then 'seller' else 'influencer' end,
    status = case when not m.status_set and m.status = '대기' and excluded.deals > 0 then '거래중' else m.status end,
    sources = (select coalesce(array_agg(distinct s order by s), '{}') from unnest(m.sources || excluded.sources) s),
    deals = greatest(m.deals, excluded.deals),
    last_deal = greatest(m.last_deal, excluded.last_deal),
    last_contact_at = greatest(m.last_contact_at, excluded.last_contact_at),
    src_meta = m.src_meta || excluded.src_meta,
    updated_by = '수집기'
  where (m.ig, m.name, m.followers, m.er, m.bio, m.category_auto, m.tier, m.sources, m.deals, m.last_deal, m.last_contact_at, m.src_meta, m.email, m.phone, m.youtube_subs, m.fields, m.traits, m.analyzed_at)
    is distinct from (coalesce(m.ig, excluded.ig), m.name, coalesce(excluded.followers, m.followers), coalesce(excluded.er, m.er), coalesce(excluded.bio, m.bio),
      coalesce(excluded.category_auto, m.category_auto), case when m.tier = 'seller' or excluded.tier = 'seller' then 'seller' else 'influencer' end,
      (select coalesce(array_agg(distinct s order by s), '{}') from unnest(m.sources || excluded.sources) s), greatest(m.deals, excluded.deals),
      greatest(m.last_deal, excluded.last_deal), greatest(m.last_contact_at, excluded.last_contact_at), m.src_meta || excluded.src_meta,
      coalesce(m.email, excluded.email), coalesce(m.phone, excluded.phone), coalesce(excluded.youtube_subs, m.youtube_subs),
      case when excluded.analyzed_at is not null or m.analyzed_at is null then excluded.fields else m.fields end,
      coalesce(excluded.traits, m.traits), coalesce(excluded.analyzed_at, m.analyzed_at))
     or (not m.name_set and excluded.tier = 'seller' and excluded.name is not null and m.name is distinct from excluded.name);
  get diagnostics n = row_count;
  site := public._cat_sm_pull_site();
  update public.cat_sm_settings set import_at = now(), import_msg = left(coalesce(p_note, '') || ' · 바뀐 줄 ' || n || ' · 사이트 ' || site, 300) where id = 1;
  return jsonb_build_object('changed', n, 'site', site);
end $$;

-- 화면: 분야 꼬리표별 사람 수 (인플루언서 리스트 꼬리표 칩)
create or replace function public.cat_sm_field_counts(p_tier text default null) returns table (field text, n bigint)
language sql stable security definer set search_path = public as $$
  select f, count(*) from public.cat_sellers_master m, unnest(m.fields) f
  where public.cat_is_admin() and m.deleted_at is null and (p_tier is null or m.tier = p_tier)
  group by f order by 2 desc
$$;
revoke all on function public.cat_sm_field_counts(text) from public, anon;
grant execute on function public.cat_sm_field_counts(text) to authenticated;

-- 발송기: 보낼 DM 꺼내기 — 스위치 켜짐 · 하루 한도 · 간격 · 제안이 '보내는 중' 이고 예약 시각이 지났을 때만.
--   꺼낸 줄은 '보내는 중' — 2시간 넘게 결과가 없으면 '실패(확인 필요)'로 돌림. 자동으로 다시 보내지 않음(같은 DM 두 번 막기)
create or replace function public.cat_sm_dm_claim(p_key text, p_n int default 1) returns setof public.cat_sm_dm
language plpgsql security definer set search_path = public as $$
declare s public.cat_sm_settings; today int; last timestamptz;
begin
  perform public._cat_sm_key_ok(p_key);
  update public.cat_sm_dm set status = '실패', error = '보냈는지 확인 못 함 — 인스타 DM 함에서 확인해 주세요 (다시 안 보냄)'
    where status = '보내는 중' and claimed_at < now() - interval '2 hours';
  select * into s from public.cat_sm_settings where id = 1;
  if not s.send_on then return; end if;
  select count(*), max(sent_at) into today, last from public.cat_sm_dm
    where status in ('보냄','답장') and sent_at >= date_trunc('day', now() at time zone 'Asia/Seoul') at time zone 'Asia/Seoul';
  select max(sent_at) into last from public.cat_sm_dm where sent_at is not null;
  if today >= s.day_max then return; end if;
  if last is not null and last > now() - make_interval(mins => s.gap_min) then return; end if;
  if exists (select 1 from public.cat_sm_dm where status = '보내는 중') then return; end if;   -- 한 번에 하나만
  return query
  update public.cat_sm_dm d set status = '보내는 중', claimed_at = now(), tries = d.tries + 1
  where d.id in (
    select d2.id from public.cat_sm_dm d2 join public.cat_sm_offers o on o.id = d2.offer_id and o.status = '보내는 중' and o.deleted_at is null
      and (o.send_at is null or o.send_at <= now())   -- 예약 시각 전이면 안 꺼냄
    join public.cat_sellers_master m on m.id = d2.seller_id and m.deleted_at is null and m.status not in ('보류','거래종료')
    where d2.status = '대기' order by d2.id limit least(greatest(p_n, 1), 1, s.day_max - today)
    for update of d2 skip locked)
  returning d.*;
end $$;

-- 발송기: 결과 알리기. p_status = 보냄 | 실패 | 대기(아무것도 안 나간 채 실패 — 3번까지 다시) | 답장
create or replace function public.cat_sm_dm_report(p_key text, p_id bigint, p_status text, p_error text default null, p_thread text default null, p_reply text default null) returns void
language plpgsql security definer set search_path = public as $$
declare d public.cat_sm_dm;
begin
  perform public._cat_sm_key_ok(p_key);
  select * into d from public.cat_sm_dm where id = p_id for update;
  if d.id is null then raise exception 'DM 줄이 없어요'; end if;
  if p_status = '보냄' then
    if d.status in ('보냄','답장') then return; end if;
    update public.cat_sm_dm set status = '보냄', sent_at = now(), error = p_error, thread = coalesce(p_thread, thread) where id = p_id;   -- 글은 나갔는데 사진만 못 보낸 경우 error 에 남김
    update public.cat_sellers_master set last_contact_at = now(), updated_by = '수집기' where id = d.seller_id;
    insert into public.cat_sellers_master_log (seller_id, by, action, changes) values (d.seller_id, '발송기', 'DM 보냄', jsonb_build_object('offer', d.offer_id, 'dm', d.id));
  elsif p_status = '답장' then
    update public.cat_sm_dm set status = '답장', reply_at = coalesce(reply_at, now()), reply_text = left(p_reply, 1000) where id = p_id;
    update public.cat_sellers_master set last_contact_at = now(), updated_by = '수집기' where id = d.seller_id;
    insert into public.cat_sellers_master_log (seller_id, by, action, changes) values (d.seller_id, '발송기', '답장 옴', jsonb_build_object('offer', d.offer_id, 'text', left(p_reply, 200)));
  elsif p_status = '대기' then   -- 글이 안 나간 것이 확실한 실패만 (입력칸 없음 등) — 3번이면 실패
    update public.cat_sm_dm set status = case when d.tries >= 3 then '실패' else '대기' end, error = left(p_error, 300), claimed_at = null where id = p_id and status = '보내는 중';
  elsif p_status = '실패' then
    update public.cat_sm_dm set status = '실패', error = left(p_error, 300) where id = p_id and status = '보내는 중';
  else
    raise exception '알 수 없는 상태 %', p_status;
  end if;
  -- 제안 안 남은 줄이 없으면 끝
  update public.cat_sm_offers o set status = '끝'
    where o.id = d.offer_id and o.status = '보내는 중' and not exists (select 1 from public.cat_sm_dm x where x.offer_id = o.id and x.status in ('대기','보내는 중'));
end $$;

-- 발송기: 답장 확인할 대화 (보낸 지 14일 안 · 답 없음)
create or replace function public.cat_sm_dm_open(p_key text) returns table (id bigint, ig text, thread text, text text, sent_at timestamptz)
language plpgsql security definer set search_path = public as $$
begin
  perform public._cat_sm_key_ok(p_key);
  return query select d.id, d.ig, d.thread, d.text, d.sent_at from public.cat_sm_dm d
    where d.status = '보냄' and d.sent_at > now() - interval '14 days' order by d.sent_at desc limit 60;
end $$;

-- 발송기: 살아 있음 · 발송 계정
create or replace function public.cat_sm_beat(p_key text, p_msg text, p_sender text default null) returns jsonb
language plpgsql security definer set search_path = public as $$
declare s public.cat_sm_settings;
begin
  perform public._cat_sm_key_ok(p_key);
  update public.cat_sm_settings set beat_at = now(), beat_msg = left(p_msg, 300), sender_ig = coalesce(p_sender, sender_ig) where id = 1 returning * into s;
  return jsonb_build_object('send_on', s.send_on, 'day_max', s.day_max, 'gap_min', s.gap_min);
end $$;

revoke all on function public.cat_sm_group_add(uuid, uuid[]) from public;
revoke all on function public.cat_sm_offer_preview(uuid) from public;
revoke all on function public.cat_sm_offer_send(uuid, text) from public;
revoke all on function public.cat_sm_make_link(uuid) from public;
revoke all on function public.cat_sm_pull_site() from public;
revoke all on function public.cat_sm_import(text, jsonb, text) from public;
revoke all on function public.cat_sm_dm_claim(text, int) from public;
revoke all on function public.cat_sm_dm_report(text, bigint, text, text, text, text) from public;
revoke all on function public.cat_sm_dm_open(text) from public;
revoke all on function public.cat_sm_beat(text, text, text) from public;
grant execute on function public.cat_sm_group_add(uuid, uuid[]) to authenticated;
grant execute on function public.cat_sm_offer_preview(uuid) to authenticated;
grant execute on function public.cat_sm_offer_send(uuid, text) to authenticated;
grant execute on function public.cat_sm_make_link(uuid) to authenticated;
grant execute on function public.cat_sm_pull_site() to authenticated;
grant execute on function public.cat_sm_import(text, jsonb, text) to anon, authenticated;
grant execute on function public.cat_sm_dm_claim(text, int) to anon, authenticated;
grant execute on function public.cat_sm_dm_report(text, bigint, text, text, text, text) to anon, authenticated;
grant execute on function public.cat_sm_dm_open(text) to anon, authenticated;
grant execute on function public.cat_sm_beat(text, text, text) to anon, authenticated;

notify pgrst, 'reload schema';
