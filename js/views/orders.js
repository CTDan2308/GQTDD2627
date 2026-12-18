window.AppViews = window.AppViews || {};

window.AppViews.Orders = (function () {
  var draft = {
    customerName: '',
    customerPhone: '',
    createdBy: '',
    kpiStaffId: '',
    orderType: 'ship',
    address: '',
    shipFee: 0,
    shipperId: '',
    scheduledDate: '',
    scheduledTime: '',
    discountType: 'amount',
    discountValue: 0,
    isPaid: false,
    note: '',
    items: []
  };

  var lastUserId = null;
  var catalogSearch = '';
  var activeCategory = 'all';
  var queueTab = 'active';
  var queueFilter = 'all';
  var queueSearch = '';
  var splitLeftPct = 56;
  var editingOrderId = null;
  var submitting = false;

  function ensureDraftDefaults() {
    var user = window.AppStore.getCurrentUser();
    var state = window.AppStore.getState();
    var shiftInfo = window.AppStore.getActiveShiftStaff();

    if (user && user.id !== lastUserId) {
      lastUserId = user.id;
      draft.createdBy = '';
      draft.kpiStaffId = user.id;
    }

    var creatorValid = shiftInfo.entries.some(function (e) {
      return e.staff.id === draft.createdBy;
    });
    if (!creatorValid) {
      var userInShift = user && shiftInfo.entries.some(function (e) {
        return e.staff.id === user.id;
      });
      if (userInShift) {
        draft.createdBy = user.id;
      } else if (shiftInfo.entries.length) {
        draft.createdBy = shiftInfo.entries[0].staff.id;
      } else {
        draft.createdBy = user ? user.id : '';
      }
    }

    if (!draft.kpiStaffId && user) {
      draft.kpiStaffId = user.id;
    }
  }

  function addItem(productId) {
    var state = window.AppStore.getState();
    var prod = state.products.find(function (p) {
      return p.id === productId;
    });
    if (!prod || prod.stock <= 0) return;

    var existing = draft.items.find(function (it) {
      return it.productId === productId;
    });
    if (existing) {
      if (existing.qty < prod.stock) existing.qty += 1;
    } else {
      draft.items.push({
        productId: prod.id,
        name: prod.name,
        price: prod.price,
        qty: 1,
        note: ''
      });
    }
    window.AppMain.render();
  }

  function changeItemQty(productId, delta) {
    var state = window.AppStore.getState();
    var prod = state.products.find(function (p) {
      return p.id === productId;
    });
    var idx = draft.items.findIndex(function (it) {
      return it.productId === productId;
    });
    if (idx === -1) return;
    var nextQty = draft.items[idx].qty + delta;
    if (nextQty <= 0) {
      draft.items.splice(idx, 1);
    } else {
      var maxStock = prod ? prod.stock : nextQty;
      draft.items[idx].qty = Math.min(nextQty, maxStock);
    }
    window.AppMain.render();
  }

  function clearDraft() {
    var user = window.AppStore.getCurrentUser();
    var state = window.AppStore.getState();
    draft = {
      customerName: '',
      customerPhone: '',
      createdBy: '',
      kpiStaffId: user ? user.id : '',
      orderType: 'ship',
      address: '',
      shipFee: 0,
      shipperId: '',
      scheduledDate: '',
      scheduledTime: '',
      discountType: 'amount',
      discountValue: 0,
      isPaid: false,
      note: '',
      items: []
    };
    ensureDraftDefaults();
  }

  function submitOrder() {
    if (!draft.customerName.trim()) {
      window.AppMain.toast('Vui lòng nhập tên khách hàng');
      return;
    }
    if (!draft.items.length) {
      window.AppMain.toast('Vui lòng chọn ít nhất 1 sản phẩm');
      return;
    }
    if (draft.orderType === 'ship' && !draft.address.trim()) {
      window.AppMain.toast('Vui lòng nhập địa chỉ giao hàng cho Shipper');
      return;
    }

    if (submitting) return;
    submitting = true;
    window.AppMain.render();
    // Chờ database cấp mã đơn; lỗi thì giữ nguyên giỏ hàng để bấm lại.
    window.AppStore.createOrder(draft)
      .then(function (created) {
        var sp = created.shipperId
          ? window.AppStore.getState().staff.find(function (s) { return s.id === created.shipperId; })
          : null;
        clearDraft();
        var msg =
          created.status === 'delivering' && sp
            ? 'Đã tạo ' + created.id + ' và phân công Shipper ' + sp.name
            : created.status === 'waiting_shipper'
              ? 'Đã tạo ' + created.id + ' (chờ phân công Shipper)'
              : created.status === 'scheduled'
                ? 'Đã lưu đơn đặt trước ' + created.id
                : 'Đã tạo đơn tại chỗ ' + created.id;
        window.AppMain.toast(msg);
      })
      .catch(function (err) {
        window.AppMain.toast('Chưa tạo được đơn (giỏ hàng vẫn giữ nguyên): ' + (err.message || err));
      })
      .then(function () {
        submitting = false;
        window.AppMain.render();
      });
  }

  function renderOrderCard(o) {
    var state = window.AppStore.getState();
    var utils = window.AppUtils;
    var esc = utils.esc;
    var ic = window.AppIcons.icon;
    var isAdmin = window.AppStore.isAdminView();
    var meta = utils.statusMeta(o.status);
    var comboInfo = utils.calcOrderCombos(o);
    var total = utils.calcOrderTotal(o);

    var creatorStaff = state.staff.find(function (s) {
      return s.id === o.createdBy;
    });
    var kpiStaff = state.staff.find(function (s) {
      return s.id === o.kpiStaffId;
    });
    var shipperStaff = state.staff.find(function (s) {
      return s.id === o.shipperId;
    });

    var shippers = window.AppStore.getActiveShiftShippers();
    var canAssignInline = o.orderType === 'ship' && ['waiting_shipper', 'scheduled', 'delivering', 'picked_up'].indexOf(o.status) !== -1;
    var assignOptions =
      '<option value="">-- Chưa phân Shipper --</option>' +
      shippers
        .map(function (s) {
          var activeCount = state.orders.filter(function (ord) {
            return ord.shipperId === s.id && (ord.status === 'delivering' || ord.status === 'picked_up');
          }).length;
          return (
            '<option value="' + esc(s.id) + '"' + (o.shipperId === s.id ? ' selected' : '') + '>' +
            esc(s.name) + ' (' + activeCount + ' đang giao)' +
            '</option>'
          );
        })
        .join('');
    if (o.shipperId && !shippers.some(function (s) { return s.id === o.shipperId; }) && shipperStaff) {
      assignOptions += '<option value="' + esc(shipperStaff.id) + '" selected>' + esc(shipperStaff.name) + '</option>';
    }

    var itemsHtml = o.items
      .map(function (it) {
        return (
          '<div class="row-between" style="font-size:13px">' +
          '<span><strong class="mono">' + it.qty + 'x</strong> ' + esc(it.name) +
          (it.note ? ' <span class="muted">(' + esc(it.note) + ')</span>' : '') +
          '</span>' +
          '<span class="mono secondary">' + utils.formatVnd(it.price * it.qty) + '</span>' +
          '</div>'
        );
      })
      .join('');

    return (
      '<div class="queue-card status-' + esc(o.status) + '">' +
      '<div class="row-between">' +
      '<div class="row-gap">' +
      '<strong class="mono" style="font-size:14px">' + esc(o.id) + '</strong>' +
      '<span class="badge ' + meta.cls + '"><span class="status-dot"></span>' + esc(meta.label) + '</span>' +
      '<span class="badge">' + ic(o.orderType === 'ship' ? 'truck' : 'store') +
      (o.orderType === 'ship' ? 'Shipper' : 'Tại chỗ') + '</span>' +
      '</div>' +
      '<span class="mono muted" style="font-size:12px">' + esc(o.time) + '</span>' +
      '</div>' +
      '<div style="font-size:13px;display:flex;flex-direction:column;gap:4px">' +
      '<div><strong>' + esc(o.customerName) + '</strong>' +
      (o.customerPhone ? ' <span class="mono muted">· ' + esc(o.customerPhone) + '</span>' : '') +
      '</div>' +
      (o.orderType === 'ship'
        ? '<div class="secondary">' + ic('mapPin') + ' Giao tới: ' + esc(o.address || 'Chưa ghi địa chỉ') + '</div>'
        : '<div class="secondary">' + ic('store') + ' Nhận tại quầy</div>') +
      (utils.formatScheduledLabel(o.scheduledDate, o.scheduledTime)
        ? '<div class="badge badge-blue" style="width:fit-content">' + ic('clock') + ' Hẹn giao ' + esc(utils.formatScheduledLabel(o.scheduledDate, o.scheduledTime)) + '</div>'
        : '') +
      (o.note ? '<div class="muted">Ghi chú: ' + esc(o.note) + '</div>' : '') +
      '</div>' +
      '<div style="padding:10px 12px;background:var(--surface-subtle);border:1px solid var(--border);border-radius:var(--radius-md);display:flex;flex-direction:column;gap:4px">' +
      itemsHtml +
      (comboInfo.combos.length
        ? '<div class="combo-order-summary">' +
          comboInfo.combos
            .map(function (c) {
              return (
                '<div class="row-between" style="font-size:12px">' +
                '<span class="combo-tag">' + c.qty + 'x ' + esc(c.name) + ' (' + utils.formatVnd(c.unitPrice) + ')</span>' +
                '<span class="mono" style="color:var(--green);font-weight:600">-' + utils.formatVnd(c.savings) + '</span>' +
                '</div>'
              );
            })
            .join('') +
          '</div>'
        : '') +
      (o.shipFee > 0 && o.orderType === 'ship'
        ? '<div class="row-between muted" style="font-size:12px;padding-top:4px;border-top:1px dashed var(--border)"><span>Phí ship</span><span class="mono">' + utils.formatVnd(o.shipFee) + '</span></div>'
        : '') +
      '</div>' +
      '<div class="row-between">' +
      '<div class="row-gap">' +
      '<button type="button" class="badge ' + (o.isPaid ? 'badge-green' : 'badge-amber') + '" data-toggle-paid="' + esc(o.id) + '">' +
      (o.isPaid ? 'Đã thu VietQR' : 'Chưa thu · bấm nếu đã thu') +
      '</button>' +
      (creatorStaff ? '<span class="muted" style="font-size:12px">Tạo: ' + esc(utils.shortName(creatorStaff.name)) + '</span>' : '') +
      (kpiStaff ? '<span class="muted" style="font-size:12px">KPI: ' + esc(utils.shortName(kpiStaff.name)) + '</span>' : '') +
      (shipperStaff ? '<span class="muted" style="font-size:12px">Ship: ' + esc(utils.shortName(shipperStaff.name)) + '</span>' : '') +
      '</div>' +
      '<strong class="mono" style="font-size:15px">' + utils.formatVnd(total) + '</strong>' +
      '</div>' +
      (canAssignInline
        ? '<div class="assign-shipper-bar">' +
          '<span class="field-label" style="white-space:nowrap">' + ic('truck') + ' Phân Shipper</span>' +
          '<select class="select select-sm" data-assign-order-shipper="' + esc(o.id) + '">' + assignOptions + '</select>' +
          '</div>'
        : '') +
      '<div class="row-gap" style="padding-top:4px;border-top:1px solid var(--border)">' +
      '<button type="button" class="btn btn-sm btn-secondary" data-show-qr="' + esc(o.id) + '">' + ic('qr') + ' Mã VietQR</button>' +
      (o.status === 'scheduled'
        ? '<button type="button" class="btn btn-sm btn-primary" data-to-shipper="' + esc(o.id) + '">' + ic('truck') + (o.shipperId ? ' Giao ngay cho Shipper' : ' Đẩy chờ phân Shipper') + '</button>'
        : '') +
      (o.status === 'counter_ready'
        ? '<button type="button" class="btn btn-sm btn-green" data-complete="' + esc(o.id) + '">' + ic('check') + ' Hoàn thành</button>'
        : '') +
      '<button type="button" class="btn btn-sm btn-secondary" data-edit-order="' + esc(o.id) + '">' + ic('edit') + ' Sửa</button>' +
      '<button type="button" class="btn btn-sm btn-danger-outline" data-cancel-order="' + esc(o.id) + '">' + ic('x') + ' Huỷ</button>' +
      (isAdmin
        ? '<button type="button" class="btn btn-sm btn-ghost" data-del-order="' + esc(o.id) + '" title="Xoá đơn">' + ic('trash') + '</button>'
        : '') +
      '</div>' +
      '</div>'
    );
  }

  function renderEditModal() {
    if (!editingOrderId) return '';
    var state = window.AppStore.getState();
    var esc = window.AppUtils.esc;
    var ic = window.AppIcons.icon;
    var o = state.orders.find(function (item) {
      return item.id === editingOrderId;
    });
    if (!o) return '';

    var shiftInfo = window.AppStore.getActiveShiftStaff();
    var editCreatorOpts = shiftInfo.entries.slice();
    if (o.createdBy && !editCreatorOpts.some(function (e) { return e.staff.id === o.createdBy; })) {
      var origCreator = state.staff.find(function (s) { return s.id === o.createdBy; });
      if (origCreator) {
        editCreatorOpts.unshift({ staff: origCreator, role: window.AppStore.getUserShiftRole(origCreator.id) });
      }
    }
    var editCreatorHtml = editCreatorOpts
      .map(function (e) {
        var tag = e.role === 'off' ? (e.staff.isAdmin ? 'Admin' : 'Ngoài ca') : window.AppUtils.roleLabel(e.role);
        return (
          '<option value="' + esc(e.staff.id) + '"' + (o.createdBy === e.staff.id ? ' selected' : '') + '>' +
          esc(e.staff.name) + ' (' + esc(tag) + ')' +
          '</option>'
        );
      })
      .join('');

    var editShippers = window.AppStore.getActiveShiftShippers();
    var editShipperHtml =
      '<option value="">-- Chưa phân Shipper --</option>' +
      editShippers
        .map(function (s) {
          return '<option value="' + esc(s.id) + '"' + (o.shipperId === s.id ? ' selected' : '') + '>' + esc(s.name) + '</option>';
        })
        .join('');
    if (o.shipperId && !editShippers.some(function (s) { return s.id === o.shipperId; })) {
      var origSp = state.staff.find(function (s) { return s.id === o.shipperId; });
      if (origSp) {
        editShipperHtml += '<option value="' + esc(origSp.id) + '" selected>' + esc(origSp.name) + '</option>';
      }
    }

    return (
      '<div class="modal-backdrop" id="edit-order-modal">' +
      '<div class="modal-card">' +
      '<div class="modal-head">' +
      '<h3 class="modal-title">Chỉnh sửa đơn ' + esc(o.id) + '</h3>' +
      '<button type="button" class="btn btn-sm btn-ghost" id="close-edit-order">' + ic('x') + '</button>' +
      '</div>' +
      '<div style="display:flex;flex-direction:column;gap:12px">' +
      '<div class="grid-2">' +
      '<div class="field"><label class="field-label">Khách hàng</label><input id="ed-name" class="input" value="' + esc(o.customerName) + '" /></div>' +
      '<div class="field"><label class="field-label">SĐT</label><input id="ed-phone" class="input" value="' + esc(o.customerPhone) + '" /></div>' +
      '</div>' +
      '<div class="grid-2">' +
      '<div class="field"><label class="field-label" for="ed-creator">Người tạo (trực ca)</label><select id="ed-creator" class="select">' + editCreatorHtml + '</select></div>' +
      (o.orderType === 'ship'
        ? '<div class="field"><label class="field-label" for="ed-shipper">Phân công Shipper</label><select id="ed-shipper" class="select">' + editShipperHtml + '</select></div>'
        : '') +
      '</div>' +
      '<div class="field"><label class="field-label">Địa chỉ giao</label><input id="ed-addr" class="input" value="' + esc(o.address) + '" /></div>' +
      '<div class="field"><label class="field-label">Phí ship (đ)</label><input id="ed-ship" type="number" min="0" step="1000" class="input" value="' + Number(o.shipFee || 0) + '" /></div>' +
      '<div class="field"><label class="field-label" for="ed-sched-date">Hẹn giao (ngày & giờ)</label>' +
      '<div class="sched-time-row">' +
      '<div class="sched-input-group"><span class="sched-sub-label">Ngày hẹn</span><input id="ed-sched-date" type="date" class="input" value="' + esc(o.scheduledDate || '') + '" /></div>' +
      '<div class="sched-input-group"><span class="sched-sub-label">Giờ hẹn</span><input id="ed-sched" type="time" class="input" value="' + esc(o.scheduledTime || '') + '" /></div>' +
      '<button type="button" class="btn btn-sm btn-ghost sched-clear-btn" id="clear-ed-sched" title="Xoá lịch hẹn giao"' + (o.scheduledDate || o.scheduledTime ? '' : ' style="display:none"') + '>' + ic('x') + '</button>' +
      '</div></div>' +
      '<div class="field"><label class="field-label">Ghi chú đơn</label><textarea id="ed-note" class="textarea">' + esc(o.note) + '</textarea></div>' +
      '<div class="row-gap" style="justify-content:flex-end;margin-top:8px">' +
      '<button type="button" class="btn btn-secondary" id="cancel-edit-order">Đóng</button>' +
      '<button type="button" class="btn btn-primary" id="save-edit-order">Lưu thay đổi</button>' +
      '</div>' +
      '</div>' +
      '</div>' +
      '</div>'
    );
  }

  function render() {
    ensureDraftDefaults();
    var state = window.AppStore.getState();
    var user = window.AppStore.getCurrentUser();
    var utils = window.AppUtils;
    var esc = utils.esc;
    var ic = window.AppIcons.icon;

    var subtotal = utils.calcOrderSubtotal(draft);
    var comboInfo = utils.calcOrderCombos(draft);
    var total = utils.calcOrderTotal(draft);
    var totalQty = draft.items.reduce(function (s, it) {
      return s + it.qty;
    }, 0);

    var comboHintHtml =
      '<div class="combo-hint-bar">' +
      '<span class="combo-hint-title">Tự động áp combo:</span>' +
      utils.AUTO_COMBO_RULES
        .map(function (r) {
          var matched = comboInfo.combos.find(function (c) { return c.id === r.id; });
          return (
            '<span class="combo-hint-pill' + (matched ? ' active' : '') + '" title="' + esc(r.desc) + '">' +
            '<strong>' + esc(r.name) + '</strong> (' + esc(r.desc) + ') · <span class="mono">' + utils.formatVnd(r.price) + '</span>' +
            (matched ? ' ✓' : '') +
            '</span>'
          );
        })
        .join('') +
      '</div>';

    var comboAppliedHtml = comboInfo.combos.length
      ? '<div class="combo-applied-box" id="combo-applied-box">' +
        '<div class="row-between">' +
        '<span class="combo-applied-title">Đã tự động áp dụng Combo</span>' +
        '<span class="badge badge-green mono">Tiết kiệm -' + utils.formatVnd(comboInfo.totalSavings) + '</span>' +
        '</div>' +
        comboInfo.combos
          .map(function (c) {
            return (
              '<div class="combo-applied-row">' +
              '<div>' +
              '<strong>' + c.qty + 'x ' + esc(c.name) + '</strong>' +
              '<span class="muted" style="font-size:12px"> · ' + esc(c.desc) + '</span>' +
              '</div>' +
              '<div class="row-gap" style="gap:6px">' +
              '<span class="mono muted" style="text-decoration:line-through;font-size:12px">' + utils.formatVnd(c.regularTotal) + '</span>' +
              '<strong class="mono" style="color:var(--green)">' + utils.formatVnd(c.comboTotal) + '</strong>' +
              '</div>' +
              '</div>'
            );
          })
          .join('') +
        '</div>'
      : '';

    var shiftInfo = window.AppStore.getActiveShiftStaff();
    var creatorOptions = shiftInfo.entries
      .map(function (e) {
        var tag = e.role === 'off' ? (e.staff.isAdmin ? 'Admin' : 'Ngoài ca') : utils.roleLabel(e.role);
        return (
          '<option value="' + esc(e.staff.id) + '"' + (draft.createdBy === e.staff.id ? ' selected' : '') + '>' +
          esc(e.staff.name) + ' (' + esc(tag) + ')' +
          '</option>'
        );
      })
      .join('');
    var creatorLabel = shiftInfo.hasSchedule
      ? 'Người tạo · Trực ' + shiftInfo.shift.name
      : 'Người tạo · Chưa có lịch ' + shiftInfo.shift.name;

    var activeStaff = state.staff.filter(function (s) {
      return s.active;
    });

    var kpiOptions = activeStaff
      .map(function (s) {
        var role = utils.roleLabel(window.AppStore.getUserShiftRole(s.id));
        var tag = s.isAdmin ? 'Admin' : role;
        return (
          '<option value="' + esc(s.id) + '"' + (draft.kpiStaffId === s.id ? ' selected' : '') + '>' +
          esc(s.name) + ' (' + esc(tag) + ')' +
          '</option>'
        );
      })
      .join('');

    var shiftShippers = window.AppStore.getActiveShiftShippers();
    var draftShipperOptions =
      '<option value="">-- Chưa phân (chờ phân công) --</option>' +
      shiftShippers
        .map(function (s) {
          var activeCount = state.orders.filter(function (ord) {
            return ord.shipperId === s.id && (ord.status === 'delivering' || ord.status === 'picked_up');
          }).length;
          return (
            '<option value="' + esc(s.id) + '"' + (draft.shipperId === s.id ? ' selected' : '') + '>' +
            esc(s.name) + ' (' + activeCount + ' đang giao)' +
            '</option>'
          );
        })
        .join('');

    var catChips =
      '<button type="button" class="chip chip-sm ' + (activeCategory === 'all' ? 'active' : '') + '" data-cat="all">Tất cả</button>' +
      state.categories
        .map(function (c) {
          return (
            '<button type="button" class="chip chip-sm ' + (activeCategory === c.id ? 'active' : '') + '" data-cat="' + esc(c.id) + '">' +
            ic(c.icon) + ' ' + esc(c.name) +
            '</button>'
          );
        })
        .join('');

    var visibleProducts = state.products.filter(function (p) {
      if (!p.visible) return false;
      if (activeCategory !== 'all' && p.categoryId !== activeCategory) return false;
      if (catalogSearch.trim() && p.name.toLowerCase().indexOf(catalogSearch.toLowerCase()) === -1) return false;
      return true;
    });

    var catalogHtml = visibleProducts
      .map(function (p) {
        var cat = state.categories.find(function (c) {
          return c.id === p.categoryId;
        });
        var inCart = draft.items.find(function (it) {
          return it.productId === p.id;
        });
        var stockCls = p.stock <= 0 ? 'badge-red' : p.stock <= 3 ? 'badge-amber' : 'badge-green';
        var stockText = p.stock <= 0 ? 'Hết hàng' : 'Còn ' + p.stock;

        return (
          '<div class="product-card' + (p.stock <= 0 ? ' out' : '') + '">' +
          '<div>' +
          '<div class="product-top">' +
          window.AppIcons.renderProductIcon(p, cat) +
          '<span class="badge ' + stockCls + '">' + stockText + '</span>' +
          '</div>' +
          '<div class="product-name" style="margin-top:8px">' + esc(p.name) + '</div>' +
          '</div>' +
          '<div class="row-between" style="margin-top:4px">' +
          '<span class="product-price">' + utils.formatVnd(p.price) + '</span>' +
          (inCart
            ? '<div class="stepper">' +
              '<button type="button" data-qty-minus="' + esc(p.id) + '">' + ic('minus') + '</button>' +
              '<span>' + inCart.qty + '</span>' +
              '<button type="button" data-qty-plus="' + esc(p.id) + '">' + ic('plus') + '</button>' +
              '</div>'
            : '<button type="button" class="btn btn-sm btn-secondary" data-add-prod="' + esc(p.id) + '"' + (p.stock <= 0 ? ' disabled' : '') + '>' +
              ic('plus') + ' Thêm</button>') +
          '</div>' +
          '</div>'
        );
      })
      .join('');

    var cartItemsHtml = draft.items.length
      ? draft.items
          .map(function (it) {
            return (
              '<div style="padding:10px 0;border-bottom:1px solid var(--border);display:flex;flex-direction:column;gap:6px">' +
              '<div class="row-between">' +
              '<span style="font-weight:500">' + esc(it.name) + '</span>' +
              '<div class="row-gap">' +
              '<div class="stepper">' +
              '<button type="button" data-qty-minus="' + esc(it.productId) + '">' + ic('minus') + '</button>' +
              '<span>' + it.qty + '</span>' +
              '<button type="button" data-qty-plus="' + esc(it.productId) + '">' + ic('plus') + '</button>' +
              '</div>' +
              '<span class="mono" style="min-width:74px;text-align:right">' + utils.formatVnd(it.price * it.qty) + '</span>' +
              '</div>' +
              '</div>' +
              '<input class="input input-sm" data-item-note="' + esc(it.productId) + '" placeholder="Ghi chú món (tuỳ chọn)" value="' + esc(it.note) + '" />' +
              '</div>'
            );
          })
          .join('')
      : '<p class="muted" style="margin:8px 0;font-size:13px">Chưa có món trong giỏ. Chọn sản phẩm ở danh mục phía trên.</p>';

    // Right Queue
    var activeOrders = state.orders.filter(function (o) {
      return ['waiting_shipper', 'picked_up', 'delivering', 'counter_ready', 'pending_approval'].indexOf(o.status) !== -1;
    });
    var scheduledOrders = state.orders.filter(function (o) {
      return o.status === 'scheduled';
    });

    var listSource = queueTab === 'scheduled' ? scheduledOrders : activeOrders;
    var filteredQueue = listSource.filter(function (o) {
      if (queueTab === 'active' && queueFilter !== 'all') {
        if (queueFilter === 'delivering') {
          if (o.status !== 'delivering' && o.status !== 'picked_up') return false;
        } else if (o.status !== queueFilter) {
          return false;
        }
      }
      if (queueSearch.trim()) {
        var q = queueSearch.toLowerCase();
        var hay = (o.id + ' ' + o.customerName + ' ' + o.customerPhone + ' ' + o.address).toLowerCase();
        if (hay.indexOf(q) === -1) return false;
      }
      return true;
    });

    var statusCounts = {
      waiting_shipper: activeOrders.filter(function (o) { return o.status === 'waiting_shipper'; }).length,
      picked_up: activeOrders.filter(function (o) { return o.status === 'picked_up'; }).length,
      delivering: activeOrders.filter(function (o) { return o.status === 'delivering'; }).length,
      counter_ready: activeOrders.filter(function (o) { return o.status === 'counter_ready'; }).length
    };

    var draftSchedLabel = utils.formatScheduledLabel(draft.scheduledDate, draft.scheduledTime);
    var ctaLabel = draftSchedLabel
      ? 'Lưu đơn Đặt trước (' + draftSchedLabel + ')'
      : draft.orderType === 'ship'
        ? (draft.shipperId ? 'Tạo đơn & phân Shipper' : 'Tạo đơn giao hàng')
        : 'Tạo đơn Tại chỗ';

    return (
      '<div class="order-shell" style="--split-left:' + splitLeftPct + '%">' +
      '<div class="order-panel">' +

      // Customer & Intake Form
      '<div class="card card-pad zone-card zone-blue" style="display:flex;flex-direction:column;gap:14px">' +
      '<div class="row-between">' +
      '<strong class="zone-title">Thông tin nhận đơn</strong>' +
      '<span class="badge badge-blue">Trực đơn phân Shipper · VietQR</span>' +
      '</div>' +
      '<div class="grid-2">' +
      '<div class="field"><label class="field-label" for="ord-cust">Khách hàng *</label><input id="ord-cust" class="input" placeholder="Tên khách hàng" value="' + esc(draft.customerName) + '" /></div>' +
      '<div class="field"><label class="field-label" for="ord-phone">SĐT</label><input id="ord-phone" class="input" placeholder="09xx xxx xxx" value="' + esc(draft.customerPhone) + '" /></div>' +
      '</div>' +
      '<div class="grid-2">' +
      '<div class="field">' +
      '<label class="field-label" for="ord-creator">' + esc(creatorLabel) + '</label>' +
      '<select id="ord-creator" class="select select-sm">' + creatorOptions + '</select>' +
      '</div>' +
      '<div class="field">' +
      '<label class="field-label" for="ord-kpi">Người nhận KPI</label>' +
      '<select id="ord-kpi" class="select select-sm">' + kpiOptions + '</select>' +
      '</div>' +
      '</div>' +

      '<div class="field">' +
      '<label class="field-label">Loại đơn</label>' +
      '<div class="row-gap">' +
      '<button type="button" class="chip ' + (draft.orderType === 'ship' ? 'active' : '') + '" data-order-type="ship">' + ic('truck') + ' Giao hàng (Shipper)</button>' +
      '<button type="button" class="chip ' + (draft.orderType === 'pickup' ? 'active' : '') + '" data-order-type="pickup">' + ic('store') + ' Tại chỗ</button>' +
      '</div>' +
      '</div>' +

      (draft.orderType === 'ship'
        ? '<div style="display:flex;flex-direction:column;gap:12px;padding-top:12px;border-top:1px solid var(--border)">' +
          '<div class="field">' +
          '<label class="field-label" for="ord-addr">Địa chỉ giao hàng *</label>' +
          '<input id="ord-addr" class="input" placeholder="Nhập địa chỉ hoặc chọn nhanh bên dưới" value="' + esc(draft.address) + '" />' +
          '<div class="row-gap" style="margin-top:4px">' +
          state.quickLocations
            .map(function (loc) {
              return '<button type="button" class="chip chip-sm" data-quick-loc="' + esc(loc) + '">+ ' + esc(loc) + '</button>';
            })
            .join('') +
          '</div>' +
          '</div>' +
          '<div class="field">' +
          '<label class="field-label">Phí ship theo khoảng cách</label>' +
          '<div class="row-gap">' +
          state.shipZones
            .map(function (z) {
              var active = Number(draft.shipFee) === Number(z.fee);
              var feeText = Number(z.fee) === 0 ? 'Miễn phí' : utils.formatVnd(z.fee);
              return (
                '<button type="button" class="chip chip-sm ' + (active ? 'active' : '') + '" data-ship-fee="' + z.fee + '">' +
                feeText + ' · ' + esc(z.label) +
                '</button>'
              );
            })
            .join('') +
          '</div>' +
          '</div>' +
          '<div class="field">' +
          '<label class="field-label" for="ord-shipper">Phân công Shipper giao ngay</label>' +
          '<select id="ord-shipper" class="select">' + draftShipperOptions + '</select>' +
          '</div>' +
          '<div class="field">' +
          '<label class="field-label" for="ord-sched-date">Hẹn giao (tuỳ chọn)</label>' +
          '<div class="sched-time-row">' +
          '<div class="sched-input-group">' +
          '<span class="sched-sub-label">Ngày hẹn</span>' +
          '<input id="ord-sched-date" type="date" class="input" value="' + esc(draft.scheduledDate) + '" />' +
          '</div>' +
          '<div class="sched-input-group">' +
          '<span class="sched-sub-label">Giờ hẹn</span>' +
          '<input id="ord-sched" type="time" class="input" value="' + esc(draft.scheduledTime) + '" />' +
          '</div>' +
          '<button type="button" class="btn btn-sm btn-ghost sched-clear-btn" id="clear-sched-btn" title="Xoá lịch hẹn giao"' + (draft.scheduledDate || draft.scheduledTime ? '' : ' style="display:none"') + '>' + ic('x') + '</button>' +
          '</div>' +
          '<div class="row-gap" style="margin-top:4px">' +
          '<button type="button" class="chip chip-sm' + (draft.scheduledDate === utils.todayIso() ? ' active' : '') + '" data-quick-sched-date="0">Hôm nay</button>' +
          '<button type="button" class="chip chip-sm' + (draft.scheduledDate === utils.addDaysIso(utils.todayIso(), 1) ? ' active' : '') + '" data-quick-sched-date="1">Ngày mai</button>' +
          '<button type="button" class="chip chip-sm" data-quick-sched="30">+30 phút</button>' +
          '<button type="button" class="chip chip-sm" data-quick-sched="60">+1 giờ</button>' +
          '<button type="button" class="chip chip-sm" data-quick-sched="120">+2 giờ</button>' +
          '</div>' +
          '</div>' +
          '</div>'
        : '') +
      '</div>' +

      // Catalog
      '<div class="card card-pad zone-card zone-amber" style="display:flex;flex-direction:column;gap:12px">' +
      '<div class="row-between">' +
      '<strong class="zone-title">Danh mục sản phẩm</strong>' +
      '<div class="search-wrap">' +
      '<input id="cat-search" class="input input-sm" placeholder="Tìm sản phẩm" value="' + esc(catalogSearch) + '" />' +
      '</div>' +
      '</div>' +
      '<div class="row-gap">' + catChips + '</div>' +
      comboHintHtml +
      '<div class="catalog-grid">' +
      (catalogHtml || '<p class="muted">Không có sản phẩm phù hợp</p>') +
      '</div>' +
      '</div>' +

      // Cart & VietQR Payment
      '<div class="card card-pad zone-card zone-green" style="display:flex;flex-direction:column;gap:12px">' +
      '<div class="row-between">' +
      '<strong class="zone-title">Giỏ hàng (' + totalQty + ' món)</strong>' +
      (draft.items.length ? '<button type="button" class="btn btn-sm btn-ghost" id="clear-cart">Xoá giỏ</button>' : '') +
      '</div>' +
      '<div>' + cartItemsHtml + '</div>' +
      comboAppliedHtml +
      '<div class="cart-summary-box">' +
      '<div class="row-between secondary"><span>' + (comboInfo.combos.length ? 'Tạm tính (giá lẻ)' : 'Tạm tính') + '</span><span class="mono">' + utils.formatVnd(subtotal) + '</span></div>' +
      (comboInfo.totalSavings > 0
        ? '<div class="row-between" style="color:var(--green);font-weight:500"><span>Ưu đãi combo tự động</span><span class="mono">-' + utils.formatVnd(comboInfo.totalSavings) + '</span></div>'
        : '') +
      (draft.orderType === 'ship' ? '<div class="row-between secondary"><span>Phí ship</span><span class="mono">' + utils.formatVnd(draft.shipFee) + '</span></div>' : '') +
      '<div class="row-between" style="padding-top:6px;border-top:1px solid var(--border);font-size:15px"><strong>Tổng cộng</strong><strong class="mono" style="color:var(--accent-hover)">' + utils.formatVnd(total) + '</strong></div>' +
      '</div>' +

      '<div class="payment-box">' +
      '<div>' +
      '<div style="font-weight:600;color:var(--green);display:flex;align-items:center;gap:6px">' + ic('qr') + ' Phương thức: VietQR / Chuyển khoản</div>' +
      '<div style="font-size:12px;color:var(--text-secondary)">Đã bỏ thu tiền mặt · Khách quét QR để thanh toán</div>' +
      '</div>' +
      '<button type="button" class="btn btn-sm btn-secondary" id="preview-draft-qr"' + (total <= 0 ? ' disabled' : '') + '>' + ic('qr') + ' Hiện mã QR</button>' +
      '</div>' +

      '<div class="row-between">' +
      '<button type="button" class="btn btn-sm ' + (draft.isPaid ? 'btn-green' : 'btn-secondary') + '" id="toggle-draft-paid">' +
      ic('check') + (draft.isPaid ? ' Đã thu tiền qua VietQR' : ' Chưa thu tiền — bấm nếu đã thu') +
      '</button>' +
      '</div>' +

      '<input id="ord-note" class="input" placeholder="Ghi chú đơn (tuỳ chọn)" value="' + esc(draft.note) + '" />' +
      '<button type="button" class="btn btn-lg btn-primary" id="submit-order" style="width:100%"' + (submitting ? ' disabled' : '') + '>' +
      ic(draft.orderType === 'ship' ? 'truck' : 'check') + ' ' + (submitting ? 'Đang lưu đơn…' : ctaLabel) +
      (total > 0 ? ' · ' + utils.formatVnd(total) : '') +
      '</button>' +
      '</div>' +

      '</div>' +

      '<div class="order-divider" id="order-divider" title="Kéo để chỉnh tỷ lệ hai cột"></div>' +

      // Right Queue Panel
      '<div class="order-panel zone-queue-wrap">' +
      '<div class="row-between" style="padding:0 2px">' +
      '<strong class="zone-title" style="color:var(--zone-coral-title)">Hàng chờ xử lý đơn</strong>' +
      '<span class="badge badge-accent mono">' + activeOrders.length + ' đang chạy · ' + scheduledOrders.length + ' đặt trước</span>' +
      '</div>' +
      '<div class="card card-pad" style="display:flex;flex-direction:column;gap:12px">' +
      '<div class="row-between">' +
      '<div class="row-gap">' +
      '<button type="button" class="chip ' + (queueTab === 'active' ? 'active' : '') + '" data-qtab="active">Đang xử lý (' + activeOrders.length + ')</button>' +
      '<button type="button" class="chip ' + (queueTab === 'scheduled' ? 'active' : '') + '" data-qtab="scheduled">Đặt trước (' + scheduledOrders.length + ')</button>' +
      '</div>' +
      '<input id="queue-search" class="input input-sm search-input" placeholder="Tìm mã đơn, khách, SĐT" value="' + esc(queueSearch) + '" />' +
      '</div>' +

      (queueTab === 'active'
        ? '<div class="row-gap">' +
          '<button type="button" class="chip chip-sm ' + (queueFilter === 'all' ? 'active' : '') + '" data-qfilter="all">Tất cả (' + activeOrders.length + ')</button>' +
          '<button type="button" class="chip chip-sm ' + (queueFilter === 'waiting_shipper' ? 'active' : '') + '" data-qfilter="waiting_shipper">Chờ phân Shipper (' + statusCounts.waiting_shipper + ')</button>' +
          '<button type="button" class="chip chip-sm ' + (queueFilter === 'delivering' ? 'active' : '') + '" data-qfilter="delivering">Đang giao (' + (statusCounts.delivering + statusCounts.picked_up) + ')</button>' +
          '<button type="button" class="chip chip-sm ' + (queueFilter === 'counter_ready' ? 'active' : '') + '" data-qfilter="counter_ready">Tại quầy (' + statusCounts.counter_ready + ')</button>' +
          '</div>'
        : '') +
      '</div>' +

      (filteredQueue.length
        ? filteredQueue.map(renderOrderCard).join('')
        : '<div class="card card-pad" style="text-align:center"><p class="muted" style="margin:0">' +
          (queueTab === 'scheduled' ? 'Chưa có đơn đặt trước theo lịch hẹn' : 'Hiện chưa có đơn hàng đang xử lý') +
          '</p></div>') +
      '</div>' +
      '</div>' +
      renderEditModal()
    );
  }

  function bind(root) {
    var bindInput = function (id, key, parseFn) {
      var el = root.querySelector('#' + id);
      if (!el) return;
      el.addEventListener('input', function (e) {
        draft[key] = parseFn ? parseFn(e.target.value) : e.target.value;
      });
    };

    bindInput('ord-cust', 'customerName');
    bindInput('ord-phone', 'customerPhone');
    bindInput('ord-addr', 'address');
    bindInput('ord-note', 'note');

    var creatorSel = root.querySelector('#ord-creator');
    if (creatorSel) {
      creatorSel.addEventListener('change', function (e) {
        draft.createdBy = e.target.value;
      });
    }
    var kpiSel = root.querySelector('#ord-kpi');
    if (kpiSel) {
      kpiSel.addEventListener('change', function (e) {
        draft.kpiStaffId = e.target.value;
      });
    }
    var shipperSel = root.querySelector('#ord-shipper');
    if (shipperSel) {
      shipperSel.addEventListener('change', function (e) {
        draft.shipperId = e.target.value;
        window.AppMain.render();
      });
    }
    var schedDateEl = root.querySelector('#ord-sched-date');
    var schedEl = root.querySelector('#ord-sched');
    var clearSchedBtn = root.querySelector('#clear-sched-btn');
    var updateSchedUi = function () {
      var utils = window.AppUtils;
      var hasSched = Boolean(draft.scheduledDate || draft.scheduledTime);
      if (clearSchedBtn) {
        clearSchedBtn.style.display = hasSched ? '' : 'none';
      }
      var todayStr = utils.todayIso();
      root.querySelectorAll('[data-quick-sched-date]').forEach(function (chip) {
        var delta = Number(chip.getAttribute('data-quick-sched-date')) || 0;
        var targetIso = delta === 0 ? todayStr : utils.addDaysIso(todayStr, delta);
        chip.classList.toggle('active', draft.scheduledDate === targetIso);
      });
      var btn = root.querySelector('#submit-order');
      if (btn) {
        var total = utils.calcOrderTotal(draft);
        var schedLabel = utils.formatScheduledLabel(draft.scheduledDate, draft.scheduledTime);
        var ctaLabel = schedLabel
          ? 'Lưu đơn Đặt trước (' + schedLabel + ')'
          : draft.orderType === 'ship'
            ? (draft.shipperId ? 'Tạo đơn & phân Shipper' : 'Tạo đơn giao hàng')
            : 'Tạo đơn Tại chỗ';
        btn.innerHTML =
          window.AppIcons.icon(draft.orderType === 'ship' ? 'truck' : 'check') +
          ' ' + utils.esc(ctaLabel) +
          (total > 0 ? ' · ' + utils.formatVnd(total) : '');
      }
    };
    if (schedDateEl) {
      var onSchedDateChange = function (e) {
        draft.scheduledDate = e.target.value || '';
        updateSchedUi();
      };
      schedDateEl.addEventListener('input', onSchedDateChange);
      schedDateEl.addEventListener('change', onSchedDateChange);
    }
    if (schedEl) {
      var onSchedChange = function (e) {
        draft.scheduledTime = e.target.value || '';
        if (draft.scheduledTime && !draft.scheduledDate) {
          draft.scheduledDate = window.AppUtils.todayIso();
          if (schedDateEl) schedDateEl.value = draft.scheduledDate;
        }
        updateSchedUi();
      };
      schedEl.addEventListener('input', onSchedChange);
      schedEl.addEventListener('change', onSchedChange);
    }
    if (clearSchedBtn) {
      clearSchedBtn.addEventListener('click', function () {
        draft.scheduledDate = '';
        draft.scheduledTime = '';
        if (schedDateEl) schedDateEl.value = '';
        if (schedEl) schedEl.value = '';
        updateSchedUi();
      });
    }
    root.querySelectorAll('[data-quick-sched-date]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var delta = Number(btn.getAttribute('data-quick-sched-date')) || 0;
        var todayStr = window.AppUtils.todayIso();
        draft.scheduledDate = delta === 0 ? todayStr : window.AppUtils.addDaysIso(todayStr, delta);
        if (schedDateEl) schedDateEl.value = draft.scheduledDate;
        updateSchedUi();
      });
    });
    root.querySelectorAll('[data-quick-sched]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var mins = Number(btn.getAttribute('data-quick-sched')) || 30;
        var dt = new Date(Date.now() + mins * 60000);
        var hh = String(dt.getHours()).padStart(2, '0');
        var mm = String(dt.getMinutes()).padStart(2, '0');
        draft.scheduledTime = hh + ':' + mm;
        if (!draft.scheduledDate) {
          var y = dt.getFullYear();
          var mo = String(dt.getMonth() + 1).padStart(2, '0');
          var da = String(dt.getDate()).padStart(2, '0');
          draft.scheduledDate = y + '-' + mo + '-' + da;
          if (schedDateEl) schedDateEl.value = draft.scheduledDate;
        }
        if (schedEl) schedEl.value = draft.scheduledTime;
        updateSchedUi();
      });
    });

    root.querySelectorAll('[data-order-type]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        draft.orderType = btn.getAttribute('data-order-type');
        window.AppMain.render();
      });
    });

    root.querySelectorAll('[data-quick-loc]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var loc = btn.getAttribute('data-quick-loc');
        draft.address = draft.address ? draft.address + ', ' + loc : loc;
        window.AppMain.render();
      });
    });

    root.querySelectorAll('[data-ship-fee]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        draft.shipFee = Number(btn.getAttribute('data-ship-fee')) || 0;
        window.AppMain.render();
      });
    });

    var catSearch = root.querySelector('#cat-search');
    if (catSearch) {
      catSearch.addEventListener('input', function (e) {
        catalogSearch = e.target.value;
        if (!e.isComposing) window.AppMain.render();
      });
      catSearch.addEventListener('compositionend', function (e) {
        catalogSearch = e.target.value;
        window.AppMain.render();
      });
    }

    root.querySelectorAll('[data-cat]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        activeCategory = btn.getAttribute('data-cat');
        window.AppMain.render();
      });
    });

    root.querySelectorAll('[data-add-prod]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        addItem(btn.getAttribute('data-add-prod'));
      });
    });
    root.querySelectorAll('[data-qty-plus]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        changeItemQty(btn.getAttribute('data-qty-plus'), 1);
      });
    });
    root.querySelectorAll('[data-qty-minus]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        changeItemQty(btn.getAttribute('data-qty-minus'), -1);
      });
    });

    root.querySelectorAll('[data-item-note]').forEach(function (inp) {
      inp.addEventListener('input', function (e) {
        var pid = inp.getAttribute('data-item-note');
        var item = draft.items.find(function (it) { return it.productId === pid; });
        if (item) item.note = e.target.value;
      });
    });

    var clearBtn = root.querySelector('#clear-cart');
    if (clearBtn) {
      clearBtn.addEventListener('click', function () {
        draft.items = [];
        window.AppMain.render();
      });
    }

    var paidBtn = root.querySelector('#toggle-draft-paid');
    if (paidBtn) {
      paidBtn.addEventListener('click', function () {
        draft.isPaid = !draft.isPaid;
        window.AppMain.render();
      });
    }

    var previewQr = root.querySelector('#preview-draft-qr');
    if (previewQr) {
      previewQr.addEventListener('click', function () {
        var total = window.AppUtils.calcOrderTotal(draft);
        window.AppMain.openQrModal({
          title: 'Thanh toán VietQR cho đơn mới',
          amount: total,
          addInfo: 'Thanh toan don ' + (draft.customerName || 'BaBayBite')
        });
      });
    }

    var submitBtn = root.querySelector('#submit-order');
    if (submitBtn) {
      submitBtn.addEventListener('click', submitOrder);
    }

    // Queue actions
    root.querySelectorAll('[data-qtab]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        queueTab = btn.getAttribute('data-qtab');
        window.AppMain.render();
      });
    });
    root.querySelectorAll('[data-qfilter]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        queueFilter = btn.getAttribute('data-qfilter');
        window.AppMain.render();
      });
    });
    var qSearch = root.querySelector('#queue-search');
    if (qSearch) {
      qSearch.addEventListener('input', function (e) {
        queueSearch = e.target.value;
        if (!e.isComposing) window.AppMain.render();
      });
      qSearch.addEventListener('compositionend', function (e) {
        queueSearch = e.target.value;
        window.AppMain.render();
      });
    }

    root.querySelectorAll('[data-toggle-paid]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var id = btn.getAttribute('data-toggle-paid');
        var o = window.AppStore.getState().orders.find(function (x) { return x.id === id; });
        if (o) window.AppStore.updateOrderStatus(id, o.status, { isPaid: !o.isPaid });
      });
    });

    root.querySelectorAll('[data-show-qr]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var id = btn.getAttribute('data-show-qr');
        var o = window.AppStore.getState().orders.find(function (x) { return x.id === id; });
        if (o) {
          window.AppMain.openQrModal({
            title: 'Mã VietQR · ' + o.id,
            amount: window.AppUtils.calcOrderTotal(o),
            addInfo: o.id + ' ' + o.customerName
          });
        }
      });
    });

    root.querySelectorAll('[data-assign-order-shipper]').forEach(function (sel) {
      sel.addEventListener('change', function (e) {
        var id = sel.getAttribute('data-assign-order-shipper');
        var spId = e.target.value;
        window.AppStore.assignOrderShipper(id, spId);
        var sp = spId ? window.AppStore.getState().staff.find(function (s) { return s.id === spId; }) : null;
        window.AppMain.toast(sp ? 'Đã phân công ' + sp.name + ' giao đơn ' + id : 'Đã gỡ phân công Shipper đơn ' + id);
      });
    });

    root.querySelectorAll('[data-to-shipper]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var id = btn.getAttribute('data-to-shipper');
        var o = window.AppStore.getState().orders.find(function (x) { return x.id === id; });
        var nextStatus = o && o.shipperId ? 'delivering' : 'waiting_shipper';
        window.AppStore.updateOrderStatus(id, nextStatus);
      });
    });

    root.querySelectorAll('[data-complete]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        window.AppStore.updateOrderStatus(btn.getAttribute('data-complete'), 'completed');
      });
    });

    root.querySelectorAll('[data-cancel-order]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var id = btn.getAttribute('data-cancel-order');
        if (!window.confirm('Huỷ đơn ' + id + '? Hàng sẽ được hoàn lại kho.')) return;
        window.AppStore.updateOrderStatus(id, 'cancelled');
      });
    });

    root.querySelectorAll('[data-del-order]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var id = btn.getAttribute('data-del-order');
        if (!window.confirm('Xoá vĩnh viễn đơn ' + id + '? Không khôi phục được.')) return;
        window.AppStore.deleteOrder(id);
      });
    });

    root.querySelectorAll('[data-edit-order]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        editingOrderId = btn.getAttribute('data-edit-order');
        window.AppMain.render();
      });
    });

    // Edit modal events
    var closeEdit = function () {
      editingOrderId = null;
      window.AppMain.render();
    };
    var closeBtn = root.querySelector('#close-edit-order');
    var cancelEditBtn = root.querySelector('#cancel-edit-order');
    if (closeBtn) closeBtn.addEventListener('click', closeEdit);
    if (cancelEditBtn) cancelEditBtn.addEventListener('click', closeEdit);

    var edSchedDateEl = root.querySelector('#ed-sched-date');
    var edSchedEl = root.querySelector('#ed-sched');
    var clearEdSchedBtn = root.querySelector('#clear-ed-sched');
    if (clearEdSchedBtn && (edSchedDateEl || edSchedEl)) {
      var syncEdSched = function () {
        var hasVal = Boolean((edSchedDateEl && edSchedDateEl.value) || (edSchedEl && edSchedEl.value));
        clearEdSchedBtn.style.display = hasVal ? '' : 'none';
      };
      if (edSchedDateEl) {
        edSchedDateEl.addEventListener('input', syncEdSched);
        edSchedDateEl.addEventListener('change', syncEdSched);
      }
      if (edSchedEl) {
        var onEdTimeChange = function () {
          if (edSchedEl.value && edSchedDateEl && !edSchedDateEl.value) {
            edSchedDateEl.value = window.AppUtils.todayIso();
          }
          syncEdSched();
        };
        edSchedEl.addEventListener('input', onEdTimeChange);
        edSchedEl.addEventListener('change', onEdTimeChange);
      }
      clearEdSchedBtn.addEventListener('click', function () {
        if (edSchedDateEl) edSchedDateEl.value = '';
        if (edSchedEl) edSchedEl.value = '';
        syncEdSched();
      });
    }

    var saveEdit = root.querySelector('#save-edit-order');
    if (saveEdit) {
      saveEdit.addEventListener('click', function () {
        var edCreator = root.querySelector('#ed-creator');
        var edShipper = root.querySelector('#ed-shipper');
        var patch = {
          customerName: root.querySelector('#ed-name').value.trim(),
          customerPhone: root.querySelector('#ed-phone').value.trim(),
          address: root.querySelector('#ed-addr').value.trim(),
          shipFee: Math.max(0, Number(root.querySelector('#ed-ship').value) || 0),
          scheduledDate: edSchedDateEl ? edSchedDateEl.value.trim() : '',
          scheduledTime: edSchedEl ? edSchedEl.value.trim() : '',
          note: root.querySelector('#ed-note').value.trim()
        };
        if (edCreator && edCreator.value) {
          patch.createdBy = edCreator.value;
        }
        if (edShipper) {
          patch.shipperId = edShipper.value;
        }
        window.AppStore.updateOrderDetails(editingOrderId, patch);
        editingOrderId = null;
      });
    }

    // Resizable divider
    var divider = root.querySelector('#order-divider');
    var shell = root.querySelector('.order-shell');
    if (divider && shell) {
      divider.addEventListener('mousedown', function (e) {
        e.preventDefault();
        var rect = shell.getBoundingClientRect();
        var onMove = function (ev) {
          var pct = ((ev.clientX - rect.left) / rect.width) * 100;
          splitLeftPct = Math.max(40, Math.min(70, Math.round(pct)));
          shell.style.setProperty('--split-left', splitLeftPct + '%');
        };
        var onUp = function () {
          window.removeEventListener('mousemove', onMove);
          window.removeEventListener('mouseup', onUp);
        };
        window.addEventListener('mousemove', onMove);
        window.addEventListener('mouseup', onUp);
      });
    }
  }

  return { render: render, bind: bind };
})();
