// Kiểm tra logic js/store.js với Supabase giả (không cần mạng). Chạy: node tests/store.test.mjs
import fs from 'node:fs';
import vm from 'node:vm';
import assert from 'node:assert/strict';

const root = new URL('../', import.meta.url);
const read = (p) => fs.readFileSync(new URL(p, root), 'utf8');

// ── Supabase giả: ghi lại mọi lệnh, trả dữ liệu trong bộ nhớ ──
const db = { staff: [], products: [], orders: [], config: [], logs: [] };
const calls = [];
let nextNum = 1;
let authCb = null;
let signOuts = 0;
let channelCb = null;
const realtime = [];

function builder(table) {
  const q = { table, op: 'select', filters: [], range: null, single: false };
  const b = {
    select() { if (q.op === 'select') q.op = 'select'; else q.returning = true; return b; },
    order() { return b; },
    limit() { return b; },
    range(a, z) { q.range = [a, z]; return b; },
    eq(col, v) { q.filters.push([col, v]); return b; },
    single() { q.single = true; return b; },
    insert(row) { q.op = 'insert'; q.row = row; return b; },
    update(patch) { q.op = 'update'; q.row = patch; return b; },
    upsert(row) { q.op = 'upsert'; q.row = row; return b; },
    delete() { q.op = 'delete'; return b; },
    then(ok, fail) { return Promise.resolve().then(() => run(q)).then(ok, fail); }
  };
  return b;
}

function run(q) {
  // Chép sang object thường: object tạo trong vm có prototype khác nên deepStrictEqual coi là khác.
  if (q.op !== 'select') calls.push(JSON.parse(JSON.stringify({ table: q.table, op: q.op, row: q.row, filters: q.filters })));
  const rows = db[q.table];
  if (q.op === 'select') {
    const data = q.range ? rows.slice(q.range[0], q.range[1] + 1) : rows.slice();
    return { data, error: null };
  }
  if (q.op === 'insert') {
    const row = { ...q.row };
    if (q.table === 'orders') row.num = nextNum++;
    rows.push(row);
    return { data: q.single ? row : [row], error: null };
  }
  return { data: null, error: null };
}

const fakeSupabase = {
  createClient() {
    return {
      from: builder,
      rpc(fn, args) {
        calls.push({ rpc: fn, args });
        if (fn === 'admin_create_staff') {
          db.staff.push({ id: 'st-new', username: args.p_username, name: args.p_name, is_admin: args.p_is_admin, active: true, auth_id: 'uid-new' });
          return Promise.resolve({ data: 'st-new', error: null });
        }
        return Promise.resolve({ data: null, error: null });
      },
      auth: {
        onAuthStateChange(cb) { authCb = cb; },
        // Như Supabase thật: đăng nhập đúng thì báo SIGNED_IN rồi mới trả kết quả.
        signInWithPassword({ email, password }) {
          calls.push({ signIn: email });
          const user = db.staff.find((s) => s.username + '@babaybite.example.com' === email);
          if (!user || password !== 'babaybite-' + user.pin) return Promise.resolve({ error: { message: 'Invalid login credentials' } });
          authCb('SIGNED_IN', { user: { id: user.auth_id } });
          return Promise.resolve({ error: null });
        },
        signOut() { signOuts++; authCb('SIGNED_OUT', null); return Promise.resolve({ error: null }); }
      },
      channel() {
        const ch = {
          on(_e, filter, cb) { realtime.push({ table: filter.table, cb }); return ch; },
          subscribe(cb) { channelCb = cb; return ch; }
        };
        return ch;
      },
      removeChannel() {}
    };
  }
};

// ── Môi trường trình duyệt tối thiểu ──
const store = {};
let beeps = 0;
const ctx = {
  console, setTimeout, Promise, JSON, Date, Math, Object, Array, String, Number, Boolean,
  localStorage: { getItem: (k) => store[k] ?? null, setItem: (k, v) => { store[k] = v; } },
  document: { visibilityState: 'visible', addEventListener() {} },
  supabase: fakeSupabase
};
ctx.window = ctx;
vm.createContext(ctx);
for (const f of ['js/utils.js', 'js/data.js', 'js/store.js']) vm.runInContext(read(f), ctx, { filename: f });
ctx.AppUtils.playBeep = () => { beeps++; };
const S = ctx.AppStore;
const tick = () => new Promise((r) => setTimeout(r, 0));
const emitRealtime = (table, eventType, row, old = {}) =>
  realtime.filter((r) => r.table === table).forEach((r) => r.cb({ eventType, new: row || {}, old }));

