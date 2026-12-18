-- BaBayBite v3 — schema cho project Supabase MỚI.
-- Chạy toàn bộ file trong SQL Editor. Chạy lại vẫn an toàn (không xoá đơn/sản phẩm, không đổi PIN đã có).
-- Trước khi chạy lần đầu: đổi PIN của tài khoản admin ở cuối file.
--
-- Đăng nhập giống năm ngoái: tên đăng nhập + PIN 4 số, admin cấp tài khoản trong Cài đặt.
-- Mỗi tài khoản là 1 user Supabase Auth (email nội bộ <username>@babaybite.example.com, mật khẩu 'babaybite-' || PIN)
-- nên database chỉ mở cho thành viên đang hoạt động, người ngoài có key public cũng không đọc/ghi được.

create extension if not exists pgcrypto with schema extensions;

-- ── Bảng ─────────────────────────────────────────────────────────────

create table if not exists public.staff (
  id          text primary key,
  username    text not null unique,
  name        text not null,
  is_admin    boolean not null default false,
  active      boolean not null default true,
  tg_chat_id  text not null default '',
  created_at  timestamptz not null default now()
);
-- Liên kết tới user Supabase Auth của thành viên.
alter table public.staff add column if not exists auth_id uuid unique;

-- Dọn cơ chế PIN của bản thử trước (đã thay bằng Supabase Auth).
drop function if exists public.staff_login(text, text);
drop function if exists public.set_staff_pin(text, text);
drop table if exists public.staff_pins;

create table if not exists public.products (
  id           text primary key,
  name         text not null,
  category_id  text not null default '',
  price        integer not null default 0,
  stock        integer not null default 0,
  visible      boolean not null default true,
  created_at   timestamptz not null default now()
);

-- Mã đơn hiển thị = 'ĐH' || num. num do database cấp → không bao giờ trùng giữa các máy.
create table if not exists public.orders (
  num             bigint generated always as identity primary key,
  date            text not null,
  time            text not null,
  customer_name   text not null,
  customer_phone  text not null default '',
  order_type      text not null default 'ship',
  address         text not null default '',
  pickup_point    text not null default '',
  ship_fee        integer not null default 0,
  scheduled_date  text not null default '',
  scheduled_time  text not null default '',
  status          text not null,
  payment_method  text not null default 'vietqr',
  is_paid         boolean not null default false,
  created_by      text not null default '',
  kpi_staff_id    text not null default '',
  shipper_id      text not null default '',
  discount_type   text not null default 'amount',
  discount_value  numeric not null default 0,
  note            text not null default '',
  items           jsonb not null default '[]',
  applied_combos  jsonb,
  created_at      timestamptz not null default now()
);
create index if not exists orders_date_idx on public.orders (date);
-- Combo áp lúc tạo đơn (bản main 17/12). Thêm cho database đã tạo trước đó.
alter table public.orders add column if not exists applied_combos jsonb;
-- Ngày hẹn giao (bản main 18/12); rỗng = cùng ngày tạo đơn.
alter table public.orders add column if not exists scheduled_date text not null default '';

-- Cấu hình ít thay đổi: brandName, categories, pickupPoints, quickLocations, shipZones, shifts, settings,
-- và lịch ca theo ngày với key 'schedule:YYYY-MM-DD'.
create table if not exists public.config (
  key         text primary key,
  value       jsonb not null,
  updated_at  timestamptz not null default now()
);

create table if not exists public.logs (
  id          bigint generated always as identity primary key,
  date        text not null,
  time        text not null,
  actor       text not null,
  action      text not null,
  created_at  timestamptz not null default now()
);

-- ── Tồn kho: database tự trừ/hoàn theo đơn (máy khách không tự trừ) ─

create or replace function public.apply_stock(p_items jsonb, p_sign int)
returns void language sql as $$
  update public.products p
     set stock = greatest(0, p.stock + p_sign * x.qty)
    from (select it->>'productId' as pid, sum((it->>'qty')::int) as qty
            from jsonb_array_elements(p_items) it
           group by 1) x
   where p.id = x.pid;
$$;

-- Đơn chưa huỷ thì giữ hàng; huỷ hoặc xoá thì hoàn kho; sửa món thì hoàn món cũ, trừ món mới.
create or replace function public.orders_stock_trg()
returns trigger language plpgsql as $$
begin
  if tg_op = 'UPDATE'
     and (old.status = 'cancelled') = (new.status = 'cancelled')
     and old.items = new.items then
    return null;
  end if;
  if tg_op in ('UPDATE', 'DELETE') and old.status <> 'cancelled' then
    perform public.apply_stock(old.items, 1);
  end if;
  if tg_op in ('INSERT', 'UPDATE') and new.status <> 'cancelled' then
    perform public.apply_stock(new.items, -1);
  end if;
  return null;
end $$;

drop trigger if exists orders_stock on public.orders;
create trigger orders_stock
  after insert or delete or update of status, items on public.orders
  for each row execute function public.orders_stock_trg();

-- ── Tài khoản thành viên (Supabase Auth) ─────────────────────────────

-- Thành viên đang hoạt động? Dùng trong RLS; security definer để không vướng RLS của chính bảng staff.
create or replace function public.is_staff()
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.staff where auth_id = auth.uid() and active);
$$;

create or replace function public.is_admin()
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.staff where auth_id = auth.uid() and active and is_admin);
$$;

