-- 블로그페이 → 공구 오피스 자동 연동 (2026-12-10)
-- office-catalog.sql · office-settle.sql · office-sellers.sql 을 먼저 실행한 뒤 실행. 여러 번 실행해도 안전.
-- 맥미니 수집기(~/server/gongu-bp-sync/bp_sync.py)가 블로그페이에서 읽은 값을 아래 함수로 넣는다.
-- 수집기 열쇠는 공개 저장소에 두지 않는다: 맥미니가 만든 열쇠의 sha256 만 cat_sync_keys 에 넣는다
-- (그 한 줄은 맥미니 ~/server/gongu-bp-sync/set-key.sql 에 따로 만들어지고 커밋하지 않는다).
--
-- 무엇이 어디로 가나
--   블로그페이 상품 1개 = 공동구매 1건  ("[셀러명] 상품명 12/18~")
--   · cat_bp_goods        : 블로그페이 상품 원본 (판매 · 품절 · 재고 · 옵션 · 사진)
--   · cat_products        : 셀러명 · 날짜를 뗀 상품명으로 묶어 카탈로그 상품 하나. 판매 중인 것이 하나라도 있으면 보임.
--                           옵션 가격 · 사진 · 배송비는 블로그페이 값으로 채우고, 사람이 넣은 수수료 % 는 옵션 이름이 같으면 그대로 둔다.
--   · gb_campaigns        : 공동구매 현황 한 줄 (셀러 · 시작일 · 판매 채널 = 자사몰)
--   · gb_orders           : 블로그페이 주문 (옵션 · 수량 · 금액만, 주문자 개인정보는 넣지 않음)
--   · cat_sellers_master  : 셀러명이 명단에 없으면 '블로그페이' 출처로 새로 넣음

-- 0) 수집기 열쇠
create table if not exists public.cat_sync_keys (
  name text primary key,
  key_hash text not null,
  created_at timestamptz not null default now()
);
alter table public.cat_sync_keys enable row level security;   -- 정책 없음 = 아무도 못 읽음 (함수만)

create or replace function public._cat_sync_ok(p_name text, p_secret text) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.cat_sync_keys
                 where name = p_name and key_hash = encode(sha256(convert_to(coalesce(p_secret, ''), 'UTF8')), 'hex'));
$$;
revoke all on function public._cat_sync_ok(text, text) from public, anon, authenticated;

-- 1) 칸 넓히기
alter table public.cat_products add column if not exists source text;          -- 'blogpay' = 블로그페이에서 만들어짐
alter table public.cat_products add column if not exists bp_key text;          -- 묶음 이름(정규화)
create unique index if not exists cat_products_bp_key on public.cat_products (bp_key) where bp_key is not null;
alter table public.cat_products add column if not exists bp_synced_at timestamptz;

alter table public.gb_campaigns add column if not exists bp_good_num bigint;
create unique index if not exists gb_campaigns_bp on public.gb_campaigns (bp_good_num) where bp_good_num is not null;

create table if not exists public.cat_bp_goods (
  good_num bigint primary key,
  raw_name text not null,
  seller text,                   -- [ ] 안의 셀러명 (없으면 null)
  base_name text not null,       -- 셀러명 · 날짜 뗀 상품명
  bp_key text not null,          -- base_name 정규화 (공백 · 기호 빼고 소문자)
  start_date date,
  is_show boolean not null default true,
  is_soldout boolean not null default false,
  inven int,
  options jsonb not null default '[]',      -- [{ "name": "…", "price": 19900, "inven": 750 }]
  options_at timestamptz,                   -- 옵션을 마지막으로 읽은 때
  images text[] not null default '{}',
  url text,
  delivery_price int,
  jeju_fee int,
  island_fee int,
  sell_cnt int,
  view_cnt int,
  regist_date timestamptz,
  update_date timestamptz,
  product_id uuid references public.cat_products(id) on delete set null,
  campaign_id uuid references public.gb_campaigns(id) on delete set null,
  first_seen_at timestamptz not null default now(),
  last_seen_at timestamptz not null default now()
);
create index if not exists cat_bp_goods_key on public.cat_bp_goods (bp_key);
alter table public.cat_bp_goods enable row level security;
drop policy if exists cat_bp_goods_admin on public.cat_bp_goods;
create policy cat_bp_goods_admin on public.cat_bp_goods for select to authenticated using (public.cat_is_admin());

