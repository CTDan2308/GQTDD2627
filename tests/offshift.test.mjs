// Kiểm tra tìm "ca tiếp theo / ca gần nhất" của màn nghỉ ca.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
globalThis.window = {};
new Function(readFileSync(new URL('../js/views/offshift.js', import.meta.url), 'utf8'))();
const near = window.AppViews.OffShift._nearestShift;
const shifts = [{ id: 'ca1', start: '07:15' }, { id: 'ca3', start: '12:30' }, { id: 'ca4', start: '15:00' }];
const st = (schedule) => ({ shifts, schedule });
// Ca sau trong hôm nay
let r = near(st({ '2026-12-18': { ca4: { shipper: ['u'] } } }), 'u', '2026-12-18', '13:00');
assert.equal(r.future, true); assert.equal(r.shift.id, 'ca4'); assert.deepEqual(r.roles, ['shipper']);
// Ca đã bắt đầu hôm nay không tính là "sắp tới"; sang ngày sau, gộp nhiều vai
r = near(st({ '2026-12-18': { ca1: { shipper: ['u'] } }, '2026-12-20': { ca1: { truc_don: ['u'], shipper: ['u'] } } }), 'u', '2026-12-18', '13:00');
assert.equal(r.day, '2026-12-20'); assert.deepEqual(r.roles, ['truc_don', 'shipper']);
// Không có ca sắp tới → ca gần nhất đã qua (qua cả ranh giới tháng)
r = near(st({ '2026-11-30': { ca3: { truong_ca: ['u'] } } }), 'u', '2026-12-02', '08:00');
assert.equal(r.future, false); assert.equal(r.day, '2026-11-30');
// Không có ca nào
assert.equal(near(st({}), 'u', '2026-12-18', '13:00'), null);
console.log('offshift OK');
