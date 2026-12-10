-- 공구 오피스 (/office) · 전자계약 + 서명 페이지 (/sign/?t=…) — 2026-12-10
-- 공구 제안관 Supabase(jyrguzogbuurfuopvrvl) SQL 편집기에 그대로 실행. 여러 번 실행해도 안전하다.
-- 관리자 = 기존 cat_admins (PIN 로그인). 서명하는 분은 로그인 없이 토큰 함수(oc_public_view · oc_public_sign)로만 읽고 쓴다.
-- 계약서 PDF · 완료 PDF 는 비공개 버킷 'contracts' 에만 둔다 (공개 버킷 'catalog' 에 두지 않는다).

-- 1) 템플릿 (기본 글 양식 또는 올린 PDF + 칸 배치)
create table if not exists public.oc_templates (
  id uuid primary key default gen_random_uuid(),
  title text not null check (char_length(title) between 1 and 200),
  kind text not null default 'text' check (kind in ('text','pdf')),
  body text,                                   -- kind=text: 본문, {{셀러명}} 같은 자리 바꿈
  pdf_path text,                               -- kind=pdf: contracts 버킷 안 경로
  page_count int,
  fields jsonb not null default '[]',
    -- [{ "id": "f1", "type": "sign|name|date|text", "who": "recipient|us", "label": "서명", "page": 1, "x": 0.1, "y": 0.8, "w": 0.25, "h": 0.06 }]  (x·y·w·h = 페이지 비율)
  is_default boolean not null default false,
  deleted_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 2) 계약 (보낸 계약 kind=sent · 받은 계약 kind=received)
create table if not exists public.oc_contracts (
  id uuid primary key default gen_random_uuid(),
  token text not null unique default replace(gen_random_uuid()::text, '-', '') || replace(gen_random_uuid()::text, '-', ''),
  kind text not null default 'sent' check (kind in ('sent','received')),
  template_id uuid references public.oc_templates(id) on delete set null,
  title text not null check (char_length(title) between 1 and 200),
  status text not null default 'draft' check (status in ('draft','sent','signed','canceled')),  -- '기한 지남' 은 sent + due_at 지남으로 셈
  recipient_name text check (char_length(recipient_name) <= 100),
  recipient_phone text check (char_length(recipient_phone) <= 50),
  recipient_email text check (char_length(recipient_email) <= 200),
  seller_ref text,                             -- 셀러 명단(cat_sellers_master) 줄 id (글자로만 보관)
  doc_kind text not null default 'text' check (doc_kind in ('text','pdf')),
  body text,                                   -- 보낼 때 칸을 채운 본문 (고정)
  pdf_path text,                               -- 보낼 때 복사한 원본 PDF (contracts/docs/<id>.pdf)
  doc_url text,                                -- 서명하는 분이 볼 PDF 서명 주소(기한 + 30일)
  page_count int,
  fields jsonb not null default '[]',          -- 보낼 때 고정한 칸 배치
  fill_values jsonb not null default '{}',          -- 우리 쪽이 채운 값 { "{{셀러명}}": "…", "f3": "…" }
  our_sign text,                               -- 브라이트비드 도장 이미지 (data:image/png;base64,…)
  memo text check (char_length(memo) <= 1000),
  due_at timestamptz,
  sent_at timestamptz,
  viewed_at timestamptz,
  signed_at timestamptz,
  canceled_at timestamptz,
  signer_name text,
  sign_image text,                             -- 받은 서명 이미지 (data URL, 1MB 이하) — 관리자만 읽음
  signer_values jsonb not null default '{}',   -- 서명하는 분이 채운 칸
  signer_ip text,                              -- IP 일부만 (예: 211.234.*.*)
  signer_ua text,
  signed_pdf_path text,                        -- 서명을 합친 완료 PDF (contracts/signed/<id>.pdf)
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists oc_contracts_status on public.oc_contracts (kind, status, created_at desc);

-- 3) 진행 기록
create table if not exists public.oc_events (
  id bigserial primary key,
  contract_id uuid not null references public.oc_contracts(id) on delete cascade,
  kind text not null check (kind in ('created','sent','viewed','signed','canceled','pdf','note')),
  ip text,
  ua text,
  memo text,
  created_at timestamptz not null default now()
);
create index if not exists oc_events_contract on public.oc_events (contract_id, created_at);

