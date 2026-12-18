-- Chat nội bộ: theo đơn, theo ca, nhắn riêng 1-1.
-- Chạy SAU schema.sql (cần staff, is_staff) và nên chạy sau push.sql (để có thông báo đẩy). Chạy lại vẫn an toàn.
--
-- Tên kênh (máy khách tạo, xem js/chat.js):
--   order:<num>                    đơn ĐH<num>, mọi thành viên xem được đơn đều đọc/gửi được
--   shift:<YYYY-MM-DD>:<shiftId>   người có tên trong lịch ca đó (config 'schedule:<ngày>') + Admin
--   dm:<staffIdA>:<staffIdB>       chỉ 2 người này, kể cả Admin cũng không đọc được

create table if not exists public.chat_messages (
  id          bigint generated always as identity primary key,
  channel     text not null check (channel ~ '^(order:[0-9]+|shift:[0-9]{4}-[0-9]{2}-[0-9]{2}:[^:]+|dm:[^:]+:[^:]+)$'),
  sender_id   text not null references public.staff (id) on delete cascade,
  body        text not null check (char_length(body) between 1 and 1000 and btrim(body) <> ''),
  created_at  timestamptz not null default now()
);
-- Máy khách đọc theo kênh, mới nhất trước, phân trang bằng id (id tăng cùng thời gian gửi).
create index if not exists chat_messages_channel_idx on public.chat_messages (channel, id);

-- Mốc đã đọc của từng người ở từng kênh → đếm tin chưa đọc.
create table if not exists public.chat_reads (
  staff_id      text not null references public.staff (id) on delete cascade,
  channel       text not null,
  last_read_at  timestamptz not null default now(),
  primary key (staff_id, channel)
);

-- Mã thành viên của người đang đăng nhập (null nếu không phải thành viên đang hoạt động).
create or replace function public.current_staff_id()
returns text language sql stable security definer set search_path = public as $$
  select id from public.staff where auth_id = auth.uid() and active;
$$;

-- Người đang đăng nhập có được đọc/gửi ở kênh này không.
create or replace function public.chat_can_access(p_channel text)
returns boolean language sql stable security definer set search_path = public as $$
  with me as (select id, is_admin from public.staff where auth_id = auth.uid() and active)
  select exists (
    select 1 from me
    where p_channel ~ '^order:[0-9]+$'
       or (p_channel ~ '^dm:[^:]+:[^:]+$'
           and me.id in (split_part(p_channel, ':', 2), split_part(p_channel, ':', 3)))
       or (p_channel ~ '^shift:[0-9]{4}-[0-9]{2}-[0-9]{2}:[^:]+$'
           and (me.is_admin or exists (
             select 1 from public.config c,
                    lateral (select c.value -> split_part(p_channel, ':', 3) as slot) s
             where c.key = 'schedule:' || split_part(p_channel, ':', 2)
               and jsonb_typeof(s.slot) = 'object'
               and (coalesce(s.slot -> 'truong_ca', '[]') ? me.id
                    or coalesce(s.slot -> 'truc_don', '[]') ? me.id
                    or coalesce(s.slot -> 'shipper', '[]') ? me.id))))
  );
$$;

revoke all on function public.current_staff_id() from public, anon;
revoke all on function public.chat_can_access(text) from public, anon;
grant execute on function public.current_staff_id() to authenticated;
grant execute on function public.chat_can_access(text) to authenticated;

-- ── Quyền ───────────────────────────────────────────────────────────
alter table public.chat_messages enable row level security;
alter table public.chat_reads enable row level security;
revoke all on public.chat_messages from anon, authenticated;
revoke all on public.chat_reads from anon, authenticated;
-- Tin nhắn: chỉ đọc và gửi, không sửa/xoá. Gửi chỉ được 3 cột, thời gian do database đặt.
grant select on public.chat_messages to authenticated;
grant insert (channel, sender_id, body) on public.chat_messages to authenticated;
grant select, insert, update on public.chat_reads to authenticated;

drop policy if exists chat_read on public.chat_messages;
drop policy if exists chat_send on public.chat_messages;
create policy chat_read on public.chat_messages for select to authenticated
  using (public.chat_can_access(channel));
create policy chat_send on public.chat_messages for insert to authenticated
  with check (sender_id = public.current_staff_id() and public.chat_can_access(channel));

drop policy if exists chat_reads_own on public.chat_reads;
create policy chat_reads_own on public.chat_reads for all to authenticated
  using (staff_id = public.current_staff_id())
  with check (staff_id = public.current_staff_id());

-- ── Realtime (Supabase áp RLS ở trên cho từng người nhận) ────────────
do $$
declare t text;
begin
  foreach t in array array['chat_messages', 'chat_reads'] loop
    begin
      execute format('alter publication supabase_realtime add table public.%I', t);
    exception when duplicate_object then null;
    end;
  end loop;
end $$;

-- ── Thông báo đẩy: dùng _push_call của push.sql ─────────────────────
-- Chưa chạy push.sql thì bỏ qua, không chặn việc gửi tin.
create or replace function public.chat_push_trg()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  perform public._push_call(jsonb_build_object('type', 'chat', 'message_id', new.id));
  return null;
exception when undefined_function then
  return null;
end $$;

drop trigger if exists chat_push on public.chat_messages;
create trigger chat_push
  after insert on public.chat_messages
  for each row execute function public.chat_push_trg();
-- Hàm trigger không cần gọi qua API.
revoke all on function public.chat_push_trg() from public, anon, authenticated;

-- ── Dọn tin cũ (tuỳ chọn, CHƯA lên lịch) ────────────────────────────
-- Muốn tự xoá tin quá 60 ngày thì chạy 1 lần (cần pg_cron, đã bật trong push.sql):
-- select cron.schedule('chat-retention', '15 3 * * *',
--   $$delete from public.chat_messages where created_at < now() - interval '60 days';
--     delete from public.chat_reads where last_read_at < now() - interval '60 days'$$);