-- 연동 상태 (오피스 화면 '마지막 동기화' 표시용)
create table if not exists public.cat_sync_status (
  name text primary key,
  ok boolean,
  message text,
  counts jsonb not null default '{}',
  ran_at timestamptz not null default now()
);
alter table public.cat_sync_status enable row level security;
drop policy if exists cat_sync_status_admin on public.cat_sync_status;
create policy cat_sync_status_admin on public.cat_sync_status for select to authenticated using (public.cat_is_admin());

-- 2) 상품 넣기 — p_goods: 수집기가 보낸 상품 배열 (칸 이름은 cat_bp_goods 와 같음)
-- 12-10 사장님 "종료된 공구도 진행 중이라고 떠" — 블로그페이는 공구가 끝나도 상품을 안 내림(품절 · 그대로 둠)
-- 블로그페이 공구 끝 = 내려감 · 품절 · (시작 14일 지남 + 최근 7일 주문 없음). 다시 팔리면(재입고 · 새 주문) 끝 날짜를 비움
-- 끝 날짜 = 마지막 주문 날 (주문 기록이 없으면 시작일, 오늘 넘지 않음). 사람이 정한 status 는 건드리지 않음
create or replace function public.gb_bp_sweep_end()
returns int language plpgsql security definer set search_path = public as $$
declare n int;
begin
  with x as (
    select c.id, c.end_date, c.start_date, b.is_show, b.is_soldout,
      (select max(o.ordered_at) from public.gb_orders o where o.campaign_id = c.id and o.ship_status <> 'canceled') lo
    from public.gb_campaigns c join public.cat_bp_goods b on b.good_num = c.bp_good_num
    where c.source = 'blogpay' and c.deleted_at is null),
  y as (
    select id, end_date,
      case when start_date > current_date and is_show then null
           when not is_show or is_soldout or (start_date < current_date - 14 and coalesce(lo, start_date) < current_date - 7)
             then least(current_date, greatest(start_date, coalesce(lo, start_date)))
           else null end ne
    from x)
  update public.gb_campaigns c set end_date = y.ne from y
  where c.id = y.id and c.end_date is distinct from y.ne;
  get diagnostics n = row_count;
  return n;
end $$;
revoke all on function public.gb_bp_sweep_end() from public;