-- 4) 설정 (도장 이미지 등)
create table if not exists public.oc_settings (
  key text primary key,
  value jsonb,
  updated_at timestamptz not null default now()
);

do $$ begin
  if not exists (select 1 from pg_trigger where tgname = 'oc_templates_touch') then
    create trigger oc_templates_touch before update on public.oc_templates for each row execute function public.cat_touch();
  end if;
  if not exists (select 1 from pg_trigger where tgname = 'oc_contracts_touch') then
    create trigger oc_contracts_touch before update on public.oc_contracts for each row execute function public.cat_touch();
  end if;
end $$;

-- 5) RLS: 관리자(cat_is_admin)만. 공개 쪽은 아래 토큰 함수로만.
alter table public.oc_templates enable row level security;
alter table public.oc_contracts enable row level security;
alter table public.oc_events enable row level security;
alter table public.oc_settings enable row level security;

drop policy if exists oc_templates_admin on public.oc_templates;
create policy oc_templates_admin on public.oc_templates for all to authenticated using (public.cat_is_admin()) with check (public.cat_is_admin());
drop policy if exists oc_contracts_admin on public.oc_contracts;
create policy oc_contracts_admin on public.oc_contracts for all to authenticated using (public.cat_is_admin()) with check (public.cat_is_admin());
drop policy if exists oc_events_admin on public.oc_events;
create policy oc_events_admin on public.oc_events for all to authenticated using (public.cat_is_admin()) with check (public.cat_is_admin());
drop policy if exists oc_settings_admin on public.oc_settings;
create policy oc_settings_admin on public.oc_settings for all to authenticated using (public.cat_is_admin()) with check (public.cat_is_admin());

-- 6) 비공개 버킷 contracts (읽기 · 쓰기 모두 관리자만. 서명하는 분은 보낼 때 만든 서명 주소 doc_url 로만 PDF 를 봄)
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('contracts', 'contracts', false, 20971520, array['application/pdf','image/png','image/jpeg','image/webp'])
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists oc_storage_select on storage.objects;
create policy oc_storage_select on storage.objects for select to authenticated using (bucket_id = 'contracts' and public.cat_is_admin());
drop policy if exists oc_storage_insert on storage.objects;
create policy oc_storage_insert on storage.objects for insert to authenticated with check (bucket_id = 'contracts' and public.cat_is_admin());
drop policy if exists oc_storage_update on storage.objects;
create policy oc_storage_update on storage.objects for update to authenticated using (bucket_id = 'contracts' and public.cat_is_admin());
drop policy if exists oc_storage_delete on storage.objects;
create policy oc_storage_delete on storage.objects for delete to authenticated using (bucket_id = 'contracts' and public.cat_is_admin());

-- 7) 요청한 분 IP 일부 (PostgREST 머리글에서). 211.234.10.5 → 211.234.*.*
create or replace function public.oc_req_ip() returns text
language plpgsql stable set search_path = public as $$
declare h json; ip text;
begin
  begin h := current_setting('request.headers', true)::json; exception when others then h := null; end;
  ip := trim(split_part(coalesce(h->>'x-forwarded-for', h->>'x-real-ip', ''), ',', 1));
  if ip = '' then return null; end if;
  if ip ~ '^\d+\.\d+\.\d+\.\d+$' then return split_part(ip, '.', 1) || '.' || split_part(ip, '.', 2) || '.*.*'; end if;
  return split_part(ip, ':', 1) || ':' || split_part(ip, ':', 2) || ':…';
end $$;

create or replace function public.oc_req_ua() returns text
language plpgsql stable set search_path = public as $$
declare h json;
begin
  begin h := current_setting('request.headers', true)::json; exception when others then return null; end;
  return left(h->>'user-agent', 300);
end $$;

-- user-agent 를 못 읽어도 함수가 멈추지 않게
create or replace function public.oc_req_ui_safe() returns text
language plpgsql stable set search_path = public as $$
begin return public.oc_req_ua(); exception when others then return null; end $$;

-- 계약 상태 (기한 지남 계산 포함)
create or replace function public.oc_state(c public.oc_contracts) returns text
language sql stable as $$
  select case
    when c.status = 'sent' and c.due_at is not null and c.due_at < now() then 'expired'
    else c.status end;
