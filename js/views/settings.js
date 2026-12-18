window.AppViews = window.AppViews || {};

window.AppViews.Settings = (function () {
  var subTab = 'staff';
  var scheduleDate = window.AppUtils.todayIso();
  var scheduleDrafts = {};
  var lastSavedScheduleInfo = {};
  var scheduleEditing = false;
  // picker: { mode: 'add', shId, role, q, sel: [uid], hl, items } | { mode: 'copy', hl, items } | null
  var picker = null;
  var pickerJustOpened = false;
  var shiftEditorOpen = false;
  var shiftTimeEdits = {};
  var scrollMemo = {};
  var forceCenterStrip = false;
  var shiftOpen = {}; // điện thoại: ca nào đang mở (id → bool); chưa có thì theo mặc định
  var staffMenuId = null; // điện thoại: thành viên đang mở menu "⋯"
  var addStaffOpen = false; // điện thoại: form thêm thành viên đang mở

  var ROLES = [
    { key: 'truong_ca', label: 'Trưởng ca', lower: 'trưởng ca' },
    { key: 'truc_don', label: 'Trực đơn', lower: 'trực đơn' },
    { key: 'shipper', label: 'Shipper', lower: 'shipper' }
  ];
  var WD_SHORT = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'];
  var WD_LONG = ['chủ nhật', 'thứ 2', 'thứ 3', 'thứ 4', 'thứ 5', 'thứ 6', 'thứ 7'];
  var SETTINGS_TABS = [
    ['staff', 'Nhân sự & tài khoản'],
    ['products', 'Sản phẩm & tồn kho'],
    ['categories', 'Danh mục'],
    ['schedule', 'Lịch ca & phân công'],
    ['general', 'VietQR & kết nối']
  ];
  function svgIcon(path) {
    return '<span class="icon" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">' + path + '</svg></span>';
  }
  var ICON_COPY = svgIcon('<rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15V6a2 2 0 0 1 2-2h9"/>');
  var ICON_MORE = svgIcon('<circle cx="5" cy="12" r="1.2"/><circle cx="12" cy="12" r="1.2"/><circle cx="19" cy="12" r="1.2"/>');
  var ICON_CHEV = svgIcon('<path d="m6 9 6 6 6-6"/>');
  var ICON_ALERT = svgIcon('<path d="M12 3 2 20h20L12 3z"/><path d="M12 10v4"/><path d="M12 17h.01"/>');

  function weekdayOf(iso) {
    var p = iso.split('-').map(Number);
    return new Date(p[0], p[1] - 1, p[2]).getDay();
  }

  function ddmm(iso) {
    return iso.slice(8, 10) + '/' + iso.slice(5, 7);
  }

  function joinVi(list) {
    if (list.length < 2) return list.join('');
    return list.slice(0, -1).join(', ') + ' và ' + list[list.length - 1];
  }

  function slotOf(dayMap, shId) {
    return (dayMap && dayMap[shId]) || {};
  }

  function dayCoverage(state, dayMap) {
    var filled = 0;
    (state.shifts || []).forEach(function (sh) {
      var slot = slotOf(dayMap, sh.id);
      ROLES.forEach(function (r) {
        if (Array.isArray(slot[r.key]) && slot[r.key].length) filled++;
      });
    });
    return { filled: filled, needed: (state.shifts || []).length * ROLES.length };
  }

  function dayDiffCount(state, dateIso) {
    if (!isDayDraftDirty(state, dateIso)) return 0;
    var a = normalizeDayMap(state, state.schedule && state.schedule[dateIso]);
    var b = normalizeDayMap(state, scheduleDrafts[dateIso]);
    var n = 0;
    Object.keys(b).forEach(function (shId) {
      ROLES.forEach(function (r) {
        var x = a[shId][r.key];
        var y = b[shId][r.key];
        x.forEach(function (u) { if (y.indexOf(u) === -1) n++; });
        y.forEach(function (u) { if (x.indexOf(u) === -1) n++; });
      });
    });
    return Math.max(n, 1); // dirty but same members (order changed) still counts as one change
  }

  // Nhãn ngắn trên chip: 2 chữ cuối của tên; trùng thì dùng tên đầy đủ, vẫn trùng thì thêm @username.
  function staffLabels(staff) {
    var lastTwo = function (name) { return String(name || '').trim().split(/\s+/).slice(-2).join(' '); };
    var countBy = function (fn) {
      var c = {};
      staff.forEach(function (s) { var k = fn(s); c[k] = (c[k] || 0) + 1; });
      return c;
    };
    var c1 = countBy(function (s) { return lastTwo(s.name); });
    var c2 = countBy(function (s) { return s.name; });
    var out = {};
    staff.forEach(function (s) {
      var k = lastTwo(s.name);
      if (c1[k] > 1) k = c2[s.name] > 1 ? s.name + ' @' + s.username : s.name;
      out[s.id] = k;
    });
    return out;
  }

  // Các ca khác trong ngày mà người này đã có: [{ sh, role }]
  function assignmentsOf(state, dayMap, uid) {
    var out = [];
    (state.shifts || []).forEach(function (sh) {
      var slot = slotOf(dayMap, sh.id);
      ROLES.forEach(function (r) {
        if ((slot[r.key] || []).indexOf(uid) !== -1) out.push({ sh: sh, role: r });
      });
    });
    return out;
  }

  function runningShiftId(state) {
    if (scheduleDate !== window.AppUtils.todayIso()) return null;
    var now = window.AppUtils.nowTimeStr();
    var sh = (state.shifts || []).find(function (s) { return now >= s.start && now <= s.end; });
    return sh ? sh.id : null;
  }

  function copyCandidates(state) {
    var seen = {};
    Object.keys(state.schedule || {}).concat(Object.keys(scheduleDrafts)).forEach(function (d) {
      if (d !== scheduleDate && /^\d{4}-\d{2}-\d{2}$/.test(d) && hasAnyAssignment(getEffectiveDayMap(state, d))) seen[d] = true;
    });
    return Object.keys(seen).sort().reverse().slice(0, 30);
  }

  function bindScrollRow(el, key, forceCenter) {
    if (!el) return;
    var target = el.querySelector('.is-sel, .is-on');
    if ((forceCenter || scrollMemo[key] == null) && target) {
      el.scrollLeft = target.offsetLeft - (el.clientWidth - target.offsetWidth) / 2;
    } else {
      el.scrollLeft = scrollMemo[key] || 0;
    }
    var upd = function () {
      scrollMemo[key] = el.scrollLeft;
      el.classList.toggle('fade-l', el.scrollLeft > 2);
      el.classList.toggle('fade-r', el.scrollLeft + el.clientWidth < el.scrollWidth - 2);
    };
    el.addEventListener('scroll', upd, { passive: true });
    upd();
  }

  function cloneDayMap(dayMap) {
    if (!dayMap || typeof dayMap !== 'object') return {};
    return JSON.parse(JSON.stringify(dayMap));
  }

  function normalizeDayMap(state, dayMap) {
    var out = {};
    var src = dayMap && typeof dayMap === 'object' ? dayMap : {};
    (state.shifts || []).forEach(function (sh) {
      var slot = src[sh.id] || {};
      out[sh.id] = {
        truong_ca: Array.isArray(slot.truong_ca) ? slot.truong_ca.slice() : [],
        truc_don: Array.isArray(slot.truc_don) ? slot.truc_don.slice() : [],
        shipper: Array.isArray(slot.shipper) ? slot.shipper.slice() : []
      };
    });
    return out;
  }

  function hasAnyAssignment(dayMap) {
    if (!dayMap || typeof dayMap !== 'object') return false;
    return Object.keys(dayMap).some(function (shId) {
      var slot = dayMap[shId];
      if (!slot || typeof slot !== 'object') return false;
      return ['truong_ca', 'truc_don', 'shipper'].some(function (roleKey) {
        return Array.isArray(slot[roleKey]) && slot[roleKey].length > 0;
      });
    });
  }

  function isDayDraftDirty(state, dateIso) {
    if (!Object.prototype.hasOwnProperty.call(scheduleDrafts, dateIso)) return false;
    var saved = normalizeDayMap(state, state.schedule && state.schedule[dateIso]);
    var draft = normalizeDayMap(state, scheduleDrafts[dateIso]);
    return JSON.stringify(saved) !== JSON.stringify(draft);
  }

  function getPendingDraftDates(state) {
    return Object.keys(scheduleDrafts).filter(function (d) {
      return isDayDraftDirty(state, d);
    });
  }

  function getEffectiveDayMap(state, dateIso) {
    if (Object.prototype.hasOwnProperty.call(scheduleDrafts, dateIso)) {
      return scheduleDrafts[dateIso] || {};
    }
    return (state.schedule && state.schedule[dateIso]) || {};
  }

  function ensureDraftDay(state, dateIso) {
    if (!Object.prototype.hasOwnProperty.call(scheduleDrafts, dateIso)) {
      scheduleDrafts[dateIso] = normalizeDayMap(state, state.schedule && state.schedule[dateIso]);
    }
    return scheduleDrafts[dateIso];
  }

  function renderStaffTab(state) {
    var esc = window.AppUtils.esc;
    var ic = window.AppIcons.icon;
    var rows = state.staff
      .map(function (s) {
        return (
          '<tr>' +
          '<td><strong>' + esc(s.name) + '</strong> <span class="mono muted">@' + esc(s.username) + '</span></td>' +
          '<td><button type="button" class="btn btn-sm btn-secondary" data-set-pin="' + esc(s.id) + '">Đổi PIN</button></td>' +
          '<td><button type="button" class="badge ' + (s.isAdmin ? 'badge-accent' : '') + '" data-toggle-admin="' + esc(s.id) + '">' + (s.isAdmin ? 'Admin' : 'Thành viên') + '</button></td>' +
          '<td class="mono muted">' + esc(s.tgChatId || '—') + '</td>' +
          '<td><button type="button" class="badge ' + (s.active ? 'badge-green' : 'badge-red') + '" data-toggle-active="' + esc(s.id) + '">' + (s.active ? 'Hoạt động' : 'Khoá') + '</button></td>' +
          '<td><button type="button" class="btn btn-sm btn-ghost" data-del-staff="' + esc(s.id) + '" title="Xoá">' + ic('trash') + '</button></td>' +
          '</tr>'
        );
      })
      .join('');

    // Điện thoại: mỗi người một dòng + nút "⋯" mở khay thao tác (cùng data-* với bảng nên dùng chung handler).
    var list = state.staff
      .map(function (s) {
        var tint = !s.active ? 'role-off' : s.isAdmin ? 'role-admin' : '';
        return (
          '<li class="st-row">' +
          '<span class="avatar avatar-md ' + tint + '">' + esc(window.AppUtils.initials(s.name)) + '</span>' +
          '<span class="st-row-t"><span class="st-row-n">' + esc(s.name) + '</span>' +
          '<span class="st-row-s">@' + esc(s.username) + ' · ' + (s.isAdmin ? 'Admin' : 'Thành viên') +
          (s.active ? '' : ' · <span class="st-off">Đã khoá</span>') + '</span></span>' +
          '<button type="button" class="st-more" data-staff-menu="' + esc(s.id) + '" aria-haspopup="dialog" aria-label="Thao tác với ' + esc(s.name) + '">' + ICON_MORE + '</button>' +
          '</li>'
        );
      })
      .join('');
    var menuSt = staffMenuId && state.staff.find(function (s) { return s.id === staffMenuId; });
    var menu = menuSt
      ? '<div class="modal-backdrop st-menu-back" id="st-menu-back">' +
        '<div class="modal-card st-menu" role="dialog" aria-modal="true" aria-label="' + esc(menuSt.name) + '">' +
        '<div class="modal-head"><h2 class="modal-title">' + esc(menuSt.name) + '</h2>' +
        '<button type="button" class="icon-btn" id="st-menu-close" aria-label="Đóng">' + ic('x') + '</button></div>' +
        '<p class="st-menu-meta">@' + esc(menuSt.username) + ' · Telegram: ' + (menuSt.tgChatId ? '<span class="mono">' + esc(menuSt.tgChatId) + '</span>' : 'chưa có') + '</p>' +
        '<button type="button" class="st-mi" data-set-pin="' + esc(menuSt.id) + '">Đổi PIN</button>' +
        '<button type="button" class="st-mi" data-toggle-admin="' + esc(menuSt.id) + '">' + (menuSt.isAdmin ? 'Bỏ quyền Admin' : 'Cấp quyền Admin') + '</button>' +
        '<button type="button" class="st-mi" data-toggle-active="' + esc(menuSt.id) + '">' + (menuSt.active ? 'Khoá tài khoản' : 'Mở khoá tài khoản') + '</button>' +
        '<button type="button" class="st-mi is-red" data-del-staff="' + esc(menuSt.id) + '">Xoá thành viên</button>' +
        '</div></div>'
      : '';

    return (
      '<div class="card card-pad st-add' + (addStaffOpen ? ' is-open' : '') + '" style="display:flex;flex-direction:column;gap:14px">' +
      '<button type="button" class="btn btn-secondary btn-block st-add-toggle" id="st-add-toggle">' + ic('plus') + ' Thêm thành viên</button>' +
      '<strong>Thêm thành viên mới</strong>' +
      '<div class="grid-4">' +
      '<input id="ns-name" class="input" placeholder="Họ và tên" />' +
      '<input id="ns-user" class="input" placeholder="Tên đăng nhập (vd: hoa)" />' +
      '<input id="ns-pin" class="input mono" maxlength="4" inputmode="numeric" placeholder="PIN 4 số" />' +
      '<div class="row-gap">' +
      '<label class="row-gap" style="font-size:14px"><input type="checkbox" id="ns-admin" /> Admin</label>' +
      '<button type="button" class="btn btn-primary" id="add-staff-btn" style="flex:1">' + ic('plus') + ' Thêm</button>' +
      '</div>' +
      '</div>' +
      '</div>' +

      '<div class="card card-pad">' +
      '<strong style="display:block;margin-bottom:12px">Danh sách nhân sự (' + state.staff.length + ')</strong>' +
      '<div class="table-wrap st-table"><table>' +
      '<thead><tr><th>Thành viên</th><th>PIN</th><th>Quyền</th><th>Telegram Chat ID</th><th>Trạng thái</th><th></th></tr></thead>' +
      '<tbody>' + rows + '</tbody>' +
      '</table></div>' +
      '<ul class="st-list">' + list + '</ul>' +
      '</div>' +
      menu
    );
  }

  function renderProductsTab(state) {
    var esc = window.AppUtils.esc;
    var ic = window.AppIcons.icon;

    var catOpts = state.categories
      .map(function (c) { return '<option value="' + esc(c.id) + '">' + esc(c.name) + '</option>'; })
      .join('');

    var rows = state.products
      .map(function (p) {
        var cat = state.categories.find(function (c) { return c.id === p.categoryId; });
        return (
          '<tr>' +
          '<td><div class="row-gap">' + window.AppIcons.renderProductIcon(p, cat, 'product-icon-sm') + '<strong>' + esc(p.name) + '</strong></div></td>' +
          '<td>' + esc(cat ? cat.name : '—') + '</td>' +
          '<td><input type="number" step="1000" min="0" class="input input-sm mono" style="width:110px" data-prod-price="' + esc(p.id) + '" value="' + Number(p.price) + '" /></td>' +
          '<td><input type="number" min="0" class="input input-sm mono" style="width:84px" data-prod-stock="' + esc(p.id) + '" value="' + Number(p.stock) + '" /></td>' +
          '<td><button type="button" class="badge ' + (p.visible ? 'badge-green' : '') + '" data-prod-vis="' + esc(p.id) + '">' + (p.visible ? 'Đang bán' : 'Ẩn') + '</button></td>' +
          '<td><button type="button" class="btn btn-sm btn-ghost" data-del-prod="' + esc(p.id) + '">' + ic('trash') + '</button></td>' +
          '</tr>'
        );
      })
      .join('');

    return (
      '<div class="card card-pad" style="display:flex;flex-direction:column;gap:14px">' +
      '<strong>Thêm sản phẩm mới</strong>' +
      '<div class="grid-4">' +
      '<input id="np-name" class="input" placeholder="Tên sản phẩm" />' +
      '<select id="np-cat" class="select">' + catOpts + '</select>' +
      '<input id="np-price" type="number" step="1000" min="0" class="input mono" placeholder="Giá bán (đ)" value="20000" />' +
      '<div class="row-gap">' +
      '<input id="np-stock" type="number" min="0" class="input mono" style="width:90px" placeholder="Kho" value="20" />' +
      '<button type="button" class="btn btn-primary" id="add-prod-btn" style="flex:1">' + ic('plus') + ' Thêm</button>' +
      '</div>' +
      '</div>' +
      '</div>' +

      '<div class="card card-pad">' +
      '<strong style="display:block;margin-bottom:12px">Sản phẩm & Tồn kho (' + state.products.length + ')</strong>' +
      '<div class="table-wrap"><table>' +
      '<thead><tr><th>Sản phẩm</th><th>Danh mục</th><th>Giá (đ)</th><th>Tồn kho</th><th>Hiển thị</th><th></th></tr></thead>' +
      '<tbody>' + rows + '</tbody>' +
      '</table></div>' +
      '</div>'
    );
  }

  function renderCategoriesTab(state) {
    var esc = window.AppUtils.esc;
    var ic = window.AppIcons.icon;
    var rows = state.categories
      .map(function (c, idx) {
        return (
          '<div class="status-row">' +
          '<span><strong>' + esc(c.name) + '</strong> <span class="mono muted">(' + esc(c.id) + ')</span></span>' +
          '<div class="row-gap">' +
          '<button type="button" class="btn btn-sm btn-secondary" data-cat-up="' + idx + '"' + (idx === 0 ? ' disabled' : '') + '>Lên</button>' +
          '<button type="button" class="btn btn-sm btn-secondary" data-cat-down="' + idx + '"' + (idx === state.categories.length - 1 ? ' disabled' : '') + '>Xuống</button>' +
          '<button type="button" class="btn btn-sm btn-ghost" data-del-cat="' + esc(c.id) + '">' + ic('trash') + '</button>' +
          '</div>' +
          '</div>'
        );
      })
      .join('');

    return (
      '<div class="card card-pad" style="display:flex;flex-direction:column;gap:14px">' +
      '<strong>Danh mục sản phẩm</strong>' +
      '<div class="row-gap">' +
      '<input id="nc-name" class="input" style="max-width:280px" placeholder="Tên danh mục mới" />' +
      '<button type="button" class="btn btn-primary" id="add-cat-btn">' + ic('plus') + ' Thêm danh mục</button>' +
      '</div>' +
      '<div style="display:flex;flex-direction:column;gap:8px">' + rows + '</div>' +
      '</div>'
    );
  }

  function renderScheduleTab(state) {
    var U = window.AppUtils;
    var esc = U.esc;
    var ic = window.AppIcons.icon;
    var dayMap = getEffectiveDayMap(state, scheduleDate);
    var pendingDates = getPendingDraftDates(state);
    var editing = scheduleEditing || pendingDates.length > 0;
    var changeCount = pendingDates.reduce(function (sum, d) { return sum + dayDiffCount(state, d); }, 0);
    var cov = dayCoverage(state, dayMap);
    var labels = staffLabels(state.staff);
    var staffById = {};
    state.staff.forEach(function (s) { staffById[s.id] = s; });
    var nowShId = runningShiftId(state);
    var today = U.todayIso();
    var savedInfo = lastSavedScheduleInfo[scheduleDate];

    // ── Header ──
    var statusText = editing
      ? (changeCount ? 'Chưa lưu ' + changeCount + ' thay đổi' + (pendingDates.length > 1 ? ' (' + pendingDates.length + ' ngày)' : '') : 'Đang sửa, chưa có thay đổi')
      : (savedInfo ? 'Đã lưu lúc ' + savedInfo.time : '');
    var editActions =
      '<span class="sch-status' + (changeCount ? ' is-dirty' : '') + '">' + esc(statusText) + '</span>' +
      '<button type="button" class="btn btn-secondary" data-sch-discard>Huỷ</button>' +
      '<button type="button" class="btn btn-primary" data-sch-save>' + ic('check') + ' Lưu lịch</button>';
    var head =
      '<div class="sch-head">' +
      '<div class="sch-title">' +
      '<h3>Phân công ' + esc(WD_LONG[weekdayOf(scheduleDate)]) + ', ' + esc(ddmm(scheduleDate)) + '</h3>' +
      '<span class="sch-sub' + (cov.filled < cov.needed && cov.filled > 0 ? ' is-part' : '') + '">' + cov.filled + '/' + cov.needed + ' vị trí đã có người</span>' +
      '</div>' +
      '<div class="sch-actions">' +
      '<button type="button" class="btn btn-secondary" id="sch-copy-btn" aria-haspopup="dialog">' + ICON_COPY + ' Chép từ ngày…</button>' +
      (editing
        ? '<div class="sch-edit-actions">' + editActions + '</div>'
        : (statusText ? '<span class="sch-status">' + esc(statusText) + '</span>' : '') +
          '<button type="button" class="btn btn-dark" id="sch-edit-btn">' + ic('edit') + ' Sửa bảng</button>') +
      '</div>' +
      '</div>';

    // ── Dải 14 ngày ──
    var days = [];
    for (var i = -2; i <= 11; i++) days.push(U.addDaysIso(today, i));
    if (days.indexOf(scheduleDate) === -1) days.push(scheduleDate);
    var strip = days
      .map(function (d) {
        var c = dayCoverage(state, getEffectiveDayMap(state, d));
        var tone = c.filled === 0 ? '' : c.filled >= c.needed ? ' is-ok' : ' is-part';
        var covTxt = c.filled === 0 ? 'trống' : '● ' + c.filled + '/' + c.needed;
        var dirty = isDayDraftDirty(state, d);
        var label = WD_LONG[weekdayOf(d)] + ' ' + ddmm(d) + (d === today ? ', hôm nay' : '') + ', ' +
          (c.filled === 0 ? 'chưa phân công' : c.filled + ' trên ' + c.needed + ' vị trí') + (dirty ? ', chưa lưu' : '');
        return (
          '<button type="button" class="sch-day' + tone + (d === today ? ' is-today' : '') + (d === scheduleDate ? ' is-sel' : '') + '" data-day="' + esc(d) + '" aria-pressed="' + (d === scheduleDate) + '" aria-label="' + esc(label) + '">' +
          (dirty ? '<span class="sch-day-dot" aria-hidden="true"></span>' : '') +
          '<span class="sch-day-wd">' + WD_SHORT[weekdayOf(d)] + '</span>' +
          '<span class="sch-day-num">' + Number(d.slice(8, 10)) + '</span>' +
          '<span class="sch-day-cov">' + covTxt + '</span>' +
          '</button>'
        );
      })
      .join('');
    strip +=
      '<label class="sch-day sch-day-more" title="Chọn ngày khác">' +
      '<span class="sch-day-wd">Ngày</span><span class="sch-day-num">…</span><span class="sch-day-cov">khác</span>' +
      '<input type="date" id="sch-date" value="' + esc(scheduleDate) + '" aria-label="Chọn ngày khác" />' +
      '</label>';

    // ── Bảng ──
    var renderCell = function (sh, r, isNow) {
      var assigned = slotOf(dayMap, sh.id)[r.key] || [];
      var chips = assigned
        .map(function (uid) {
          var st = staffById[uid];
          var title = st ? st.name + (st.active ? '' : ' (đã khoá)') : 'Tài khoản đã xoá';
          var inner =
            '<span class="avatar avatar-sm role-' + r.key + '">' + esc(st ? U.initials(st.name) : '?') + '</span>' +
            '<span class="sch-chip-name">' + esc(st ? labels[uid] : 'Không rõ') + '</span>';
          var cls = 'sch-chip' + (st && st.active ? '' : ' is-off');
          if (!editing) return '<span class="' + cls + '" title="' + esc(title) + '">' + inner + '</span>';
          return (
            '<button type="button" class="' + cls + ' is-removable" data-unassign="' + esc(sh.id + '|' + r.key + '|' + uid) + '" title="Bỏ ' + esc(title) + '" aria-label="Bỏ ' + esc(title) + ' khỏi ' + esc(r.lower) + ' ' + esc(sh.name) + '">' +
            inner + ic('x', 'sch-chip-x') +
            '</button>'
          );
        })
        .join('');
      var missing = !assigned.length;
      var add = '';
      if (editing) {
        add =
          '<button type="button" class="sch-add' + (missing ? ' is-warn' : '') + (picker && picker.mode === 'add' && picker.shId === sh.id && picker.role === r.key ? ' is-focus' : '') + '" data-add="' + esc(sh.id + '|' + r.key) + '" aria-haspopup="dialog">' +
          ic('plus') + (missing ? 'Thiếu ' + esc(r.lower) : 'Thêm') +
          '</button>';
      } else if (missing) {
        add = '<span class="sch-miss">Thiếu ' + esc(r.lower) + '</span>';
      }
      return (
        '<div class="sch-cell' + (missing ? ' is-missing' : '') + (isNow ? ' is-now' : '') + '">' +
        '<span class="sch-cell-role"><span class="sch-dot dot-' + r.key + '"></span>' + esc(r.label) + '</span>' +
        '<div class="sch-cell-body">' + chips + add + '</div>' +
        '</div>'
      );
    };

    var grid =
      '<div class="sch-grid' + (editing ? ' is-editing' : '') + '" style="--sch-cols:' + Math.max(1, state.shifts.length) + '">' +
      '<div class="sch-corner">Vai \\ Ca</div>' +
      ROLES.map(function (r) {
        return '<div class="sch-rolehead"><span class="sch-dot dot-' + r.key + '"></span>' + esc(r.label) + '</div>';
      }).join('') +
      state.shifts
        .map(function (sh) {
          var isNow = sh.id === nowShId;
          var slot = slotOf(dayMap, sh.id);
          var miss = ROLES.filter(function (r) { return !(slot[r.key] || []).length; }).length;
          // Điện thoại: ca đang diễn ra mở sẵn; khi sửa thì ca còn thiếu cũng mở; còn lại gập một dòng.
          var open = Object.prototype.hasOwnProperty.call(shiftOpen, sh.id)
            ? shiftOpen[sh.id]
            : isNow || (editing && miss > 0) || (!nowShId && sh === state.shifts[0]);
          var sum = miss ? '<span class="sch-sum is-warn">thiếu ' + miss + '</span>' : '<span class="sch-sum">đủ ' + ROLES.length + '/' + ROLES.length + '</span>';
          return (
            '<section class="sch-shift' + (isNow ? ' is-now' : '') + (open ? '' : ' is-collapsed') + '" aria-label="' + esc(sh.name) + '">' +
            '<header class="sch-shead"><b>' + esc(sh.name) + (isNow ? ' · đang diễn ra' : '') + '</b><span class="num">' + esc(sh.start) + '–' + esc(sh.end) + '</span></header>' +
            '<button type="button" class="sch-stog" data-sh-toggle="' + esc(sh.id) + '" aria-expanded="' + open + '">' +
            '<span class="sch-stog-t"><b>' + esc(sh.name) + '</b><span class="num">' + esc(sh.start) + '–' + esc(sh.end) + '</span>' +
            (isNow ? '<span class="sch-live">Đang diễn ra</span>' : '') + '</span>' +
            sum + ICON_CHEV +
            '</button>' +
            ROLES.map(function (r) { return renderCell(sh, r, isNow); }).join('') +
            '</section>'
          );
        })
        .join('') +
      '</div>';

    if (!editing && cov.filled === 0) {
      grid =
        '<div class="sch-empty">' +
        '<strong>Chưa phân công ' + esc(WD_LONG[weekdayOf(scheduleDate)]) + ', ' + esc(ddmm(scheduleDate)) + '</strong>' +
        '<span>Chép lịch từ một ngày đã xếp rồi chỉnh lại, hoặc xếp từ đầu.</span>' +
        '<div class="sch-empty-actions">' +
        '<button type="button" class="btn btn-primary" data-open-copy>' + ICON_COPY + ' Chép từ ngày…</button>' +
        '<button type="button" class="btn btn-secondary" data-start-edit>' + ic('edit') + ' Xếp từ đầu</button>' +
        '</div>' +
        '</div>';
    }

    // ── Cảnh báo ──
    var warns = [];
    if (cov.filled > 0 || editing) {
      state.shifts.forEach(function (sh) {
        var slot = slotOf(dayMap, sh.id);
        var miss = ROLES.filter(function (r) { return !(slot[r.key] || []).length; }).map(function (r) { return r.lower; });
        if (miss.length === ROLES.length) warns.push(sh.name + ' chưa có ai');
        else if (miss.length) warns.push(sh.name + ' thiếu ' + joinVi(miss));
        var roleOf = {};
        ROLES.forEach(function (r) {
          (slot[r.key] || []).forEach(function (uid) { (roleOf[uid] = roleOf[uid] || []).push(r.lower); });
        });
        Object.keys(roleOf).forEach(function (uid) {
          if (roleOf[uid].length > 1) {
            warns.push((staffById[uid] ? labels[uid] : 'Một tài khoản') + ' giữ ' + roleOf[uid].length + ' vai ở ' + sh.name + ' (' + roleOf[uid].join(', ') + ')');
          }
        });
      });
    }
    var warnHtml = warns.length
      ? '<ul class="sch-warns">' + warns.map(function (w) { return '<li>' + ICON_ALERT + esc(w) + '</li>'; }).join('') + '</ul>'
      : '';

    // ── Giờ ca ──
    var shiftLine =
      '<div class="sch-shiftline">' + ic('clock') +
      '<span>' + state.shifts.length + ' ca mỗi ngày: <span class="num">' + state.shifts.map(function (sh) { return esc(sh.start); }).join(' · ') + '</span></span>' +
      '<button type="button" class="sch-link" id="sch-shift-toggle" aria-expanded="' + shiftEditorOpen + '">' + (shiftEditorOpen ? 'Đóng' : 'Sửa giờ ca') + '</button>' +
      '</div>';
    if (shiftEditorOpen) {
      var tv = function (sh, k) {
        var key = sh.id + '|' + k;
        return Object.prototype.hasOwnProperty.call(shiftTimeEdits, key) ? shiftTimeEdits[key] : sh[k];
      };
      shiftLine +=
        '<div class="sch-shift-editor">' +
        state.shifts
          .map(function (sh) {
            return (
              '<div class="sch-shift-row">' +
              '<strong>' + esc(sh.name) + '</strong>' +
              '<label class="field"><span class="field-label">Bắt đầu</span><input type="time" class="input" id="sch-st-' + esc(sh.id) + '-start" data-shift-time="' + esc(sh.id) + '|start" value="' + esc(tv(sh, 'start')) + '" /></label>' +
              '<label class="field"><span class="field-label">Kết thúc</span><input type="time" class="input" id="sch-st-' + esc(sh.id) + '-end" data-shift-time="' + esc(sh.id) + '|end" value="' + esc(tv(sh, 'end')) + '" /></label>' +
              '</div>'
            );
          })
          .join('') +
        '<div class="sch-shift-actions">' +
        '<button type="button" class="btn btn-secondary" id="sch-shift-cancel">Huỷ</button>' +
        '<button type="button" class="btn btn-primary" id="sch-shift-save">' + ic('check') + ' Lưu giờ ca</button>' +
        '</div>' +
        '</div>';
    }

    return (
      '<div class="card sch-card">' +
      head +
      '<div class="sch-days" id="sch-days">' + strip + '</div>' +
      grid +
      warnHtml +
      shiftLine +
      (editing ? '<div class="sch-editbar">' + editActions + '</div>' : '') +
      '</div>' +
      renderPicker(state, dayMap)
    );
  }

  // ── Ô chọn người / chọn ngày để chép (popover trên máy tính, khay trượt trên điện thoại) ──
  function pickerListHtml(state, dayMap) {
    var U = window.AppUtils;
    var esc = U.esc;
    var ic = window.AppIcons.icon;
    if (picker.mode === 'copy') {
      var cands = copyCandidates(state);
      picker.items = cands;
      if (!cands.length) return '<div class="sch-opt-empty">Chưa có ngày nào đã xếp lịch.</div>';
      var wd = weekdayOf(scheduleDate);
      return cands
        .map(function (d, idx) {
          var c = dayCoverage(state, getEffectiveDayMap(state, d));
          var tag = weekdayOf(d) === wd ? 'Cùng ' + WD_LONG[wd] : d === U.addDaysIso(scheduleDate, -1) ? 'Hôm trước' : '';
          return (
            '<button type="button" class="sch-opt' + (idx === picker.hl ? ' is-hl' : '') + '" data-copy="' + esc(d) + '" role="option" aria-selected="false">' +
            '<span class="sch-opt-date"><b>' + Number(d.slice(8, 10)) + '</b>' + WD_SHORT[weekdayOf(d)] + '</span>' +
            '<span class="sch-opt-text"><span class="sch-opt-name">' + esc(U.formatDateVi(d)) + '</span><span class="sch-opt-ctx">' + c.filled + '/' + c.needed + ' vị trí đã có người' + (isDayDraftDirty(state, d) ? ' · bản chưa lưu' : '') + '</span></span>' +
            (tag ? '<span class="sch-opt-tag">' + esc(tag) + '</span>' : '') +
            '</button>'
          );
        })
        .join('');
    }

    var q = U.normalizeVi(picker.q || '');
    var labelsShift = {};
    state.shifts.forEach(function (sh) { labelsShift[sh.id] = sh.name; });
    var rows = state.staff
      .filter(function (s) { return s.active; })
      .filter(function (s) { return !q || U.normalizeVi(s.name + ' ' + s.username).indexOf(q) !== -1; })
      .map(function (s) {
        var asg = assignmentsOf(state, dayMap, s.id);
        var here = asg.filter(function (a) { return a.sh.id === picker.shId; })[0];
        var others = asg.filter(function (a) { return a.sh.id !== picker.shId; });
        return { s: s, here: here, others: others, rank: here ? 2 : others.length ? 1 : 0 };
      })
      .sort(function (a, b) { return a.rank - b.rank || a.s.name.localeCompare(b.s.name, 'vi'); });
    picker.items = rows.filter(function (r) { return !r.here; }).map(function (r) { return r.s.id; });
    if (picker.hl >= picker.items.length) picker.hl = Math.max(0, picker.items.length - 1);
    if (!rows.length) return '<div class="sch-opt-empty">Không tìm thấy ai khớp “' + esc(picker.q) + '”.</div>';
    return rows
      .map(function (r) {
        var s = r.s;
        var sel = picker.sel.indexOf(s.id) !== -1;
        var hl = !r.here && picker.items[picker.hl] === s.id;
        var tint = r.here ? 'role-' + r.here.role.key : r.others.length ? 'role-' + r.others[0].role.key : 'role-off';
        var ctx = r.here
          ? '<span class="sch-opt-ctx is-warn">Đang là ' + esc(r.here.role.lower) + ' ở ' + esc(r.here.sh.name) + '</span>'
          : '<span class="sch-opt-ctx">' + (r.others.length
              ? 'Đã có ' + esc(r.others.map(function (a) { return a.sh.name + ' · ' + a.role.label; }).join(', '))
              : 'Chưa có ca ngày này') + '</span>';
        var tag = r.here ? '' : '<span class="sch-opt-tag">' + (r.others.length ? 'Rảnh ca này' : 'Rảnh') + '</span>';
        return (
          // Chạm vào tên = thêm ngay; ô tick tròn bên phải = chọn nhiều.
          '<div class="sch-opt' + (sel ? ' is-sel' : '') + (hl ? ' is-hl' : '') + (r.here ? ' is-dis' : '') + '" data-opt="' + esc(s.id) + '" role="option" aria-selected="' + sel + '"' + (r.here ? ' aria-disabled="true"' : '') + '>' +
          '<button type="button" class="sch-opt-main" data-opt-add tabindex="-1"' + (r.here ? ' disabled' : '') + '>' +
          '<span class="avatar ' + tint + '">' + esc(U.initials(s.name)) + '</span>' +
          '<span class="sch-opt-text"><span class="sch-opt-name">' + esc(s.name) + ' <span class="sch-opt-user">@' + esc(s.username) + '</span></span>' + ctx + '</span>' +
          tag +
          '</button>' +
          (r.here ? '' : '<button type="button" class="sch-opt-tick" data-opt-tick tabindex="-1" aria-pressed="' + sel + '" aria-label="Chọn nhiều: ' + esc(s.name) + '"><span class="sch-opt-check">' + ic('check') + '</span></button>') +
          '</div>'
        );
      })
      .join('');
  }

  function pickerOkLabel() {
    var n = picker && picker.sel ? picker.sel.length : 0;
    return n ? 'Thêm ' + n + ' người' : 'Thêm';
  }

  function renderPicker(state, dayMap) {
    if (!picker) return '';
    var esc = window.AppUtils.esc;
    var ic = window.AppIcons.icon;
    var title;
    var body;
    if (picker.mode === 'copy') {
      title = 'Chép lịch vào ' + WD_LONG[weekdayOf(scheduleDate)] + ', ' + ddmm(scheduleDate);
      body =
        '<p class="sch-pop-note">Thay toàn bộ phân công ngày này bằng ngày bạn chọn. Chưa lưu cho tới khi bấm Lưu lịch.</p>' +
        '<div class="sch-opts" id="sch-pick-list" role="listbox">' + pickerListHtml(state, dayMap) + '</div>';
    } else {
      var sh = state.shifts.find(function (x) { return x.id === picker.shId; });
      var role = ROLES.find(function (r) { return r.key === picker.role; });
      title = 'Thêm ' + (role ? role.lower : '') + ' · ' + (sh ? sh.name : '');
      body =
        '<div class="sch-search">' + ic('search') +
        '<input id="sch-pick-q" class="input" type="search" autocomplete="off" placeholder="Gõ tên hoặc tên đăng nhập" value="' + esc(picker.q || '') + '" aria-controls="sch-pick-list" />' +
        '</div>' +
        '<div class="sch-opts" id="sch-pick-list" role="listbox" aria-multiselectable="true">' + pickerListHtml(state, dayMap) + '</div>' +
        '<div class="sch-pop-foot">' +
        '<span class="sch-pop-hint">Enter: thêm ngay · Space hoặc Ctrl+bấm: chọn nhiều</span>' +
        '<button type="button" class="btn btn-primary" id="sch-pick-ok"' + (picker.sel.length ? '' : ' hidden') + '>' + esc(pickerOkLabel()) + '</button>' +
        '</div>';
    }
    return (
      '<div class="modal-backdrop sch-pop-backdrop" id="sch-pop-backdrop">' +
      '<div class="modal-card sch-pop" role="dialog" aria-modal="true" aria-label="' + esc(title) + '" tabindex="-1">' +
      '<div class="sch-pop-head"><strong>' + esc(title) + '</strong>' +
      '<button type="button" class="icon-btn" id="sch-pop-close" aria-label="Đóng">' + ic('x') + '</button></div>' +
      body +
      '</div>' +
      '</div>'
    );
  }

  function renderGeneralTab(state) {
    var esc = window.AppUtils.esc;
    var ic = window.AppIcons.icon;
    var cfg = state.settings;
    var syncInfo = window.AppStore.getSyncStatus();
    var syncBadgeCls = syncInfo.status === 'synced' ? 'badge-green' : syncInfo.status === 'error' ? 'badge-red' : 'badge-amber';

    var bankOpts = window.AppSeedData.BANKS
      .map(function (b) {
        return '<option value="' + esc(b.id) + '"' + (cfg.bankId === b.id ? ' selected' : '') + '>' + esc(b.id + ' - ' + b.name) + '</option>';
      })
      .join('');

    return (
      '<div class="grid-2">' +
      '<div class="card card-pad" style="display:flex;flex-direction:column;gap:12px">' +
      '<strong>Cấu hình VietQR & Thương hiệu</strong>' +
      '<div class="field"><label class="field-label">Tên thương hiệu</label><input id="cfg-brand" class="input" value="' + esc(state.brandName) + '" /></div>' +
      '<div class="field"><label class="field-label">Ngân hàng VietQR</label><select id="cfg-bank" class="select">' + bankOpts + '</select></div>' +
      '<div class="field"><label class="field-label">Số tài khoản</label><input id="cfg-acc" class="input mono" value="' + esc(cfg.accountNo) + '" /></div>' +
      '<div class="field"><label class="field-label">Tên chủ tài khoản</label><input id="cfg-accname" class="input" value="' + esc(cfg.accountName) + '" /></div>' +
      '<div class="field"><label class="field-label">Thưởng thêm cho Shipper / đơn (đ)</label><input id="cfg-bonus" type="number" step="1000" min="0" class="input mono" value="' + Number(cfg.shipBonusPerOrder || 0) + '" /></div>' +
      '<div class="row-gap">' +
      '<button type="button" class="btn btn-primary" id="save-cfg-btn">' + ic('check') + ' Lưu cấu hình</button>' +
      '<button type="button" class="btn btn-secondary" id="preview-cfg-qr">' + ic('qr') + ' Xem trước QR</button>' +
      '</div>' +
      '</div>' +

      '<div class="card card-pad" style="display:flex;flex-direction:column;gap:12px">' +
      '<div class="row-between">' +
      '<strong>Kết nối dữ liệu</strong>' +
      '<span class="badge ' + syncBadgeCls + '"><span class="status-dot"></span>' + esc(syncInfo.label) + '</span>' +
      '</div>' +
      '<div class="muted" style="font-size:12px">' + esc(syncInfo.detail) + '. Mọi máy đang đăng nhập đều nhận dữ liệu tức thì.</div>' +
      '<div class="row-gap">' +
      '<button type="button" class="btn btn-sm btn-secondary" id="force-sync-btn">' + ic('refresh') + ' Tải lại dữ liệu</button>' +
      '</div>' +
      '</div>' +
      '</div>'
    );
  }

  // ── Picker helpers (cập nhật DOM tại chỗ, không vẽ lại cả trang khi gõ) ──
  function closePicker() {
    picker = null;
    window.AppMain.render();
  }

  function openPicker(next) {
    picker = next;
    pickerJustOpened = true;
    window.AppMain.render();
  }

  function refreshPickerList() {
    var list = document.getElementById('sch-pick-list');
    if (!list || !picker) return;
    var state = window.AppStore.getState();
    list.innerHTML = pickerListHtml(state, getEffectiveDayMap(state, scheduleDate));
    updatePickerOk();
  }

  function updatePickerOk() {
    var ok = document.getElementById('sch-pick-ok');
    if (!ok || !picker) return;
    ok.textContent = pickerOkLabel();
    ok.hidden = !picker.sel.length;
  }

  function paintHighlight() {
    var list = document.getElementById('sch-pick-list');
    if (!list || !picker) return;
    var id = picker.items[picker.hl];
    list.querySelectorAll('.sch-opt').forEach(function (el) {
      var on = (el.getAttribute('data-opt') || el.getAttribute('data-copy')) === id;
      el.classList.toggle('is-hl', on);
      if (on) el.scrollIntoView({ block: 'nearest' });
    });
  }

  function toggleOpt(uid) {
    var i = picker.sel.indexOf(uid);
    if (i === -1) picker.sel.push(uid);
    else picker.sel.splice(i, 1);
    picker.hl = Math.max(0, picker.items.indexOf(uid));
    var el = document.querySelector('#sch-pick-list [data-opt="' + uid + '"]');
    if (el) {
      el.classList.toggle('is-sel', i === -1);
      el.setAttribute('aria-selected', String(i === -1));
      var tick = el.querySelector('[data-opt-tick]');
      if (tick) tick.setAttribute('aria-pressed', String(i === -1));
    }
    paintHighlight();
    updatePickerOk();
  }

  function confirmPicker() {
    if (!picker || picker.mode !== 'add' || !picker.sel.length) return;
    var state = window.AppStore.getState();
    var draftDay = ensureDraftDay(state, scheduleDate);
    var slot = draftDay[picker.shId] || (draftDay[picker.shId] = { truong_ca: [], truc_don: [], shipper: [] });
    var role = picker.role;
    picker.sel.forEach(function (uid) {
      // Một người chỉ giữ một vai trong cùng ca.
      var inShift = ROLES.some(function (r) { return (slot[r.key] || []).indexOf(uid) !== -1; });
      if (!inShift) (slot[role] = slot[role] || []).push(uid);
    });
    if (!isDayDraftDirty(state, scheduleDate)) delete scheduleDrafts[scheduleDate];
    picker = null;
    window.AppMain.render();
  }

  // Thêm ngay người này (cùng những người đã tick) rồi đóng.
  function addNow(uid) {
    if (picker.sel.indexOf(uid) === -1) picker.sel.push(uid);
    confirmPicker();
  }

  function copyFromDay(srcIso) {
    var state = window.AppStore.getState();
    var srcMap = getEffectiveDayMap(state, srcIso);
    if (!hasAnyAssignment(srcMap)) {
      window.AppMain.toast('Ngày ' + window.AppUtils.formatDateVi(srcIso) + ' chưa có lịch để chép');
      return;
    }
    scheduleDrafts[scheduleDate] = normalizeDayMap(state, cloneDayMap(srcMap));
    if (!isDayDraftDirty(state, scheduleDate)) delete scheduleDrafts[scheduleDate];
    scheduleEditing = true;
    picker = null;
    window.AppMain.render();
    window.AppMain.toast('Đã chép lịch ngày ' + window.AppUtils.formatDateVi(srcIso) + '. Bấm "Lưu lịch" để áp dụng');
  }

  function onPickerKey(e) {
    if (!picker) return;
    if (e.key === 'Escape') {
      e.preventDefault();
      closePicker();
      return;
    }
    var items = picker.items || [];
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      if (!items.length) return;
      picker.hl = (picker.hl + (e.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length;
      picker.navigated = true;
      paintHighlight();
      return;
    }
    var id = items[picker.hl];
    // Space chỉ tick khi chưa gõ gì hoặc đã dùng phím mũi tên, để vẫn gõ được tên có dấu cách.
    if (e.key === ' ' && picker.mode === 'add' && id && (!picker.q || picker.navigated)) {
      e.preventDefault();
      toggleOpt(id);
      return;
    }
    if (e.key !== 'Enter' || e.target.tagName === 'BUTTON') return;
    e.preventDefault();
    if (picker.mode === 'copy') {
      if (id) copyFromDay(id);
    } else if (id) {
      addNow(id);
    } else if (picker.sel.length) {
      confirmPicker();
    }
  }

  var DESKTOP_POP = '(min-width: 821px)';
  function placePicker() {
    var card = document.querySelector('.sch-pop');
    if (!card || !picker) return;
    if (!window.matchMedia(DESKTOP_POP).matches) {
      card.style.left = '';
      card.style.top = '';
      return;
    }
    var anchor = picker.mode === 'copy'
      ? document.getElementById('sch-copy-btn')
      : document.querySelector('[data-add="' + picker.shId + '|' + picker.role + '"]');
    if (!anchor) return;
    var r = anchor.getBoundingClientRect();
    var w = card.offsetWidth;
    var h = card.offsetHeight;
    var left = Math.min(Math.max(8, r.left), window.innerWidth - w - 8);
    var top = r.bottom + 6;
    if (top + h > window.innerHeight - 8 && r.top - h - 6 >= 8) top = r.top - h - 6;
    card.style.left = left + 'px';
    card.style.top = Math.max(8, Math.min(top, window.innerHeight - h - 8)) + 'px';
  }
  window.addEventListener('resize', placePicker);
  window.addEventListener('scroll', placePicker, { passive: true, capture: true });

  function bindSchedule(root, state, actor) {
    bindScrollRow(root.querySelector('#sch-days'), 'days', forceCenterStrip);
    forceCenterStrip = false;

    root.querySelectorAll('[data-day]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        scheduleDate = btn.getAttribute('data-day');
        shiftOpen = {};
        picker = null;
        window.AppMain.render();
      });
    });
    var schDate = root.querySelector('#sch-date');
    if (schDate) {
      schDate.addEventListener('click', function () {
        if (typeof schDate.showPicker === 'function') {
          try { schDate.showPicker(); } catch (e) { /* trình duyệt cũ: để input tự mở */ }
        }
      });
      schDate.addEventListener('change', function (e) {
        if (!e.target.value) return;
        scheduleDate = e.target.value;
        shiftOpen = {};
        forceCenterStrip = true;
        picker = null;
        window.AppMain.render();
      });
    }

    root.querySelectorAll('[data-sh-toggle]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        shiftOpen[btn.getAttribute('data-sh-toggle')] = btn.getAttribute('aria-expanded') !== 'true';
        window.AppMain.render();
      });
    });

    var editBtn = root.querySelector('#sch-edit-btn');
    var startEdit = function () {
      scheduleEditing = true;
      window.AppMain.render();
    };
    if (editBtn) editBtn.addEventListener('click', startEdit);
    root.querySelectorAll('[data-start-edit]').forEach(function (b) { b.addEventListener('click', startEdit); });

    var openCopy = function () { openPicker({ mode: 'copy', hl: 0, items: [] }); };
    var copyBtn = root.querySelector('#sch-copy-btn');
    if (copyBtn) copyBtn.addEventListener('click', openCopy);
    root.querySelectorAll('[data-open-copy]').forEach(function (b) { b.addEventListener('click', openCopy); });

    root.querySelectorAll('[data-add]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var parts = btn.getAttribute('data-add').split('|');
        openPicker({ mode: 'add', shId: parts[0], role: parts[1], q: '', sel: [], hl: 0, items: [] });
      });
    });

    root.querySelectorAll('[data-unassign]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var parts = btn.getAttribute('data-unassign').split('|');
        var draftDay = ensureDraftDay(state, scheduleDate);
        var slot = draftDay[parts[0]];
        if (slot && slot[parts[1]]) {
          slot[parts[1]] = slot[parts[1]].filter(function (x) { return x !== parts[2]; });
          if (!isDayDraftDirty(state, scheduleDate)) delete scheduleDrafts[scheduleDate];
          window.AppMain.render();
        }
      });
    });

    root.querySelectorAll('[data-sch-discard]').forEach(function (b) {
      b.addEventListener('click', function () {
        var had = getPendingDraftDates(state).length > 0;
        scheduleDrafts = {};
        scheduleEditing = false;
        picker = null;
        window.AppMain.render();
        if (had) window.AppMain.toast('Đã huỷ các thay đổi lịch ca chưa lưu');
      });
    });

    root.querySelectorAll('[data-sch-save]').forEach(function (b) {
      b.addEventListener('click', function () {
        var pendingDates = getPendingDraftDates(state);
        picker = null;
        if (!pendingDates.length) {
          scheduleDrafts = {};
          scheduleEditing = false;
          window.AppMain.render();
          window.AppMain.toast('Không có thay đổi nào cần lưu');
          return;
        }
        if (!state.schedule || typeof state.schedule !== 'object') state.schedule = {};
        var savedTime = window.AppUtils.nowTimeStr();
        // Giữ nguyên cách lưu cũ: ghi cả ngày từ bản nháp.
        pendingDates.forEach(function (d) {
          state.schedule[d] = normalizeDayMap(state, scheduleDrafts[d]);
          lastSavedScheduleInfo[d] = { time: savedTime };
        });
        scheduleDrafts = {};
        scheduleEditing = false;
        var labelDates = pendingDates.map(function (d) { return window.AppUtils.formatDateVi(d); }).join(', ');
        window.AppStore.commit(actor, 'Lưu lịch ca & phân công ngày ' + labelDates).then(function (ok) {
          if (ok) window.AppMain.toast('Đã lưu lịch ca ngày ' + labelDates);
        });
        window.AppMain.render();
      });
    });

    // Giờ ca
    var shToggle = root.querySelector('#sch-shift-toggle');
    if (shToggle) {
      shToggle.addEventListener('click', function () {
        shiftEditorOpen = !shiftEditorOpen;
        shiftTimeEdits = {};
        window.AppMain.render();
      });
    }
    root.querySelectorAll('[data-shift-time]').forEach(function (inp) {
      inp.addEventListener('input', function () {
        shiftTimeEdits[inp.getAttribute('data-shift-time')] = inp.value;
      });
    });
    var shCancel = root.querySelector('#sch-shift-cancel');
    if (shCancel) {
      shCancel.addEventListener('click', function () {
        shiftEditorOpen = false;
        shiftTimeEdits = {};
        window.AppMain.render();
      });
    }
    var shSave = root.querySelector('#sch-shift-save');
    if (shSave) {
      shSave.addEventListener('click', function () {
        var next = [];
        var bad = null;
        state.shifts.forEach(function (sh) {
          var start = (root.querySelector('[data-shift-time="' + sh.id + '|start"]') || {}).value || sh.start;
          var end = (root.querySelector('[data-shift-time="' + sh.id + '|end"]') || {}).value || sh.end;
          if (!bad && (!/^\d{2}:\d{2}$/.test(start) || !/^\d{2}:\d{2}$/.test(end) || start >= end)) bad = sh.name;
          next.push(Object.assign({}, sh, { start: start, end: end }));
        });
        if (bad) {
          window.AppMain.toast('Giờ của ' + bad + ' chưa hợp lệ: giờ bắt đầu phải trước giờ kết thúc');
          return;
        }
        state.shifts = next;
        shiftEditorOpen = false;
        shiftTimeEdits = {};
        window.AppStore.commit(actor, 'Cập nhật giờ ca').then(function (ok) {
          if (ok) window.AppMain.toast('Đã lưu giờ ca');
        });
        window.AppMain.render();
      });
    }

    // Picker
    var back = root.querySelector('#sch-pop-backdrop');
    if (!back || !picker) return;
    var card = back.querySelector('.sch-pop');
    back.addEventListener('click', function (e) {
      if (e.target === back) closePicker();
    });
    back.querySelector('#sch-pop-close').addEventListener('click', closePicker);
    card.addEventListener('keydown', onPickerKey);
    back.querySelector('#sch-pick-list').addEventListener('click', function (e) {
      var opt = e.target.closest('[data-opt]');
      if (opt && !opt.classList.contains('is-dis')) {
        var uid = opt.getAttribute('data-opt');
        if (e.target.closest('[data-opt-tick]') || e.ctrlKey || e.metaKey || e.shiftKey) toggleOpt(uid);
        else if (e.target.closest('[data-opt-add]')) addNow(uid);
      }
      var cp = e.target.closest('[data-copy]');
      if (cp) copyFromDay(cp.getAttribute('data-copy'));
    });
    var q = back.querySelector('#sch-pick-q');
    if (q) {
      q.addEventListener('input', function () {
        picker.q = q.value;
        picker.hl = 0;
        picker.navigated = false;
        refreshPickerList();
      });
    }
    var ok = back.querySelector('#sch-pick-ok');
    if (ok) ok.addEventListener('click', confirmPicker);
    placePicker();
    if (pickerJustOpened) {
      pickerJustOpened = false;
      try { (q || card).focus({ preventScroll: true }); } catch (e) { (q || card).focus(); }
    }
  }

  function render() {
    var state = window.AppStore.getState();
    var bodyHtml = '';
    if (subTab === 'staff') bodyHtml = renderStaffTab(state);
    else if (subTab === 'products') bodyHtml = renderProductsTab(state);
    else if (subTab === 'categories') bodyHtml = renderCategoriesTab(state);
    else if (subTab === 'schedule') bodyHtml = renderScheduleTab(state);
    else bodyHtml = renderGeneralTab(state);

    return (
      '<div class="set-tabs" id="set-tabs" role="tablist" aria-label="Mục cài đặt">' +
      SETTINGS_TABS.map(function (t) {
        var on = subTab === t[0];
        return '<button type="button" role="tab" class="set-tab' + (on ? ' is-on' : '') + '" aria-selected="' + on + '" data-stab="' + t[0] + '">' + t[1] + '</button>';
      }).join('') +
      '</div>' +
      '<div class="set-body set-' + subTab + '">' + bodyHtml + '</div>'
    );
  }

  function bind(root) {
    var state = window.AppStore.getState();
    var user = window.AppStore.getCurrentUser();
    var actor = user ? user.name : 'Admin';

    bindScrollRow(root.querySelector('#set-tabs'), 'tabs', false);
    root.querySelectorAll('[data-stab]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        subTab = btn.getAttribute('data-stab');
        picker = null;
        staffMenuId = null;
        scrollMemo.tabs = null; // căn mục vừa chọn vào giữa thanh
        window.AppMain.render();
      });
    });

    // Staff
    var addStaff = root.querySelector('#add-staff-btn');
    if (addStaff) {
      addStaff.addEventListener('click', function () {
        var name = root.querySelector('#ns-name').value.trim();
        var uname = root.querySelector('#ns-user').value.trim().toLowerCase();
        var pin = root.querySelector('#ns-pin').value.trim();
        var isAdm = root.querySelector('#ns-admin').checked;
        if (!name || !uname) {
          window.AppMain.toast('Nhập đầy đủ họ tên và tên đăng nhập');
          return;
        }
        if (!/^[0-9]{4}$/.test(pin)) {
          window.AppMain.toast('PIN phải gồm đúng 4 chữ số');
          return;
        }
        if (state.staff.some(function (s) { return s.username.toLowerCase() === uname; })) {
          window.AppMain.toast('Tên đăng nhập đã tồn tại');
          return;
        }
        window.AppStore.createStaff(uname, name, pin, isAdm).then(function () {
          window.AppMain.toast('Đã cấp tài khoản ' + uname + ' cho ' + name);
        }).catch(function (err) {
          window.AppMain.toast('Không cấp được tài khoản: ' + (err.message || err));
        });
      });
    }

    var addToggle = root.querySelector('#st-add-toggle');
    if (addToggle) {
      addToggle.addEventListener('click', function () {
        addStaffOpen = true;
        window.AppMain.render();
        var nameInp = document.getElementById('ns-name');
        if (nameInp) nameInp.focus();
      });
    }
    root.querySelectorAll('[data-staff-menu]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        staffMenuId = btn.getAttribute('data-staff-menu');
        window.AppMain.render();
      });
    });
    var menuBack = root.querySelector('#st-menu-back');
    if (menuBack) {
      var closeMenu = function () {
        staffMenuId = null;
        window.AppMain.render();
      };
      menuBack.addEventListener('click', function (e) {
        if (e.target === menuBack) closeMenu();
      });
      menuBack.querySelector('#st-menu-close').addEventListener('click', closeMenu);
      // Đóng khay sau khi chạy thao tác (handler riêng của từng nút gắn bên dưới vẫn chạy trước, vì bubble lên card sau).
      menuBack.querySelector('.st-menu').addEventListener('click', function (e) {
        if (e.target.closest('.st-mi')) closeMenu();
      });
    }

    root.querySelectorAll('[data-toggle-admin]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var st = state.staff.find(function (s) { return s.id === btn.getAttribute('data-toggle-admin'); });
        if (st) {
          st.isAdmin = !st.isAdmin;
          window.AppStore.commit(actor, 'Đổi quyền ' + st.name);
        }
      });
    });

    root.querySelectorAll('[data-toggle-active]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var st = state.staff.find(function (s) { return s.id === btn.getAttribute('data-toggle-active'); });
        if (st) {
          st.active = !st.active;
          window.AppStore.commit(actor, 'Đổi trạng thái ' + st.name);
        }
      });
    });

    root.querySelectorAll('[data-set-pin]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var st = state.staff.find(function (s) { return s.id === btn.getAttribute('data-set-pin'); });
        if (!st) return;
        var pin = window.prompt('PIN mới (4 chữ số) cho ' + st.name + ':');
        if (pin === null) return;
        if (!/^[0-9]{4}$/.test(pin.trim())) {
          window.AppMain.toast('PIN phải gồm đúng 4 chữ số');
          return;
        }
        window.AppStore.setStaffPin(st.id, pin.trim()).then(function () {
          window.AppMain.toast('Đã đổi PIN cho ' + st.name);
        }).catch(function (err) {
          window.AppMain.toast('Không đổi được PIN: ' + (err.message || err));
        });
      });
    });

    root.querySelectorAll('[data-del-staff]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var id = btn.getAttribute('data-del-staff');
        if (user && user.id === id) {
          window.AppMain.toast('Không thể tự xoá tài khoản đang đăng nhập');
          return;
        }
        var delSt = state.staff.find(function (s) { return s.id === id; });
        if (!delSt || !window.confirm('Xoá thành viên ' + delSt.name + '? Nên dùng "Khoá" nếu chỉ muốn tạm ngừng.')) return;
        state.staff = state.staff.filter(function (s) { return s.id !== id; });
        window.AppStore.commit(actor, 'Xoá thành viên');
      });
    });

    // Products
    var addProd = root.querySelector('#add-prod-btn');
    if (addProd) {
      addProd.addEventListener('click', function () {
        var name = root.querySelector('#np-name').value.trim();
        var catId = root.querySelector('#np-cat').value;
        var price = Number(root.querySelector('#np-price').value) || 0;
        var stock = Number(root.querySelector('#np-stock').value) || 0;
        if (!name) {
          window.AppMain.toast('Vui lòng nhập tên sản phẩm');
          return;
        }
        state.products.push({
          id: 'p-' + Date.now(),
          name: name,
          categoryId: catId,
          price: price,
          stock: stock,
          visible: true
        });
        window.AppStore.commit(actor, 'Thêm sản phẩm ' + name);
      });
    }

    root.querySelectorAll('[data-prod-price]').forEach(function (inp) {
      inp.addEventListener('change', function (e) {
        var p = state.products.find(function (x) { return x.id === inp.getAttribute('data-prod-price'); });
        if (p) {
          p.price = Math.max(0, Number(e.target.value) || 0);
          window.AppStore.commit(actor, 'Cập nhật giá ' + p.name);
        }
      });
    });

    root.querySelectorAll('[data-prod-stock]').forEach(function (inp) {
      inp.addEventListener('change', function (e) {
        var p = state.products.find(function (x) { return x.id === inp.getAttribute('data-prod-stock'); });
        if (p) {
          p.stock = Math.max(0, Number(e.target.value) || 0);
          window.AppStore.commit(actor, 'Cập nhật tồn kho ' + p.name);
        }
      });
    });

    root.querySelectorAll('[data-prod-vis]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var p = state.products.find(function (x) { return x.id === btn.getAttribute('data-prod-vis'); });
        if (p) {
          p.visible = !p.visible;
          window.AppStore.commit(actor, 'Đổi hiển thị ' + p.name);
        }
      });
    });

    root.querySelectorAll('[data-del-prod]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var id = btn.getAttribute('data-del-prod');
        var delP = state.products.find(function (x) { return x.id === id; });
        if (!delP || !window.confirm('Xoá sản phẩm ' + delP.name + '?')) return;
        state.products = state.products.filter(function (x) { return x.id !== id; });
        window.AppStore.commit(actor, 'Xoá sản phẩm');
      });
    });

    // Categories
    var addCat = root.querySelector('#add-cat-btn');
    if (addCat) {
      addCat.addEventListener('click', function () {
        var name = root.querySelector('#nc-name').value.trim();
        if (!name) return;
        state.categories.push({ id: 'cat-' + Date.now(), name: name, icon: 'pkg' });
        window.AppStore.commit(actor, 'Thêm danh mục ' + name);
      });
    }
    root.querySelectorAll('[data-cat-up]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var idx = Number(btn.getAttribute('data-cat-up'));
        if (idx > 0) {
          var tmp = state.categories[idx - 1];
          state.categories[idx - 1] = state.categories[idx];
          state.categories[idx] = tmp;
          window.AppStore.commit(actor, 'Sắp xếp danh mục');
        }
      });
    });
    root.querySelectorAll('[data-cat-down]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var idx = Number(btn.getAttribute('data-cat-down'));
        if (idx < state.categories.length - 1) {
          var tmp = state.categories[idx + 1];
          state.categories[idx + 1] = state.categories[idx];
          state.categories[idx] = tmp;
          window.AppStore.commit(actor, 'Sắp xếp danh mục');
        }
      });
    });
    root.querySelectorAll('[data-del-cat]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var id = btn.getAttribute('data-del-cat');
        var delC = state.categories.find(function (c) { return c.id === id; });
        if (!delC || !window.confirm('Xoá danh mục ' + delC.name + '?')) return;
        state.categories = state.categories.filter(function (c) { return c.id !== id; });
        window.AppStore.commit(actor, 'Xoá danh mục');
      });
    });

    // Schedule
    bindSchedule(root, state, actor);

    // General
    var saveGeneralConfig = function () {
      state.brandName = root.querySelector('#cfg-brand').value.trim() || 'BaBayBite';
      state.settings.bankId = root.querySelector('#cfg-bank').value;
      state.settings.accountNo = root.querySelector('#cfg-acc').value.trim();
      state.settings.accountName = root.querySelector('#cfg-accname').value.trim();
      state.settings.shipBonusPerOrder = Math.max(0, Number(root.querySelector('#cfg-bonus').value) || 0);
      window.AppStore.commit(actor, 'Cập nhật cấu hình hệ thống').then(function (ok) {
        if (ok) window.AppMain.toast('Đã lưu cấu hình');
      });
    };
    var saveCfg = root.querySelector('#save-cfg-btn');
    if (saveCfg) {
      saveCfg.addEventListener('click', saveGeneralConfig);
    }
    var forceSync = root.querySelector('#force-sync-btn');
    if (forceSync) {
      forceSync.addEventListener('click', function () {
        window.AppStore.syncNow().then(function (info) {
          window.AppMain.toast(info.label + ' — ' + info.detail);
        });
      });
    }
    var previewQr = root.querySelector('#preview-cfg-qr');
    if (previewQr) {
      previewQr.addEventListener('click', function () {
        window.AppMain.openQrModal({
          title: 'Xem trước mã VietQR cấu hình',
          amount: 25000,
          addInfo: 'Kiem tra ma VietQR ' + state.brandName
        });
      });
    }
  }

  return { render: render, bind: bind };
})();