--    p_full_since: 전체 훑기를 마칠 때 그 훑기의 시작 시각(첫 호출이 돌려준 at)을 넣으면, 그 뒤로 안 보인 상품은 판매 중지로 본다.
drop function if exists public.cat_bp_ingest_goods(text, jsonb, boolean);
create or replace function public.cat_bp_ingest_goods(p_secret text, p_goods jsonb, p_full_since timestamptz default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  g jsonb; n_goods int := 0; n_new_products int := 0; n_new_campaigns int := 0; n_new_sellers int := 0;
  v_pid uuid; v_cid uuid; v_sid uuid; k text; best record; merged jsonb; selling boolean; personal boolean;
  t0 timestamptz := now();
begin
  if not public._cat_sync_ok('blogpay', p_secret) then raise exception 'bad key' using errcode = '28000'; end if;
  if jsonb_typeof(p_goods) <> 'array' then raise exception 'goods must be array'; end if;

  -- 2-1 원본 넣기
  for g in select * from jsonb_array_elements(p_goods) loop
    insert into public.cat_bp_goods as t (good_num, raw_name, seller, base_name, bp_key, start_date, is_show, is_soldout, inven,
      options, options_at, images, url, delivery_price, jeju_fee, island_fee, sell_cnt, view_cnt, regist_date, update_date, last_seen_at)
    values ((g->>'good_num')::bigint, g->>'raw_name', nullif(g->>'seller', ''), g->>'base_name', g->>'bp_key',
      nullif(g->>'start_date', '')::date, coalesce((g->>'is_show')::boolean, true), coalesce((g->>'is_soldout')::boolean, false),
      nullif(g->>'inven', '')::int,
      coalesce(g->'options', '[]'::jsonb), case when g ? 'options' then now() end,
      coalesce((select array_agg(x) from jsonb_array_elements_text(coalesce(g->'images', '[]'::jsonb)) x), '{}'),
      g->>'url', nullif(g->>'delivery_price', '')::int, nullif(g->>'jeju_fee', '')::int, nullif(g->>'island_fee', '')::int,
      nullif(g->>'sell_cnt', '')::int, nullif(g->>'view_cnt', '')::int,
      nullif(g->>'regist_date', '')::timestamptz, nullif(g->>'update_date', '')::timestamptz, now())
    on conflict (good_num) do update set
      raw_name = excluded.raw_name, seller = excluded.seller, base_name = excluded.base_name, bp_key = excluded.bp_key,
      start_date = excluded.start_date, is_show = excluded.is_show, is_soldout = excluded.is_soldout, inven = excluded.inven,
      options = case when g ? 'options' then excluded.options else t.options end,   -- 옵션을 안 읽은 차례면 예전 값 유지
      options_at = case when g ? 'options' then now() else t.options_at end,
      images = case when cardinality(excluded.images) > 0 then excluded.images else t.images end,
      url = excluded.url, delivery_price = excluded.delivery_price, jeju_fee = excluded.jeju_fee, island_fee = excluded.island_fee,
      sell_cnt = excluded.sell_cnt, view_cnt = excluded.view_cnt, regist_date = excluded.regist_date,
      update_date = excluded.update_date, last_seen_at = now();
    n_goods := n_goods + 1;
  end loop;

  -- 전체 훑기에서 안 보인 상품 = 블로그페이에서 내려감
  if p_full_since is not null then
    update public.cat_bp_goods set is_show = false where last_seen_at < p_full_since and is_show;
    -- 내려간 상품의 공동구매는 그날로 끝 (끝 날짜가 이미 있으면 그대로)
    update public.gb_campaigns c set end_date = current_date
      from public.cat_bp_goods b
      where b.good_num = c.bp_good_num and not b.is_show and c.end_date is null and c.source = 'blogpay';
  end if;

  -- 2-2 카탈로그 상품 (이번에 들어온 상품의 묶음만 다시 계산)
  for k in select distinct x->>'bp_key' from jsonb_array_elements(p_goods) x
           union select distinct bp_key from public.cat_bp_goods where p_full_since is not null and last_seen_at < p_full_since loop
    select * into best from public.cat_bp_goods
      where bp_key = k
      order by (is_show and not is_soldout) desc, (jsonb_array_length(options) > 0) desc, update_date desc nulls last, good_num desc
      limit 1;
    if best.good_num is null then continue; end if;
    selling := exists (select 1 from public.cat_bp_goods where bp_key = k and is_show and not is_soldout);
    -- 12-10 사장님 "고객님 개인 결제창 안 보이게" — 블로그페이 '○○○ 고객님 개인결제창' 은 손님 사이트에 안 올림 (매출 · 주문은 그대로)
    personal := coalesce(best.raw_name, '') ~ '개인\s*결제' or coalesce(best.base_name, '') ~ '개인\s*결제';

    select id into v_pid from public.cat_products where bp_key = k;
    if v_pid is null then   -- 사람이 먼저 만든 같은 이름 상품이 있으면 그것에 잇는다
      select id into v_pid from public.cat_products
        where bp_key is null and lower(regexp_replace(coalesce(name, ''), '[^0-9A-Za-z가-힣]', '', 'g')) = k
        order by created_at limit 1;
      if v_pid is not null then update public.cat_products set bp_key = k where id = v_pid; end if;
    end if;

    -- 옵션: 블로그페이 이름 · 가격 · 품절 + 사람이 넣은 수수료 % (같은 옵션 이름이면 유지)
    select coalesce(jsonb_agg(jsonb_build_object(
        'name', o->>'name',
        'sale_price', nullif(o->>'price', '')::int,
        'consumer_price', old->'consumer_price',
        'commission_rate', old->'commission_rate',
        'soldout', coalesce((o->>'inven')::int, 1) <= 0 or best.is_soldout) order by ord), '[]'::jsonb)
      into merged
      from jsonb_array_elements(best.options) with ordinality as e(o, ord)
      left join lateral (
        select r as old from public.cat_products p, jsonb_array_elements(p.option_rows) r
        where p.id = v_pid and r->>'name' = e.o->>'name' limit 1) oo on true;

    if v_pid is null then
      insert into public.cat_products (name, images, option_rows, price, shop_url, ship_fee, jeju_fee, island_fee,
                                       visible, source, bp_key, bp_synced_at, sort)
      values (best.base_name, best.images, merged,
              (select min((o->>'price')::int) from jsonb_array_elements(best.options) o where (o->>'price') ~ '^\d+$' and (o->>'price')::int > 0),
              best.url, best.delivery_price, best.jeju_fee, best.island_fee, selling and not personal, 'blogpay', k, now(), 1000)
      returning id into v_pid;
      n_new_products := n_new_products + 1;
    else
      update public.cat_products set
        images = case when cardinality(images) = 0 then best.images else images end,
        option_rows = case when jsonb_array_length(merged) > 0 then merged else option_rows end,
        price = coalesce((select min((o->>'price')::int) from jsonb_array_elements(best.options) o
                          where (o->>'price') ~ '^\d+$' and (o->>'price')::int > 0), price),
        shop_url = coalesce(best.url, shop_url),
        ship_fee = coalesce(best.delivery_price, ship_fee),
        jeju_fee = coalesce(best.jeju_fee, jeju_fee), island_fee = coalesce(best.island_fee, island_fee),
        visible = selling and not personal,   -- 판매 중이면 바로 보이고, 다 내려가면 숨김 · 고객 개인결제창은 늘 숨김
        bp_synced_at = now()
      where id = v_pid;
    end if;
    update public.cat_bp_goods set product_id = v_pid where bp_key = k and product_id is distinct from v_pid;
  end loop;

  -- 2-3 셀러 · 공동구매 (이번에 들어온 상품마다)
  for g in select * from jsonb_array_elements(p_goods) loop
    select * into best from public.cat_bp_goods where good_num = (g->>'good_num')::bigint;
    v_sid := null;
    if best.seller is not null and to_regclass('public.cat_sellers_master') is not null then
      execute 'select id from public.cat_sellers_master where deleted_at is null and (name = $1 or key = $2) order by (tier = ''seller'') desc limit 1'
        into v_sid using best.seller, 'nm:' || best.seller;
      if v_sid is null then
        execute 'insert into public.cat_sellers_master (key, name, tier, status, sources) values ($1, $2, ''seller'', ''거래중'', array[''블로그페이'']) on conflict (key) do update set sources = (select array(select distinct unnest(public.cat_sellers_master.sources || array[''블로그페이'']))) returning id'
          into v_sid using 'nm:' || best.seller, best.seller;
        n_new_sellers := n_new_sellers + 1;
      end if;
    end if;

    select id into v_cid from public.gb_campaigns where bp_good_num = best.good_num;
    if v_cid is null then
      insert into public.gb_campaigns (name, seller_id, seller_name, channel, channel_url, start_date, items, source, bp_good_num)
      values (left(best.raw_name, 120), v_sid, left(best.seller, 100), 'own', best.url, coalesce(best.start_date, best.regist_date::date),
        (select coalesce(jsonb_agg(jsonb_build_object('product_id', best.product_id, 'product_name', best.base_name,
                 'option_name', o->>'name', 'gb_price', nullif(o->>'price', '')::int)), '[]'::jsonb)
         from jsonb_array_elements(best.options) o),
        'blogpay', best.good_num)
      returning id into v_cid;
      n_new_campaigns := n_new_campaigns + 1;
    else
      update public.gb_campaigns set
        name = left(best.raw_name, 120),
        seller_id = coalesce(seller_id, v_sid), seller_name = coalesce(seller_name, left(best.seller, 100)),
        channel_url = best.url,
        start_date = coalesce(start_date, best.start_date, best.regist_date::date),
        -- 끝 날짜는 아래 gb_bp_sweep_end() 가 정함 (내려감 · 품절 · 조용해짐)
        items = case when jsonb_array_length(best.options) > 0 then
                  (select jsonb_agg(jsonb_build_object('product_id', best.product_id, 'product_name', best.base_name,
                     'option_name', o->>'name', 'gb_price', nullif(o->>'price', '')::int,
                     'seller_rate', old->'seller_rate', 'supplier_rate', old->'supplier_rate', 'cost_price', old->'cost_price'))
                   from jsonb_array_elements(best.options) o
                   left join lateral (select i as old from jsonb_array_elements(gb_campaigns.items) i
                                      where i->>'option_name' = o->>'name' limit 1) oo on true)
                else items end
      where id = v_cid;
    end if;
    update public.cat_bp_goods set campaign_id = v_cid where good_num = best.good_num and campaign_id is distinct from v_cid;
  end loop;

  perform public.gb_bp_sweep_end();
  return jsonb_build_object('at', t0, 'goods', n_goods, 'new_products', n_new_products, 'new_campaigns', n_new_campaigns, 'new_sellers', n_new_sellers);
end $$;

-- 3) 주문 넣기 — p_orders: [{ good_num, order_no, option_name, qty, amount, ordered_at, ship_status, tracking_no }]
create or replace function public.cat_bp_ingest_orders(p_secret text, p_orders jsonb)
returns jsonb language plpgsql security definer set search_path = public as $$
declare o jsonb; v_cid uuid; n int := 0; skipped int := 0;
begin
  if not public._cat_sync_ok('blogpay', p_secret) then raise exception 'bad key' using errcode = '28000'; end if;
  for o in select * from jsonb_array_elements(p_orders) loop
    select id into v_cid from public.gb_campaigns where bp_good_num = (o->>'good_num')::bigint;
    if v_cid is null then skipped := skipped + 1; continue; end if;   -- 상품이 아직 안 들어옴 → 다음 차례에
    insert into public.gb_orders (campaign_id, order_no, market, option_name, qty, amount, ordered_at, ship_status, tracking_no, source)
    values (v_cid, o->>'order_no', '블로그페이', coalesce(o->>'option_name', ''), greatest(coalesce((o->>'qty')::int, 1), 0),
            nullif(o->>'amount', '')::int, nullif(o->>'ordered_at', '')::date,
            coalesce(o->>'ship_status', 'ready'), nullif(o->>'tracking_no', ''), 'blogpay')
    on conflict (campaign_id, order_no, option_name) do update set
      qty = excluded.qty, amount = excluded.amount, ordered_at = excluded.ordered_at,
      ship_status = excluded.ship_status, tracking_no = coalesce(excluded.tracking_no, gb_orders.tracking_no)
    where gb_orders.source = 'blogpay';
    n := n + 1;
  end loop;
  perform public.gb_bp_sweep_end();
  return jsonb_build_object('orders', n, 'skipped', skipped);
