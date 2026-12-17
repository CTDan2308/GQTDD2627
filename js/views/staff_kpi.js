window.AppViews = window.AppViews || {};

window.AppViews.StaffKpi = (function () {
  var selectedDate = window.AppUtils.todayIso();

  function render() {
    var state = window.AppStore.getState();
    var utils = window.AppUtils;
    var esc = utils.esc;
    var ic = window.AppIcons.icon;
    var activeShift = window.AppStore.getActiveShift();

    var dayOrders = state.orders.filter(function (o) {
      return o.date === selectedDate && o.status === 'completed';
    });

    var countRole = function (r) {
      return state.staff.filter(function (s) {
        return s.active && window.AppStore.getUserShiftRole(s.id, selectedDate, activeShift.id) === r;
      }).length;
    };
    var adminCount = state.staff.filter(function (s) { return s.active && s.isAdmin; }).length;

    var rowsData = state.staff
      .filter(function (s) { return s.active; })
      .map(function (s) {
        var role = window.AppStore.getUserShiftRole(s.id, selectedDate, activeShift.id);
        var kpiOrders = dayOrders.filter(function (o) { return o.kpiStaffId === s.id; });
        var kpiRev = kpiOrders.reduce(function (sum, o) { return sum + utils.calcOrderTotal(o); }, 0);
        return {
          staff: s,
          role: role,
          ordersCount: kpiOrders.length,
          revenue: kpiRev
        };
      });

    var tableRows = rowsData
      .map(function (r) {
        var roleBadge = r.staff.isAdmin && r.role === 'off'
          ? '<span class="badge badge-accent">Admin</span>'
          : '<span class="badge ' + (r.role === 'off' ? '' : 'badge-blue') + '">' + esc(utils.roleLabel(r.role)) + '</span>';

        return (
          '<tr>' +
          '<td><strong>' + esc(r.staff.name) + '</strong> <span class="mono muted">@' + esc(r.staff.username) + '</span></td>' +
          '<td>' + roleBadge + '</td>' +
          '<td class="mono">' + (r.role === 'off' ? '—' : esc(activeShift.start)) + '</td>' +
          '<td>' + (r.role === 'off' ? '<span class="muted">Ngoài ca</span>' : '<span class="badge badge-green"><span class="status-dot"></span>Đang trực</span>') + '</td>' +
          '<td class="mono">' + r.ordersCount + '</td>' +
          '<td class="mono"><strong>' + utils.formatVnd(r.revenue) + '</strong></td>' +
          '</tr>'
        );
      })
      .join('');

    var kpiSorted = rowsData.slice().sort(function (a, b) {
      return b.revenue - a.revenue;
    });

    return (
      '<div class="row-between">' +
      '<div><strong style="font-size:15px">Nhân sự và KPI trong ca (' + esc(activeShift.name) + ')</strong>' +
      '<div class="muted" style="font-size:13px">' + dayOrders.length + ' đơn hoàn thành ngày ' + utils.formatDateVi(selectedDate) + '</div></div>' +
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

      '<div class="card card-pad zone-card zone-blue">' +
      '<strong class="zone-title" style="display:flex;margin-bottom:12px">Bảng trực ca & KPI theo ngày</strong>' +
      '<div class="table-wrap"><table>' +
      '<thead><tr><th>Thành viên</th><th>Vai trò</th><th>Giờ ca</th><th>Trạng thái</th><th>Đơn KPI</th><th>Doanh thu KPI</th></tr></thead>' +
      '<tbody>' + tableRows + '</tbody>' +
      '</table></div>' +
      '</div>' +

      '<div class="card card-pad zone-card zone-green">' +
      '<strong class="zone-title" style="display:flex;margin-bottom:12px">Xếp hạng doanh thu KPI ngày ' + utils.formatDateVi(selectedDate) + '</strong>' +
      '<div style="display:flex;flex-direction:column;gap:8px">' +
      kpiSorted.slice(0, 8).map(function (r, idx) {
        return (
          '<div class="status-row">' +
          '<span><strong class="mono muted">#' + (idx + 1) + '</strong> ' + esc(r.staff.name) + '</span>' +
          '<span class="mono"><strong>' + utils.formatVnd(r.revenue) + '</strong> <span class="muted">(' + r.ordersCount + ' đơn)</span></span>' +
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
  }

  return { render: render, bind: bind };
})();