-- 공구 오피스 (/office) · 공동구매 현황 · 샘플 · 정산 · 통계 — 2026-12-10
-- 공구 제안관 Supabase SQL 편집기에 그대로 실행. 여러 번 실행해도 안전하다.
-- 앞서 schema.sql · office-catalog.sql 이 실행돼 있어야 한다 (cat_is_admin · cat_touch 사용).
-- 관리자(cat_is_admin)만 읽고 쓴다. 정산서 받는 분은 로그인 없이 토큰 함수 gb_settle_open 으로만 읽는다.
-- 나중에 다른 데이터(예: 오피스 벤더팀)도 붙일 수 있게 표마다 source · extra(jsonb) 칸을 둔다.

-- 1) 공동구매 (셀러 × 상품 옵션들 × 기간 × 판매 채널 × 조건)
create table if not exists public.gb_campaigns (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 1 and 120),
  seller_id uuid,                                   -- cat_sellers_master.id (표가 없을 때도 되게 외래키는 안 건다)
  seller_name text check (char_length(seller_name) <= 100),
  supplier_name text check (char_length(supplier_name) <= 100),   -- 공급사(브랜드)
  channel text not null default 'own' check (channel in ('own','seller')),   -- 자사몰 / 셀러몰
  channel_url text,
  start_date date,
  end_date date,
  status text check (status in ('scheduled','active','ended')),   -- null = 날짜로 저절로
  items jsonb not null default '[]',
    -- [{ "product_id": "…", "product_name": "…", "option_name": "…", "gb_price": 0, "cost_price": 0,
    --    "seller_rate": 0, "supplier_rate": 0 }]
  seller_rate_mode text not null default 'same' check (seller_rate_mode in ('same','option')),
  seller_rate numeric(5,2) check (seller_rate between 0 and 100),
  supplier_mode text not null default 'rate' check (supplier_mode in ('rate','cost')),   -- 공급사 수수료 % / 매입가
  supplier_rate_mode text not null default 'same' check (supplier_rate_mode in ('same','option')),
  supplier_rate numeric(5,2) check (supplier_rate between 0 and 100),
  pay_fee_rate numeric(5,2) check (pay_fee_rate between 0 and 100),
  pay_fee_bearer text not null default 'company' check (pay_fee_bearer in ('company','seller','supplier')),
  events jsonb not null default '[]',
    -- 증정 이벤트 [{ "type": "first"|"extra", "title": "…", "gift": "…", "winners": 0, "min_amount": 0,
    --               "target_options": ["…"], "per_qty": 1 }]
  max_events int not null default 5 check (max_events between 0 and 20),
  manager text check (char_length(manager) <= 50),
  memo text check (char_length(memo) <= 2000),
  source text not null default 'office',
  extra jsonb not null default '{}',
  deleted_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists gb_campaigns_dates on public.gb_campaigns (start_date, end_date);

-- 2) 공동구매 주문 (직접 입력 · CSV/xlsx 올리기)
create table if not exists public.gb_orders (
  id bigserial primary key,
  campaign_id uuid not null references public.gb_campaigns(id) on delete cascade,
  order_no text not null default '',
  market text not null default '',                  -- 마켓(판매처)
  option_name text not null default '',
  qty int not null default 1,
  amount int,                                       -- 결제 금액(원). 비면 수량 × 공구가로 계산하고 표시
  ordered_at date,
  buyer text check (char_length(buyer) <= 50),
  ship_status text not null default 'ready' check (ship_status in ('ready','shipped','delivered','canceled')),
  tracking_no text,
  source text not null default 'office',
  extra jsonb not null default '{}',
  created_at timestamptz not null default now(),
  unique (campaign_id, order_no, option_name)
);
create index if not exists gb_orders_campaign on public.gb_orders (campaign_id, ordered_at);

-- 3) 샘플
create table if not exists public.gb_samples (
  id uuid primary key default gen_random_uuid(),
  seller_id uuid,
  seller_name text check (char_length(seller_name) <= 100),
  product_id uuid,
  product_name text check (char_length(product_name) <= 200),
  option_name text check (char_length(option_name) <= 200),
  qty int not null default 1,
  sent_at date,
  tracking_no text check (char_length(tracking_no) <= 60),
  ship_status text not null default 'ready' check (ship_status in ('ready','sent','arrived')),
  decision text not null default 'review' check (decision in ('review','go','no')),
  campaign_id uuid references public.gb_campaigns(id) on delete set null,
  manager text check (char_length(manager) <= 50),
  memo text check (char_length(memo) <= 1000),
  source text not null default 'office',
  extra jsonb not null default '{}',
  deleted_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 4) 정산서 (계산한 줄 · 합계를 그대로 저장 → 받는 분 화면은 저장된 숫자만 보여 줌)
