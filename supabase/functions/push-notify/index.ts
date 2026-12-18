// Gửi Web Push tới điện thoại nhân sự. Deploy với verify_jwt = false (xem README).
//   GET  → trả khoá công khai VAPID cho trình duyệt (tự tạo khoá ở lần đầu, cất trong Vault).
//   POST → do Postgres gọi (supabase/push.sql), kèm header x-hook-secret.
//          Body { type: 'new' | 'assigned' | 'remind', num } hoặc { type: 'chat', message_id } (supabase/chat.sql).
//          Hàm tự đọc lại đơn / tin nhắn từ database.
import * as webpush from 'jsr:@negrel/webpush@0.5.0';
import { createClient } from 'npm:@supabase/supabase-js@2';

const sb = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
  auth: { persistSession: false }
});
const CONTACT = 'https://nant37ftu.github.io/GQTDD2627/';
const DEFAULT_SHIFTS = [
  { id: 'ca1', start: '07:15', end: '09:10' },
  { id: 'ca2', start: '09:15', end: '11:30' },
  { id: 'ca3', start: '12:30', end: '14:45' },
  { id: 'ca4', start: '15:00', end: '17:00' },
  { id: 'ca5', start: '17:00', end: '23:59' }
];
const DONE = ['completed', 'returned', 'cancelled'];

type Secrets = { hook: string | null; vapid: string | null };
let appServer: webpush.ApplicationServer | null = null;
let publicKey = '';

async function secrets(): Promise<Secrets> {
  const { data, error } = await sb.rpc('push_server_get');
  if (error) throw error;
  return data as Secrets;
}

async function server() {
  if (appServer) return appServer;
  let { vapid } = await secrets();
  if (!vapid) {
    const fresh = JSON.stringify(
      await webpush.exportVapidKeys(await webpush.generateVapidKeys({ extractable: true }))
    );
    const { data: saved, error } = await sb.rpc('push_server_save_vapid', { p_keys: fresh });
    if (error) throw error;
    // Hai lần gọi đầu chạy cùng lúc: bên thua dùng khoá bên thắng đã lưu.
    vapid = saved ? fresh : (await secrets()).vapid;
  }
  const keys = await webpush.importVapidKeys(JSON.parse(vapid!), { extractable: false });
  publicKey = await webpush.exportApplicationServerKey(keys);
  appServer = await webpush.ApplicationServer.new({ contactInformation: CONTACT, vapidKeys: keys });
  return appServer;
}

// Giờ Việt Nam (UTC+7), không phụ thuộc múi giờ máy chủ.
function vnNow() {
  const iso = new Date(Date.now() + 7 * 3600e3).toISOString();
  return { date: iso.slice(0, 10), time: iso.slice(11, 16) };
}

async function onShiftStaffIds(roles: string[]): Promise<string[]> {
  const now = vnNow();
  const { data } = await sb.from('config').select('key,value').in('key', ['shifts', 'schedule:' + now.date]);
  const cfg = Object.fromEntries((data || []).map((r) => [r.key, r.value]));
  const shifts = (cfg.shifts as typeof DEFAULT_SHIFTS) || DEFAULT_SHIFTS;
  // Ngoài mọi khung ca thì không coi ai đang trực.
  const shift = shifts.find((s) => now.time >= s.start && now.time <= s.end);
  const slot = (shift && cfg['schedule:' + now.date]?.[shift.id]) || {};
  return [...new Set(roles.flatMap((r) => slot[r] || []))] as string[];
}

// "15:30 · 19/12" (ngày chỉ hiện khi có ngày hẹn).
function when(o: Record<string, any>) {
  const d = String(o.scheduled_date || '').split('-');
  return [o.scheduled_time, d.length === 3 ? d[2] + '/' + d[1] : ''].filter(Boolean).join(' · ');
}

function describe(o: Record<string, any>) {
  const where = o.order_type === 'ship' ? 'Giao: ' + (o.address || '(chưa có địa chỉ)') : 'Nhận tại quầy';
  return [o.customer_name, where, o.customer_phone].filter(Boolean).join(' · ');
}

