// Chat nội bộ: theo đơn, theo ca, nhắn riêng 1-1. Bảng + quyền: supabase/chat.sql.
// Màn khác không cần bind gì, chỉ gắn thuộc tính (chat.js tự bắt click và tự điền số chưa đọc):
//   <button type="button" data-chat-open="order:ĐH31">Nhắn <span class="count-badge" data-chat-badge="order:ĐH31" hidden></span></button>
//   data-chat-open: "" = hộp thư · "order:<mã đơn>" · "dm:<staffId>" · "shift" = ca đang trực
//   data-chat-badge: "total" hoặc giống data-chat-open
window.AppChat = (function () {
  var PAGE = 50; // tin mỗi lần tải trong 1 cuộc trò chuyện
  var INBOX = 300; // tin gần nhất để dựng hộp thư và đếm chưa đọc
  var QUICK = ['Khách không nghe máy', 'Sai địa chỉ', 'Đang tới', 'Đã tới nơi'];
  var GROUP_MS = 5 * 60 * 1000;
  var CHAT_SVG =
    '<span class="icon" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">' +
    '<path d="M21 11.5a8.4 8.4 0 0 1-9 8.4 9 9 0 0 1-3.9-.9L3 20.5l1.5-4.6A8.4 8.4 0 0 1 3 11.5 8.6 8.6 0 0 1 12 3a8.6 8.6 0 0 1 9 8.5Z"/></svg></span>';

  var me = null;
  var curId = null;
  var rt = null;
  var enabled = true; // false khi máy chủ chưa có bảng chat (chưa chạy chat.sql)
  var msgs = {}; // kênh → tin đã tải, tăng dần theo id
  var more = {}; // kênh → còn tin cũ hơn chưa tải
  var shown = {}; // kênh → số tin đang vẽ (chỉ vẽ phần cuối cho nhẹ)
  var reads = {}; // kênh → last_read_at
  var drafts = {};
  var pending = []; // tin đang gửi / gửi lỗi
  var tmpSeq = 0;
  var layer = null;
  var view = null; // { name: 'inbox' | 'thread' | 'new', channel }
  var isOpen = false;
  var badgeRaf = 0;
  var inboxLoading = null;

  function st() { return window.AppStore; }
  function u() { return window.AppUtils; }
  function ic(name) { return window.AppIcons.icon(name); }
  function sb() { return st().client; }
  function noop() {}

  // ── Tên kênh ─────────────────────────────────────────────────────
  function orderChannel(orderId) {
    var num = String(orderId == null ? '' : orderId).replace(/\D/g, '');
    return num ? 'order:' + num : null;
  }
  function dmChannel(a, b) {
    if (!a || !b || a === b) return null;
    return 'dm:' + [String(a), String(b)].sort().join(':');
  }
  function shiftChannel(dateIso, shiftId) {
    return 'shift:' + dateIso + ':' + shiftId;
  }
  function currentShiftChannel() {
    var sh = st().getActiveShift();
    return sh ? shiftChannel(u().todayIso(), sh.id) : null;
  }
  function parse(ch) {
    var p = String(ch || '').split(':');
    return { kind: p[0], a: p[1], b: p[2] };
  }
  // Nhận cả dạng rút gọn của data-chat-open: "order:ĐH31", "dm:<staffId>", "shift".
  function resolve(key) {
    var k = String(key || '');
    if (!k) return null;
    if (k === 'shift') return currentShiftChannel();
    var p = k.split(':');
    if (p[0] === 'order') return orderChannel(p[1]);
    if (p[0] === 'dm' && p.length === 2) return me ? dmChannel(me.id, p[1]) : null;
    return k;
  }

  // ── Dữ liệu phụ từ store ─────────────────────────────────────────
  function staffById(id) {
    return st().getState().staff.find(function (s) { return s.id === id; }) || null;
  }
  function staffName(id) {
    var s = staffById(id);
    return s ? s.name : 'Thành viên';
  }
  function roleOf(id) {
    var s = staffById(id);
    if (s && s.isAdmin) return 'admin';
    return st().getUserShiftRole(id);
  }
  function roleText(id) {
    var r = roleOf(id);
    return r === 'admin' ? 'Admin' : u().roleLabel(r);
  }
  function findOrder(num) {
    return st().getState().orders.find(function (o) { return String(o.num) === String(num); }) || null;
  }
  function shiftObj(id) {
    return st().getState().shifts.find(function (s) { return s.id === id; }) || null;
  }
  function shiftPeople(dateIso, shiftId) {
    var slot = ((st().getState().schedule || {})[dateIso] || {})[shiftId] || {};
    var ids = {};
    ['truong_ca', 'truc_don', 'shipper'].forEach(function (r) {
      (slot[r] || []).forEach(function (id) { ids[id] = true; });
    });
    return Object.keys(ids).length;
  }

  // Kênh có liên quan tới mình không (để hiện trong hộp thư và đếm chưa đọc).
  function relevant(ch) {
    if (!me) return false;
    var p = parse(ch);
    if (p.kind === 'dm') return p.a === me.id || p.b === me.id;
    if (p.kind === 'shift') return p.a === u().todayIso() && (me.isAdmin || st().getUserShiftRole(me.id, p.a, p.b) !== 'off');
    if (p.kind === 'order') {
      if (me.isAdmin) return true;
      var role = st().getUserShiftRole(me.id);
      if (role === 'truong_ca' || role === 'truc_don') return true;
      var o = findOrder(p.a);
      if (o && (o.shipperId === me.id || o.createdBy === me.id || o.kpiStaffId === me.id)) return true;
      return (msgs[ch] || []).some(function (m) { return m.sender_id === me.id; });
    }
    return false;
  }

  function unreadFor(key) {
    var ch = resolve(key);
    if (!ch || !me || !relevant(ch)) return 0;
    var since = reads[ch] ? Date.parse(reads[ch]) : 0;
    return (msgs[ch] || []).filter(function (m) {
      return m.sender_id !== me.id && Date.parse(m.created_at) > since;
    }).length;
  }

  function totalUnread() {
    return Object.keys(msgs).reduce(function (n, ch) { return n + unreadFor(ch); }, 0);
  }

  // ── Đồng bộ ──────────────────────────────────────────────────────
  // Thêm tin vào bộ nhớ (bỏ trùng). Trả true nếu có tin mới.
  function merge(rows) {
    var added = false;
    var touched = {};
    (rows || []).forEach(function (r) {
      var list = msgs[r.channel] || (msgs[r.channel] = []);
      if (list.some(function (m) { return m.id === r.id; })) return;
      list.push(r);
      touched[r.channel] = true;
      added = true;
    });
    Object.keys(touched).forEach(function (ch) {
      msgs[ch].sort(function (a, b) { return a.id - b.id; });
    });
    return added;
  }

  function isMissingTable(err) {
    var m = String((err && err.message) || '');
    return (err && (err.code === '42P01' || err.code === 'PGRST205')) || /does not exist|could not find the table/i.test(m);
  }

  function loadInbox() {
    if (!me || inboxLoading) return inboxLoading;
    inboxLoading = Promise.all([
      sb().from('chat_messages').select('*').order('id', { ascending: false }).limit(INBOX),
      sb().from('chat_reads').select('*')
    ]).then(function (res) {
      inboxLoading = null;
      if (res[0].error) {
        if (isMissingTable(res[0].error)) {
          enabled = false;
          stopRealtime();
        }
        return;
      }
      enabled = true;
      merge(res[0].data);
      (res[1].data || []).forEach(function (r) { reads[r.channel] = r.last_read_at; });
      refreshOpen();
    }, function () {
      inboxLoading = null;
    });
    return inboxLoading;
  }

  function loadThread(ch, older) {
    var list = msgs[ch] || [];
    var q = sb().from('chat_messages').select('*').eq('channel', ch);
    if (older && list.length) q = q.lt('id', list[0].id);
    return q.order('id', { ascending: false }).limit(PAGE).then(function (res) {
      if (res.error) {
        toast('Không tải được tin nhắn');
        return;
      }
      var rows = res.data || [];
      more[ch] = rows.length === PAGE;
      merge(rows);
    });
  }

  function onInsert(row) {
    if (!row || !row.id || !me || !merge([row])) return;
    if (row.sender_id === me.id) dropPending(row.channel, row.body);
    var viewing = isOpen && view && view.name === 'thread' && view.channel === row.channel;
    if (viewing) {
      shown[row.channel] = (shown[row.channel] || PAGE) + 1; // tin mới không đẩy tin cũ đang xem ra khỏi khung
      paintMessages(row.sender_id === me.id);
      markRead(row.channel);
    } else if (!isOpen && row.sender_id !== me.id && relevant(row.channel)) {
      toast(info(row.channel).short + ' · ' + u().shortName(staffName(row.sender_id)) + ': ' + row.body.slice(0, 80));
    }
    if (isOpen && view && view.name === 'inbox') paintInbox();
    queueBadges();
  }

  function onRead(row) {
    if (!row || !me || row.staff_id !== me.id) return;
    if (!reads[row.channel] || Date.parse(row.last_read_at) > Date.parse(reads[row.channel])) {
      reads[row.channel] = row.last_read_at;
      if (isOpen && view && view.name === 'inbox') paintInbox();
      queueBadges();
    }
  }

  function startRealtime() {
    if (rt) return;
    rt = sb().channel('babaybite-chat');
    rt.on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'chat_messages' }, function (p) {
      if (!p.eventType || p.eventType === 'INSERT') onInsert(p.new);
    });
    rt.on('postgres_changes', { event: '*', schema: 'public', table: 'chat_reads' }, function (p) {
      onRead(p.new);
    });
    // SUBSCRIBED cả lúc nối lại → tải lại để không sót tin lúc mất mạng.
    rt.subscribe(function (status) {
      if (status === 'SUBSCRIBED') loadInbox();
    });
  }

  function stopRealtime() {
    if (rt) sb().removeChannel(rt);
    rt = null;
  }

  // Theo dõi người đăng nhập: đổi tài khoản thì xoá sạch dữ liệu chat của người trước.
  function syncUser() {
    var user = st().isReady() ? st().getCurrentUser() : null;
    var id = user ? user.id : null;
    if (user) me = user;
    if (id === curId) return;
    stopRealtime();
    hide(true);
    curId = id;
    me = user;
    msgs = {};
    more = {};
    shown = {};
    reads = {};
    drafts = {};
    pending = [];
    enabled = true;
    if (user) {
      startRealtime();
      loadInbox();
    }
    queueBadges();
  }

  // ── Đã đọc ───────────────────────────────────────────────────────
  function markRead(ch) {
    var list = msgs[ch];
    if (!me || !list || !list.length || document.hidden) return;
    var last = list[list.length - 1].created_at;
    if (reads[ch] && Date.parse(reads[ch]) >= Date.parse(last)) return;
    reads[ch] = last;
    queueBadges();
    sb().from('chat_reads').upsert({ staff_id: me.id, channel: ch, last_read_at: last }).then(noop, noop);
  }

  // ── Gửi ──────────────────────────────────────────────────────────
  function send(ch, text) {
    var body = String(text || '').trim();
    if (!body || !me) return false;
    if (body.length > 1000) {
      toast('Tin nhắn tối đa 1000 ký tự');
      return false;
    }
    var p = { tmp: ++tmpSeq, channel: ch, body: body, sender_id: me.id, created_at: new Date().toISOString(), state: 'sending' };
    pending.push(p);
    paintMessages(true);
    deliver(p);
    return true;
  }

  function deliver(p) {
    p.state = 'sending';
    sb().from('chat_messages').insert({ channel: p.channel, sender_id: p.sender_id, body: p.body }).select().single().then(function (res) {
      if (res.error || !res.data) return fail(p);
      pending = pending.filter(function (x) { return x !== p; });
      if (merge([res.data])) shown[p.channel] = (shown[p.channel] || PAGE) + 1;
      if (view && view.channel === p.channel) {
        paintMessages(false);
        markRead(p.channel);
      }
    }, function () {
      fail(p);
    });
  }

  function fail(p) {
    if (pending.indexOf(p) === -1) return;
    p.state = 'failed';
    if (view && view.channel === p.channel) paintMessages(false);
  }

  // Realtime về trước phản hồi insert: bỏ bản tạm cùng nội dung.
  function dropPending(ch, body) {
    for (var i = 0; i < pending.length; i++) {
      if (pending[i].channel === ch && pending[i].body === body && pending[i].state === 'sending') {
        pending.splice(i, 1);
        return;
      }
    }
  }

  // ── Hiển thị ─────────────────────────────────────────────────────
  function toast(msg) {
    if (window.AppMain) window.AppMain.toast(msg);
  }

  function pad(n) { return String(n).padStart(2, '0'); }
  function dayKey(d) { return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
  function hhmm(d) { return pad(d.getHours()) + ':' + pad(d.getMinutes()); }
  function dayLabel(d) {
    var k = dayKey(d);
    var today = u().todayIso();
    if (k === today) return 'Hôm nay';
    if (k === u().addDaysIso(today, -1)) return 'Hôm qua';
    return pad(d.getDate()) + '/' + pad(d.getMonth() + 1) + '/' + d.getFullYear();
  }
  function shortTime(iso) {
    var d = new Date(iso);
    return dayKey(d) === u().todayIso() ? hhmm(d) : pad(d.getDate()) + '/' + pad(d.getMonth() + 1);
  }

  function avatar(id, size) {
    return '<span class="avatar avatar-' + (size || 'sm') + ' role-' + roleOf(id) + '">' + u().esc(u().initials(staffName(id))) + '</span>';
  }

  // Tiêu đề, dòng phụ, ảnh đại diện của 1 kênh.
  function info(ch) {
    var esc = u().esc;
    var p = parse(ch);
    if (p.kind === 'order') {
      var o = findOrder(p.a);
      var where = o ? (o.orderType === 'ship' ? o.address || 'Chưa có địa chỉ' : 'Nhận tại quầy') : '';
      return {
        short: 'ĐH' + p.a,
        title: o ? o.customerName : 'Đơn ĐH' + p.a,
        rowTitle: 'ĐH' + p.a + (o ? ' · ' + o.customerName : ''),
        sub: '<span class="ticket">ĐH' + esc(p.a) + '</span>' + (o ? ' ' + esc([where, u().statusMeta(o.status).label].join(' · ')) : ''),
        icon: '<span class="chat-ava chat-ava-order">' + ic('pkg') + '</span>'
      };
    }
    if (p.kind === 'shift') {
      var sh = shiftObj(p.b);
      var name = (sh && sh.name) || 'Ca ' + p.b;
      var dateTxt = p.a === u().todayIso() ? '' : ' · ' + u().formatDateVi(p.a);
      return {
        short: name,
        title: name + dateTxt,
        rowTitle: 'Kênh ' + name + dateTxt,
        sub: esc(shiftPeople(p.a, p.b) + ' người' + (sh ? ' · ' + sh.start + '–' + sh.end : '')),
        icon: '<span class="chat-ava chat-ava-shift">' + ic('users') + '</span>'
      };
    }
    var other = p.a === (me && me.id) ? p.b : p.a;
    return {
      short: 'Nhắn riêng',
      title: staffName(other),
      rowTitle: staffName(other),
      sub: '<span class="role-text-' + roleOf(other) + '">' + esc(roleText(other)) + '</span>',
      icon: avatar(other, 'md')
    };
  }

  function ensureDom() {
    if (layer) return;
    layer = document.createElement('div');
    layer.className = 'chat-layer';
    layer.id = 'chat-layer';
    layer.innerHTML =
      '<div class="chat-backdrop" data-chat-close></div>' +
      '<section class="chat-panel" role="dialog" aria-modal="true" aria-label="Tin nhắn"><div class="chat-view" id="chat-view"></div></section>';
    document.body.appendChild(layer);
    layer.addEventListener('click', onLayerClick);
    layer.addEventListener('keydown', onKeydown);
    layer.addEventListener('input', onInput);
    layer.addEventListener('submit', function (e) {
      e.preventDefault();
      submitComposer();
    });
    fitViewport();
  }

  function head(left, title, sub, right) {
    return (
      '<header class="chat-head">' + left +
      '<div class="chat-head-text"><h2 class="chat-title">' + title + '</h2>' + (sub ? '<div class="chat-sub">' + sub + '</div>' : '') + '</div>' +
      (right || '') +
      '<button type="button" class="icon-btn chat-icon-btn" data-chat-close aria-label="Đóng">' + ic('x') + '</button>' +
      '</header>'
    );
  }

  function backBtn() {
    return '<button type="button" class="icon-btn chat-icon-btn" data-chat-act="back" aria-label="Quay lại">' + ic('chevLeft') + '</button>';
  }

  function setView(html) {
    layer.querySelector('#chat-view').innerHTML = html;
  }

  // Hộp thư: ca hiện tại ghim đầu, rồi đơn hàng, rồi nhắn riêng.
  function inboxHtml() {
    var esc = u().esc;
    var cur = currentShiftChannel();
    var showCur = cur && (me.isAdmin || st().getUserShiftRole(me.id) !== 'off');
    var groups = { shift: [], order: [], dm: [] };
    Object.keys(msgs).forEach(function (ch) {
      if (!msgs[ch].length || ch === cur || !relevant(ch)) return;
      var g = groups[parse(ch).kind];
      if (g) g.push(ch);
    });
    var lastId = function (ch) { var l = msgs[ch]; return l[l.length - 1].id; };
    Object.keys(groups).forEach(function (k) {
      groups[k].sort(function (a, b) { return lastId(b) - lastId(a); });
    });
    if (showCur) groups.shift.unshift(cur);

    function row(ch) {
      var inf = info(ch);
      var list = msgs[ch] || [];
      var last = list[list.length - 1];
      var n = unreadFor(ch);
      var preview = last
        ? (last.sender_id === me.id ? 'Bạn: ' : parse(ch).kind === 'dm' ? '' : u().shortName(staffName(last.sender_id)) + ': ') + last.body
        : 'Kênh chung của cả ca';
      return (
        '<button type="button" class="chat-row' + (n ? ' has-unread' : '') + '" data-chat-go="' + esc(ch) + '">' +
        inf.icon +
        '<span class="chat-row-main"><span class="chat-row-title">' + esc(inf.rowTitle) + '</span>' +
        '<span class="chat-row-preview">' + esc(preview) + '</span></span>' +
        '<span class="chat-row-side">' + (last ? '<span class="chat-row-time">' + esc(shortTime(last.created_at)) + '</span>' : '') +
        (n ? '<span class="count-badge">' + (n > 99 ? '99+' : n) + '</span>' : '') + '</span>' +
        '</button>'
      );
    }
    function section(label, list) {
      return list.length ? '<div class="chat-section-label">' + label + '</div>' + list.map(row).join('') : '';
    }
    var body = section('Ca hôm nay', groups.shift) + section('Đơn hàng', groups.order) + section('Nhắn riêng', groups.dm);
    if (!enabled) body = '<div class="chat-empty">Máy chủ chưa bật chat. Nhờ Admin chạy supabase/chat.sql.</div>';
    else if (!body) body = '<div class="chat-empty">Chưa có cuộc trò chuyện nào.<br>Bấm "Nhắn mới" để bắt đầu.</div>';
    return body;
  }

  function showInbox() {
    view = { name: 'inbox' };
    setView(
      head('', 'Tin nhắn', '', '<button type="button" class="btn btn-sm btn-primary chat-new-btn" data-chat-act="new">' + ic('plus') + ' Nhắn mới</button>') +
      '<div class="chat-scroll chat-inbox" id="chat-inbox">' + inboxHtml() + '</div>'
    );
  }

  function paintInbox() {
    var el = layer && layer.querySelector('#chat-inbox');
    if (!el) return;
    var top = el.scrollTop;
    el.innerHTML = inboxHtml();
    el.scrollTop = top;
  }

  function threadHeadHtml(ch) {
    var inf = info(ch);
    return head(backBtn() + inf.icon, u().esc(inf.title), inf.sub);
  }

  function showThread(ch) {
    view = { name: 'thread', channel: ch };
    shown[ch] = PAGE;
    var esc = u().esc;
    var quick = parse(ch).kind === 'order'
      ? '<div class="chat-quick">' + QUICK.map(function (q) {
          return '<button type="button" class="chip chat-chip" data-chat-quick="' + esc(q) + '">' + esc(q) + '</button>';
        }).join('') + '</div>'
      : '';
    setView(
      '<div id="chat-thread-head">' + threadHeadHtml(ch) + '</div>' +
      '<div class="chat-scroll chat-msgs" id="chat-msgs" aria-live="polite"><div class="chat-loading">Đang tải…</div></div>' +
      quick +
      '<form class="chat-composer" autocomplete="off">' +
      '<textarea class="chat-input" id="chat-input" rows="1" maxlength="1000" placeholder="Nhắn tin…" enterkeyhint="send" aria-label="Nội dung tin nhắn">' +
      esc(drafts[ch] || '') + '</textarea>' +
      '<button type="submit" class="chat-send" aria-label="Gửi">' + ic('send') + '</button>' +
      '</form>'
    );
    growInput();
    if (msgs[ch] && msgs[ch].length) paintMessages(true);
    loadThread(ch).then(function () {
      if (!view || view.channel !== ch) return;
      paintMessages(true);
      markRead(ch);
    });
    var input = layer.querySelector('#chat-input');
    if (input && window.matchMedia('(pointer: fine)').matches) input.focus({ preventScroll: true });
  }

  function threadHtml(ch) {
    var esc = u().esc;
    var all = msgs[ch] || [];
    var list = all.slice(-(shown[ch] || PAGE)).concat(pending.filter(function (p) { return p.channel === ch; }));
    var isDm = parse(ch).kind === 'dm';
    var out = more[ch] || all.length > (shown[ch] || PAGE) ? '<button type="button" class="chat-more" data-chat-act="more">Tải thêm tin cũ</button>' : '';
    if (!list.length) return out + '<div class="chat-empty">Chưa có tin nhắn. Gửi tin đầu tiên nhé.</div>';
    var times = list.map(function (m) { return new Date(m.created_at); });
    var sameGroup = function (i) {
      return i > 0 && list[i - 1].sender_id === list[i].sender_id && dayKey(times[i - 1]) === dayKey(times[i]) &&
        times[i] - times[i - 1] < GROUP_MS;
    };
    list.forEach(function (m, i) {
      if (i === 0 || dayKey(times[i - 1]) !== dayKey(times[i])) {
        out += '<div class="chat-day"><span>' + esc(dayLabel(times[i])) + '</span></div>';
      }
      var mine = m.sender_id === me.id;
      var first = !sameGroup(i);
      var lastOfGroup = !(i + 1 < list.length && sameGroup(i + 1));
      var showName = !mine && first && !isDm;
      var cls = 'chat-msg ' + (mine ? 'mine' : 'theirs') + (first ? ' first' : '') + (showName ? ' has-name' : '') +
        (m.state === 'sending' ? ' is-pending' : m.state === 'failed' ? ' is-failed' : '');
      var meta = '';
      if (m.state === 'sending') meta = 'Đang gửi…';
      else if (m.state === 'failed') meta = 'Chưa gửi được · <button type="button" class="chat-retry" data-chat-retry="' + m.tmp + '">Gửi lại</button>';
      else if (lastOfGroup) meta = esc(hhmm(times[i]));
      out +=
        '<div class="' + cls + '">' +
        (mine ? '' : first ? avatar(m.sender_id) : '<span class="chat-ava-gap"></span>') +
        '<div class="chat-msg-col">' +
        (showName ? '<div class="chat-msg-name role-text-' + roleOf(m.sender_id) + '">' + esc(staffName(m.sender_id)) + '</div>' : '') +
        '<div class="chat-bubble">' + esc(m.body) + '</div>' +
        (meta ? '<div class="chat-msg-meta">' + meta + '</div>' : '') +
        '</div></div>';
    });
    return out;
  }

  // Vẽ lại danh sách tin (chỉ khung chat, không đụng trang chính). Đang đọc tin cũ thì giữ nguyên chỗ.
  function paintMessages(toBottom, keepFromBottom) {
    if (!isOpen || !view || view.name !== 'thread') return;
    var el = layer.querySelector('#chat-msgs');
    if (!el) return;
    var fromBottom = el.scrollHeight - el.scrollTop;
    var nearBottom = fromBottom - el.clientHeight < 80;
    el.innerHTML = threadHtml(view.channel);
    if (keepFromBottom) el.scrollTop = el.scrollHeight - fromBottom;
    else if (toBottom || nearBottom) el.scrollTop = el.scrollHeight;
  }

  function newHtml(term) {
    var esc = u().esc;
    var norm = u().normalizeVi;
    var t = norm(term || '').trim();
    var list = st().getState().staff.filter(function (s) {
      return s.active && s.id !== me.id && (!t || norm(s.name).indexOf(t) !== -1 || norm(s.username || '').indexOf(t) !== -1);
    });
    // Người đang trong ca lên trước.
    list.sort(function (a, b) {
      var ra = roleOf(a.id) === 'off' ? 1 : 0;
      var rb = roleOf(b.id) === 'off' ? 1 : 0;
      return ra - rb || a.name.localeCompare(b.name, 'vi');
    });
    if (!list.length) return '<div class="chat-empty">Không tìm thấy thành viên</div>';
    return list.map(function (s) {
      return (
        '<button type="button" class="chat-row" data-chat-dm="' + esc(s.id) + '">' + avatar(s.id, 'md') +
        '<span class="chat-row-main"><span class="chat-row-title">' + esc(s.name) + '</span>' +
        '<span class="chat-row-preview role-text-' + roleOf(s.id) + '">' + esc(roleText(s.id)) + '</span></span></button>'
      );
    }).join('');
  }

  function showNew() {
    view = { name: 'new' };
    setView(
      head(backBtn(), 'Nhắn mới', 'Chọn người để nhắn riêng') +
      '<div class="chat-search"><input class="input" id="chat-search" type="search" placeholder="Tìm theo tên" autocomplete="off" aria-label="Tìm thành viên" /></div>' +
      '<div class="chat-scroll" id="chat-people">' + newHtml('') + '</div>'
    );
    var input = layer.querySelector('#chat-search');
    if (input && window.matchMedia('(pointer: fine)').matches) input.focus();
  }

  function refreshOpen() {
    if (!isOpen || !view) return queueBadges();
    if (view.name === 'inbox') paintInbox();
    if (view.name === 'thread') {
      paintMessages(false);
      markRead(view.channel);
    }
    queueBadges();
  }

  // ── Mở / đóng ────────────────────────────────────────────────────
  function open(opts) {
    if (!me) return;
    if (!enabled) return toast('Máy chủ chưa bật chat. Nhờ Admin chạy supabase/chat.sql');
    ensureDom();
    var o = opts || {};
    var ch = o.channel ? resolve(o.channel)
      : o.kind === 'order' ? orderChannel(o.orderId)
      : o.kind === 'dm' ? dmChannel(me.id, o.staffId)
      : o.kind === 'shift' ? currentShiftChannel()
      : null;
    if (!isOpen) {
      isOpen = true;
      layer.classList.add('open');
      document.documentElement.classList.add('chat-open');
      // Nút Back của điện thoại đóng khung chat thay vì rời app.
      try { history.pushState({ bbChat: 1 }, ''); } catch (e) { /* bỏ qua */ }
    }
    if (ch) showThread(ch);
    else showInbox();
  }

  function hide(silent) {
    if (!isOpen) return;
    isOpen = false;
    view = null;
    if (layer) layer.classList.remove('open');
    document.documentElement.classList.remove('chat-open');
    if (!silent && history.state && history.state.bbChat) history.back();
  }

  window.addEventListener('popstate', function () {
    if (isOpen) hide(true);
  });

  // ── Sự kiện trong khung chat ─────────────────────────────────────
  function onLayerClick(e) {
    var t = e.target.closest('[data-chat-close],[data-chat-act],[data-chat-go],[data-chat-quick],[data-chat-dm],[data-chat-retry]');
    if (!t) return;
    if (t.hasAttribute('data-chat-close')) return hide(false);
    if (t.hasAttribute('data-chat-go')) return showThread(t.getAttribute('data-chat-go'));
    if (t.hasAttribute('data-chat-dm')) return showThread(dmChannel(me.id, t.getAttribute('data-chat-dm')));
    if (t.hasAttribute('data-chat-quick')) return view && send(view.channel, t.getAttribute('data-chat-quick'));
    if (t.hasAttribute('data-chat-retry')) {
      var tmp = Number(t.getAttribute('data-chat-retry'));
      var p = pending.find(function (x) { return x.tmp === tmp; });
      if (p) {
        deliver(p);
        paintMessages(false);
      }
      return;
    }
    var act = t.getAttribute('data-chat-act');
    if (act === 'new') showNew();
    else if (act === 'back') showInbox();
    else if (act === 'more' && view && view.channel) {
      var ch = view.channel;
      t.disabled = true;
      shown[ch] = (shown[ch] || PAGE) + PAGE;
      // Tin cũ đã có sẵn trong máy thì vẽ thêm luôn, thiếu mới hỏi máy chủ.
      var need = (msgs[ch] || []).length < shown[ch] && more[ch] ? loadThread(ch, true) : Promise.resolve();
      need.then(function () {
        if (view && view.channel === ch) paintMessages(false, true);
      });
    }
  }

  function growInput() {
    var el = layer && layer.querySelector('#chat-input');
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = Math.min(el.scrollHeight, 132) + 'px';
    el.style.overflowY = el.scrollHeight > 132 ? 'auto' : 'hidden';
  }

  function onInput(e) {
    if (e.target.id === 'chat-input') {
      if (view && view.channel) drafts[view.channel] = e.target.value;
      growInput();
    } else if (e.target.id === 'chat-search') {
      layer.querySelector('#chat-people').innerHTML = newHtml(e.target.value);
    }
  }

  function onKeydown(e) {
    if (e.key === 'Escape') return hide(false);
    // Bỏ qua Enter lúc bộ gõ tiếng Việt đang ghép chữ.
    if (e.target.id === 'chat-input' && e.key === 'Enter' && !e.shiftKey && !e.isComposing && e.keyCode !== 229) {
      e.preventDefault();
      submitComposer();
    }
  }

  function submitComposer() {
    var el = layer.querySelector('#chat-input');
    if (!el || !view || !view.channel) return;
    if (send(view.channel, el.value)) {
      el.value = '';
      drafts[view.channel] = '';
      growInput();
    }
  }

  // iPhone: bàn phím không làm 100dvh co lại → co khung theo vùng nhìn thấy.
  function fitViewport() {
    if (!layer || !window.visualViewport) return;
    layer.style.setProperty('--chat-vh', window.visualViewport.height + 'px');
    layer.style.setProperty('--chat-vt', window.visualViewport.offsetTop + 'px');
  }

  // ── Số chưa đọc trên nút ở mọi màn ──────────────────────────────
  function paintBadges() {
    badgeRaf = 0;
    document.querySelectorAll('[data-chat-badge]').forEach(function (el) {
      var key = el.getAttribute('data-chat-badge');
      var n = key === 'total' ? totalUnread() : unreadFor(key);
      var txt = n > 99 ? '99+' : String(n);
      if (n) {
        if (el.textContent !== txt) el.textContent = txt;
        if (el.hidden) el.hidden = false;
      } else if (!el.hidden) {
        el.hidden = true;
      }
    });
    if (isOpen && view && view.name === 'thread') {
      var h = layer.querySelector('#chat-thread-head');
      var html = threadHeadHtml(view.channel);
      if (h && h.innerHTML !== html) h.innerHTML = html;
    }
  }

  function queueBadges() {
    if (!badgeRaf) badgeRaf = window.requestAnimationFrame(paintBadges);
  }

  function init() {
    st().subscribe(function () {
      syncUser();
      queueBadges();
    });
    syncUser();
    // Trang vẽ lại nút có data-chat-badge bất cứ lúc nào → điền lại số ở khung hình kế tiếp.
    var root = document.getElementById('root');
    if (root && window.MutationObserver) new MutationObserver(queueBadges).observe(root, { childList: true, subtree: true });
    // Bắt click ở pha capture để nút "Nhắn" nằm trong thẻ đơn không mở luôn chi tiết đơn.
    document.addEventListener('click', function (e) {
      var t = e.target.closest ? e.target.closest('[data-chat-open]') : null;
      if (!t || (layer && layer.contains(t))) return;
      e.preventDefault();
      e.stopPropagation();
      var menu = document.querySelector('#sb-backdrop.open'); // mở từ menu điện thoại → đóng menu
      if (menu) menu.click();
      open({ channel: t.getAttribute('data-chat-open') || null });
    }, true);
    document.addEventListener('visibilitychange', function () {
      if (!document.hidden && isOpen && view && view.name === 'thread') markRead(view.channel);
    });
    if (window.visualViewport) {
      window.visualViewport.addEventListener('resize', fitViewport);
      window.visualViewport.addEventListener('scroll', fitViewport);
    }
  }

  if (typeof document !== 'undefined' && document.addEventListener) document.addEventListener('DOMContentLoaded', init);

  return {
    open: open,
    close: function () { hide(false); },
    unreadFor: unreadFor,
    totalUnread: totalUnread,
    orderChannel: orderChannel,
    dmChannel: dmChannel,
    shiftChannel: shiftChannel,
    paintBadges: queueBadges,
    icon: CHAT_SVG
  };
})();
