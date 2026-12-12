window.AppViews = window.AppViews || {};

window.AppViews.Delivery = (function () {
  var onlyMine = false;
  var selectedShippers = {};

  function getActiveShiftShippers() {
    var state = window.AppStore.getState();
    var today = window.AppUtils.todayIso();
    var shift = window.AppStore.getActiveShift();
    var dayMap = (state.schedule && state.schedule[today]) || {};
    var ids = (dayMap[shift.id] && dayMap[shift.id].shipper) || [];
    var scheduled = state.staff.filter(function (s) {
      return s.active && ids.indexOf(s.id) !== -1;
    });
    if (scheduled.length) return scheduled;
    return state.staff.filter(function (s) {
      return s.active && !s.isAdmin;
    });
  }

  function renderLaneCard(o, shippers) {
    var state = window.AppStore.getState();
    var user = window.AppStore.getCurrentUser();
    var utils = window.AppUtils;
    var esc = utils.esc;
    var ic = window.AppIcons.icon;
    var total = utils.calcOrderTotal(o);

    var assigned = state.staff.find(function (s) {
      return s.id === o.shipperId;
    });

    var defaultShipperId = selectedShippers[o.id] || (user && shippers.some(function (s) { return s.id === user.id; }) ? user.id : (shippers[0] ? shippers[0].id : ''));
    selectedShippers[o.id] = defaultShipperId;

    var shipperOptions = shippers
      .map(function (s) {
        return '<option value="' + esc(s.id) + '"' + (s.id === defaultShipperId ? ' selected' : '') + '>' + esc(s.name) + '</option>';
      })
      .join('');

    var itemsSummary = o.items
      .map(function (it) {
        return '<span class="mono">' + it.qty + 'x</span> ' + esc(it.name);
      })
      .join(', ');

    var actionHtml = '';
    if (o.status === 'waiting_shipper') {
      actionHtml =
        '<div style="display:flex;flex-direction:column;gap:8px;padding-top:8px;border-top:1px solid var(--border)">' +
        '<select class="select select-sm" data-pick-shipper="' + esc(o.id) + '">' + shipperOptions + '</select>' +
        '<div class="row-gap">' +
        '<button type="button" class="btn btn-sm btn-primary" style="flex:1" data-claim-order="' + esc(o.id) + '">' + ic('check') + ' Nhận giao đơn</button>' +
        '<button type="button" class="btn btn-sm btn-secondary" data-ship-qr="' + esc(o.id) + '" title="Xem mã VietQR">' + ic('qr') + '</button>' +
        '</div>' +
        '</div>';
    } else if (o.status === 'picked_up') {
      actionHtml =
        '<div class="row-gap" style="padding-top:8px;border-top:1px solid var(--border)">' +
        '<button type="button" class="btn btn-sm btn-primary" style="flex:1" data-start-deliver="' + esc(o.id) + '">' + ic('truck') + ' Bắt đầu giao</button>' +
        '<button type="button" class="btn btn-sm btn-secondary" data-ship-qr="' + esc(o.id) + '" title="Xem mã VietQR">' + ic('qr') + '</button>' +
        '</div>';
    } else if (o.status === 'delivering') {
      actionHtml =
        '<div class="row-gap" style="padding-top:8px;border-top:1px solid var(--border)">' +
        '<button type="button" class="btn btn-sm btn-green" style="flex:1" data-finish-deliver="' + esc(o.id) + '">' + ic('check') + ' Đã giao xong</button>' +
        '<button type="button" class="btn btn-sm btn-secondary" data-ship-qr="' + esc(o.id) + '" title="Xem mã VietQR">' + ic('qr') + '</button>' +
        '<button type="button" class="btn btn-sm btn-danger-outline" data-return-order="' + esc(o.id) + '">Hoàn</button>' +
        '</div>';
    }

    return (
      '<div class="card card-compact" style="display:flex;flex-direction:column;gap:8px">' +
      '<div class="row-between">' +
      '<strong class="mono">' + esc(o.id) + '</strong>' +
      '<span class="mono muted" style="font-size:12px">' + esc(o.time) + '</span>' +
      '</div>' +
      '<div style="font-size:13px">' +
      '<div><strong>' + esc(o.customerName) + '</strong>' +
      (o.customerPhone ? ' · <span class="mono muted">' + esc(o.customerPhone) + '</span>' : '') + '</div>' +
      '<div class="secondary" style="margin-top:2px">' + ic('mapPin') + ' ' + esc(o.address || 'Chưa có địa chỉ') + '</div>' +
      (o.pickupPoint ? '<div class="muted" style="font-size:12px">Lấy hàng: ' + esc(o.pickupPoint) + '</div>' : '') +
      '</div>' +
      '<div style="font-size:12px;color:var(--text-secondary)">' + itemsSummary + '</div>' +
      '<div class="row-between">' +
      '<button type="button" class="badge ' + (o.isPaid ? 'badge-green' : 'badge-amber') + '" data-ship-paid="' + esc(o.id) + '">' +
      (o.isPaid ? 'Đã thu VietQR' : 'Chưa thu VietQR') +
      '</button>' +
      '<span class="mono" style="font-weight:600">' + utils.formatVnd(total) + '</span>' +
      '</div>' +
      (assigned ? '<div class="muted" style="font-size:12px">Shipper: <strong>' + esc(assigned.name) + '</strong></div>' : '') +
      actionHtml +
      '</div>'
    );
  }

  function render() {
    var state = window.AppStore.getState();
    var user = window.AppStore.getCurrentUser();
    var utils = window.AppUtils;
    var esc = utils.esc;
    var ic = window.AppIcons.icon;
    var shift = window.AppStore.getActiveShift();
    var shippers = getActiveShiftShippers();

    var shipOrders = state.orders.filter(function (o) {
      if (o.orderType !== 'ship') return false;
      if (onlyMine && user && o.shipperId && o.shipperId !== user.id) return false;
      return true;
    });

    var waiting = shipOrders.filter(function (o) { return o.status === 'waiting_shipper'; });
    var pickedUp = shipOrders.filter(function (o) { return o.status === 'picked_up'; });
    var delivering = shipOrders.filter(function (o) { return o.status === 'delivering'; });
    var completed = shipOrders.filter(function (o) { return o.status === 'completed'; });
    var returned = shipOrders.filter(function (o) { return o.status === 'returned'; });

    var loadCards = shippers
      .map(function (s) {
        var activeCount = state.orders.filter(function (o) {
          return o.shipperId === s.id && (o.status === 'picked_up' || o.status === 'delivering');
        }).length;
        return (
          '<div class="badge" style="height:32px;padding:0 12px">' +
          '<span>' + esc(s.name) + '</span>' +
          '<strong class="mono" style="color:var(--accent-hover)">' + activeCount + ' đang giao</strong>' +
          '</div>'
        );
      })
      .join('');

    return (
      '<div class="card card-pad" style="display:flex;flex-direction:column;gap:12px">' +
      '<div class="row-between">' +
      '<div>' +
      '<strong style="font-size:15px">Điều phối Giao hàng (Shipper)</strong>' +
      '<div class="muted" style="font-size:13px">Đơn từ Trực đơn chuyển thẳng vào cột Chờ shipper · Thanh toán qua VietQR</div>' +
      '</div>' +
      '<div class="row-gap">' +
      '<span class="badge badge-blue">' + ic('clock') + ' ' + esc(shift.name) + ' (' + esc(shift.start) + ' - ' + esc(shift.end) + ')</span>' +
      '<button type="button" class="chip ' + (onlyMine ? 'active' : '') + '" id="toggle-mine-ship">' +
      ic('users') + (onlyMine ? ' Đang lọc: Đơn của tôi' : ' Tất cả đơn giao') +
      '</button>' +
      '</div>' +
      '</div>' +
      '<div class="row-gap">' +
      '<span class="muted" style="font-size:12px">Shipper trong ca (' + shippers.length + '):</span>' +
      (loadCards || '<span class="badge badge-amber">Chưa phân công shipper cho ca này</span>') +
      '</div>' +
      '</div>' +

      '<div class="grid-4">' +
      '<div class="card stat-card"><div class="stat-label">Chờ phân công' + ic('clock') + '</div><div class="stat-value">' + waiting.length + '</div><div class="stat-meta">Mới từ Trực đơn</div></div>' +
      '<div class="card stat-card"><div class="stat-label">Shipper đang đi' + ic('truck') + '</div><div class="stat-value">' + (pickedUp.length + delivering.length) + '</div><div class="stat-meta">Đã lấy & đang giao</div></div>' +
      '<div class="card stat-card"><div class="stat-label">Đã giao xong' + ic('check') + '</div><div class="stat-value">' + completed.length + '</div><div class="stat-meta">Hoàn thành</div></div>' +
      '<div class="card stat-card"><div class="stat-label">Hoàn hàng' + ic('x') + '</div><div class="stat-value">' + returned.length + '</div><div class="stat-meta">Giao không thành công</div></div>' +
      '</div>' +

      '<div class="delivery-lanes">' +
      '<div class="lane"><div class="lane-head"><span class="lane-title">Chờ shipper</span><span class="badge badge-accent mono">' + waiting.length + '</span></div>' +
      (waiting.length ? waiting.map(function (o) { return renderLaneCard(o, shippers); }).join('') : '<p class="muted" style="font-size:13px">Chưa có đơn chờ</p>') +
      '</div>' +

      '<div class="lane"><div class="lane-head"><span class="lane-title">Đã lấy hàng</span><span class="badge badge-blue mono">' + pickedUp.length + '</span></div>' +
      (pickedUp.length ? pickedUp.map(function (o) { return renderLaneCard(o, shippers); }).join('') : '<p class="muted" style="font-size:13px">Trống</p>') +
      '</div>' +

      '<div class="lane"><div class="lane-head"><span class="lane-title">Đang giao</span><span class="badge badge-amber mono">' + delivering.length + '</span></div>' +
      (delivering.length ? delivering.map(function (o) { return renderLaneCard(o, shippers); }).join('') : '<p class="muted" style="font-size:13px">Trống</p>') +
      '</div>' +

      '<div class="lane"><div class="lane-head"><span class="lane-title">Hoàn thành</span><span class="badge badge-green mono">' + completed.length + '</span></div>' +
      (completed.slice(0, 12).map(function (o) {
        var sp = state.staff.find(function (s) { return s.id === o.shipperId; });
        return (
          '<div class="card card-compact" style="display:flex;flex-direction:column;gap:4px">' +
          '<div class="row-between"><strong class="mono">' + esc(o.id) + '</strong><span class="mono secondary">' + utils.formatVnd(o.shipFee) + ' ship</span></div>' +
          '<div style="font-size:13px">' + esc(o.customerName) + '</div>' +
          '<div class="muted" style="font-size:12px">' + (sp ? 'Shipper: ' + esc(utils.shortName(sp.name)) : 'Hoàn thành') + ' · ' + esc(o.date) + '</div>' +
          '</div>'
        );
      }).join('') || '<p class="muted" style="font-size:13px">Trống</p>') +
      '</div>' +
      '</div>'
    );
  }

  function bind(root) {
    var mineBtn = root.querySelector('#toggle-mine-ship');
    if (mineBtn) {
      mineBtn.addEventListener('click', function () {
        onlyMine = !onlyMine;
        window.AppMain.render();
      });
    }

    root.querySelectorAll('[data-pick-shipper]').forEach(function (sel) {
      sel.addEventListener('change', function (e) {
        selectedShippers[sel.getAttribute('data-pick-shipper')] = e.target.value;
      });
    });

    root.querySelectorAll('[data-claim-order]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var id = btn.getAttribute('data-claim-order');
        var shipperId = selectedShippers[id] || '';
        if (!shipperId) {
          window.AppMain.toast('Vui lòng chọn shipper nhận đơn');
          return;
        }
        window.AppStore.updateOrderStatus(id, 'picked_up', { shipperId: shipperId });
        window.AppMain.toast('Shipper đã nhận đơn ' + id);
      });
    });

    root.querySelectorAll('[data-start-deliver]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        window.AppStore.updateOrderStatus(btn.getAttribute('data-start-deliver'), 'delivering');
      });
    });

    root.querySelectorAll('[data-finish-deliver]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        window.AppStore.updateOrderStatus(btn.getAttribute('data-finish-deliver'), 'completed');
        window.AppMain.toast('Đã hoàn thành giao đơn');
      });
    });

    root.querySelectorAll('[data-return-order]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        window.AppStore.updateOrderStatus(btn.getAttribute('data-return-order'), 'returned');
      });
    });

    root.querySelectorAll('[data-ship-paid]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var id = btn.getAttribute('data-ship-paid');
        var o = window.AppStore.getState().orders.find(function (x) { return x.id === id; });
        if (o) window.AppStore.updateOrderStatus(id, o.status, { isPaid: !o.isPaid });
      });
    });

    root.querySelectorAll('[data-ship-qr]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var id = btn.getAttribute('data-ship-qr');
        var o = window.AppStore.getState().orders.find(function (x) { return x.id === id; });
        if (o) {
          window.AppMain.openQrModal({
            title: 'Thu hộ VietQR · ' + o.id,
            amount: window.AppUtils.calcOrderTotal(o),
            addInfo: o.id + ' ' + o.customerName
          });
        }
      });
    });
  }

  return { render: render, bind: bind };
})();