// ── Dữ liệu ban đầu: 1500 đơn để kiểm tra phân trang ──
db.staff.push({ id: 'st-admin', username: 'admin', name: 'Quản trị viên', is_admin: true, active: true, tg_chat_id: '', created_at: 'x', auth_id: 'uid-admin', pin: '2468' });
db.staff.push({ id: 'st-old', username: 'cu', name: 'Đã nghỉ', is_admin: false, active: false, tg_chat_id: '', created_at: 'y', auth_id: 'uid-old', pin: '1357' });
db.products.push({ id: 'p1', name: 'Trà', category_id: 'cat-drink', price: 15000, stock: 10, visible: true, created_at: 'x' });
for (let i = 0; i < 1500; i++) {
  db.orders.push({ num: nextNum++, date: '2026-12-16', time: '10:00', customer_name: 'K' + i, status: 'completed', items: [], discount_value: '0' });
}
db.config.push({ key: 'brandName', value: 'BBB' }, { key: 'schedule:2026-12-16', value: { ca1: { shipper: ['st-admin'] } } });

// 1. Chưa đăng nhập
assert.equal(S.isSignedIn(), false);
assert.equal(S.isReady(), false);

// 2. Sai PIN → null, không đăng nhập
assert.equal(await S.login('admin', '1111'), null);
assert.equal(S.isSignedIn(), false);

// 3. Đúng tên + PIN → tải toàn bộ dữ liệu rồi mới trả về người dùng; sự kiện đến giữa chừng được giữ lại
const loginP = S.login(' Admin ', '2468');
await new Promise((r) => setTimeout(r, 5));
assert.equal(S.isSignedIn(), true);
const u = await loginP;
assert.equal(calls.find((c) => c.signIn).signIn, 'admin@babaybite.example.com', 'tên đăng nhập được chuẩn hoá');
assert.equal(u.id, 'st-admin');
assert.equal(S.getCurrentUser().id, 'st-admin');
channelCb('SUBSCRIBED');
emitRealtime('logs', 'INSERT', { id: 99, date: 'd', time: 't', actor: 'a', action: 'giữa lúc tải' });
await new Promise((r) => setTimeout(r, 5));
const st = S.getState();
assert.equal(S.isReady(), true);
assert.equal(st.orders.length, 1500, 'tải đủ qua nhiều trang');
assert.equal(st.orders[0].id, 'ĐH1');
assert.equal(st.orders[0].customerName, 'K0');
assert.equal(st.orders[0].discountValue, 0);
assert.equal(st.brandName, 'BBB');
assert.equal(JSON.stringify(st.schedule['2026-12-16'].ca1.shipper), '["st-admin"]');
assert.equal(st.shifts.length, 5, 'thiếu config thì dùng mặc định');
assert.equal(st.staff[0].isAdmin, true);
assert.ok(st.logs.some((l) => l.id === 99), 'sự kiện trong lúc tải không bị mất');

// 3b. Admin cấp tài khoản qua RPC, kèm ghi nhật ký
calls.length = 0;
assert.equal(await S.createStaff('ha', 'Lê Hà', '1234', false), 'st-new');
assert.deepEqual(JSON.parse(JSON.stringify(calls[0])), { rpc: 'admin_create_staff', args: { p_username: 'ha', p_name: 'Lê Hà', p_pin: '1234', p_is_admin: false } });
assert.equal(calls[1].table, 'logs');
assert.match(calls[1].row.action, /Cấp tài khoản ha/);
db.staff.pop();

// 4. commit chỉ ghi phần thay đổi
calls.length = 0;
st.products[0].price = 18000;
assert.equal(await S.commit('Admin', 'Cập nhật giá'), true);
assert.deepEqual(calls.filter((c) => c.table === 'products'), [{ table: 'products', op: 'update', row: { price: 18000 }, filters: [['id', 'p1']] }]);
const cfgCalls = calls.filter((c) => c.table === 'config').map((c) => c.row.key).sort();
assert.deepEqual(cfgCalls, ['categories', 'pickupPoints', 'quickLocations', 'settings', 'shifts', 'shipZones'], 'lần đầu ghi các config còn thiếu, không ghi lại brandName/lịch ca');
assert.ok(calls.some((c) => c.table === 'logs' && c.op === 'insert'));

calls.length = 0;
await S.commit('Admin', '');
assert.equal(calls.length, 0, 'không đổi gì thì không ghi gì');

