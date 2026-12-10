-- 공구 오피스 (/office) · 수신자 카탈로그 (/c) — 2026-12-10
-- 공구 오피스 Supabase(cekwwzyhmlolovyxfmpf, beaduniverse 계정 · 12-10 새로 만듦) SQL 편집기에 그대로 실행. 여러 번 실행해도 안전하다.
-- 관리자 = 기존 cat_admins (PIN 로그인, BB.login). 수신자는 로그인 없이 토큰 RPC 로만 읽는다.

-- 1) 상품 칸 넓히기: 옵션별 가격 · 배송 · 반품 · 인기
alter table public.cat_products add column if not exists popular boolean not null default false;
alter table public.cat_products add column if not exists option_rows jsonb not null default '[]';
  -- [{ "name": "50ml 단품", "consumer_price": 32000, "sale_price": 25000, "commission_rate": 20, "soldout": false }]
alter table public.cat_products add column if not exists ship_fee int;          -- 기본 배송비 (0 = 무료배송)
alter table public.cat_products add column if not exists free_ship_over int;    -- 이 금액 이상 무료배송
alter table public.cat_products add column if not exists return_fee int;        -- 단순변심 반품비 (왕복)
alter table public.cat_products add column if not exists jeju_fee int;          -- 제주 추가비용
alter table public.cat_products add column if not exists island_fee int;        -- 도서산간 추가비용
alter table public.cat_products add column if not exists description_html text; -- 상세 설명

-- 2) 수신자 링크
create table if not exists public.cat_links (
  id uuid primary key default gen_random_uuid(),
  token text not null unique default replace(gen_random_uuid()::text, '-', ''),
  recipient_name text not null check (char_length(recipient_name) between 1 and 100),
  manager_name text check (char_length(manager_name) <= 50),
  manager_phone text check (char_length(manager_phone) <= 50),
  commission_rate numeric(5,2) check (commission_rate between 0 and 100),
  commission_public boolean not null default false,
  memo text check (char_length(memo) <= 500),
  blocked boolean not null default false,
  hidden_product_ids uuid[] not null default '{}',
  deleted_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 3) 방문 · 열람 기록 (product_id 가 null 이면 카탈로그 방문)
create table if not exists public.cat_link_visits (
  id bigserial primary key,
  link_id uuid not null references public.cat_links(id) on delete cascade,
  sid text,
  product_id uuid references public.cat_products(id) on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists cat_link_visits_link on public.cat_link_visits (link_id, created_at);

-- 4) 제안서 (수신자가 상품별로 수수료 조건을 요청 → 관리자가 답)
create table if not exists public.cat_proposals (
  id uuid primary key default gen_random_uuid(),
  link_id uuid not null references public.cat_links(id) on delete cascade,
  product_id uuid not null references public.cat_products(id) on delete cascade,
  status text not null default 'pending' check (status in ('pending','answered')),
  commission_rate numeric(5,2) check (commission_rate between 0 and 100),
  condition_memo text check (char_length(condition_memo) <= 1000),
  requested_at timestamptz not null default now(),
  answered_at timestamptz,
  seen_at timestamptz,                       -- 수신자가 답을 본 때 (답변 도착 → 답변 완료)
  unique (link_id, product_id)
);

do $$ begin
  if not exists (select 1 from pg_trigger where tgname = 'cat_links_touch') then
    create trigger cat_links_touch before update on public.cat_links for each row execute function public.cat_touch();
  end if;
end $$;

alter table public.cat_links enable row level security;
alter table public.cat_link_visits enable row level security;
alter table public.cat_proposals enable row level security;
drop policy if exists cat_links_admin on public.cat_links;
drop policy if exists cat_link_visits_admin on public.cat_link_visits;
drop policy if exists cat_proposals_admin on public.cat_proposals;
create policy cat_links_admin on public.cat_links for all to authenticated using (public.cat_is_admin()) with check (public.cat_is_admin());
create policy cat_link_visits_admin on public.cat_link_visits for select to authenticated using (public.cat_is_admin());
create policy cat_proposals_admin on public.cat_proposals for all to authenticated using (public.cat_is_admin()) with check (public.cat_is_admin());

-- 5) 수신자용 함수 (로그인 없이 토큰으로만)
create or replace function public._cat_link_by_token(p_token text) returns public.cat_links
language sql stable security definer set search_path = public as $$
  select * from public.cat_links where token = p_token and deleted_at is null and not blocked limit 1;
$$;
revoke all on function public._cat_link_by_token(text) from public, anon, authenticated;

