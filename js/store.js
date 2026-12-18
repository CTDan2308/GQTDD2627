window.AppStore = (function () {
  // Project Supabase (Settings → API). Key publishable được phép public:
  // dữ liệu chỉ mở cho thành viên đang hoạt động đã đăng nhập (xem supabase/schema.sql).
  var SUPABASE_URL = 'https://cexrveprktwhpmmholpf.supabase.co';
  var SUPABASE_KEY = 'sb_publishable_kvqxG-s_vgg6v6Xnphd2gw_Azr35_4z';
  var VERSION = '3.3.1';
  var SESSION_KEY = 'gqtdd_pos_session_v2';
  var TABLES = ['orders', 'products', 'staff', 'config', 'logs'];
  var ROW_TABLES = ['staff', 'products']; // state[t] là mảng object có khoá id, ghi theo diff từng cột
  var CONFIG_KEYS = ['brandName', 'categories', 'pickupPoints', 'quickLocations', 'shipZones', 'shifts', 'settings'];
  var PAGE = 1000; // giới hạn số dòng mặc định của Supabase API cho mỗi lần select
  // Mỗi thành viên là 1 user Supabase Auth do admin cấp (xem admin_create_staff trong supabase/schema.sql).
  var EMAIL_DOMAIN = '@babaybite.example.com';
  var PASSWORD_PREFIX = 'babaybite-';

  var utils = window.AppUtils;
  var sb = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY);

  var listeners = [];
  var authed = false;
  var authUid = null;
  var readyWaiters = [];
  var ready = false;
  var loading = null;
  var buffered = null; // sự kiện realtime đến trong lúc đang tải toàn bộ
  var channel = null;
  var hiddenAt = 0;
  // Giá trị server đã biết (dòng DB / JSON) để chỉ ghi phần thực sự thay đổi.
  var saved = { staff: {}, products: {}, config: {} };
  var syncStatus = {
    mode: 'cloud',
    status: 'syncing',
    label: 'Đang kết nối máy chủ',
    detail: 'Supabase Cloud'
  };

  function clone(v) {
    return JSON.parse(JSON.stringify(v));
  }

  function emptyState() {
    var s = clone(window.AppSeedData.DEFAULTS);
    s.version = VERSION;
    s.staff = [];
    s.products = [];
    s.orders = [];
    s.logs = [];
    s.schedule = {};
    return s;
  }

  var state = emptyState();
  var session = loadSession();

  function loadSession() {
    try {
      var raw = localStorage.getItem(SESSION_KEY);
      if (raw) return JSON.parse(raw);
    } catch (e) {
      // Ignore
    }
    return { previewAsMember: false, activeTab: 'orders', soundOn: true, notifyOn: true };
  }

  function saveSession() {
    try {
      localStorage.setItem(SESSION_KEY, JSON.stringify(session));
    } catch (e) {
      // Ignore
    }
  }

  function emit() {
    listeners.forEach(function (fn) {
      fn(state, session);
    });
  }

  function setSync(status, label, detail) {
    if (syncStatus.status === status && syncStatus.label === label && syncStatus.detail === detail) return;
    syncStatus.status = status;
    syncStatus.label = label;
    syncStatus.detail = detail;
    emit();
  }

  function toast(msg) {
    if (window.AppMain) window.AppMain.toast(msg);
  }

  // ── Chuyển đổi JS (camelCase) ↔ DB (snake_case) ─────────────────────

  function toSnake(obj) {
    var out = {};
    Object.keys(obj).forEach(function (k) {
      out[k.replace(/[A-Z]/g, function (c) { return '_' + c.toLowerCase(); })] = obj[k];
    });
    return out;
  }

  function toCamel(row) {
    var out = {};
    Object.keys(row).forEach(function (k) {
      out[k.replace(/_([a-z])/g, function (m, c) { return c.toUpperCase(); })] = row[k];
    });
    return out;
  }

  function orderFromDb(row) {
    var o = toCamel(row);
    o.discountValue = Number(o.discountValue) || 0;
    o.id = 'ĐH' + row.num;
    return o;
  }

  function orderToDb(o) {
    var r = toSnake(o);
    delete r.id;
    delete r.num;
    delete r.created_at;
    return r;
  }

  function setConfigOn(target, key, value) {
    if (key.indexOf('schedule:') === 0) target.schedule[key.slice(9)] = value;
    else if (key === 'shipZones') return; // Biểu phí ship cố định trong data.js (bản 17/12), bỏ qua giá trị cũ trong DB.
    else if (key === 'categories') target.categories = normalizeCategories(value);
    else if (CONFIG_KEYS.indexOf(key) !== -1) target[key] = value;
  }

  // Bỏ danh mục "Combo & Quà tặng" (combo giờ tự áp) và đổi "Đồ uống đóng chai" thành "Đồ uống".
  function normalizeCategories(list) {
    if (!Array.isArray(list)) return list;
    var norm = window.AppUtils.normalizeVi;
    return list
      .filter(function (c) {
        if (!c) return false;
        var n = norm(c.name);
        return c.id !== 'cat-combo' && n !== 'combo & qua tang' && n !== 'combo va qua tang';
      })
      .map(function (c) {
        if (c.id === 'cat-drink' || norm(c.name) === 'do uong dong chai') return { id: c.id, name: 'Đồ uống', icon: c.icon || 'cup' };
        return c;
      });
  }

  function configEntries() {
    var out = {};
    CONFIG_KEYS.forEach(function (k) { out[k] = state[k]; });
    Object.keys(state.schedule || {}).forEach(function (d) { out['schedule:' + d] = state.schedule[d]; });
    return out;
  }

  // ── Tải toàn bộ & áp thay đổi realtime ─────────────────────────────

  function fetchAll(table, col, asc) {
    var out = [];
    function page(from) {
      return sb.from(table).select('*').order(col, { ascending: asc }).range(from, from + PAGE - 1)
        .then(function (res) {
          if (res.error) throw res.error;
          out = out.concat(res.data);
          return res.data.length === PAGE ? page(from + PAGE) : out;
        });
    }
    return page(0);
  }

  function loadAll() {
    if (loading) return loading;
    buffered = [];
    loading = Promise.all([
      fetchAll('staff', 'created_at', true),
      fetchAll('products', 'created_at', true),
      fetchAll('orders', 'num', false),
      fetchAll('config', 'key', true),
      sb.from('logs').select('*').order('id', { ascending: false }).limit(200).then(function (res) {
        if (res.error) throw res.error;
        return res.data;
      })
    ]).then(function (r) {
      var fresh = emptyState();
      saved = { staff: {}, products: {}, config: {} };
      r[0].forEach(function (row) { saved.staff[row.id] = row; fresh.staff.push(toCamel(row)); });
      r[1].forEach(function (row) { saved.products[row.id] = row; fresh.products.push(toCamel(row)); });
      fresh.orders = r[2].map(orderFromDb);
      r[3].forEach(function (row) {
        saved.config[row.key] = JSON.stringify(row.value);
        setConfigOn(fresh, row.key, row.value);
      });
      fresh.logs = r[4];
      Object.keys(fresh).forEach(function (k) { state[k] = fresh[k]; }); // giữ nguyên object state mà view đang tham chiếu
      ready = true;
      var pending = buffered;
      buffered = null;
      pending.forEach(function (ev) { applyChange(ev.table, ev.type, ev.row, ev.old, true); });
      setSync('synced', 'Đồng bộ Cloud (Mọi thiết bị)', 'Realtime qua Supabase');
      flushReady(null);
      // Tài khoản bị khoá/xoá: database không trả dữ liệu cho người này → đăng xuất.
      if (authed && !getCurrentUser()) sb.auth.signOut();
      emit();
    }).catch(function (err) {
      buffered = null;
      setSync('error', 'Lỗi tải dữ liệu', err.message || String(err));
      flushReady(err);
    }).then(function () {
      loading = null;
      return syncStatus;
    });
    return loading;
  }

  function flushReady(err) {
    var waiters = readyWaiters;
    readyWaiters = [];
    waiters.forEach(function (w) { if (err) w.reject(err); else w.resolve(); });
  }

  function whenReady() {
    if (ready) return Promise.resolve();
    return new Promise(function (resolve, reject) { readyWaiters.push({ resolve: resolve, reject: reject }); });
  }

  function applyChange(table, type, row, old, quiet) {
    if (buffered) {
      buffered.push({ table: table, type: type, row: row, old: old });
      return;
    }
    if (table === 'orders') {
      var num = Number((row && row.num) || (old && old.num));
      var idx = state.orders.findIndex(function (o) { return o.num === num; });
      if (type === 'DELETE') {
        if (idx !== -1) state.orders.splice(idx, 1);
        return;
      }
      var o = orderFromDb(row);
      if (idx !== -1) {
        state.orders[idx] = o;
        return;
      }
      state.orders.push(o);
      state.orders.sort(function (a, b) { return b.num - a.num; });
      if (!quiet && type === 'INSERT' && session.soundOn) utils.playBeep();
      return;
    }
    if (table === 'logs') {
      if (type === 'INSERT' && !state.logs.some(function (l) { return l.id === row.id; })) {
        state.logs.unshift(row);
        if (state.logs.length > 200) state.logs.length = 200;
      }
      return;
    }
    if (table === 'config') {
      if (type === 'DELETE') return;
      saved.config[row.key] = JSON.stringify(row.value);
      setConfigOn(state, row.key, row.value);
      return;
    }
    // staff / products
    var id = (row && row.id) || (old && old.id);
    var list = state[table];
    var i = list.findIndex(function (x) { return x.id === id; });
    if (type === 'DELETE') {
      delete saved[table][id];
      if (i !== -1) list.splice(i, 1);
      return;
    }
    saved[table][id] = row;
    if (i === -1) list.push(toCamel(row));
    else list[i] = toCamel(row);
  }

  function startRealtime() {
    if (channel) return;
    setSync('syncing', 'Đang kết nối máy chủ', 'Supabase Realtime');
    channel = sb.channel('babaybite-db');
    TABLES.forEach(function (t) {
      channel.on('postgres_changes', { event: '*', schema: 'public', table: t }, function (p) {
        var row = p.new && Object.keys(p.new).length ? p.new : null;
        applyChange(t, p.eventType, row, p.old);
        if (!buffered) emit();
      });
    });
    loadAll(); // tải ngay, không chờ websocket
    channel.subscribe(function (status) {
      // SUBSCRIBED cả lần đầu và mỗi lần nối lại → tải lại để không sót thay đổi lúc mất kết nối.
      if (status === 'SUBSCRIBED') loadAll();
      else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT' || status === 'CLOSED') {
        setSync('error', 'Mất kết nối máy chủ', 'Đang thử kết nối lại…');
      }
    });
  }

  function stopRealtime() {
    if (channel) sb.removeChannel(channel);
    channel = null;
  }

  sb.auth.onAuthStateChange(function (event, sess) {
    var was = authed;
    authed = Boolean(sess);
    authUid = sess && sess.user ? sess.user.id : null;
    // Không gọi Supabase trực tiếp trong callback auth (khuyến nghị của supabase-js).
    setTimeout(function () {
      if (authed && !was) startRealtime();
      if (!authed && was) {
        stopRealtime();
        ready = false;
        var fresh = emptyState();
        Object.keys(fresh).forEach(function (k) { state[k] = fresh[k]; });
      }
      emit();
    }, 0);
  });

  document.addEventListener('visibilitychange', function () {
    if (document.visibilityState === 'hidden') {
      hiddenAt = Date.now();
    } else if (authed && hiddenAt && Date.now() - hiddenAt > 60000) {
      loadAll(); // điện thoại tắt màn hình lâu: socket có thể đã chết mà chưa biết
    }
  });

  // ── Ghi dữ liệu ─────────────────────────────────────────────────────

  // Chạy các lệnh ghi; lỗi thì báo và tải lại từ server để không lệch dữ liệu. Trả về true nếu thành công.
  function settle(jobs) {
    return Promise.all(jobs).then(function (results) {
      var bad = results.find(function (r) { return r && r.error; });
      if (bad) throw bad.error;
      return true;
    }).catch(function (err) {
      toast('Lỗi lưu dữ liệu: ' + (err.message || err) + ' — đang tải lại');
      return loadAll().then(function () { return false; });
    });
  }

  function addLog(actor, action) {
    return sb.from('logs').insert({
      date: utils.todayIso(),
      time: utils.nowTimeStr(),
      actor: actor || 'Hệ thống',
      action: action
    });
  }

  // View sửa trực tiếp state (nhân sự, sản phẩm, cấu hình, lịch ca) rồi gọi commit: chỉ phần khác server được ghi.
  function commit(logActor, logText) {
    if (!ready) {
      toast('Chưa tải xong dữ liệu, thử lại sau giây lát');
      return Promise.resolve(false);
    }
    var jobs = [];
    ROW_TABLES.forEach(function (t) {
      var seen = {};
      state[t].forEach(function (obj) {
        var row = toSnake(obj);
        delete row.created_at;
        seen[row.id] = true;
        var prev = saved[t][row.id];
        if (!prev) {
          jobs.push(sb.from(t).insert(row));
          saved[t][row.id] = row;
          return;
        }
        var patch = {};
        var changed = false;
        Object.keys(row).forEach(function (k) {
          if (JSON.stringify(row[k]) !== JSON.stringify(prev[k])) {
            patch[k] = row[k];
            changed = true;
          }
        });
        if (changed) {
          jobs.push(sb.from(t).update(patch).eq('id', row.id));
          saved[t][row.id] = Object.assign({}, prev, patch);
        }
      });
      Object.keys(saved[t]).forEach(function (id) {
        if (!seen[id]) {
          jobs.push(sb.from(t).delete().eq('id', id));
          delete saved[t][id];
        }
      });
    });
    var cfg = configEntries();
    Object.keys(cfg).forEach(function (key) {
      var json = JSON.stringify(cfg[key]);
      if (saved.config[key] !== json) {
        jobs.push(sb.from('config').upsert({ key: key, value: cfg[key], updated_at: new Date().toISOString() }));
        saved.config[key] = json;
      }
    });
    if (logText) jobs.push(addLog(logActor, logText));
    emit();
    return settle(jobs);
  }

  function actorName() {
    var user = getCurrentUser();
    return user ? user.name : 'Hệ thống';
  }

  function findOrder(orderId) {
    return state.orders.find(function (o) { return o.id === orderId; });
  }

  // Cập nhật lạc quan trên máy này rồi ghi đúng các cột thay đổi của 1 đơn.
  function patchOrder(order, patch, logText) {
    Object.assign(order, patch);
    emit();
    var jobs = [sb.from('orders').update(orderToDb(patch)).eq('num', order.num)];
    if (logText) jobs.push(addLog(actorName(), logText));
    return settle(jobs);
  }

  // ── Truy vấn trạng thái ────────────────────────────────────────────

  function subscribe(fn) {
    listeners.push(fn);
  }

  function getState() {
    return state;
  }

  function getSession() {
    return session;
  }

  function isSignedIn() {
    return authed;
  }

  function isReady() {
    return ready;
  }

  function getCurrentUser() {
    if (!authUid) return null;
    return state.staff.find(function (s) { return s.authId === authUid && s.active; }) || null;
  }

  function isAdminView() {
    var user = getCurrentUser();
    return Boolean(user && user.isAdmin && !session.previewAsMember);
  }

  function getActiveShift(timeStr) {
    var now = timeStr || utils.nowTimeStr();
    return (
      state.shifts.find(function (sh) {
        return now >= sh.start && now <= sh.end;
      }) || state.shifts[state.shifts.length - 1]
    );
  }

  function getUserShiftRole(userId, dateIso, shiftId) {
    var date = dateIso || utils.todayIso();
    var sh = shiftId || getActiveShift().id;
    var dayMap = (state.schedule && state.schedule[date]) || {};
    var slot = dayMap[sh] || {};
    if ((slot.truong_ca || []).indexOf(userId) !== -1) return 'truong_ca';
    if ((slot.truc_don || []).indexOf(userId) !== -1) return 'truc_don';
    if ((slot.shipper || []).indexOf(userId) !== -1) return 'shipper';
    return 'off';
  }

  function getActiveShiftStaff(dateIso, shiftId) {
    var date = dateIso || utils.todayIso();
    var shiftObj = shiftId
      ? state.shifts.find(function (s) { return s.id === shiftId; }) || getActiveShift()
      : getActiveShift();
    var dayMap = (state.schedule && state.schedule[date]) || {};
    var slot = dayMap[shiftObj.id] || {};

    var seen = {};
    var entries = [];
    ['truc_don', 'truong_ca', 'shipper'].forEach(function (roleKey) {
      (slot[roleKey] || []).forEach(function (uid) {
        if (seen[uid]) return;
        var st = state.staff.find(function (s) { return s.id === uid && s.active; });
        if (st) {
          seen[uid] = true;
          entries.push({ staff: st, role: roleKey });
        }
      });
    });

    if (entries.length) {
      return { shift: shiftObj, hasSchedule: true, entries: entries };
    }

    var fallback = state.staff
      .filter(function (s) { return s.active; })
      .map(function (s) { return { staff: s, role: 'off' }; });
    return { shift: shiftObj, hasSchedule: false, entries: fallback };
  }

  function getActiveShiftShippers(dateIso, shiftId) {
    var date = dateIso || utils.todayIso();
    var shiftObj = shiftId
      ? state.shifts.find(function (s) { return s.id === shiftId; }) || getActiveShift()
      : getActiveShift();
    var dayMap = (state.schedule && state.schedule[date]) || {};
    var ids = (dayMap[shiftObj.id] && dayMap[shiftObj.id].shipper) || [];
    var scheduled = state.staff.filter(function (s) {
      return s.active && ids.indexOf(s.id) !== -1;
    });
    if (scheduled.length) return scheduled;
    return state.staff.filter(function (s) {
      return s.active && !s.isAdmin;
    });
  }

  function getSyncStatus() {
    return syncStatus;
  }

  function syncNow() {
    return loadAll();
  }

  // ── Đăng nhập: tên đăng nhập + PIN, như năm ngoái ─────────────────

  // Trả về Promise<staff|null>; null = sai tên/PIN hoặc tài khoản đã ngừng hoạt động.
  function login(username, pin) {
    var email = String(username || '').trim().toLowerCase() + EMAIL_DOMAIN;
    return sb.auth.signInWithPassword({ email: email, password: PASSWORD_PREFIX + pin }).then(function (res) {
      if (res.error) {
        if (/invalid login credentials/i.test(res.error.message)) return null;
        throw res.error;
      }
      return whenReady().then(function () {
        var found = getCurrentUser();
        if (!found) return null;
        session.previewAsMember = false;
        var role = getUserShiftRole(found.id);
        if (found.isAdmin) session.activeTab = 'orders';
        else if (role === 'shipper') session.activeTab = 'delivery';
        else if (role === 'truong_ca') session.activeTab = 'orders';
        else session.activeTab = 'orders';
        saveSession();
        emit();
        return found;
      });
    });
  }

  function logout() {
    session.previewAsMember = false;
    saveSession();
    var before = window.AppPush ? window.AppPush.beforeLogout() : Promise.resolve();
    return before.then(function () {
      return sb.auth.signOut();
    });
  }

  function rpc(fn, args) {
    return sb.rpc(fn, args).then(function (res) {
      if (res.error) throw res.error;
      return res.data;
    });
  }

  // Admin cấp tài khoản mới; dòng nhân sự về qua realtime. Trả về Promise<id>.
  function createStaff(username, name, pin, isAdmin) {
    return rpc('admin_create_staff', { p_username: username, p_name: name, p_pin: String(pin || ''), p_is_admin: Boolean(isAdmin) })
      .then(function (id) {
        var me = getCurrentUser();
        return addLog(me ? me.name : 'Hệ thống', 'Cấp tài khoản ' + username + ' (' + name + ')').then(function () { return id; });
      });
  }

  function setStaffPin(staffId, pin) {
    return rpc('admin_set_pin', { p_staff_id: staffId, p_pin: String(pin || '') });
  }

  function setTab(tab) {
    session.activeTab = tab;
    saveSession();
    emit();
  }

  function togglePreviewAsMember() {
    session.previewAsMember = !session.previewAsMember;
    var user = getCurrentUser();
    if (session.previewAsMember && user) {
      var role = getUserShiftRole(user.id);
      session.activeTab = role === 'shipper' ? 'delivery' : 'orders';
    }
    saveSession();
    emit();
  }

  function toggleSound() {
    session.soundOn = !session.soundOn;
    saveSession();
    emit();
  }

  // ── Đơn hàng ────────────────────────────────────────────────────────

  // Trả về Promise<order>; mã đơn do database cấp. Tồn kho do trigger trong database trừ.
  function createOrder(payload) {
    var user = getCurrentUser();
    var shiftInfo = getActiveShiftStaff();
    var creatorStaff = null;
    if (payload.createdBy) {
      creatorStaff = state.staff.find(function (s) { return s.id === payload.createdBy && s.active; }) || null;
    }
    if (!creatorStaff) {
      if (user && shiftInfo.entries.some(function (e) { return e.staff.id === user.id; })) {
        creatorStaff = user;
      } else if (shiftInfo.entries.length) {
        creatorStaff = shiftInfo.entries[0].staff;
      } else {
        creatorStaff = user;
      }
    }
    var createdById = creatorStaff ? creatorStaff.id : '';
    var actor = creatorStaff ? creatorStaff.name : (user ? user.name : 'Hệ thống');

    var assignedShipperId = payload.orderType === 'ship' ? (payload.shipperId || '') : '';
    var assignedShipper = assignedShipperId
      ? state.staff.find(function (s) { return s.id === assignedShipperId; })
      : null;

    var scheduledDate = String(payload.scheduledDate || '').trim();
    var scheduledTime = String(payload.scheduledTime || '').trim();
    var hasSchedule = Boolean(scheduledDate || scheduledTime);

    var initialStatus = 'waiting_shipper';
    if (hasSchedule) {
      initialStatus = 'scheduled';
    } else if (payload.orderType === 'pickup') {
      initialStatus = 'counter_ready';
    } else if (assignedShipperId) {
      initialStatus = 'delivering';
    }

    var newOrder = {
      date: utils.todayIso(),
      time: utils.nowTimeStr(),
      customerName: payload.customerName,
      customerPhone: payload.customerPhone || '',
      orderType: payload.orderType || 'ship',
      address: payload.address || '',
      pickupPoint: payload.pickupPoint || '',
      shipFee: payload.orderType === 'ship' ? Number(payload.shipFee) || 0 : 0,
      scheduledDate: scheduledDate,
      scheduledTime: scheduledTime,
      status: initialStatus,
      paymentMethod: 'vietqr',
      isPaid: Boolean(payload.isPaid),
      createdBy: createdById,
      kpiStaffId: payload.kpiStaffId || (user ? user.id : createdById),
      shipperId: assignedShipperId,
      discountType: payload.discountType || 'amount',
      discountValue: Number(payload.discountValue) || 0,
      note: payload.note || '',
      items: payload.items.map(function (it) {
        return {
          productId: it.productId,
          name: it.name,
          price: Number(it.price),
          qty: Number(it.qty),
          note: it.note || ''
        };
      })
    };

    var comboInfo = utils.calcOrderCombos(newOrder);
    if (comboInfo.combos.length) {
      newOrder.appliedCombos = comboInfo.combos.map(function (c) {
        return { id: c.id, name: c.name, qty: c.qty, unitPrice: c.unitPrice, savings: c.savings };
      });
    }
    var comboText = comboInfo.combos.length
      ? ' · Áp ' + comboInfo.combos.map(function (c) { return c.qty + 'x ' + c.name; }).join(', ')
      : '';

    return sb.from('orders').insert(orderToDb(newOrder)).select().single().then(function (res) {
      if (res.error) throw res.error;
      applyChange('orders', 'INSERT', res.data, null);
      emit();
      var created = orderFromDb(res.data);
      var destText =
        initialStatus === 'delivering' && assignedShipper
          ? 'phân công Shipper ' + assignedShipper.name
          : initialStatus === 'waiting_shipper'
            ? 'chờ Trực đơn phân công Shipper'
            : initialStatus === 'scheduled'
              ? 'lưu vào Đặt trước (' + utils.formatScheduledLabel(created.scheduledDate, created.scheduledTime) + ')'
              : 'chờ khách nhận tại quầy';
      var onBehalf = user && creatorStaff && user.id !== creatorStaff.id ? ' · nhập bởi ' + user.name : '';
      addLog(actor, 'Tạo đơn ' + created.id + ' (' + destText + ', VietQR)' + comboText + onBehalf).then(function () {});
      return created;
    });
  }

  function assignOrderShipper(orderId, shipperId) {
    var order = findOrder(orderId);
    if (!order || order.orderType !== 'ship') return;
    var cleanId = shipperId || '';
    var sp = cleanId ? state.staff.find(function (s) { return s.id === cleanId; }) : null;
    var patch = { shipperId: cleanId };
    if (cleanId && order.status === 'waiting_shipper') patch.status = 'delivering';
    else if (!cleanId && (order.status === 'delivering' || order.status === 'picked_up')) patch.status = 'waiting_shipper';
    patchOrder(order, patch, sp
      ? 'Phân công Shipper ' + sp.name + ' cho đơn ' + orderId
      : 'Gỡ phân công Shipper của đơn ' + orderId);
  }

  function updateOrderStatus(orderId, nextStatus, extra) {
    var order = findOrder(orderId);
    if (!order) return;
    var patch = { status: nextStatus };
    if (extra && extra.shipperId !== undefined) patch.shipperId = extra.shipperId;
    if (extra && extra.isPaid !== undefined) patch.isPaid = extra.isPaid;
    var paySuffix = '';
    if (nextStatus === 'completed' && extra && extra.isPaid !== undefined) {
      paySuffix = extra.isPaid ? ' (Đã thu tiền)' : ' (Chưa thu tiền)';
    }
    patchOrder(order, patch, 'Cập nhật ' + orderId + ' -> ' + utils.statusMeta(nextStatus).label + paySuffix);
  }

  function updateOrderDetails(orderId, patch) {
    var order = findOrder(orderId);
    if (!order) return;
    var full = Object.assign({}, patch);
    if (order.orderType === 'ship') {
      var shipperId = full.shipperId !== undefined ? full.shipperId : order.shipperId;
      if (shipperId && order.status === 'waiting_shipper') full.status = 'delivering';
      else if (!shipperId && (order.status === 'delivering' || order.status === 'picked_up')) full.status = 'waiting_shipper';
    }
    patchOrder(order, full, 'Chỉnh sửa thông tin đơn ' + orderId);
  }

  function deleteOrder(orderId) {
    var order = findOrder(orderId);
    if (!order) return;
    state.orders = state.orders.filter(function (o) { return o !== order; });
    emit();
    settle([
      sb.from('orders').delete().eq('num', order.num),
      addLog(actorName(), 'Xoá đơn ' + orderId)
    ]);
  }

  return {
    subscribe: subscribe,
    getState: getState,
    getSession: getSession,
    isSignedIn: isSignedIn,
    isReady: isReady,
    getCurrentUser: getCurrentUser,
    isAdminView: isAdminView,
    getActiveShift: getActiveShift,
    getUserShiftRole: getUserShiftRole,
    getActiveShiftStaff: getActiveShiftStaff,
    getActiveShiftShippers: getActiveShiftShippers,
    getSyncStatus: getSyncStatus,
    syncNow: syncNow,
    login: login,
    createStaff: createStaff,
    setStaffPin: setStaffPin,
    logout: logout,
    setTab: setTab,
    togglePreviewAsMember: togglePreviewAsMember,
    toggleSound: toggleSound,
    rpc: rpc,
    pushFunctionUrl: SUPABASE_URL + '/functions/v1/push-notify',
    client: sb, // dùng chung phiên đăng nhập cho js/chat.js (không tạo client Supabase thứ 2)
    createOrder: createOrder,
    assignOrderShipper: assignOrderShipper,
    updateOrderStatus: updateOrderStatus,
    updateOrderDetails: updateOrderDetails,
    deleteOrder: deleteOrder,
    commit: commit
  };
})();
