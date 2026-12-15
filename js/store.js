window.AppStore = (function () {
  var STORAGE_KEY = 'gqtdd_pos_state_v2';
  var SESSION_KEY = 'gqtdd_pos_session_v2';
  var channel = typeof BroadcastChannel !== 'undefined' ? new BroadcastChannel('gqtdd_pos_sync') : null;

  var listeners = [];
  var state = loadState();
  var session = loadSession();

  function loadState() {
    try {
      var raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        var parsed = JSON.parse(raw);
        if (parsed && parsed.staff && parsed.products && parsed.orders) {
          return parsed;
        }
      }
    } catch (e) {
      // Fallback to seed data
    }
    var initial = window.AppSeedData.createInitialState(window.AppUtils.todayIso());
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

  function emit() {
    listeners.forEach(function (fn) {
      fn(state, session);
    });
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
    saveStateRaw(state);
    if (channel) {
      try {
        channel.postMessage({ type: 'state_updated' });
      } catch (e) {
        // Ignore
      }
    }
    emit();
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

    // Business rule: no Pha chế step!
    // New ship order from Trực đơn goes straight to waiting_shipper (unless scheduled).
    // New pickup order goes straight to counter_ready.
    var initialStatus = 'waiting_shipper';
    if (payload.scheduledTime) {
      initialStatus = 'scheduled';
    } else if (payload.orderType === 'pickup') {
      initialStatus = 'counter_ready';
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
      shipperId: '',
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
      initialStatus === 'waiting_shipper'
        ? 'chuyển thẳng sang Chờ shipper'
        : initialStatus === 'scheduled'
          ? 'lưu vào Đặt trước (' + newOrder.scheduledTime + ')'
          : 'chờ khách nhận tại quầy';
    var onBehalf = user && creatorStaff && user.id !== creatorStaff.id ? ' · nhập bởi ' + user.name : '';
    commit(actorName, 'Tạo đơn ' + orderId + ' (' + destText + ', VietQR)' + onBehalf);
    if (session.soundOn) window.AppUtils.playBeep();
    return newOrder;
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
    var initial = window.AppSeedData.createInitialState(window.AppUtils.todayIso());
    state = initial;
    saveStateRaw(state);
    emit();
  }

  return {
    subscribe: subscribe,
    getState: getState,
    getSession: getSession,
    getCurrentUser: getCurrentUser,
    isAdminView: isAdminView,
    getActiveShift: getActiveShift,
    getUserShiftRole: getUserShiftRole,
    getActiveShiftStaff: getActiveShiftStaff,
    login: login,
    logout: logout,
    setTab: setTab,
    togglePreviewAsMember: togglePreviewAsMember,
    toggleSound: toggleSound,
    toggleNotify: toggleNotify,
    createOrder: createOrder,
    updateOrderStatus: updateOrderStatus,
    updateOrderDetails: updateOrderDetails,
    deleteOrder: deleteOrder,
    commit: commit,
    resetDemoData: resetDemoData
  };
})();