async function plan(type: string, num: number) {
  const { data: o } = await sb.from('orders').select('*').eq('num', num).maybeSingle();
  if (!o) return null;
  const id = 'ĐH' + num;
  let staffIds: string[] = [];
  let title = '';
  if (type === 'new') {
    staffIds = (await onShiftStaffIds(['truong_ca', 'truc_don'])).filter((s) => s !== o.created_by);
    if (o.shipper_id) staffIds.push(o.shipper_id);
    title = 'Đơn mới ' + id + (when(o) ? ' · hẹn ' + when(o) : '');
  } else if (type === 'assigned') {
    if (DONE.includes(o.status) || !o.shipper_id) return null;
    staffIds = [o.shipper_id];
    title = 'Bạn được giao ' + id;
  } else if (type === 'remind') {
    if (DONE.includes(o.status)) return null;
    staffIds = o.shipper_id ? [o.shipper_id] : await onShiftStaffIds(['truong_ca', 'truc_don']);
    title = 'Còn 30 phút: ' + id + ' hẹn ' + when(o);
  } else return null;

  let { data: staff } = await sb.from('staff').select('id,auth_id,is_admin').eq('active', true);
  staff = staff || [];
  let targets = staff.filter((s) => staffIds.includes(s.id));
  // Không ai trong ca (hoặc ngoài giờ ca) thì báo Admin để đơn không bị bỏ quên.
  if (!targets.length && type !== 'assigned') targets = staff.filter((s) => s.is_admin);
  const authIds = targets.map((s) => s.auth_id).filter(Boolean);
  return { authIds, payload: { title, body: describe(o), tag: 'order-' + num + '-' + type, url: './' } };
}

// Tin nhắn chat: DM → người kia; đơn → shipper + người tạo + Trưởng ca đang trực; ca → người trong ca + Admin.
async function chatPlan(messageId: number) {
  const { data: m } = await sb.from('chat_messages').select('*').eq('id', messageId).maybeSingle();
  if (!m) return null;
  const { data: all } = await sb.from('staff').select('id,name,auth_id,is_admin').eq('active', true);
  const staff = all || [];
  const sender = staff.find((s) => s.id === m.sender_id)?.name || 'Thành viên';
  const [kind, a, b] = String(m.channel).split(':');
  let ids: string[] = [];
  let title = '';
  let body = sender + ': ' + m.body;
  if (kind === 'dm') {
    ids = [a, b];
    title = sender;
    body = m.body;
  } else if (kind === 'order') {
    const { data: o } = await sb.from('orders').select('shipper_id,created_by').eq('num', Number(a)).maybeSingle();
    ids = [o?.shipper_id, o?.created_by, ...(await onShiftStaffIds(['truong_ca']))].filter(Boolean) as string[];
    title = 'Tin nhắn · ĐH ' + a;
  } else if (kind === 'shift') {
    const { data: cfg } = await sb.from('config').select('key,value').in('key', ['shifts', 'schedule:' + a]);
    const map = Object.fromEntries((cfg || []).map((r) => [r.key, r.value]));
    const slot = map['schedule:' + a]?.[b] || {};
    ids = ['truong_ca', 'truc_don', 'shipper'].flatMap((r) => slot[r] || []);
    ids.push(...staff.filter((s) => s.is_admin).map((s) => s.id));
    const sh = ((map.shifts as { id: string; name?: string }[]) || []).find((s) => s.id === b);
    title = sh?.name || 'Ca ' + b.replace(/^ca/, '');
  } else return null;
  const authIds = staff.filter((s) => ids.includes(s.id) && s.id !== m.sender_id).map((s) => s.auth_id).filter(Boolean);
  return { authIds, payload: { title, body: body.slice(0, 120), tag: 'chat-' + m.channel, url: './' } };
}

async function send(authIds: string[], payload: Record<string, string>) {
  if (!authIds.length) return { sent: 0, removed: 0, failed: 0 };
  const { data: subs } = await sb.from('push_subscriptions').select('endpoint,p256dh,auth').in('user_id', authIds);
  const srv = await server();
  let sent = 0, removed = 0, failed = 0;
  await Promise.all((subs || []).map(async (s) => {
    try {
      await srv.subscribe({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } })
        .pushTextMessage(JSON.stringify(payload), { ttl: 3600, urgency: webpush.Urgency.High });
      sent++;
    } catch (err) {
      if (err instanceof webpush.PushMessageError && err.isGone()) {
        await sb.from('push_subscriptions').delete().eq('endpoint', s.endpoint);
        removed++;
      } else {
        failed++;
        console.error('push failed', s.endpoint.slice(0, 40), String(err));
      }
    }
  }));
  return { sent, removed, failed };
}

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' }
  });

Deno.serve(async (req) => {
  try {
    if (req.method === 'GET') {
      await server();
      return json({ publicKey });
    }
    if (req.method !== 'POST') return json({ error: 'method' }, 405);
    const { hook } = await secrets();
    if (!hook || req.headers.get('x-hook-secret') !== hook) return json({ error: 'forbidden' }, 403);
    const { type, num, message_id } = await req.json();
    const p = type === 'chat' ? await chatPlan(Number(message_id)) : await plan(String(type), Number(num));
    if (!p) return json({ skipped: true });
    return json({ recipients: p.authIds.length, ...(await send(p.authIds, p.payload)) });
  } catch (err) {
    console.error(err);
    return json({ error: String(err) }, 500);
  }
});
