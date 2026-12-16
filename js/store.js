window.AppStore = (function () {
  var STORAGE_KEY = 'gqtdd_pos_state_v2';
  var SESSION_KEY = 'gqtdd_pos_session_v2';
  var SYNC_CFG_KEY = 'gqtdd_pos_sync_cfg_v1';
  var SUPABASE_TABLE = 'babaybite_state';
  var SUPABASE_ROW_ID = 'main';
  var POLL_INTERVAL_MS = 2500;

  var channel = typeof BroadcastChannel !== 'undefined' ? new BroadcastChannel('gqtdd_pos_sync') : null;

  var listeners = [];
  var syncStatus = {
    mode: 'local', // 'cloud' | 'lan' | 'local'
    status: 'local', // 'synced' | 'syncing' | 'error' | 'local'
    label: 'Lưu cục bộ trên thiết bị',
    detail: 'Chưa kết nối đồng bộ giữa máy tính và điện thoại',
    lastSyncAt: 0,
    lanUrl: ''
  };
  var lanApiChecked = false;
  var lanApiAvailable = false;
  var isPulling = false;
  var isPushing = false;
  var pushQueued = false;
  var pollTimer = null;

  function loadSyncCfg() {
    try {
      var raw = localStorage.getItem(SYNC_CFG_KEY);
      if (raw) return JSON.parse(raw) || {};
    } catch (e) {
      // Ignore
    }
    return {};
  }

  function saveSyncCfg(url, key) {
    try {
      localStorage.setItem(SYNC_CFG_KEY, JSON.stringify({
        supabaseUrl: String(url || '').trim().replace(/\/+$/, ''),
        supabaseKey: String(key || '').trim()
      }));
    } catch (e) {
      // Ignore
    }
  }

  function importSyncFromHash() {
    try {
      var hash = window.location && window.location.hash ? window.location.hash : '';
      var match = hash.match(/sync=([^&]+)/);
      if (!match) return null;
      var decoded = decodeURIComponent(escape(atob(decodeURIComponent(match[1]))));
      var parsed = JSON.parse(decoded);
      if (parsed && parsed.u && parsed.k) {
        saveSyncCfg(parsed.u, parsed.k);
        if (window.history && window.history.replaceState) {
          window.history.replaceState(null, '', window.location.pathname + window.location.search);
        }
        return {
          supabaseUrl: String(parsed.u).trim().replace(/\/+$/, ''),
          supabaseKey: String(parsed.k).trim()
        };
      }
    } catch (e) {
      // Ignore invalid hash
    }
    return null;
  }

  var importedSync = importSyncFromHash();

  function loadState() {
    var savedCfg = loadSyncCfg();
    try {
      var raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        var parsed = JSON.parse(raw);
        if (parsed && parsed.staff && parsed.products && parsed.orders) {
          if (!parsed.updatedAt) parsed.updatedAt = 0;
          if (!parsed.settings) parsed.settings = {};
          if (importedSync) {
            parsed.settings.supabaseUrl = importedSync.supabaseUrl;
            parsed.settings.supabaseKey = importedSync.supabaseKey;
          } else if (!parsed.settings.supabaseUrl && savedCfg.supabaseUrl) {
            parsed.settings.supabaseUrl = savedCfg.supabaseUrl;
            parsed.settings.supabaseKey = savedCfg.supabaseKey || '';
          }
          return parsed;
        }
      }
    } catch (e) {
      // Fallback to seed data
    }
    var initial = window.AppSeedData.createInitialState(window.AppUtils.todayIso());
    initial.updatedAt = 0;
    if (importedSync) {
      initial.settings.supabaseUrl = importedSync.supabaseUrl;
      initial.settings.supabaseKey = importedSync.supabaseKey;
    } else if (savedCfg.supabaseUrl) {
      initial.settings.supabaseUrl = savedCfg.supabaseUrl;
      initial.settings.supabaseKey = savedCfg.supabaseKey || '';
    }
    saveStateRaw(initial);
    return initial;
  }

  function saveStateRaw(next) {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    } catch (e) {
      // Ignore storage quota errors
    }
  }

  function loadSession() {
    try {
      var raw = localStorage.getItem(SESSION_KEY);
      if (raw) return JSON.parse(raw);
    } catch (e) {
      // Ignore
    }
    return {
      userId: null,
      previewAsMember: false,
      activeTab: 'orders',
      soundOn: true,
      notifyOn: true
    };
  }

  function saveSession() {
    try {
      localStorage.setItem(SESSION_KEY, JSON.stringify(session));
    } catch (e) {
      // Ignore
    }
  }

  var state = loadState();
  var session = loadSession();

  function emit() {
    listeners.forEach(function (fn) {
      fn(state, session);
    });
  }

  function getSupabaseConfig() {
    var cfg = state.settings || {};
    var url = String(cfg.supabaseUrl || '').trim().replace(/\/+$/, '');
    var key = String(cfg.supabaseKey || '').trim();
    if (url && key) return { url: url, key: key };
    var cached = loadSyncCfg();
    if (cached.supabaseUrl && cached.supabaseKey) {
      return { url: cached.supabaseUrl, key: cached.supabaseKey };
    }
    return null;
  }

  function setSyncStatus(patch) {
    var changed = false;
    Object.keys(patch).forEach(function (k) {
      if (syncStatus[k] !== patch[k]) {
        syncStatus[k] = patch[k];
        changed = true;
      }
    });
    if (changed) emit();
  }

  function applyRemoteState(remoteData, remoteUpdatedAt) {
    if (!remoteData || !remoteData.staff || !remoteData.products || !remoteData.orders) return false;
    var rTs = Number(remoteUpdatedAt || remoteData.updatedAt) || 0;
    var lTs = Number(state.updatedAt) || 0;
    if (rTs <= lTs) return false;

    var prevOrderCount = (state.orders || []).length;
    var sb = getSupabaseConfig();
    remoteData.updatedAt = rTs;
    if (!remoteData.settings) remoteData.settings = {};
    if (sb) {
      remoteData.settings.supabaseUrl = sb.url;
      remoteData.settings.supabaseKey = sb.key;
    }
    state = remoteData;
    saveStateRaw(state);
    if (channel) {
      try {
        channel.postMessage({ type: 'state_updated' });
      } catch (e) {
        // Ignore
      }
    }
    if (session.soundOn && (state.orders || []).length > prevOrderCount) {
      window.AppUtils.playBeep();
    }
    emit();
    return true;
  }

  function supabaseHeaders(key, extra) {
    var h = {
      apikey: key,
      Authorization: 'Bearer ' + key,
      'Content-Type': 'application/json'
    };
    if (extra) {
      Object.keys(extra).forEach(function (k) { h[k] = extra[k]; });
    }
    return h;
  }

  function pushToSupabase(sb) {
    var endpoint = sb.url + '/rest/v1/' + SUPABASE_TABLE;
    var payload = {
      id: SUPABASE_ROW_ID,
      data: state,
      updated_at: Number(state.updatedAt) || Date.now()
    };
    return fetch(endpoint, {
      method: 'POST',
      headers: supabaseHeaders(sb.key, { Prefer: 'resolution=merge-duplicates,return=minimal' }),
      body: JSON.stringify(payload)
    }).then(function (res) {
      if (!res.ok) throw new Error('HTTP ' + res.status);
      setSyncStatus({
        mode: 'cloud',
        status: 'synced',
        label: 'Đồng bộ Cloud (PC & Điện thoại)',
        detail: 'Đã đồng bộ qua Supabase',
        lastSyncAt: Date.now()
      });
    });
  }

  function pullFromSupabase(sb) {
    var endpoint = sb.url + '/rest/v1/' + SUPABASE_TABLE + '?id=eq.' + encodeURIComponent(SUPABASE_ROW_ID) + '&select=data,updated_at';
    return fetch(endpoint, {
      method: 'GET',
      cache: 'no-store',
      headers: supabaseHeaders(sb.key)
    }).then(function (res) {
      if (!res.ok) throw new Error('HTTP ' + res.status);
      return res.json();
    }).then(function (rows) {
      if (Array.isArray(rows) && rows.length && rows[0] && rows[0].data) {
        var rTs = Number(rows[0].updated_at || rows[0].data.updatedAt) || 0;
        var lTs = Number(state.updatedAt) || 0;
        if (rTs > lTs) {
          applyRemoteState(rows[0].data, rTs);
        } else if (lTs > rTs) {
          return pushToSupabase(sb);
        }
      } else {
        if (!state.updatedAt) state.updatedAt = Date.now();
        return pushToSupabase(sb);
      }
      setSyncStatus({
        mode: 'cloud',
        status: 'synced',
        label: 'Đồng bộ Cloud (PC & Điện thoại)',
        detail: 'Đã đồng bộ qua Supabase',
        lastSyncAt: Date.now()
      });
    });
  }

  function isHttpOrigin() {
    return typeof window !== 'undefined' && window.location && /^https?:$/i.test(window.location.protocol);
  }

  function detectLanApi() {
    if (!isHttpOrigin()) {
      lanApiChecked = true;
      lanApiAvailable = false;
      return Promise.resolve(false);
    }
    if (lanApiChecked) return Promise.resolve(lanApiAvailable);
    return fetch('/api/info', { method: 'GET', cache: 'no-store' })
      .then(function (res) {
        if (!res.ok) throw new Error('no-api');
        return res.json();
      })
      .then(function (info) {
        lanApiChecked = true;
        lanApiAvailable = Boolean(info && info.sync);
        if (lanApiAvailable) {
          setSyncStatus({
            mode: 'lan',
            status: 'synced',
            label: 'Đồng bộ LAN (PC & Điện thoại)',
            detail: info.lanUrl ? 'Mở trên điện thoại cùng Wi-Fi: ' + info.lanUrl : 'Đang đồng bộ qua máy chủ cục bộ',
            lanUrl: info.lanUrl || ''
          });
        }
        return lanApiAvailable;
      })
      .catch(function () {
        lanApiChecked = true;
        lanApiAvailable = false;
        return false;
      });
  }

  function pushToLan() {
    return fetch('/api/state', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        updatedAt: Number(state.updatedAt) || Date.now(),
        data: state
      })
    }).then(function (res) {
      if (!res.ok) throw new Error('HTTP ' + res.status);
      setSyncStatus({
        mode: 'lan',
        status: 'synced',
        label: 'Đồng bộ LAN (PC & Điện thoại)',
        detail: syncStatus.lanUrl ? 'Cùng Wi-Fi: ' + syncStatus.lanUrl : 'Đang đồng bộ qua máy chủ cục bộ',
        lastSyncAt: Date.now()
      });
    });
  }

  function pullFromLan() {
    return fetch('/api/state', { method: 'GET', cache: 'no-store' })
      .then(function (res) {
        if (!res.ok) throw new Error('HTTP ' + res.status);
        return res.json();
      })
      .then(function (payload) {
        if (payload && payload.data) {
          var rTs = Number(payload.updatedAt || payload.data.updatedAt) || 0;
          var lTs = Number(state.updatedAt) || 0;
          if (rTs > lTs) {
            applyRemoteState(payload.data, rTs);
          } else if (lTs > rTs) {
            return pushToLan();
          }
        } else {
          if (!state.updatedAt) state.updatedAt = Date.now();
          return pushToLan();
        }
        setSyncStatus({
          mode: 'lan',
          status: 'synced',
          label: 'Đồng bộ LAN (PC & Điện thoại)',
          detail: syncStatus.lanUrl ? 'Cùng Wi-Fi: ' + syncStatus.lanUrl : 'Đang đồng bộ qua máy chủ cục bộ',
          lastSyncAt: Date.now()
        });
      });
  }

  function pushRemote() {
    if (typeof fetch !== 'function') return Promise.resolve();
    if (isPushing) {
      pushQueued = true;
      return Promise.resolve();
    }
    var sb = getSupabaseConfig();
    if (sb) {
      isPushing = true;
      return pushToSupabase(sb)
        .catch(function (err) {
          setSyncStatus({
            mode: 'cloud',
            status: 'error',
            label: 'Lỗi đồng bộ Cloud',
            detail: 'Kiểm tra Supabase URL/Key hoặc bảng ' + SUPABASE_TABLE + ' (' + err.message + ')'
          });
        })
        .then(function () {
          isPushing = false;
          if (pushQueued) {
            pushQueued = false;
            pushRemote();
          }
        });
    }
    return detectLanApi().then(function (ok) {
      if (!ok) return;
      isPushing = true;
      return pushToLan()
        .catch(function () {
          setSyncStatus({
            mode: 'lan',
            status: 'error',
            label: 'Mất kết nối máy chủ LAN',
            detail: 'Kiểm tra kết nối Wi-Fi với máy tính'
          });
        })
        .then(function () {
          isPushing = false;
          if (pushQueued) {
            pushQueued = false;
            pushRemote();
          }
        });
    });
  }

  function syncNow() {
    if (typeof fetch !== 'function') return Promise.resolve(syncStatus);
    if (isPulling) return Promise.resolve(syncStatus);
    var sb = getSupabaseConfig();
    if (sb) {
      isPulling = true;
      return pullFromSupabase(sb)
        .catch(function (err) {
          setSyncStatus({
            mode: 'cloud',
            status: 'error',
            label: 'Lỗi đồng bộ Cloud',
            detail: 'Kiểm tra cấu hình Supabase hoặc bảng ' + SUPABASE_TABLE + ' (' + err.message + ')'
          });
        })
        .then(function () {
          isPulling = false;
          return syncStatus;
        });
    }
    return detectLanApi().then(function (ok) {
      if (!ok) {
        setSyncStatus({
          mode: 'local',
          status: 'local',
          label: 'Chỉ đồng bộ trên thiết bị này',
          detail: 'Cấu hình Supabase trong Cài đặt để đồng bộ PC & Điện thoại'
        });
        return syncStatus;
      }
      isPulling = true;
      return pullFromLan()
        .catch(function () {
          setSyncStatus({
            mode: 'lan',
            status: 'error',
            label: 'Mất kết nối máy chủ LAN',
            detail: 'Kiểm tra kết nối Wi-Fi với máy tính'
          });
        })
        .then(function () {
          isPulling = false;
          return syncStatus;
        });
    });
  }

  function startSyncLoop() {
    if (pollTimer) return;
    syncNow();
    pollTimer = setInterval(function () {
      if (document.visibilityState === 'hidden') return;
      syncNow();
    }, POLL_INTERVAL_MS);

    window.addEventListener('focus', function () { syncNow(); });
    window.addEventListener('online', function () { syncNow(); });
    document.addEventListener('visibilitychange', function () {
      if (document.visibilityState === 'visible') syncNow();
    });
  }

  function getSyncStatus() {
    return syncStatus;
  }

  function getShareSyncUrl() {
    var base = syncStatus.lanUrl || (window.location.origin + window.location.pathname);
    var sb = getSupabaseConfig();
    if (sb) {
      try {
        var encoded = encodeURIComponent(btoa(unescape(encodeURIComponent(JSON.stringify({ u: sb.url, k: sb.key })))));
        return (window.location.origin + window.location.pathname) + '#sync=' + encoded;
      } catch (e) {
        return base;
      }
    }
    return base;
  }

  function commit(logActor, logText) {
    if (logText) {
      state.logs.unshift({
        id: 'log-' + Date.now(),
        date: window.AppUtils.todayIso(),
        time: window.AppUtils.nowTimeStr(),
        actor: logActor || 'Hệ thống',
        action: logText
      });
      if (state.logs.length > 200) state.logs.length = 200;
    }
    state.updatedAt = Date.now();
    if (state.settings) {
      saveSyncCfg(state.settings.supabaseUrl, state.settings.supabaseKey);
    }
    saveStateRaw(state);
    if (channel) {
      try {
        channel.postMessage({ type: 'state_updated' });
      } catch (e) {
        // Ignore
      }
    }
    emit();
    pushRemote();
  }

  if (channel) {
    channel.onmessage = function () {
      state = loadState();
      emit();
    };
  }

  window.addEventListener('storage', function (ev) {
    if (ev.key === STORAGE_KEY) {
      state = loadState();
      emit();
    }
  });

  function subscribe(fn) {
    listeners.push(fn);
  }

  function getState() {
    return state;
  }

  function getSession() {
    return session;
  }

  function getCurrentUser() {
    if (!session.userId) return null;
    return (
      state.staff.find(function (s) {
        return s.id === session.userId && s.active;
      }) || null
    );
  }

  function isAdminView() {
    var user = getCurrentUser();
    return Boolean(user && user.isAdmin && !session.previewAsMember);
  }

  function getActiveShift(timeStr) {
    var now = timeStr || window.AppUtils.nowTimeStr();
    return (
      state.shifts.find(function (sh) {
        return now >= sh.start && now <= sh.end;
      }) || state.shifts[state.shifts.length - 1]
    );
  }

  function getUserShiftRole(userId, dateIso, shiftId) {
    var date = dateIso || window.AppUtils.todayIso();
    var sh = shiftId || getActiveShift().id;
    var dayMap = (state.schedule && state.schedule[date]) || {};
    var slot = dayMap[sh] || {};
    if ((slot.truong_ca || []).indexOf(userId) !== -1) return 'truong_ca';
    if ((slot.truc_don || []).indexOf(userId) !== -1) return 'truc_don';
    if ((slot.shipper || []).indexOf(userId) !== -1) return 'shipper';
    return 'off';
  }

  function getActiveShiftStaff(dateIso, shiftId) {
    var date = dateIso || window.AppUtils.todayIso();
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
        var st = state.staff.find(function (s) {
          return s.id === uid && s.active;
        });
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
    var date = dateIso || window.AppUtils.todayIso();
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

  function login(username, pin) {
    var cleanUser = String(username || '').trim().toLowerCase();
    var found = state.staff.find(function (s) {
      return s.active && s.username.toLowerCase() === cleanUser && s.pin === pin;
    });
    if (!found) return null;
    session.userId = found.id;
    session.previewAsMember = false;
    var role = getUserShiftRole(found.id);
    if (found.isAdmin) {
      session.activeTab = 'orders';
    } else if (role === 'shipper') {
      session.activeTab = 'delivery';
    } else if (role === 'truc_don') {
      session.activeTab = 'orders';
    } else if (role === 'truong_ca') {
      session.activeTab = 'dashboard';
    } else {
      session.activeTab = 'orders';
    }
    saveSession();
    emit();
    return found;
  }

  function logout() {
    session.userId = null;
    session.previewAsMember = false;
    saveSession();
    emit();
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

  function toggleNotify() {
    session.notifyOn = !session.notifyOn;
    saveSession();
    emit();
  }

  function createOrder(payload) {
    var user = getCurrentUser();
    var shiftInfo = getActiveShiftStaff();
    var creatorStaff = null;
    if (payload.createdBy) {
      creatorStaff = state.staff.find(function (s) {
        return s.id === payload.createdBy && s.active;
      }) || null;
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
    var actorName = creatorStaff ? creatorStaff.name : (user ? user.name : 'Hệ thống');
    var orderId = 'ĐH' + state.nextOrderNum;
    state.nextOrderNum += 1;

    var assignedShipperId = payload.orderType === 'ship' ? (payload.shipperId || '') : '';
    var assignedShipper = assignedShipperId
      ? state.staff.find(function (s) { return s.id === assignedShipperId; })
      : null;

    // Business rule: Trực đơn assigns Shipper directly.
    // If a shipper is selected on a non-scheduled ship order -> goes straight to delivering.
    var initialStatus = 'waiting_shipper';
    if (payload.scheduledTime) {
      initialStatus = 'scheduled';
    } else if (payload.orderType === 'pickup') {
      initialStatus = 'counter_ready';
    } else if (assignedShipperId) {
      initialStatus = 'delivering';
    }

    var newOrder = {
      id: orderId,
      date: window.AppUtils.todayIso(),
      time: window.AppUtils.nowTimeStr(),
      customerName: payload.customerName,
      customerPhone: payload.customerPhone || '',
      orderType: payload.orderType || 'ship',
      address: payload.address || '',
      pickupPoint: payload.pickupPoint || '',
      shipFee: payload.orderType === 'ship' ? Number(payload.shipFee) || 0 : 0,
      scheduledTime: payload.scheduledTime || '',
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

    // Deduct stock immediately
    newOrder.items.forEach(function (it) {
      var prod = state.products.find(function (p) {
        return p.id === it.productId;
      });
      if (prod) {
        prod.stock = Math.max(0, (Number(prod.stock) || 0) - it.qty);
      }
    });

    state.orders.unshift(newOrder);
    var destText =
      initialStatus === 'delivering' && assignedShipper
        ? 'phân công Shipper ' + assignedShipper.name
        : initialStatus === 'waiting_shipper'
          ? 'chờ Trực đơn phân công Shipper'
          : initialStatus === 'scheduled'
            ? 'lưu vào Đặt trước (' + newOrder.scheduledTime + ')'
            : 'chờ khách nhận tại quầy';
    var onBehalf = user && creatorStaff && user.id !== creatorStaff.id ? ' · nhập bởi ' + user.name : '';
    commit(actorName, 'Tạo đơn ' + orderId + ' (' + destText + ', VietQR)' + onBehalf);
    if (session.soundOn) window.AppUtils.playBeep();
    return newOrder;
  }

  function assignOrderShipper(orderId, shipperId) {
    var user = getCurrentUser();
    var actorName = user ? user.name : 'Hệ thống';
    var order = state.orders.find(function (o) {
      return o.id === orderId;
    });
    if (!order || order.orderType !== 'ship') return;

    var cleanId = shipperId || '';
    var sp = cleanId ? state.staff.find(function (s) { return s.id === cleanId; }) : null;
    order.shipperId = cleanId;

    if (cleanId && order.status === 'waiting_shipper') {
      order.status = 'delivering';
    } else if (!cleanId && (order.status === 'delivering' || order.status === 'picked_up')) {
      order.status = 'waiting_shipper';
    }

    var actionText = sp
      ? 'Phân công Shipper ' + sp.name + ' cho đơn ' + orderId
      : 'Gỡ phân công Shipper của đơn ' + orderId;
    commit(actorName, actionText);
  }

  function updateOrderStatus(orderId, nextStatus, extra) {
    var user = getCurrentUser();
    var actorName = user ? user.name : 'Hệ thống';
    var order = state.orders.find(function (o) {
      return o.id === orderId;
    });
    if (!order) return;

    // Restore stock if cancelling
    if (nextStatus === 'cancelled' && order.status !== 'cancelled') {
      order.items.forEach(function (it) {
        var prod = state.products.find(function (p) {
          return p.id === it.productId;
        });
        if (prod) prod.stock = (Number(prod.stock) || 0) + it.qty;
      });
    }

    order.status = nextStatus;
    if (extra && extra.shipperId !== undefined) {
      order.shipperId = extra.shipperId;
    }
    if (extra && extra.isPaid !== undefined) {
      order.isPaid = extra.isPaid;
    }
    var label = window.AppUtils.statusMeta(nextStatus).label;
    var paySuffix = '';
    if (nextStatus === 'completed' && extra && extra.isPaid !== undefined) {
      paySuffix = extra.isPaid ? ' (Đã thu tiền)' : ' (Chưa thu tiền)';
    }
    commit(actorName, 'Cập nhật ' + orderId + ' -> ' + label + paySuffix);
  }

  function updateOrderDetails(orderId, patch) {
    var user = getCurrentUser();
    var actorName = user ? user.name : 'Hệ thống';
    var order = state.orders.find(function (o) {
      return o.id === orderId;
    });
    if (!order) return;
    Object.assign(order, patch);
    if (order.orderType === 'ship') {
      if (order.shipperId && order.status === 'waiting_shipper') {
        order.status = 'delivering';
      } else if (!order.shipperId && (order.status === 'delivering' || order.status === 'picked_up')) {
        order.status = 'waiting_shipper';
      }
    }
    commit(actorName, 'Chỉnh sửa thông tin đơn ' + orderId);
  }

  function deleteOrder(orderId) {
    var user = getCurrentUser();
    var actorName = user ? user.name : 'Hệ thống';
    state.orders = state.orders.filter(function (o) {
      return o.id !== orderId;
    });
    commit(actorName, 'Xoá đơn ' + orderId);
  }

  function resetDemoData() {
    var sb = getSupabaseConfig();
    var initial = window.AppSeedData.createInitialState(window.AppUtils.todayIso());
    if (sb) {
      initial.settings.supabaseUrl = sb.url;
      initial.settings.supabaseKey = sb.key;
    }
    initial.updatedAt = Date.now();
    state = initial;
    saveStateRaw(state);
    emit();
    pushRemote();
  }

  startSyncLoop();

  return {
    subscribe: subscribe,
    getState: getState,
    getSession: getSession,
    getCurrentUser: getCurrentUser,
    isAdminView: isAdminView,
    getActiveShift: getActiveShift,
    getUserShiftRole: getUserShiftRole,
    getActiveShiftStaff: getActiveShiftStaff,
    getActiveShiftShippers: getActiveShiftShippers,
    getSyncStatus: getSyncStatus,
    getShareSyncUrl: getShareSyncUrl,
    syncNow: syncNow,
    login: login,
    logout: logout,
    setTab: setTab,
    togglePreviewAsMember: togglePreviewAsMember,
    toggleSound: toggleSound,
    toggleNotify: toggleNotify,
    createOrder: createOrder,
    assignOrderShipper: assignOrderShipper,
    updateOrderStatus: updateOrderStatus,
    updateOrderDetails: updateOrderDetails,
    deleteOrder: deleteOrder,
    commit: commit,
    resetDemoData: resetDemoData
  };
})();
