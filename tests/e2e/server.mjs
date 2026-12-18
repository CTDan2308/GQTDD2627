// Backend giả dùng chung cho thử nghiệm nhiều máy: mô phỏng Supabase (bảng, mã đơn, trigger tồn kho,
// đăng nhập tên + PIN, chỉ Admin sửa nhân sự, realtime qua SSE). Dữ liệu chỉ nằm trong bộ nhớ.
// Chạy: node tests/e2e/server.mjs [port]  →  mở http://localhost:4611/e2e/
// shortcut: không kiểm tra RLS từng dòng như Postgres thật; chỉ dùng để thử luồng giao diện.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { seed } from './seed.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const PORT = Number(process.argv[2] || 4611);
const PK = { orders: 'num', products: 'id', staff: 'id', config: 'key', logs: 'id' };

const db = seed();
let nextNum = 1;
let nextLog = 1;
const tokens = new Map(); // token → authId
const listeners = new Set();
const journal = []; // mọi lệnh ghi, để đối chiếu sau khi test

const clone = (x) => JSON.parse(JSON.stringify(x));
const now = () => new Date().toISOString();

function broadcast(table, eventType, row, old) {
  const msg = `data: ${JSON.stringify({ table, eventType, new: row || {}, old: old || {} })}\n\n`;
  listeners.forEach((res) => res.write(msg));
}

function staffOf(token) {
  const authId = tokens.get(token);
  return db.staff.find((s) => s.auth_id === authId && s.active) || null;
}

function applyStock(items, sign) {
  const qty = {};
  (items || []).forEach((it) => { qty[it.productId] = (qty[it.productId] || 0) + Number(it.qty || 0); });
  Object.keys(qty).forEach((pid) => {
    const p = db.products.find((x) => x.id === pid);
    if (!p) return;
    const old = clone(p);
    p.stock = Math.max(0, p.stock + sign * qty[pid]);
    broadcast('products', 'UPDATE', clone(p), old);
  });
}

// Giống trigger orders_stock trong supabase/schema.sql
function stockTrigger(op, oldRow, newRow) {
  if (op === 'UPDATE' && (oldRow.status === 'cancelled') === (newRow.status === 'cancelled')
      && JSON.stringify(oldRow.items) === JSON.stringify(newRow.items)) return;
  if ((op === 'UPDATE' || op === 'DELETE') && oldRow.status !== 'cancelled') applyStock(oldRow.items, 1);
  if ((op === 'INSERT' || op === 'UPDATE') && newRow.status !== 'cancelled') applyStock(newRow.items, -1);
}

const ORDER_DEFAULTS = {
  customer_phone: '', order_type: 'ship', address: '', pickup_point: '', ship_fee: 0, scheduled_time: '',
  status: 'waiting_shipper', payment_method: 'transfer', is_paid: false, created_by: '', kpi_staff_id: '',
  shipper_id: '', discount_type: 'none', discount_value: 0, note: '', items: []
};

function query(q, me) {
  const rows = db[q.table];
  if (!rows) return { error: { message: `relation "${q.table}" does not exist` } };
  const match = (r) => q.filters.every(([c, v]) => String(r[c]) === String(v));
  if (q.op === 'select') {
    let out = rows.filter(match);
    if (q.order) {
      const [col, asc] = q.order;
      out = out.slice().sort((a, b) => (a[col] > b[col] ? 1 : a[col] < b[col] ? -1 : 0) * (asc ? 1 : -1));
    }
    if (q.range) out = out.slice(q.range[0], q.range[1] + 1);
    if (q.limit) out = out.slice(0, q.limit);
    return { data: clone(out) };
  }
  if (q.table === 'staff' && !me.is_admin) {
    return { error: { code: '42501', message: 'new row violates row-level security policy for table "staff"' } };
  }
  journal.push({ at: now(), by: me.username, op: q.op, table: q.table, row: q.row, filters: q.filters });
  const pk = PK[q.table];
  if (q.op === 'insert' || q.op === 'upsert') {
    const row = { ...clone(q.row), created_at: now() };
    if (q.table === 'orders') row.num = nextNum++;
    if (q.table === 'logs') row.id = nextLog++;
    if (q.table === 'orders') Object.keys(ORDER_DEFAULTS).forEach((k) => { if (row[k] === undefined) row[k] = clone(ORDER_DEFAULTS[k]); });
    const i = rows.findIndex((r) => r[pk] === row[pk]);
    if (i !== -1 && q.op === 'insert') return { error: { code: '23505', message: 'duplicate key value violates unique constraint' } };
    if (i !== -1) {
      const old = rows[i];
      rows[i] = { ...old, ...row };
      broadcast(q.table, 'UPDATE', clone(rows[i]), clone(old));
      return { data: q.single ? clone(rows[i]) : [clone(rows[i])] };
    }
    rows.push(row);
    if (q.table === 'orders') stockTrigger('INSERT', null, row);
    broadcast(q.table, 'INSERT', clone(row));
    return { data: q.single ? clone(row) : [clone(row)] };
  }
  if (q.op === 'update') {
    const hit = rows.filter(match);
    hit.forEach((r) => {
      const old = clone(r);
      Object.assign(r, clone(q.row));
      if (q.table === 'orders') stockTrigger('UPDATE', old, r);
      broadcast(q.table, 'UPDATE', clone(r), old);
    });
    return { data: q.single ? clone(hit[0] || null) : clone(hit) };
  }
  if (q.op === 'delete') {
    const hit = rows.filter(match);
    hit.forEach((r) => {
      rows.splice(rows.indexOf(r), 1);
      if (q.table === 'orders') stockTrigger('DELETE', r, null);
      broadcast(q.table, 'DELETE', null, { [pk]: r[pk] });
    });
    return { data: clone(hit) };
  }
  return { error: { message: 'unsupported op ' + q.op } };
}