$$;

-- 8) 공개: 토큰으로 계약 읽기 (열람 기록 — 같은 계약은 10분에 한 번만 남김)
create or replace function public.oc_public_view(p_token text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare c public.oc_contracts; st text; last_view timestamptz;
begin
  if p_token is null or char_length(p_token) < 20 then return jsonb_build_object('state', 'invalid'); end if;
  select * into c from public.oc_contracts where token = p_token and kind = 'sent';
  if not found or c.status = 'draft' then return jsonb_build_object('state', 'invalid'); end if;
  st := public.oc_state(c);
  if st = 'sent' then
    select max(created_at) into last_view from public.oc_events where contract_id = c.id and kind = 'viewed';
    if last_view is null or last_view < now() - interval '10 minutes' then
      insert into public.oc_events (contract_id, kind, ip, ua) values (c.id, 'viewed', public.oc_req_ip(), public.oc_req_ui_safe());
    end if;
    if c.viewed_at is null then update public.oc_contracts set viewed_at = now() where id = c.id; end if;
  end if;
  if st in ('canceled','expired') then
    return jsonb_build_object('state', st, 'title', c.title, 'due_at', c.due_at);
  end if;
  return jsonb_build_object(
    'state', st, 'title', c.title, 'recipient_name', c.recipient_name,
    'doc_kind', c.doc_kind, 'body', c.body, 'doc_url', c.doc_url, 'page_count', c.page_count,
    'fields', c.fields, 'values', c.fill_values, 'our_sign', c.our_sign,
    'due_at', c.due_at, 'sent_at', c.sent_at,
    'signed_at', c.signed_at, 'signer_name', c.signer_name, 'signer_values', c.signer_values,
    'sign_image', case when st = 'signed' then c.sign_image end,
    'signer_ip', case when st = 'signed' then c.signer_ip end
  );
end $$;

-- 9) 공개: 서명하기 (토큰 · 상태 · 기한 · 크기 확인 뒤 한 번만)
create or replace function public.oc_public_sign(p_token text, p_name text, p_sign text, p_values jsonb, p_agree boolean) returns jsonb
language plpgsql security definer set search_path = public as $$
declare c public.oc_contracts; st text; nm text := trim(coalesce(p_name, ''));
begin
  select * into c from public.oc_contracts where token = p_token and kind = 'sent' for update;
  if not found or c.status = 'draft' then return jsonb_build_object('ok', false, 'error', 'invalid'); end if;
  st := public.oc_state(c);
  if st <> 'sent' then return jsonb_build_object('ok', false, 'error', st); end if;
  if p_agree is not true then return jsonb_build_object('ok', false, 'error', 'agree'); end if;
  if char_length(nm) < 1 or char_length(nm) > 50 then return jsonb_build_object('ok', false, 'error', 'name'); end if;
  if p_sign is null or p_sign !~ '^data:image/(png|jpeg|webp);base64,' then return jsonb_build_object('ok', false, 'error', 'sign'); end if;
  if char_length(p_sign) > 1450000 then return jsonb_build_object('ok', false, 'error', 'size'); end if;   -- 1MB 이미지 ≈ base64 1.37M 글자
  update public.oc_contracts set
    status = 'signed', signed_at = now(), signer_name = nm, sign_image = p_sign,
    signer_values = coalesce(p_values, '{}'::jsonb), signer_ip = public.oc_req_ip(), signer_ua = public.oc_req_ui_safe()
  where id = c.id;
  insert into public.oc_events (contract_id, kind, ip, ua, memo) values (c.id, 'signed', public.oc_req_ip(), public.oc_req_ui_safe(), nm);
  return jsonb_build_object('ok', true) || public.oc_public_view(p_token);
end $$;

revoke all on function public.oc_public_view(text) from public;
revoke all on function public.oc_public_sign(text, text, text, jsonb, boolean) from public;
grant execute on function public.oc_public_view(text) to anon, authenticated;
grant execute on function public.oc_public_sign(text, text, text, jsonb, boolean) to anon, authenticated;
revoke all on function public.oc_req_ip() from public;
revoke all on function public.oc_req_ua() from public;
revoke all on function public.oc_req_ui_safe() from public;

notify pgrst, 'reload schema';
