window.AppViews = window.AppViews || {};

window.AppViews.Leaderboard = (function () {
  function renderBoard(title, subtitle, entries, formatVal, zoneCls) {
    var esc = window.AppUtils.esc;
    var top3 = entries.slice(0, 3);
    var rest = entries.slice(3, 10);

    var podiumHtml = top3
      .map(function (item, idx) {
        var rankCls = idx === 0 ? ' first' : idx === 1 ? ' second' : ' third';
        var badgeCls = idx === 0 ? 'badge-amber' : idx === 1 ? 'badge-blue' : 'badge-accent';
        return (
          '<div class="podium-item' + rankCls + '">' +
          '<span class="badge ' + badgeCls + '" style="width:fit-content">Hạng ' + (idx + 1) + '</span>' +
          '<strong style="font-size:15px">' + esc(item.name) + '</strong>' +
          '<span class="mono" style="font-size:18px;font-weight:600">' + esc(formatVal(item.value)) + '</span>' +
          '<span class="muted" style="font-size:12px">' + esc(item.meta) + '</span>' +
          '</div>'
        );
      })
      .join('');

    var listHtml = rest
      .map(function (item, idx) {
        return (
          '<div class="status-row">' +
          '<span><strong class="mono muted">#' + (idx + 4) + '</strong> ' + esc(item.name) + '</span>' +
          '<span class="mono"><strong>' + esc(formatVal(item.value)) + '</strong> <span class="muted">· ' + esc(item.meta) + '</span></span>' +
          '</div>'
        );
      })
      .join('');

    return (
      '<div class="card card-pad zone-card ' + (zoneCls || 'zone-coral') + '">' +
      '<div class="row-between" style="margin-bottom:14px">' +
      '<div><strong class="zone-title">' + esc(title) + '</strong>' +
      '<div class="muted" style="font-size:12px">' + esc(subtitle) + '</div></div>' +
      '</div>' +
      (top3.length ? '<div class="podium">' + podiumHtml + '</div>' : '<p class="muted">Chưa có dữ liệu</p>') +
      '<div style="display:flex;flex-direction:column;gap:6px">' + listHtml + '</div>' +
      '</div>'
    );
  }

  function render() {
    var state = window.AppStore.getState();
    var utils = window.AppUtils;

    var salesMap = {};
    var shipMap = {};
    var shiftMap = {};

    state.staff.forEach(function (s) {
      if (!s.active) return;
      salesMap[s.id] = { name: s.name, value: 0, count: 0 };
      shipMap[s.id] = { name: s.name, value: 0, count: 0 };
      shiftMap[s.id] = { name: s.name, value: 0 };
    });

    state.orders.forEach(function (o) {
      if (o.status !== 'completed') return;
      if (o.kpiStaffId && salesMap[o.kpiStaffId]) {
        salesMap[o.kpiStaffId].value += utils.calcOrderTotal(o);
        salesMap[o.kpiStaffId].count += 1;
      }
      if (o.orderType === 'ship' && o.shipperId && shipMap[o.shipperId]) {
        shipMap[o.shipperId].value += Number(o.shipFee) || 0;
        shipMap[o.shipperId].count += 1;
      }
    });

    Object.keys(state.schedule || {}).forEach(function (date) {
      var dayObj = state.schedule[date] || {};
      Object.keys(dayObj).forEach(function (shId) {
        var slot = dayObj[shId] || {};
        ['truong_ca', 'truc_don', 'shipper'].forEach(function (roleKey) {
          (slot[roleKey] || []).forEach(function (uid) {
            if (shiftMap[uid]) shiftMap[uid].value += 1;
          });
        });
      });
    });

    var salesList = Object.keys(salesMap)
      .map(function (k) {
        return { name: salesMap[k].name, value: salesMap[k].value, meta: salesMap[k].count + ' đơn KPI' };
      })
      .sort(function (a, b) { return b.value - a.value; });

    var shipList = Object.keys(shipMap)
      .map(function (k) {
        return { name: shipMap[k].name, value: shipMap[k].value, meta: shipMap[k].count + ' đơn giao' };
      })
      .sort(function (a, b) { return b.value - a.value; });

    var shiftList = Object.keys(shiftMap)
      .map(function (k) {
        return { name: shiftMap[k].name, value: shiftMap[k].value, meta: shiftMap[k].value + ' ca phân công' };
      })
      .sort(function (a, b) { return b.value - a.value; });

    return (
      renderBoard('KPI bán hàng', 'Tổng doanh thu từ các đơn hoàn thành', salesList, utils.formatVnd, 'zone-coral') +
      renderBoard('Doanh thu Shipper', 'Tổng phí ship từ các đơn giao thành công', shipList, utils.formatVnd, 'zone-teal') +
      renderBoard('Chăm chỉ nhất', 'Tổng số ca trực được phân công (Trưởng ca, Trực đơn, Shipper)', shiftList, function (v) { return v + ' ca'; }, 'zone-blue')
    );
  }

  function bind() {}

  return { render: render, bind: bind };
})();