create table if not exists public.gb_settlements (
  id uuid primary key default gen_random_uuid(),
  campaign_id uuid references public.gb_campaigns(id) on delete set null,
  title text not null check (char_length(title) between 1 and 120),
  party text not null default 'seller' check (party in ('seller','supplier')),   -- 받는 분 종류
  recipient_name text check (char_length(recipient_name) <= 100),
  period_from date,
  period_to date,
  base_date date,                                   -- 정산 기준일
  pay_due_date date,                                -- 지급 예정일
  status text not null default 'draft' check (status in ('draft','confirmed','sent','paid')),
  config jsonb not null default '{}',               -- 계산 조건 사본(수수료 · 부담 주체 · 채널 …)
  lines jsonb not null default '[]',
  totals jsonb not null default '{}',
  final_dir text check (final_dir in ('pay','receive')),   -- 우리가 줄 돈 / 받을 돈
  final_amount int,
  vat_included boolean not null default true,
  tax_invoice text not null default 'none' check (tax_invoice in ('none','todo','issued')),
  memo text check (char_length(memo) <= 2000),
  token text unique,
  token_expires_at timestamptz,
  viewed_at timestamptz,
  confirmed_at timestamptz,
  paid_at timestamptz,
  source text not null default 'office',
  extra jsonb not null default '{}',
  deleted_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists gb_settlements_dates on public.gb_settlements (base_date, pay_due_date);

do $$ begin
  if not exists (select 1 from pg_trigger where tgname = 'gb_campaigns_touch') then
    create trigger gb_campaigns_touch before update on public.gb_campaigns for each row execute function public.cat_touch();
  end if;
  if not exists (select 1 from pg_trigger where tgname = 'gb_samples_touch') then
    create trigger gb_samples_touch before update on public.gb_samples for each row execute function public.cat_touch();
  end if;
  if not exists (select 1 from pg_trigger where tgname = 'gb_settlements_touch') then
    create trigger gb_settlements_touch before update on public.gb_settlements for each row execute function public.cat_touch();
  end if;
end $$;

alter table public.gb_campaigns enable row level security;
alter table public.gb_orders enable row level security;
alter table public.gb_samples enable row level security;
alter table public.gb_settlements enable row level security;
drop policy if exists gb_campaigns_admin on public.gb_campaigns;
drop policy if exists gb_orders_admin on public.gb_orders;
drop policy if exists gb_samples_admin on public.gb_samples;
drop policy if exists gb_settlements_admin on public.gb_settlements;
create policy gb_campaigns_admin on public.gb_campaigns for all to authenticated using (public.cat_is_admin()) with check (public.cat_is_admin());
create policy gb_orders_admin on public.gb_orders for all to authenticated using (public.cat_is_admin()) with check (public.cat_is_admin());
create policy gb_samples_admin on public.gb_samples for all to authenticated using (public.cat_is_admin()) with check (public.cat_is_admin());
create policy gb_settlements_admin on public.gb_settlements for all to authenticated using (public.cat_is_admin()) with check (public.cat_is_admin());

-- 5) 받는 분 정산서 열기 (로그인 없이 토큰으로만). 작성 중 · 만료 · 끊긴 링크는 {error:'invalid'}.
--    내부 숫자(company_net · 우리 남는 돈)는 내보내지 않는다.
create or replace function public.gb_settle_open(p_token text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare s public.gb_settlements; c public.gb_campaigns; res jsonb; hide text[];
begin
  if p_token is null or char_length(p_token) < 16 then return jsonb_build_object('error', 'invalid'); end if;
  select * into s from public.gb_settlements
   where token = p_token and deleted_at is null and status <> 'draft'
     and (token_expires_at is null or token_expires_at > now())
   limit 1;
  if s.id is null then return jsonb_build_object('error', 'invalid'); end if;
  if s.viewed_at is null then update public.gb_settlements set viewed_at = now() where id = s.id; end if;
  select * into c from public.gb_campaigns where id = s.campaign_id;
  -- 받는 분이 볼 필요 없는 칸은 뺀다: 셀러에게는 공급사 쪽, 공급사에게는 셀러 쪽 숫자
  hide := case when s.party = 'supplier'
    then array['company_net','seller_fee','seller_pay','seller_remit','seller_rate','seller_rate_mode']
    else array['company_net','supplier_fee','purchase','supplier_pay','supplier_rate','supplier_rate_mode','supplier_mode','cost_price'] end;
  res := jsonb_build_object(
    'title', s.title, 'party', s.party, 'recipient_name', s.recipient_name,
    'period_from', s.period_from, 'period_to', s.period_to, 'base_date', s.base_date, 'pay_due_date', s.pay_due_date,
    'status', s.status, 'vat_included', s.vat_included, 'tax_invoice', s.tax_invoice,
    'final_dir', s.final_dir, 'final_amount', s.final_amount, 'expires_at', s.token_expires_at,
    'campaign', case when c.id is null then null else jsonb_build_object(
      'name', c.name, 'seller_name', c.seller_name, 'supplier_name', c.supplier_name, 'channel', c.channel,
      'start_date', c.start_date, 'end_date', c.end_date) end,
    'config', (s.config - hide - 'items'),
    'lines', coalesce((select jsonb_agg(l - hide) from jsonb_array_elements(s.lines) l), '[]'::jsonb),
    'totals', (s.totals - hide),
    'issued_at', coalesce(s.confirmed_at, s.updated_at)
  );
  return res;
end $$;
revoke all on function public.gb_settle_open(text) from public;
grant execute on function public.gb_settle_open(text) to anon, authenticated;