-- Nội bộ: tạo hoặc đổi mật khẩu user Auth cho 1 username. Không cấp cho máy khách.
create or replace function public._upsert_login(p_username text, p_pin text)
returns uuid language plpgsql security definer set search_path = public, extensions as $$
declare
  v_email text := lower(trim(p_username)) || '@babaybite.example.com';
  v_hash  text;
  v_uid   uuid;
begin
  if p_pin !~ '^[0-9]{4}$' then
    raise exception 'PIN phải gồm đúng 4 chữ số';
  end if;
  if lower(trim(p_username)) !~ '^[a-z0-9._-]{2,30}$' then
    raise exception 'Tên đăng nhập chỉ gồm chữ thường không dấu, số, dấu . _ - (2–30 ký tự)';
  end if;
  v_hash := extensions.crypt('babaybite-' || p_pin, extensions.gen_salt('bf'));
  select id into v_uid from auth.users where email = v_email;
  if v_uid is null then
    v_uid := gen_random_uuid();
    insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
                            raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
                            confirmation_token, recovery_token, email_change_token_new, email_change)
    values ('00000000-0000-0000-0000-000000000000', v_uid, 'authenticated', 'authenticated', v_email, v_hash, now(),
            '{"provider":"email","providers":["email"]}', '{}', now(), now(), '', '', '', '');
    insert into auth.identities (id, user_id, provider_id, identity_data, provider, last_sign_in_at, created_at, updated_at)
    values (gen_random_uuid(), v_uid, v_uid::text,
            jsonb_build_object('sub', v_uid::text, 'email', v_email, 'email_verified', true),
            'email', now(), now(), now());
  else
    update auth.users set encrypted_password = v_hash, updated_at = now() where id = v_uid;
  end if;
  return v_uid;
end $$;
revoke all on function public._upsert_login(text, text) from public, anon, authenticated;

-- Admin cấp tài khoản mới (màn Cài đặt → Nhân sự).
create or replace function public.admin_create_staff(p_username text, p_name text, p_pin text, p_is_admin boolean)
returns text language plpgsql security definer set search_path = public as $$
declare
  v_id text := 'st-' || floor(extract(epoch from clock_timestamp()) * 1000)::bigint;
begin
  if not public.is_admin() then
    raise exception 'Chỉ Admin được cấp tài khoản';
  end if;
  if exists (select 1 from public.staff where lower(username) = lower(trim(p_username))) then
    raise exception 'Tên đăng nhập đã tồn tại';
  end if;
  insert into public.staff (id, username, name, is_admin, auth_id)
  values (v_id, lower(trim(p_username)), trim(p_name), coalesce(p_is_admin, false), public._upsert_login(p_username, p_pin));
  return v_id;
end $$;

-- Admin đặt lại PIN cho thành viên.
create or replace function public.admin_set_pin(p_staff_id text, p_pin text)
returns void language plpgsql security definer set search_path = public as $$
declare
  v_username text;
begin
  if not public.is_admin() then
    raise exception 'Chỉ Admin được đổi PIN';
  end if;
  select username into v_username from public.staff where id = p_staff_id;
  if v_username is null then
    raise exception 'Không tìm thấy thành viên';
  end if;
  update public.staff set auth_id = public._upsert_login(v_username, p_pin) where id = p_staff_id;
end $$;

revoke all on function public.is_staff() from public, anon;
revoke all on function public.is_admin() from public, anon;
revoke all on function public.admin_create_staff(text, text, text, boolean) from public, anon;
revoke all on function public.admin_set_pin(text, text) from public, anon;
grant execute on function public.is_staff() to authenticated;
grant execute on function public.is_admin() to authenticated;
grant execute on function public.admin_create_staff(text, text, text, boolean) to authenticated;
grant execute on function public.admin_set_pin(text, text) to authenticated;

-- ── Quyền: chỉ thành viên đang hoạt động mới đọc/ghi ────────────────

do $$
declare t text;
begin
  foreach t in array array['staff', 'products', 'orders', 'config', 'logs'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('drop policy if exists club_all on public.%I', t);
    execute format('create policy club_all on public.%I for all to authenticated using (public.is_staff()) with check (public.is_staff())', t);
    execute format('revoke all on public.%I from anon', t);
    execute format('grant select, insert, update, delete on public.%I to authenticated', t);
  end loop;
end $$;

-- Nhân sự: ai cũng xem được, chỉ Admin sửa (để thành viên không tự nâng quyền admin).
drop policy if exists club_all on public.staff;
drop policy if exists staff_read on public.staff;
drop policy if exists staff_admin on public.staff;
create policy staff_read on public.staff for select to authenticated using (public.is_staff());
create policy staff_admin on public.staff for all to authenticated using (public.is_admin()) with check (public.is_admin());

-- ── Realtime ────────────────────────────────────────────────────────

do $$
declare t text;
begin
  foreach t in array array['staff', 'products', 'orders', 'config', 'logs'] loop
    begin
      execute format('alter publication supabase_realtime add table public.%I', t);
    exception when duplicate_object then null;
    end;
  end loop;
end $$;

-- ── Tài khoản admin đầu tiên ─────────────────────────────────────────
-- ĐỔI '0000' thành PIN của bạn trước khi chạy. Chỉ tạo đăng nhập nếu admin chưa có.

insert into public.staff (id, username, name, is_admin)
values ('st-admin', 'admin', 'Quản trị viên', true)
on conflict (id) do nothing;

update public.staff
   set auth_id = public._upsert_login('admin', '0000')
 where id = 'st-admin' and auth_id is null;
