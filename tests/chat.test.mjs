// Kiểm tra cách đặt tên kênh chat trong js/chat.js (không cần trình duyệt). Chạy: node tests/chat.test.mjs
import fs from 'node:fs';
import vm from 'node:vm';
import assert from 'node:assert/strict';

const ctx = { window: { addEventListener() {} }, history: {} };
vm.runInNewContext(fs.readFileSync(new URL('../js/chat.js', import.meta.url), 'utf8'), ctx);
const c = ctx.window.AppChat;

assert.equal(c.orderChannel('ĐH31'), 'order:31');
assert.equal(c.orderChannel(31), 'order:31');
assert.equal(c.orderChannel(''), null);
// DM: thứ tự id không quan trọng, 2 người luôn chung 1 kênh
assert.equal(c.dmChannel('st-tc', 'st-sp1'), 'dm:st-sp1:st-tc');
assert.equal(c.dmChannel('st-sp1', 'st-tc'), 'dm:st-sp1:st-tc');
assert.equal(c.dmChannel('st-1734000000000', 'st-admin'), c.dmChannel('st-admin', 'st-1734000000000'));
assert.equal(c.dmChannel('st-a', 'st-a'), null, 'không tự nhắn cho mình');
assert.equal(c.dmChannel('st-a', ''), null);
assert.equal(c.shiftChannel('2026-12-18', 'ca3'), 'shift:2026-12-18:ca3');
// Khớp định dạng kênh mà supabase/chat.sql chấp nhận
const re = /^(order:[0-9]+|shift:[0-9]{4}-[0-9]{2}-[0-9]{2}:[^:]+|dm:[^:]+:[^:]+)$/;
['ĐH7', 'ĐH123'].forEach((id) => assert.match(c.orderChannel(id), re));
assert.match(c.dmChannel('st-b', 'st-a'), re);
assert.match(c.shiftChannel('2026-12-18', 'ca1'), re);
console.log('chat.js OK');
