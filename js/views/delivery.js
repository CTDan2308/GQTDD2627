window.AppViews = window.AppViews || {};

window.AppViews.Delivery = (function () {
  var onlyMine = false;
  var completedSearch = '';
  var selectedShippers = {};

  function getActiveShiftShippers() {
    return window.AppStore.getActiveShiftShippers();
  }

  function canAssignShipper() {
    var user = window.AppStore.getCurrentUser();
    var isAdmin = window.AppStore.isAdminView();
    var shiftRole = user ? window.AppStore.getUserShiftRole(user.id) : 'off';
    return isAdmin || shiftRole === 'truong_ca' || shiftRole === 'truc_don';
  }

  function renderLaneCard(o, shippers, allowAssign) {
    var state = window.AppStore.getState();
    var user = window.AppStore.getCurrentUser();
    var utils = window.AppUtils;
    var esc = utils.esc;
    var ic = window.AppIcons.icon;
    var comboInfo = utils.calcOrderCombos(o);
    var total = utils.calcOrderTotal(o);
    var comboBadges = comboInfo.combos.length
      ? '<div class="row-gap" style="gap:4px">' +
        comboInfo.combos
          .map(function (c) {
            return '<span class="badge badge-green">' + c.qty + 'x ' + esc(c.name) + '</span>';
          })
          .join('') +
        '</div>'
      : '';

    var assigned = state.staff.find(function (s) {
      return s.id === o.shipperId;
    });

    var defaultShipperId = selectedShippers[o.id] || (shippers[0] ? shippers[0].id : '');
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

    var canActOnDelivering = allowAssign || !o.shipperId || (user && o.shipperId === user.id);

    var actionHtml = '';
    if (o.status === 'waiting_shipper') {
      if (allowAssign) {
        actionHtml =
          '<div style="display:flex;flex-direction:column;gap:8px;padding-top:8px;border-top:1px solid var(--border)">' +
          '<select class="select select-sm" data-pick-shipper="' + esc(o.id) + '">' + shipperOptions + '</select>' +
          '<div class="row-gap">' +
          '<button type="button" class="btn btn-sm btn-primary" style="flex:1" data-claim-order="' + esc(o.id) + '">' + ic('truck') + ' Phân công Shipper</button>' +
          '<button type="button" class="btn btn-sm btn-secondary" data-ship-qr="' + esc(o.id) + '" title="Xem mã VietQR">' + ic('qr') + '</button>' +
          '</div>' +
          '</div>';
      } else {
        actionHtml =
          '<div class="row-between" style="padding-top:8px;border-top:1px solid var(--border)">' +
          '<span class="badge badge-amber">Chờ Trực đơn phân công</span>' +
          '</div>';
      }
    } else if (o.status === 'delivering' || o.status === 'picked_up') {
      if (canActOnDelivering) {
        actionHtml =
          '<div style="display:flex;flex-direction:column;gap:6px;padding-top:8px;border-top:1px solid var(--border)">' +
          '<button type="button" class="btn btn-sm btn-green" style="width:100%" data-finish-paid="' + esc(o.id) + '">' + ic('check') + ' Đã giao hàng và thu tiền</button>' +
          '<button type="button" class="btn btn-sm btn-red" style="width:100%" data-finish-unpaid="' + esc(o.id) + '">' + ic('check') + ' Đã giao hàng và chưa thu tiền</button>' +
          '<div class="row-gap">' +
          '<button type="button" class="btn btn-sm btn-secondary" style="flex:1" data-ship-qr="' + esc(o.id) + '" title="Xem mã VietQR">' + ic('qr') + ' Mã VietQR</button>' +
          '<button type="button" class="btn btn-sm btn-danger-outline" data-return-order="' + esc(o.id) + '">Hoàn</button>' +
          '</div>' +
          '</div>';
      } else {
        actionHtml =
          '<div class="row-between" style="padding-top:8px;border-top:1px solid var(--border)">' +
          '<span class="badge">Đã phân cho ' + esc(assigned ? assigned.name : 'Shipper khác') + '</span>' +
          '</div>';
      }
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
      (utils.formatScheduledLabel(o.scheduledDate, o.scheduledTime)
        ? '<div class="badge badge-blue" style="width:fit-content;margin-top:4px">' + ic('clock') + ' Hẹn giao ' + esc(utils.formatScheduledLabel(o.scheduledDate, o.scheduledTime)) + '</div>'
        : '') +
      '</div>' +
      '<div style="font-size:12px;color:var(--text-secondary)">' + itemsSummary + '</div>' +
      comboBadges +
      '<div class="row-between">' +
      '<span class="muted" style="font-size:12px">Tổng thu</span>' +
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
    var allowAssign = canAssignShipper();

    var shipOrders = state.orders.filter(function (o) {
      if (o.orderType !== 'ship') return false;
      if (onlyMine && user) {
        if (!allowAssign) {
          if (o.shipperId !== user.id) return false;
        } else if (o.shipperId && o.shipperId !== user.id) {
          return false;
        }
      }
      return true;
    });

    var waiting = shipOrders.filter(function (o) { return o.status === 'waiting_shipper'; });
    var delivering = shipOrders.filter(function (o) { return o.status === 'delivering' || o.status === 'picked_up'; });
    var completedUnpaid = shipOrders.filter(function (o) { return o.status === 'completed' && !o.isPaid; });
    var completedPaid = shipOrders.filter(function (o) { return o.status === 'completed' && o.isPaid; });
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
      '<div class="card card-pad zone-card zone-teal" style="display:flex;flex-direction:column;gap:12px">' +
      '<div class="row-between">' +
      '<div>' +
      '<strong class="zone-title">Điều phối Giao hàng (Shipper)</strong>' +
      '<div class="muted" style="font-size:13px">' +
      (allowAssign
        ? 'Trực đơn phân công trực tiếp cho Shipper · Thanh toán qua VietQR'
        : 'Đơn hàng được Trực đơn phân công trực tiếp · Shipper chỉ xác nhận giao & thu tiền') +
      '</div>' +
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
      '<div class="card stat-card stat-coral"><div class="stat-label">Chờ phân công' + ic('clock') + '</div><div class="stat-value">' + waiting.length + '</div><div class="stat-meta">Mới từ Trực đơn</div></div>' +
      '<div class="card stat-card stat-amber"><div class="stat-label">Shipper đang đi' + ic('truck') + '</div><div class="stat-value">' + delivering.length + '</div><div class="stat-meta">Đang trên đường giao</div></div>' +
      '<button type="button" class="card stat-card stat-rose stat-card-btn" id="goto-unpaid-tab"><div class="stat-label">Chưa thu tiền' + ic('clock') + '</div><div class="stat-value" style="color:var(--red)">' + completedUnpaid.length + '</div><div class="stat-meta">Xem danh mục đơn chưa thu →</div></button>' +
      '<button type="button" class="card stat-card stat-green stat-card-btn stat-card-btn-green" id="goto-completed-tab"><div class="stat-label">Hoàn thành' + ic('check') + '</div><div class="stat-value" style="color:var(--green)">' + completedPaid.length + '</div><div class="stat-meta">Xem đơn đã hoàn thành →' + (returned.length ? ' · Hoàn: ' + returned.length : '') + '</div></button>' +
      '</div>' +

      '<div class="delivery-lanes">' +
      '<div class="lane lane-coral"><div class="lane-head"><span class="lane-title">Chờ phân Shipper</span><span class="badge badge-accent mono">' + waiting.length + '</span></div>' +
      (waiting.length ? waiting.map(function (o) { return renderLaneCard(o, shippers, allowAssign); }).join('') : '<p class="muted" style="font-size:13px">Chưa có đơn chờ phân công</p>') +
      '</div>' +

      '<div class="lane lane-amber"><div class="lane-head"><span class="lane-title">Đang giao</span><span class="badge badge-amber mono">' + delivering.length + '</span></div>' +
      (delivering.length ? delivering.map(function (o) { return renderLaneCard(o, shippers, allowAssign); }).join('') : '<p class="muted" style="font-size:13px">Trống</p>') +
      '</div>' +
      '</div>'
    );
  }

  function renderUnpaid() {
    var state = window.AppStore.getState();
    var user = window.AppStore.getCurrentUser();
    var utils = window.AppUtils;
    var esc = utils.esc;
    var ic = window.AppIcons.icon;

    var unpaidOrders = state.orders.filter(function (o) {
      if (o.orderType !== 'ship' || o.status !== 'completed' || o.isPaid) return false;
      if (onlyMine && user && o.shipperId && o.shipperId !== user.id) return false;
      return true;
    });

    var totalAmount = unpaidOrders.reduce(function (sum, o) {
      return sum + utils.calcOrderTotal(o);
    }, 0);

    var cardsHtml = unpaidOrders
      .map(function (o) {
        var sp = state.staff.find(function (s) { return s.id === o.shipperId; });
        var comboInfo = utils.calcOrderCombos(o);
        var total = utils.calcOrderTotal(o);
        var comboBadges = comboInfo.combos.length
          ? '<div class="row-gap" style="gap:4px">' +
            comboInfo.combos
              .map(function (c) {
                return '<span class="badge badge-green">' + c.qty + 'x ' + esc(c.name) + '</span>';
              })
              .join('') +
            '</div>'
          : '';
        var itemsSummary = o.items
          .map(function (it) {
            return '<span class="mono">' + it.qty + 'x</span> ' + esc(it.name);
          })
          .join(', ');

        return (
          '<div class="card card-compact" style="display:flex;flex-direction:column;gap:8px">' +
          '<div class="row-between">' +
          '<strong class="mono">' + esc(o.id) + '</strong>' +
          '<span class="mono" style="font-weight:600;color:var(--red)">' + utils.formatVnd(total) + '</span>' +
          '</div>' +
          '<div style="font-size:13px">' +
          '<div><strong>' + esc(o.customerName) + '</strong>' +
          (o.customerPhone ? ' · <span class="mono muted">' + esc(o.customerPhone) + '</span>' : '') + '</div>' +
          '<div class="secondary" style="margin-top:2px">' + ic('mapPin') + ' ' + esc(o.address || 'Chưa có địa chỉ') + '</div>' +
          '</div>' +
          '<div style="font-size:12px;color:var(--text-secondary)">' + itemsSummary + '</div>' +
          comboBadges +
          '<div class="row-between">' +
          '<span class="badge badge-red">Đã giao · Chưa thu tiền</span>' +
          '<span class="mono muted" style="font-size:12px">' + utils.formatVnd(o.shipFee) + ' ship</span>' +
          '</div>' +
          '<div class="muted" style="font-size:12px">' +
          (sp ? 'Shipper: <strong>' + esc(sp.name) + '</strong>' : 'Đã giao') +
          ' · ' + esc(o.time) + ' · ' + esc(o.date) +
          '</div>' +
          '<div class="row-gap" style="padding-top:8px;border-top:1px solid var(--border);margin-top:auto">' +
          '<button type="button" class="btn btn-sm btn-green" style="flex:1" data-mark-paid="' + esc(o.id) + '">' + ic('check') + ' Đã thu</button>' +
          '<button type="button" class="btn btn-sm btn-secondary" data-ship-qr="' + esc(o.id) + '" title="Xem mã VietQR">' + ic('qr') + ' Mã VietQR</button>' +
          '</div>' +
          '</div>'
        );
      })
      .join('');

    return (
      '<div class="card card-pad zone-card zone-rose" style="display:flex;flex-direction:column;gap:12px">' +
      '<div class="row-between">' +
      '<div>' +
      '<strong class="zone-title">Những đơn hàng chưa thu tiền</strong>' +
      '<div class="muted" style="font-size:13px">Đơn đã giao thành công nhưng khách chưa thanh toán · Bấm «Đã thu» sau khi nhận tiền</div>' +
      '</div>' +
      '<div class="row-gap">' +
      '<button type="button" class="chip ' + (onlyMine ? 'active' : '') + '" id="toggle-mine-unpaid">' +
      ic('users') + (onlyMine ? ' Đang lọc: Đơn của tôi' : ' Tất cả đơn chưa thu') +
      '</button>' +
      '<button type="button" class="btn btn-sm btn-secondary" id="back-to-delivery">' + ic('truck') + ' Về Giao hàng</button>' +
      '</div>' +
      '</div>' +
      '<div class="grid-2">' +
      '<div class="card stat-card stat-rose"><div class="stat-label">Số đơn chưa thu tiền' + ic('clock') + '</div><div class="stat-value" style="color:var(--red)">' + unpaidOrders.length + '</div><div class="stat-meta">Cần đối soát thu tiền</div></div>' +
      '<div class="card stat-card stat-amber"><div class="stat-label">Tổng tiền cần thu' + ic('qr') + '</div><div class="stat-value mono" style="color:var(--red)">' + utils.formatVnd(totalAmount) + '</div><div class="stat-meta">Thanh toán qua VietQR / Chuyển khoản</div></div>' +
      '</div>' +
      '</div>' +

      (unpaidOrders.length
        ? '<div class="grid-3">' + cardsHtml + '</div>'
        : '<div class="card card-pad" style="text-align:center;padding:36px 20px">' +
          '<p class="muted" style="margin:0 0 12px">Hiện không có đơn hàng nào chưa thu tiền.</p>' +
          '<button type="button" class="btn btn-sm btn-primary" id="empty-back-delivery">' + ic('truck') + ' Quay lại Giao hàng</button>' +
          '</div>')
    );
  }

  function renderCompleted() {
    var state = window.AppStore.getState();
    var user = window.AppStore.getCurrentUser();
    var isAdmin = window.AppStore.isAdminView();
    var shiftRole = user ? window.AppStore.getUserShiftRole(user.id) : 'off';
    var isShipperOnly = !isAdmin && shiftRole === 'shipper';
    var utils = window.AppUtils;
    var esc = utils.esc;
    var ic = window.AppIcons.icon;

    var q = completedSearch.trim().toLowerCase();
    var completedOrders = state.orders.filter(function (o) {
      if (o.status !== 'completed' || !o.isPaid) return false;
      if (isShipperOnly && o.orderType !== 'ship') return false;
      if (onlyMine && user) {
        if (o.orderType === 'ship') {
          if (o.shipperId && o.shipperId !== user.id) return false;
        } else if (o.createdBy !== user.id) {
          return false;
        }
      }
      if (q) {
        var sp = state.staff.find(function (s) { return s.id === o.shipperId; });
        var hay = (o.id + ' ' + o.customerName + ' ' + o.customerPhone + ' ' + o.address + ' ' + (sp ? sp.name : '')).toLowerCase();
        if (hay.indexOf(q) === -1) return false;
      }
      return true;
    });

    var cardsHtml = completedOrders
      .map(function (o) {
        var sp = state.staff.find(function (s) { return s.id === o.shipperId; });
        var creator = state.staff.find(function (s) { return s.id === o.createdBy; });
        var comboInfo = utils.calcOrderCombos(o);
        var total = utils.calcOrderTotal(o);
        var comboBadges = comboInfo.combos.length
          ? '<div class="row-gap" style="gap:4px">' +
            comboInfo.combos
              .map(function (c) {
                return '<span class="badge badge-green">' + c.qty + 'x ' + esc(c.name) + '</span>';
              })
              .join('') +
            '</div>'
          : '';
        var itemsSummary = o.items
          .map(function (it) {
            return '<span class="mono">' + it.qty + 'x</span> ' + esc(it.name);
          })
          .join(', ');

        return (
          '<div class="card card-compact" style="display:flex;flex-direction:column;gap:8px">' +
          '<div class="row-between">' +
          '<strong class="mono">' + esc(o.id) + '</strong>' +
          '<span class="mono" style="font-weight:600;color:var(--green)">' + utils.formatVnd(total) + '</span>' +
          '</div>' +
          '<div style="font-size:13px">' +
          '<div><strong>' + esc(o.customerName) + '</strong>' +
          (o.customerPhone ? ' · <span class="mono muted">' + esc(o.customerPhone) + '</span>' : '') + '</div>' +
          (o.orderType === 'ship'
            ? '<div class="secondary" style="margin-top:2px">' + ic('mapPin') + ' ' + esc(o.address || 'Chưa có địa chỉ') + '</div>'
            : '<div class="secondary" style="margin-top:2px">' + ic('store') + ' Nhận tại quầy</div>') +
          '</div>' +
          '<div style="font-size:12px;color:var(--text-secondary)">' + itemsSummary + '</div>' +
          comboBadges +
          '<div class="row-between">' +
          '<div class="row-gap">' +
          '<span class="badge badge-green">Đã thu tiền</span>' +
          '<span class="badge">' + (o.orderType === 'ship' ? 'Giao hàng' : 'Tại chỗ') + '</span>' +
          '</div>' +
          (o.orderType === 'ship' ? '<span class="mono muted" style="font-size:12px">' + utils.formatVnd(o.shipFee) + ' ship</span>' : '') +
          '</div>' +
          '<div class="muted" style="font-size:12px;margin-top:auto">' +
          (o.orderType === 'ship'
            ? (sp ? 'Shipper: <strong>' + esc(sp.name) + '</strong>' : 'Hoàn thành')
            : (creator ? 'Trực đơn: <strong>' + esc(creator.name) + '</strong>' : 'Hoàn thành')) +
          ' · ' + esc(o.time) + ' · ' + esc(o.date) +
          '</div>' +
          '</div>'
        );
      })
      .join('');

    return (
      '<div class="card card-pad zone-card zone-green" style="display:flex;flex-direction:column;gap:12px">' +
      '<div class="row-between">' +
      '<div>' +
      '<strong class="zone-title">Những đơn hàng đã hoàn thành</strong>' +
      '<div class="muted" style="font-size:13px">Tổng hợp toàn bộ đơn hàng đã giao thành công và đã xác nhận thu tiền</div>' +
      '</div>' +
      '<div class="row-gap">' +
      '<input id="completed-search" class="input input-sm search-input" placeholder="Tìm mã đơn, khách, SĐT" value="' + esc(completedSearch) + '" />' +
      '<button type="button" class="chip ' + (onlyMine ? 'active' : '') + '" id="toggle-mine-completed">' +
      ic('users') + (onlyMine ? ' Đang lọc: Đơn của tôi' : ' Tất cả đơn hoàn thành') +
      '</button>' +
      '<button type="button" class="btn btn-sm btn-secondary" id="completed-back-delivery">' + ic('truck') + ' Về Giao hàng</button>' +
      '</div>' +
      '</div>' +
      '</div>' +

      (completedOrders.length
        ? '<div class="grid-3">' + cardsHtml + '</div>'
        : '<div class="card card-pad" style="text-align:center;padding:36px 20px">' +
          '<p class="muted" style="margin:0 0 12px">Chưa có đơn hàng hoàn thành nào phù hợp.</p>' +
          '<button type="button" class="btn btn-sm btn-primary" id="empty-completed-back">' + ic('truck') + ' Quay lại Giao hàng</button>' +
          '</div>')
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

    var gotoUnpaid = root.querySelector('#goto-unpaid-tab');
    if (gotoUnpaid) {
      gotoUnpaid.addEventListener('click', function () {
        window.AppStore.setTab('unpaid');
      });
    }

    var gotoCompleted = root.querySelector('#goto-completed-tab');
    if (gotoCompleted) {
      gotoCompleted.addEventListener('click', function () {
        window.AppStore.setTab('completed');
      });
    }

    root.querySelectorAll('[data-pick-shipper]').forEach(function (sel) {
      sel.addEventListener('change', function (e) {
        selectedShippers[sel.getAttribute('data-pick-shipper')] = e.target.value;
      });
    });

    root.querySelectorAll('[data-claim-order]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        if (!canAssignShipper()) {
          window.AppMain.toast('Chỉ Trực đơn / Trưởng ca / Admin mới được phân công Shipper');
          return;
        }
        var id = btn.getAttribute('data-claim-order');
        var shipperId = selectedShippers[id] || '';
        if (!shipperId) {
          window.AppMain.toast('Vui lòng chọn shipper để phân công');
          return;
        }
        window.AppStore.assignOrderShipper(id, shipperId);
        var sp = window.AppStore.getState().staff.find(function (s) { return s.id === shipperId; });
        window.AppMain.toast('Đã phân công ' + (sp ? sp.name : 'Shipper') + ' giao đơn ' + id);
      });
    });

    root.querySelectorAll('[data-finish-paid]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var id = btn.getAttribute('data-finish-paid');
        window.AppStore.updateOrderStatus(id, 'completed', { isPaid: true });
        window.AppMain.toast('Đã giao đơn ' + id + ' và xác nhận thu tiền');
      });
    });

    root.querySelectorAll('[data-finish-unpaid]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var id = btn.getAttribute('data-finish-unpaid');
        window.AppStore.updateOrderStatus(id, 'completed', { isPaid: false });
        window.AppMain.toast('Đã chuyển đơn ' + id + ' sang mục Đơn chưa thu tiền');
      });
    });

    root.querySelectorAll('[data-return-order]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        window.AppStore.updateOrderStatus(btn.getAttribute('data-return-order'), 'returned');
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

  function bindUnpaid(root) {
    var mineBtn = root.querySelector('#toggle-mine-unpaid');
    if (mineBtn) {
      mineBtn.addEventListener('click', function () {
        onlyMine = !onlyMine;
        window.AppMain.render();
      });
    }

    ['#back-to-delivery', '#empty-back-delivery'].forEach(function (sel) {
      var btn = root.querySelector(sel);
      if (btn) {
        btn.addEventListener('click', function () {
          window.AppStore.setTab('delivery');
        });
      }
    });

    root.querySelectorAll('[data-mark-paid]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var id = btn.getAttribute('data-mark-paid');
        window.AppStore.updateOrderStatus(id, 'completed', { isPaid: true });
        window.AppMain.toast('Đã xác nhận thu tiền đơn ' + id);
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

  function bindCompleted(root) {
    var searchInput = root.querySelector('#completed-search');
    if (searchInput) {
      searchInput.addEventListener('input', function (e) {
        completedSearch = e.target.value;
        if (!e.isComposing) window.AppMain.render();
      });
      searchInput.addEventListener('compositionend', function (e) {
        completedSearch = e.target.value;
        window.AppMain.render();
      });
    }

    var mineBtn = root.querySelector('#toggle-mine-completed');
    if (mineBtn) {
      mineBtn.addEventListener('click', function () {
        onlyMine = !onlyMine;
        window.AppMain.render();
      });
    }

    ['#completed-back-delivery', '#empty-completed-back'].forEach(function (sel) {
      var btn = root.querySelector(sel);
      if (btn) {
        btn.addEventListener('click', function () {
          window.AppStore.setTab('delivery');
        });
      }
    });
  }

  return {
    render: render,
    bind: bind,
    renderUnpaid: renderUnpaid,
    bindUnpaid: bindUnpaid,
    renderCompleted: renderCompleted,
    bindCompleted: bindCompleted
  };
})();