calls.length = 0;
st.staff.push({ id: 'st-2', username: 'b', name: 'B', isAdmin: false, active: true, tgChatId: '' });
st.categories = st.categories.slice(1);
await S.commit('Admin', '');
assert.deepEqual(calls.map((c) => c.table + ':' + c.op).sort(), ['config:upsert', 'staff:insert']);
assert.equal(calls.find((c) => c.table === 'staff').row.is_admin, false);

calls.length = 0;
st.staff = st.staff.filter((s) => s.id !== 'st-2');
await S.commit('Admin', '');
assert.deepEqual(calls, [{ table: 'staff', op: 'delete', filters: [['id', 'st-2']] }]);

// 5. Tạo đơn: mã do DB cấp, không gửi id, beep đúng 1 lần dù realtime đến sau
calls.length = 0;
beeps = 0;
const created = await S.createOrder({
  customerName: 'Khách', orderType: 'ship', address: 'KTX', shipFee: 7000, shipperId: 'st-admin',
  items: [{ productId: 'p1', name: 'Trà', price: 18000, qty: 2 }]
});
assert.equal(created.id, 'ĐH1501');
assert.equal(created.status, 'delivering');
const ins = calls.find((c) => c.table === 'orders');
assert.equal(ins.row.customer_name, 'Khách');
assert.equal(ins.row.ship_fee, 7000);
assert.ok(!('id' in ins.row) && !('num' in ins.row));
assert.ok(!calls.some((c) => c.table === 'products'), 'máy khách không tự trừ kho');
assert.ok(!('applied_combos' in ins.row), 'đơn không có combo thì không gửi cột combo');
emitRealtime('orders', 'INSERT', db.orders[db.orders.length - 1]);
assert.equal(st.orders.filter((o) => o.id === 'ĐH1501').length, 1, 'không nhân đôi đơn');
assert.equal(st.orders[0].id, 'ĐH1501', 'đơn mới nhất lên đầu');
assert.equal(beeps, 1);

// 5b. Đơn có combo: lưu combo đã áp vào cột applied_combos (bản main 17/12)
calls.length = 0;
await S.createOrder({
  customerName: 'Khách 2', orderType: 'pickup',
  items: [{ productId: 'm', name: 'Milo', price: 20000, qty: 1 }, { productId: 'q', name: 'Bánh quy que', price: 15000, qty: 1 }]
});
const insCombo = calls.find((c) => c.table === 'orders');
assert.equal(insCombo.row.applied_combos.length, 1);
assert.equal(insCombo.row.applied_combos[0].id, 'combo_an_vat');
emitRealtime('orders', 'INSERT', db.orders[db.orders.length - 1]);
beeps = 1;

// 6. Đơn từ máy khác qua realtime
emitRealtime('orders', 'INSERT', { num: 2000, date: 'd', time: 't', customer_name: 'X', status: 'waiting_shipper', items: [], discount_value: 0 });
assert.equal(st.orders[0].id, 'ĐH2000');
assert.equal(beeps, 2);

// 7. Đổi trạng thái chỉ gửi cột thay đổi theo num
calls.length = 0;
S.updateOrderStatus('ĐH1501', 'completed', { isPaid: true });
await tick();
assert.deepEqual(calls[0], { table: 'orders', op: 'update', row: { status: 'completed', is_paid: true }, filters: [['num', 1501]] });
assert.equal(st.orders.find((o) => o.id === 'ĐH1501').status, 'completed', 'cập nhật lạc quan');

// 8. Xoá đơn + realtime DELETE từ máy khác
S.deleteOrder('ĐH1501');
await tick();
assert.ok(!st.orders.some((o) => o.id === 'ĐH1501'));
emitRealtime('orders', 'DELETE', null, { num: 2000 });
assert.ok(!st.orders.some((o) => o.id === 'ĐH2000'));

// 9. Sản phẩm đổi tồn kho từ trigger → state và bản đã lưu cùng cập nhật (commit sau không ghi đè stock)
emitRealtime('products', 'UPDATE', { ...db.products[0], price: 18000, stock: 8 });
assert.equal(st.products[0].stock, 8);
calls.length = 0;
st.products[0].visible = false;
await S.commit('Admin', '');
assert.deepEqual(calls[0].row, { visible: false });

// 10. Đăng xuất → xoá dữ liệu khỏi bộ nhớ
await S.logout();
await tick();
assert.equal(S.isReady(), false);
assert.equal(S.getState().orders.length, 0);
assert.equal(S.getCurrentUser(), null);

// 11. Tài khoản đã ngừng hoạt động: đăng nhập được Auth nhưng không vào app, bị đăng xuất
signOuts = 0;
assert.equal(await S.login('cu', '1357'), null);
assert.equal(signOuts, 1);

console.log('store.js OK');