function rpc(fn, args, me) {
  if (fn === 'admin_create_staff' || fn === 'admin_set_pin') {
    if (!me.is_admin) return { error: { message: fn === 'admin_set_pin' ? 'Chỉ Admin được đổi PIN' : 'Chỉ Admin được cấp tài khoản' } };
    if (!/^[0-9]{4}$/.test(args.p_pin || '')) return { error: { message: 'PIN phải gồm đúng 4 chữ số' } };
  }
  if (fn === 'admin_create_staff') {
    const username = String(args.p_username || '').trim().toLowerCase();
    if (!/^[a-z0-9._-]{2,30}$/.test(username)) return { error: { message: 'Tên đăng nhập chỉ gồm chữ thường không dấu, số, dấu . _ - (2–30 ký tự)' } };
    if (db.staff.some((s) => s.username === username)) return { error: { message: 'Tên đăng nhập đã tồn tại' } };
    const row = { id: 'st-' + Date.now(), username, name: String(args.p_name || '').trim(), is_admin: Boolean(args.p_is_admin),
      active: true, tg_chat_id: '', created_at: now(), auth_id: crypto.randomUUID(), pin: args.p_pin };
    db.staff.push(row);
    journal.push({ at: now(), by: me.username, op: 'rpc', fn, args: { ...args, p_pin: '****' } });
    broadcast('staff', 'INSERT', publicStaff(row));
    return { data: row.id };
  }
  if (fn === 'admin_set_pin') {
    const st = db.staff.find((s) => s.id === args.p_staff_id);
    if (!st) return { error: { message: 'Không tìm thấy thành viên' } };
    st.pin = args.p_pin;
    journal.push({ at: now(), by: me.username, op: 'rpc', fn, args: { p_staff_id: args.p_staff_id } });
    return { data: null };
  }
  return { error: { message: `function ${fn} does not exist` } };
}

const publicStaff = (s) => { const { pin, ...rest } = s; return clone(rest); };

const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml', '.png': 'image/png', '.json': 'application/json', '.ico': 'image/x-icon', '.webmanifest': 'application/manifest+json' };

function readBody(req) {
  return new Promise((resolve) => {
    let s = '';
    req.on('data', (d) => { s += d; });
    req.on('end', () => { try { resolve(JSON.parse(s || '{}')); } catch { resolve({}); } });
  });
}

function send(res, code, body) {
  res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
  res.end(JSON.stringify(body));
}

http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://x');
  const p = decodeURIComponent(url.pathname);

  if (p === '/api/events') {
    res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-store', Connection: 'keep-alive' });
    res.write(': ok\n\n');
    listeners.add(res);
    req.on('close', () => listeners.delete(res));
    return;
  }
  if (p === '/api/auth' && req.method === 'POST') {
    const { email, password } = await readBody(req);
    const st = db.staff.find((s) => s.username + '@babaybite.example.com' === email);
    if (!st || password !== 'babaybite-' + st.pin) return send(res, 200, { error: { message: 'Invalid login credentials' } });
    const token = crypto.randomUUID();
    tokens.set(token, st.auth_id);
    return send(res, 200, { data: { token, user: { id: st.auth_id } } });
  }
  if ((p === '/api/query' || p === '/api/rpc') && req.method === 'POST') {
    const body = await readBody(req);
    const me = staffOf(req.headers.authorization || '');
    if (!me) return send(res, 200, { error: { code: '42501', message: 'permission denied (chưa đăng nhập hoặc tài khoản đã khoá)' } });
    let out = p === '/api/rpc' ? rpc(body.fn, body.args || {}, me) : query(body, me);
    if (!out.error && body.table === 'staff' && out.data) out = { data: Array.isArray(out.data) ? out.data.map(publicStaff) : publicStaff(out.data) };
    return send(res, 200, { data: out.data ?? null, error: out.error || null });
  }
  // Ảnh chụp toàn bộ database (không có PIN) + nhật ký ghi: để đối chiếu kết quả test.
  if (p === '/api/dump') {
    return send(res, 200, { orders: db.orders, products: db.products, staff: db.staff.map(publicStaff),
      config: db.config, logs: db.logs, journal });
  }
  if (p === '/e2e/' || p === '/e2e/index.html') {
    const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8')
      .replace(/<script defer src="\.\/js\/vendor\/supabase-[^"]+"><\/script>/, '<script defer src="/tests/e2e/fake-client.js"></script>')
      .replace(/(src|href)="\.\//g, '$1="/');
    res.writeHead(200, { 'Content-Type': MIME['.html'], 'Cache-Control': 'no-store' });
    return res.end(html);
  }
  // Ảnh món dùng đường dẫn tương đối (./assets/...), nên dưới /e2e/ trỏ về thư mục gốc.
  const rel = p.startsWith('/e2e/') ? p.slice(4) : p;
  const file = path.join(ROOT, rel === '/' ? 'index.html' : rel);
  if (!file.startsWith(ROOT) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) {
    res.writeHead(404); return res.end('not found');
  }
  res.writeHead(200, { 'Content-Type': MIME[path.extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-store' });
  fs.createReadStream(file).pipe(res);
}).listen(PORT, () => console.log(`BaBayBite e2e: http://localhost:${PORT}/e2e/`));
