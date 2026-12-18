-- Web Push: báo lên điện thoại nhân sự kể cả khi đã tắt trang.
-- Chạy SAU schema.sql và SAU khi deploy Edge Function `push-notify` (xem README).
-- Chạy lại nhiều lần vẫn an toàn.
--
-- Khoá VAPID do chính Edge Function tạo ở lần gọi đầu và cất trong Vault,
-- khoá bí mật không đi qua máy ai.

create extension if not exists pg_net;
create extension if not exists pg_cron;

alter table public.orders add column if not exists reminded_at timestamptz;

-- Mỗi trình duyệt/điện thoại đã bật thông báo là 1 dòng. Máy khách không đọc/ghi trực tiếp, chỉ qua 2 hàm dưới.
create table if not exists public.push_subscriptions (
  endpoint   text primary key,
  user_id    uuid not null references auth.users (id) on delete cascade,
  p256dh     text not null,
  auth       text not null,
  created_at timestamptz not null default now()
);
alter table public.push_subscriptions enable row level security;
revoke all on public.push_subscriptions from anon, authenticated;

-- Lưu đăng ký của máy này cho người đang đăng nhập (máy dùng chung thì chuyển sang người mới).
create or replace function public.push_subscribe(p_endpoint text, p_p256dh text, p_auth text)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.is_staff() then
    raise exception 'Tài khoản không hoạt động';
  end if;
  if p_endpoint !~ '^https://' or length(p_endpoint) > 1000
     or coalesce(length(p_p256dh), 0) not between 1 and 200
     or coalesce(length(p_auth), 0) not between 1 and 100 then
    raise exception 'Đăng ký thông báo không hợp lệ';
  end if;
  insert into public.push_subscriptions (endpoint, user_id, p256dh, auth)
  values (p_endpoint, auth.uid(), p_p256dh, p_auth)
  on conflict (endpoint) do update
    set user_id = excluded.user_id, p256dh = excluded.p256dh, auth = excluded.auth, created_at = now();
end $$;

create or replace function public.push_unsubscribe(p_endpoint text)
returns void language sql security definer set search_path = public as $$
  delete from public.push_subscriptions where endpoint = p_endpoint and user_id = auth.uid();
$$;

revoke all on function public.push_subscribe(text, text, text) from public, anon;
revoke all on function public.push_unsubscribe(text) from public, anon;
grant execute on function public.push_subscribe(text, text, text) to authenticated;
grant execute on function public.push_unsubscribe(text) to authenticated;

-- ── Bí mật trong Vault ──────────────────────────────────────────────
-- push_hook_secret: Postgres gửi kèm khi gọi Edge Function, để người ngoài không gọi được.
-- push_function_url: SỬA thành URL project của bạn trước khi chạy file này.
do $$
begin
  if not exists (select 1 from vault.secrets where name = 'push_hook_secret') then
    perform vault.create_secret(encode(extensions.gen_random_bytes(24), 'hex'), 'push_hook_secret');
  end if;
  if not exists (select 1 from vault.secrets where name = 'push_function_url') then
    perform vault.create_secret('https://cexrveprktwhpmmholpf.supabase.co/functions/v1/push-notify', 'push_function_url');
  end if;
end $$;

-- Chỉ Edge Function (service_role) đọc được bí mật.
create or replace function public.push_server_get()
returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'hook', (select decrypted_secret from vault.decrypted_secrets where name = 'push_hook_secret'),
    'vapid', (select decrypted_secret from vault.decrypted_secrets where name = 'push_vapid_keys')
  );
$$;

-- Lưu khoá VAPID lần đầu; đã có thì giữ khoá cũ (trả false).
create or replace function public.push_server_save_vapid(p_keys text)
returns boolean language plpgsql security definer set search_path = public as $$
begin
  if exists (select 1 from vault.secrets where name = 'push_vapid_keys') then
    return false;
  end if;
  perform vault.create_secret(p_keys, 'push_vapid_keys');
  return true;
end $$;

revoke all on function public.push_server_get() from public, anon, authenticated;
revoke all on function public.push_server_save_vapid(text) from public, anon, authenticated;
grant execute on function public.push_server_get() to service_role;
grant execute on function public.push_server_save_vapid(text) to service_role;

-- Gọi Edge Function bất đồng bộ (pg_net). Lỗi gì cũng không được chặn việc ghi đơn.
create or replace function public._push_call(p_body jsonb)
returns void language plpgsql security definer set search_path = public as $$
declare
  v_url text;
  v_secret text;
begin
  select decrypted_secret into v_url from vault.decrypted_secrets where name = 'push_function_url';
  select decrypted_secret into v_secret from vault.decrypted_secrets where name = 'push_hook_secret';
  if v_url is null or v_secret is null then
    return;
  end if;
  perform net.http_post(
    url := v_url,
    body := p_body,
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-hook-secret', v_secret),
    timeout_milliseconds := 5000
  );
exception when others then
  raise warning 'push: %', sqlerrm;
end $$;
revoke all on function public._push_call(jsonb) from public, anon, authenticated;

-- Đơn mới → Trưởng ca + Trực đơn đang trong ca (và Shipper nếu đã giao ngay); đổi Shipper → Shipper mới.
create or replace function public.orders_push_trg()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' then
    perform public._push_call(jsonb_build_object('type', 'new', 'num', new.num));
  elsif new.shipper_id <> '' and new.shipper_id is distinct from old.shipper_id then
    perform public._push_call(jsonb_build_object('type', 'assigned', 'num', new.num));
  end if;
  return null;
end $$;

drop trigger if exists orders_push on public.orders;
create trigger orders_push
  after insert or update of shipper_id on public.orders
  for each row execute function public.orders_push_trg();
revoke all on function public.orders_push_trg() from public, anon, authenticated;

-- Đổi giờ hẹn thì được nhắc lại theo giờ mới.
create or replace function public.orders_remind_reset_trg()
returns trigger language plpgsql set search_path = public as $$
begin
  if new.scheduled_time is distinct from old.scheduled_time or new.scheduled_date is distinct from old.scheduled_date then
    new.reminded_at := null;
  end if;
  return new;
end $$;

drop trigger if exists orders_remind_reset on public.orders;
create trigger orders_remind_reset
  before update of scheduled_time, scheduled_date on public.orders
  for each row execute function public.orders_remind_reset_trg();

-- Mỗi phút: nhắc các đơn có giờ hẹn trong 30 phút tới (giờ Việt Nam), mỗi đơn 1 lần.
-- Ngày hẹn rỗng thì tính theo ngày tạo đơn.
create or replace function public.push_remind_due()
returns void language plpgsql security definer set search_path = public as $$
declare
  r record;
begin
  for r in
    update public.orders set reminded_at = now()
    where reminded_at is null
      and status not in ('completed', 'returned', 'cancelled')
      and coalesce(nullif(scheduled_date, ''), date) ~ '^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$'
      and scheduled_time ~ '^([01]\d|2[0-3]):[0-5]\d$'
      and ((coalesce(nullif(scheduled_date, ''), date) || ' ' || scheduled_time)::timestamp at time zone 'Asia/Ho_Chi_Minh')
          between now() and now() + interval '30 minutes'
    returning num
  loop
    perform public._push_call(jsonb_build_object('type', 'remind', 'num', r.num));
  end loop;
end $$;
revoke all on function public.push_remind_due() from public, anon, authenticated;

select cron.schedule('push-remind', '* * * * *', 'select public.push_remind_due()');