end $$;

-- 4) 연동 상태 남기기
create or replace function public.cat_bp_status(p_secret text, p_ok boolean, p_message text, p_counts jsonb)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public._cat_sync_ok('blogpay', p_secret) then raise exception 'bad key' using errcode = '28000'; end if;
  insert into public.cat_sync_status (name, ok, message, counts, ran_at) values ('blogpay', p_ok, left(p_message, 500), coalesce(p_counts, '{}'), now())
  on conflict (name) do update set ok = excluded.ok, message = excluded.message, counts = excluded.counts, ran_at = now();
end $$;

revoke all on function public.cat_bp_ingest_goods(text, jsonb, timestamptz) from public;
revoke all on function public.cat_bp_ingest_orders(text, jsonb) from public;
revoke all on function public.cat_bp_status(text, boolean, text, jsonb) from public;
grant execute on function public.cat_bp_ingest_goods(text, jsonb, timestamptz) to anon, authenticated;
grant execute on function public.cat_bp_ingest_orders(text, jsonb) to anon, authenticated;
grant execute on function public.cat_bp_status(text, boolean, text, jsonb) to anon, authenticated;

-- 12-10 사장님 "고객님 개인 결제창 안보이게" — 이미 올라간 것 숨김
update public.cat_products set visible = false where visible and name ~ '개인\s*결제';

-- 12-10 사장님 "핫한 공구들 배지 달아주고 상단으로" — 최근 7일 블로그페이 주문 많은 판매 중 상품
-- 손님 사이트에는 순서만 내준다 (주문 건수 · 금액은 안 내줌)
create or replace function public.cat_hot_products(n int default 6, min_orders int default 10)
returns table (product_id uuid, hot_rank int)
language sql stable security definer set search_path = public as $$
  select b.product_id, (row_number() over (order by count(distinct o.order_no) desc))::int
  from public.gb_orders o
  join public.cat_bp_goods b on b.campaign_id = o.campaign_id
  join public.cat_products p on p.id = b.product_id
  where o.ordered_at >= current_date - 6 and o.ship_status <> 'canceled'
    and p.visible and coalesce(p.name, '') <> '' and p.name !~ '개인\s*결제'
  group by b.product_id
  having count(distinct o.order_no) >= greatest(1, min_orders)
  order by count(distinct o.order_no) desc
  limit greatest(1, least(n, 12));
$$;
revoke all on function public.cat_hot_products(int, int) from public;
grant execute on function public.cat_hot_products(int, int) to anon, authenticated;
