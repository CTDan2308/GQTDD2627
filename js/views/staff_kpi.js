window.AppViews = window.AppViews || {};

window.AppViews.StaffKpi = (function () {
  var selectedDate = window.AppUtils.todayIso();
  var selectedStaffId = '';
  var kpiScope = 'all'; // 'all' | 'day'
  var kpiOrderMode = 'active'; // 'active' (all non-cancelled/returned) | 'completed'

  function ensureSelectedStaff(activeStaff) {
    if (selectedStaffId && activeStaff.some(function (s) { return s.id === selectedStaffId; })) {
      return selectedStaffId;
    }
    var curUser = window.AppStore.getCurrentUser();
    if (curUser && activeStaff.some(function (s) { return s.id === curUser.id; })) {
      selectedStaffId = curUser.id;
      return selectedStaffId;
    }
    selectedStaffId = activeStaff.length ? activeStaff[0].id : '';
    return selectedStaffId;
  }

  function render() {
    var state = window.AppStore.getState();
    var utils = window.AppUtils;
    var esc = utils.esc;
    var ic = window.AppIcons.icon;
    var activeShift = window.AppStore.getActiveShift();
    var activeStaff = state.staff.filter(function (s) { return s.active; });
    var focusStaffId = ensureSelectedStaff(activeStaff);
    var focusStaff = activeStaff.find(function (s) { return s.id === focusStaffId; }) || null;

    var kpiOpts = {
      completedOnly: kpiOrderMode === 'completed',
      dateIso: kpiScope === 'day' ? selectedDate : ''
    };

    var dayCompletedOrders = state.orders.filter(function (o) {
      return o.date === selectedDate && o.status === 'completed';
    });

    var countRole = function (r) {
      return activeStaff.filter(function (s) {
        return window.AppStore.getUserShiftRole(s.id, selectedDate, activeShift.id) === r;
      }).length;
    };
    var adminCount = activeStaff.filter(function (s) { return s.isAdmin; }).length;

    var rowsData = activeStaff.map(function (s) {
      var role = window.AppStore.getUserShiftRole(s.id, selectedDate, activeShift.id);
      var kpi = utils.calcStaffProductKpi(s.id, state.orders, kpiOpts);
      var dayKpiOrders = dayCompletedOrders.filter(function (o) { return o.kpiStaffId === s.id; });
      var dayKpiRev = dayKpiOrders.reduce(function (sum, o) { return sum + utils.calcOrderTotal(o); }, 0);
      return {
        staff: s,
        role: role,
        kpi: kpi,
        dayOrdersCount: dayKpiOrders.length,
        dayRevenue: dayKpiRev
      };
    });

    var focusData = rowsData.find(function (r) { return r.staff.id === focusStaffId; }) || rowsData[0] || null;
    var focusKpi = focusData ? focusData.kpi : utils.calcStaffProductKpi('', state.orders, kpiOpts);

    var staffSelectOpts = activeStaff
      .map(function (s) {
        var r = rowsData.find(function (x) { return x.staff.id === s.id; });
        var rem = r ? r.kpi.totalRemaining : 91;
        return (
          '<option value="' + esc(s.id) + '"' + (s.id === focusStaffId ? ' selected' : '') + '>' +
          esc(s.name) + ' (còn ' + rem + ' SP)' +
          '</option>'
        );
      })
      .join('');

    var kpiDetailRows = focusKpi.rows
      .map(function (row) {
        var remBadge = row.remaining === 0
          ? '<span class="badge badge-green">Đạt (0)' + (row.excess > 0 ? ' +' + row.excess : '') + '</span>'
          : '<span class="badge ' + (row.sold > 0 ? 'badge-amber' : 'badge-accent') + '">Còn ' + row.remaining + '</span>';

        return (
          '<tr>' +
          '<td class="mono muted" style="text-align:center">' + row.stt + '</td>' +
          '<td>' +
          '<div class="row-gap">' +
          '<div class="product-icon has-img product-icon-sm" data-cat-tone="' + esc(row.tone) + '">' +
          '<img class="product-icon-img" src="' + esc(row.icon) + '" alt="' + esc(row.name) + '" loading="lazy" />' +
          '</div>' +
          '<strong>' + esc(row.name) + '</strong>' +
          '</div>' +
          '</td>' +
          '<td class="secondary">' + esc(row.unit) + '</td>' +
          '<td class="mono" style="text-align:center"><strong>' + row.target + '</strong></td>' +
          '<td class="mono" style="text-align:center;color:var(--green);font-weight:600">' + (row.sold > 0 ? '-' + row.sold : '0') + '</td>' +
          '<td class="mono" style="text-align:center">' + remBadge + '</td>' +
          '<td style="min-width:130px">' +
          '<div class="kpi-prog-cell">' +
          '<div class="kpi-progress-track"><div class="kpi-progress-fill' + (row.remaining === 0 ? ' is-done' : '') + '" style="width:' + row.pct + '%"></div></div>' +
          '<span class="mono muted" style="font-size:12px;min-width:34px;text-align:right">' + row.pct + '%</span>' +
          '</div>' +
          '</td>' +
          '</tr>'
        );
      })
      .join('');

    var kpiTotalRow =
      '<tr class="kpi-total-row">' +
      '<td></td>' +
      '<td><strong>Tổng chỉ tiêu KPI</strong></td>' +
      '<td class="muted">' + focusKpi.completedDishes + '/' + focusKpi.totalDishes + ' món đạt</td>' +
      '<td class="mono" style="text-align:center"><strong>' + focusKpi.totalTarget + '</strong></td>' +
      '<td class="mono" style="text-align:center;color:var(--green)"><strong>' + (focusKpi.totalSold > 0 ? '-' + focusKpi.totalSold : '0') + '</strong></td>' +
      '<td class="mono" style="text-align:center">' +
      (focusKpi.totalRemaining === 0
        ? '<span class="badge badge-green">Hoàn thành KPI!</span>'
        : '<span class="badge badge-red">Còn ' + focusKpi.totalRemaining + '</span>') +
      '</td>' +
      '<td>' +
      '<div class="kpi-prog-cell">' +
      '<div class="kpi-progress-track"><div class="kpi-progress-fill' + (focusKpi.totalRemaining === 0 ? ' is-done' : '') + '" style="width:' + focusKpi.progressPct + '%"></div></div>' +
      '<span class="mono" style="font-size:12px;font-weight:700;min-width:34px;text-align:right">' + focusKpi.progressPct + '%</span>' +
      '</div>' +
      '</td>' +
      '</tr>';

    var tableRows = rowsData
      .map(function (r) {
        var roleBadge = r.staff.isAdmin && r.role === 'off'
          ? '<span class="badge badge-accent">Admin</span>'
          : '<span class="badge ' + (r.role === 'off' ? '' : 'badge-blue') + '">' + esc(utils.roleLabel(r.role)) + '</span>';

        return (
          '<tr>' +
          '<td><strong>' + esc(r.staff.name) + '</strong> <span class="mono muted">@' + esc(r.staff.username) + '</span></td>' +
          '<td>' + roleBadge + '</td>' +
          '<td class="mono">' + (r.role === 'off' ? '—' : esc(activeShift.start + ' - ' + activeShift.end)) + '</td>' +
          '<td>' + (r.role === 'off' ? '<span class="muted">Ngoài ca</span>' : '<span class="badge badge-green"><span class="status-dot"></span>Đang trực</span>') + '</td>' +
          '</tr>'
        );
      })
      .join('');

    var kpiSorted = rowsData.slice().sort(function (a, b) {
      if (b.kpi.totalSold !== a.kpi.totalSold) return b.kpi.totalSold - a.kpi.totalSold;
      return b.kpi.revenue - a.kpi.revenue;
    });

    var scopeLabel = kpiScope === 'all' ? 'Toàn đợt bán hàng' : 'Ngày ' + utils.formatDateVi(selectedDate);
    var modeLabel = kpiOrderMode === 'active'
      ? 'Tự động trừ KPI ngay khi tạo đơn bán (không tính đơn huỷ/hoàn)'
      : 'Chỉ trừ KPI từ các đơn đã hoàn thành';

    return (
      '<div class="row-between">' +
      '<div><strong style="font-size:15px">Nhân sự và KPI trong ca (' + esc(activeShift.name) + ')</strong>' +
      '<div class="muted" style="font-size:13px">' + dayCompletedOrders.length + ' đơn hoàn thành ngày ' + utils.formatDateVi(selectedDate) + ' · Chỉ tiêu 91 SP/nhân sự</div></div>' +
      '<div class="row-gap">' +
      '<input type="date" id="staff-date" class="input input-sm" style="width:150px" value="' + esc(selectedDate) + '" />' +
      '<button type="button" class="btn btn-sm btn-secondary" id="staff-today">Hôm nay</button>' +
      '</div>' +
      '</div>' +

      '<div class="grid-4">' +
      '<div class="card stat-card stat-coral"><div class="stat-label">Trưởng ca' + ic('shield') + '</div><div class="stat-value">' + countRole('truong_ca') + '</div><div class="stat-meta">Giám sát ca trực</div></div>' +
      '<div class="card stat-card stat-blue"><div class="stat-label">Trực đơn' + ic('orders') + '</div><div class="stat-value">' + countRole('truc_don') + '</div><div class="stat-meta">Nhận đơn & VietQR</div></div>' +
      '<div class="card stat-card stat-amber"><div class="stat-label">Shipper' + ic('truck') + '</div><div class="stat-value">' + countRole('shipper') + '</div><div class="stat-meta">Giao hàng tận nơi</div></div>' +
      '<div class="card stat-card stat-teal"><div class="stat-label">Admin' + ic('users') + '</div><div class="stat-value">' + adminCount + '</div><div class="stat-meta">Quản trị hệ thống</div></div>' +
      '</div>' +

      '<div class="card card-pad zone-card zone-amber" id="kpi-detail-card" style="display:flex;flex-direction:column;gap:14px">' +
      '<div class="row-between">' +
      '<div>' +
      '<strong class="zone-title">Chỉ tiêu & Trừ dần KPI theo từng món (' + esc(scopeLabel) + ')</strong>' +
      '<div class="muted" style="font-size:12px">' + esc(modeLabel) + '</div>' +
      '</div>' +
      '<div class="row-gap">' +
      '<select id="kpi-staff-select" class="select select-sm" style="min-width:230px">' + staffSelectOpts + '</select>' +
      '<button type="button" class="chip chip-sm ' + (kpiScope === 'all' ? 'active' : '') + '" data-kpi-scope="all">Toàn đợt</button>' +
      '<button type="button" class="chip chip-sm ' + (kpiScope === 'day' ? 'active' : '') + '" data-kpi-scope="day">Theo ngày</button>' +
      '<button type="button" class="chip chip-sm ' + (kpiOrderMode === 'active' ? 'active' : '') + '" data-kpi-mode="active">Mọi đơn bán</button>' +
      '<button type="button" class="chip chip-sm ' + (kpiOrderMode === 'completed' ? 'active' : '') + '" data-kpi-mode="completed">Chỉ đơn hoàn thành</button>' +
      '</div>' +
      '</div>' +

      (focusStaff
        ? '<div class="kpi-summary-strip">' +
          '<div class="kpi-summary-person">' +
          '<span class="avatar">' + esc(utils.initials(focusStaff.name)) + '</span>' +
          '<div>' +
          '<div style="font-weight:700;font-size:14px">' + esc(focusStaff.name) + ' <span class="mono muted" style="font-weight:500">@' + esc(focusStaff.username) + '</span></div>' +
          '<div class="muted" style="font-size:12px">' + focusKpi.ordersCount + ' đơn KPI · Doanh thu ' + utils.formatVnd(focusKpi.revenue) + '</div>' +
          '</div>' +
          '</div>' +
          '<div class="row-gap kpi-summary-pills">' +
          '<span class="badge">Chỉ tiêu: <strong class="mono">' + focusKpi.totalTarget + '</strong></span>' +
          '<span class="badge badge-green">Đã bán: <strong class="mono">' + focusKpi.totalSold + '</strong></span>' +
          '<span class="badge ' + (focusKpi.totalRemaining === 0 ? 'badge-green' : 'badge-red') + '">Còn lại: <strong class="mono">' + focusKpi.totalRemaining + '</strong></span>' +
          '<span class="badge badge-blue">Tiến độ: <strong class="mono">' + focusKpi.progressPct + '%</strong></span>' +
          '</div>' +
          '</div>'
        : '') +

      '<div class="table-wrap"><table>' +
      '<thead><tr>' +
      '<th style="width:52px;text-align:center">STT</th>' +
      '<th>Tên sản phẩm</th>' +
      '<th>Đơn vị</th>' +
      '<th style="text-align:center">KPI gốc</th>' +
      '<th style="text-align:center">Đã bán</th>' +
      '<th style="text-align:center">KPI còn lại</th>' +
      '<th>Tiến độ</th>' +
      '</tr></thead>' +
      '<tbody>' + kpiDetailRows + '</tbody>' +
      '<tfoot>' + kpiTotalRow + '</tfoot>' +
      '</table></div>' +
      '</div>' +

      '<div class="card card-pad zone-card zone-blue">' +
      '<div class="row-between" style="margin-bottom:12px">' +
      '<strong class="zone-title">Bảng ca trực (' + esc(activeShift.name) + ' · ' + utils.formatDateVi(selectedDate) + ')</strong>' +
      '<span class="mono muted" style="font-size:12px">' + esc(activeShift.start + ' - ' + activeShift.end) + '</span>' +
      '</div>' +
      '<div class="table-wrap"><table>' +
      '<thead><tr><th>Thành viên</th><th>Vai trò</th><th>Giờ ca</th><th>Trạng thái</th></tr></thead>' +
      '<tbody>' + tableRows + '</tbody>' +
      '</table></div>' +
      '</div>' +

      '<div class="card card-pad zone-card zone-green">' +
      '<strong class="zone-title" style="display:flex;margin-bottom:12px">Xếp hạng tiến độ KPI (' + esc(scopeLabel) + ')</strong>' +
      '<div style="display:flex;flex-direction:column;gap:8px">' +
      kpiSorted.slice(0, 10).map(function (r, idx) {
        return (
          '<div class="status-row" data-select-kpi-staff="' + esc(r.staff.id) + '" style="cursor:pointer">' +
          '<span><strong class="mono muted">#' + (idx + 1) + '</strong> ' + esc(r.staff.name) + '</span>' +
          '<span class="mono"><strong>' + r.kpi.totalSold + '/' + r.kpi.totalTarget + ' SP</strong> ' +
          '<span class="muted">(còn ' + r.kpi.totalRemaining + ' · ' + utils.formatVnd(r.kpi.revenue) + ')</span></span>' +
          '</div>'
        );
      }).join('') +
      '</div>' +
      '</div>'
    );
  }

  function bind(root) {
    var inp = root.querySelector('#staff-date');
    if (inp) {
      inp.addEventListener('change', function (e) {
        selectedDate = e.target.value || window.AppUtils.todayIso();
        window.AppMain.render();
      });
    }
    var todayBtn = root.querySelector('#staff-today');
    if (todayBtn) {
      todayBtn.addEventListener('click', function () {
        selectedDate = window.AppUtils.todayIso();
        window.AppMain.render();
      });
    }
    var staffSel = root.querySelector('#kpi-staff-select');
    if (staffSel) {
      staffSel.addEventListener('change', function (e) {
        selectedStaffId = e.target.value;
        window.AppMain.render();
      });
    }
    root.querySelectorAll('[data-kpi-scope]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        kpiScope = btn.getAttribute('data-kpi-scope') || 'all';
        window.AppMain.render();
      });
    });
    root.querySelectorAll('[data-kpi-mode]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        kpiOrderMode = btn.getAttribute('data-kpi-mode') || 'active';
        window.AppMain.render();
      });
    });
    root.querySelectorAll('[data-select-kpi-staff]').forEach(function (el) {
      el.addEventListener('click', function () {
        var uid = el.getAttribute('data-select-kpi-staff');
        if (!uid) return;
        selectedStaffId = uid;
        window.AppMain.render();
        var card = document.getElementById('kpi-detail-card');
        if (card && card.scrollIntoView) {
          card.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
        }
      });
    });
  }

  return { render: render, bind: bind };
})();
