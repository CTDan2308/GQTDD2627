window.AppViews = window.AppViews || {};

window.AppViews.Dashboard = (function () {
  var subTab = 'daily';
  var selectedDate = window.AppUtils.todayIso();

  function render() {
    var state = window.AppStore.getState();
    var utils = window.AppUtils;
    var esc = utils.esc;
    var ic = window.AppIcons.icon;
    var isAdmin = window.AppStore.isAdminView();

    var scopedOrders = subTab === 'daily'
      ? state.orders.filter(function (o) { return o.date === selectedDate; })
      : state.orders;

    var nonCancelled = scopedOrders.filter(function (o) { return o.status !== 'cancelled' && o.status !== 'returned'; });
    var completed = scopedOrders.filter(function (o) { return o.status === 'completed'; });
    var inProgress = scopedOrders.filter(function (o) {
      return ['waiting_shipper', 'picked_up', 'delivering', 'counter_ready', 'scheduled', 'pending_approval'].indexOf(o.status) !== -1;
    });

    var revenue = nonCancelled.reduce(function (sum, o) { return sum + utils.calcOrderTotal(o); }, 0);
    var shipRevenue = nonCancelled.reduce(function (sum, o) {
      return sum + (o.orderType === 'ship' ? Number(o.shipFee) || 0 : 0);
    }, 0);

    // Chart buckets
    var buckets = [];
    if (subTab === 'daily') {
      var hours = ['08h', '10h', '12h', '14h', '16h', '18h', '20h', '22h'];
      buckets = hours.map(function (hLabel, idx) {
        var minH = 7 + idx * 2;
        var maxH = minH + 2;
        var count = scopedOrders.filter(function (o) {
          var hr = parseInt(String(o.time || '0').split(':')[0], 10);
          return hr >= minH && hr < maxH && o.status !== 'cancelled';
        }).length;
        return { label: hLabel, value: count, display: String(count) };
      });
    } else {
      var daysMap = {};
      state.orders.forEach(function (o) {
        if (o.status === 'cancelled' || o.status === 'returned') return;
        daysMap[o.date] = (daysMap[o.date] || 0) + utils.calcOrderTotal(o);
      });
      var sortedDays = Object.keys(daysMap).sort().slice(-10);
      buckets = sortedDays.map(function (d) {
        var val = daysMap[d];
        return {
          label: d.slice(8) + '/' + d.slice(5, 7),
          value: val,
          display: val >= 1000 ? Math.round(val / 1000) + 'k' : String(val)
        };
      });
    }

    var maxVal = Math.max.apply(null, buckets.map(function (b) { return b.value; }).concat([1]));
    var chartBars = buckets
      .map(function (b) {
        var hPct = Math.max(4, Math.round((b.value / maxVal) * 100));
        var isPeak = b.value > 0 && b.value === maxVal;
        return (
          '<div class="bar-col">' +
          '<span class="bar-val">' + esc(b.display) + '</span>' +
          '<div class="bar-fill' + (isPeak ? ' peak' : '') + '" style="height:' + hPct + '%"></div>' +
          '<span class="bar-lbl">' + esc(b.label) + '</span>' +
          '</div>'
        );
      })
      .join('');

    // Status breakdown (No Pha chế / Đang pha / Sẵn sàng)
    var statusKeys = [
      'pending_approval',
      'scheduled',
      'waiting_shipper',
      'delivering',
      'counter_ready',
      'completed',
      'returned',
      'cancelled'
    ];
    var statusRows = statusKeys
      .map(function (k) {
        var count = scopedOrders.filter(function (o) { return o.status === k; }).length;
        var m = utils.statusMeta(k);
        return (
          '<div class="status-row">' +
          '<span class="badge ' + m.cls + '"><span class="status-dot"></span>' + esc(m.label) + '</span>' +
          '<strong class="mono">' + count + '</strong>' +
          '</div>'
        );
      })
      .join('');

    var recentRows = scopedOrders
      .slice(0, 20)
      .map(function (o) {
        var m = utils.statusMeta(o.status);
        var creator = state.staff.find(function (s) { return s.id === o.createdBy; });
        var kpi = state.staff.find(function (s) { return s.id === o.kpiStaffId; });
        var itemsText = o.items.map(function (it) { return it.qty + 'x ' + it.name; }).join(', ');
        return (
          '<tr>' +
          '<td class="mono"><strong>' + esc(o.id) + '</strong></td>' +
          '<td>' + esc(o.customerName) + '</td>' +
          '<td class="mono muted">' + esc(o.time) + '</td>' +
          '<td style="max-width:260px">' + esc(itemsText) + '</td>' +
          '<td class="mono"><strong>' + utils.formatVnd(utils.calcOrderTotal(o)) + '</strong></td>' +
          '<td><span class="badge">' + (o.orderType === 'ship' ? 'Shipper' : 'Tại chỗ') + '</span></td>' +
          '<td>' + (creator ? esc(utils.shortName(creator.name)) : '—') + '</td>' +
          '<td>' + (kpi ? esc(utils.shortName(kpi.name)) : '—') + '</td>' +
          '<td><span class="badge ' + m.cls + '"><span class="status-dot"></span>' + esc(m.label) + '</span></td>' +
          (isAdmin
            ? '<td><button type="button" class="btn btn-sm btn-ghost" data-dash-del="' + esc(o.id) + '" title="Xoá đơn">' + ic('trash') + '</button></td>'
            : '') +
          '</tr>'
        );
      })
      .join('');

    return (
      '<div class="row-between">' +
      '<div class="row-gap">' +
      '<button type="button" class="chip ' + (subTab === 'daily' ? 'active' : '') + '" data-dtab="daily">Theo ngày</button>' +
      '<button type="button" class="chip ' + (subTab === 'chain' ? 'active' : '') + '" data-dtab="chain">Toàn chuỗi</button>' +
      '</div>' +
      (subTab === 'daily'
        ? '<div class="row-gap">' +
          '<button type="button" class="btn btn-sm btn-secondary" id="dash-prev">' + ic('chevLeft') + '</button>' +
          '<input type="date" id="dash-date" class="input input-sm" style="width:150px" value="' + esc(selectedDate) + '" />' +
          '<button type="button" class="btn btn-sm btn-secondary" id="dash-next">' + ic('chevRight') + '</button>' +
          '<button type="button" class="btn btn-sm btn-secondary" id="dash-today">Hôm nay</button>' +
          '</div>'
        : '<span class="muted" style="font-size:13px">' + state.orders.length + ' đơn trên toàn hệ thống</span>') +
      '</div>' +

      '<div class="grid-4">' +
      '<div class="card stat-card stat-blue"><div class="stat-label">Tổng đơn' + ic('orders') + '</div><div class="stat-value">' + scopedOrders.length + '</div><div class="stat-meta">' + completed.length + ' đơn đã hoàn thành</div></div>' +
      '<div class="card stat-card stat-green"><div class="stat-label">Doanh thu VietQR' + ic('qr') + '</div><div class="stat-value">' + utils.formatVnd(revenue) + '</div><div class="stat-meta">Không tính đơn huỷ và hoàn</div></div>' +
      '<div class="card stat-card stat-amber"><div class="stat-label">Đang xử lý' + ic('truck') + '</div><div class="stat-value">' + inProgress.length + '</div><div class="stat-meta">Chờ shipper, đang giao, tại quầy</div></div>' +
      '<div class="card stat-card stat-teal"><div class="stat-label">Thu phí ship' + ic('mapPin') + '</div><div class="stat-value">' + utils.formatVnd(shipRevenue) + '</div><div class="stat-meta">Từ các đơn giao hàng</div></div>' +
      '</div>' +

      '<div class="dash-chart-row">' +
      '<div class="card card-pad zone-card zone-blue">' +
      '<div class="row-between" style="margin-bottom:8px">' +
      '<strong class="zone-title">' + (subTab === 'daily' ? 'Đơn hàng theo khung giờ' : 'Doanh thu theo ngày') + '</strong>' +
      '<span class="muted" style="font-size:12px">' + (subTab === 'daily' ? utils.formatDateVi(selectedDate) : 'Các ngày gần đây') + '</span>' +
      '</div>' +
      '<div class="bar-chart">' + chartBars + '</div>' +
      '</div>' +
      '<div class="card card-pad zone-card zone-amber">' +
      '<strong class="zone-title" style="display:flex;margin-bottom:12px">Trạng thái đơn</strong>' +
      '<div class="status-list">' + statusRows + '</div>' +
      '</div>' +
      '</div>' +

      '<div class="card card-pad zone-card zone-teal">' +
      '<div class="row-between" style="margin-bottom:12px">' +
      '<strong class="zone-title">Đơn hàng gần đây</strong>' +
      '<span class="muted" style="font-size:12px">Hiển thị tối đa 20 đơn mới nhất</span>' +
      '</div>' +
      '<div class="table-wrap">' +
      '<table>' +
      '<thead><tr><th>Mã đơn</th><th>Khách hàng</th><th>Giờ</th><th>Sản phẩm</th><th>Tổng</th><th>Loại</th><th>Người tạo</th><th>Người KPI</th><th>Trạng thái</th>' + (isAdmin ? '<th></th>' : '') + '</tr></thead>' +
      '<tbody>' + (recentRows || '<tr><td colspan="10" class="muted" style="text-align:center">Chưa có đơn hàng trong phạm vi này</td></tr>') + '</tbody>' +
      '</table>' +
      '</div>' +
      '</div>'
    );
  }

  function bind(root) {
    root.querySelectorAll('[data-dtab]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        subTab = btn.getAttribute('data-dtab');
        window.AppMain.render();
      });
    });

    var dateInp = root.querySelector('#dash-date');
    if (dateInp) {
      dateInp.addEventListener('change', function (e) {
        selectedDate = e.target.value || window.AppUtils.todayIso();
        window.AppMain.render();
      });
    }
    var prevBtn = root.querySelector('#dash-prev');
    if (prevBtn) {
      prevBtn.addEventListener('click', function () {
        selectedDate = window.AppUtils.addDaysIso(selectedDate, -1);
        window.AppMain.render();
      });
    }
    var nextBtn = root.querySelector('#dash-next');
    if (nextBtn) {
      nextBtn.addEventListener('click', function () {
        selectedDate = window.AppUtils.addDaysIso(selectedDate, 1);
        window.AppMain.render();
      });
    }
    var todayBtn = root.querySelector('#dash-today');
    if (todayBtn) {
      todayBtn.addEventListener('click', function () {
        selectedDate = window.AppUtils.todayIso();
        window.AppMain.render();
      });
    }

    root.querySelectorAll('[data-dash-del]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var id = btn.getAttribute('data-dash-del');
        if (!window.confirm('Xoá vĩnh viễn đơn ' + id + '? Không khôi phục được.')) return;
        window.AppStore.deleteOrder(id);
      });
    });
  }

  return { render: render, bind: bind };
})();