-- 카탈로그 열기: {error:'invalid'} 또는 {link, products, proposals}. p_preview 면 기록하지 않음.
create or replace function public.cat_link_open(p_token text, p_sid text default null, p_preview boolean default false)
returns jsonb language plpgsql security definer set search_path = public as $$
declare l public.cat_links; res jsonb;
begin
  l := public._cat_link_by_token(p_token);
  if l.id is null then return jsonb_build_object('error', 'invalid'); end if;
  if not p_preview then
    insert into public.cat_link_visits (link_id, sid) values (l.id, left(p_sid, 64));
  end if;
  select jsonb_build_object(
    'link', jsonb_build_object(
      'recipient_name', l.recipient_name, 'manager_name', l.manager_name, 'manager_phone', l.manager_phone,
      'commission_rate', case when l.commission_public then l.commission_rate end),
    'products', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', p.id, 'name', p.name, 'summary', p.summary, 'category', p.category, 'badge', p.badge,
        'brand', b.name, 'images', p.images, 'detail_images', p.detail_images,
        'price', p.price, 'list_price', p.list_price, 'popular', p.popular, 'points', p.points,
        'option_rows', case when l.commission_public then p.option_rows
                            else (select coalesce(jsonb_agg(o - 'commission_rate'), '[]') from jsonb_array_elements(p.option_rows) o) end,
        'ship_fee', p.ship_fee, 'free_ship_over', p.free_ship_over, 'return_fee', p.return_fee,
        'jeju_fee', p.jeju_fee, 'island_fee', p.island_fee, 'description_html', p.description_html
      ) order by p.popular desc, p.sort, p.created_at)
      from public.cat_products p left join public.cat_brands b on b.id = p.brand_id
      where p.visible and coalesce(p.name, '') <> '' and not (p.id = any (l.hidden_product_ids))), '[]'::jsonb),
    'proposals', coalesce((
      select jsonb_agg(jsonb_build_object('product_id', q.product_id, 'status', q.status,
        'commission_rate', q.commission_rate, 'condition_memo', q.condition_memo, 'answered_at', q.answered_at))
      from public.cat_proposals q where q.link_id = l.id), '[]'::jsonb)
  ) into res;
  return res;
end $$;

create or replace function public.cat_link_view_product(p_token text, p_sid text, p_product_id uuid)
returns void language plpgsql security definer set search_path = public as $$
declare l public.cat_links;
begin
  l := public._cat_link_by_token(p_token);
  if l.id is null then return; end if;
  insert into public.cat_link_visits (link_id, sid, product_id) values (l.id, left(p_sid, 64), p_product_id);
  update public.cat_proposals set seen_at = now() where link_id = l.id and product_id = p_product_id and status = 'answered' and seen_at is null;
end $$;

create or replace function public.cat_link_request_proposal(p_token text, p_product_id uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare l public.cat_links;
begin
  l := public._cat_link_by_token(p_token);
  if l.id is null then return jsonb_build_object('error', 'invalid'); end if;
  if p_product_id = any (l.hidden_product_ids) then return jsonb_build_object('error', 'hidden'); end if;
  insert into public.cat_proposals (link_id, product_id) values (l.id, p_product_id) on conflict (link_id, product_id) do nothing;
  return jsonb_build_object('ok', true);
end $$;

revoke all on function public.cat_link_open(text, text, boolean) from public;
revoke all on function public.cat_link_view_product(text, text, uuid) from public;
revoke all on function public.cat_link_request_proposal(text, uuid) from public;
grant execute on function public.cat_link_open(text, text, boolean) to anon, authenticated;
grant execute on function public.cat_link_view_product(text, text, uuid) to anon, authenticated;
grant execute on function public.cat_link_request_proposal(text, uuid) to anon, authenticated;

-- 6) 관리자 링크 통계 (방문 횟수 · 방문 일수 · 첫/마지막 방문 · 열람 상품)
create or replace view public.cat_link_stats with (security_invoker = true) as
select l.id as link_id,
  count(v.id) filter (where v.product_id is null) as visit_count,
  count(distinct (v.created_at at time zone 'Asia/Seoul')::date) filter (where v.product_id is null) as visit_days,
  min(v.created_at) filter (where v.product_id is null) as first_visit,
  max(v.created_at) as last_visit,
  count(distinct v.product_id) as viewed_products,
  count(v.id) filter (where v.product_id is null and v.created_at > now() - interval '7 days') as visits_7d
from public.cat_links l left join public.cat_link_visits v on v.link_id = l.id
group by l.id;
grant select on public.cat_link_stats to authenticated;
