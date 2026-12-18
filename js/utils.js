window.AppUtils = (function () {
  function esc(str) {
    if (str === null || str === undefined) return '';
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function formatVnd(amount) {
    var num = Math.round(Number(amount) || 0);
    return num.toLocaleString('vi-VN') + 'đ';
  }

  function todayIso() {
    var d = new Date();
    var y = d.getFullYear();
    var m = String(d.getMonth() + 1).padStart(2, '0');
    var day = String(d.getDate()).padStart(2, '0');
    return y + '-' + m + '-' + day;
  }

  function addDaysIso(iso, delta) {
    var parts = iso.split('-').map(Number);
    var d = new Date(parts[0], parts[1] - 1, parts[2] + delta);
    var y = d.getFullYear();
    var m = String(d.getMonth() + 1).padStart(2, '0');
    var day = String(d.getDate()).padStart(2, '0');
    return y + '-' + m + '-' + day;
  }

  function formatDateVi(iso) {
    if (!iso) return '';
    var parts = iso.split('-');
    if (parts.length !== 3) return iso;
    return parts[2] + '/' + parts[1] + '/' + parts[0];
  }

  function formatScheduledLabel(scheduledDate, scheduledTime) {
    var d = String(scheduledDate || '').trim();
    var t = String(scheduledTime || '').trim();
    if (d && t) return t + ' · ' + formatDateVi(d);
    if (d) return formatDateVi(d);
    if (t) return t;
    return '';
  }

  function nowTimeStr() {
    var d = new Date();
    return (
      String(d.getHours()).padStart(2, '0') +
      ':' +
      String(d.getMinutes()).padStart(2, '0')
    );
  }

  function initials(name) {
    var parts = String(name || '').trim().split(/\s+/).filter(Boolean);
    if (!parts.length) return 'NV';
    if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
    return (parts[parts.length - 2][0] + parts[parts.length - 1][0]).toUpperCase();
  }

  function shortName(name) {
    var parts = String(name || '').trim().split(/\s+/).filter(Boolean);
    return parts.length ? parts[parts.length - 1] : '';
  }

  function normalizeVi(str) {
    return String(str || '')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[đĐ]/g, 'd')
      .toLowerCase()
      .replace(/\s+/g, ' ')
      .trim();
  }

  var AUTO_COMBO_RULES = [
    {
      id: 'combo_sieu_hoi',
      name: 'Combo siêu hời',
      desc: '1 bánh tráng + 1 xoài lắc',
      slots: ['banh_trang', 'xoai_lac'],
      price: 22000
    },
    {
      id: 'combo_an_vat',
      name: 'Combo ăn vặt',
      desc: '1 milo + 1 bánh quy',
      slots: ['milo', 'banh_quy'],
      price: 30000
    },
    {
      id: 'combo_xe_chieu',
      name: 'Combo xế chiều',
      desc: '1 bánh bò/bánh da lợn + 1 milo',
      slots: ['banh_bo_da_lon', 'milo'],
      price: 35000
    }
  ];

  function classifyComboSlot(itemName) {
    var norm = normalizeVi(itemName);
    if (!norm || norm.indexOf('combo') !== -1) return null;
    if (norm.indexOf('banh trang') !== -1) return 'banh_trang';
    if (norm.indexOf('xoai lac') !== -1) return 'xoai_lac';
    if (norm.indexOf('milo') !== -1) return 'milo';
    if (norm.indexOf('banh quy') !== -1) return 'banh_quy';
    if (norm.indexOf('banh bo') !== -1 || norm.indexOf('banh da lon') !== -1) return 'banh_bo_da_lon';
    return null;
  }

  function calcOrderCombos(order) {
    var items = (order && order.items) || [];
    var pools = {
      banh_trang: [],
      xoai_lac: [],
      milo: [],
      banh_quy: [],
      banh_bo_da_lon: []
    };

    items.forEach(function (it) {
      var slot = classifyComboSlot(it.name);
      var qty = Math.max(0, Math.floor(Number(it.qty) || 0));
      var price = Number(it.price) || 0;
      if (!slot || qty <= 0) return;
      for (var i = 0; i < qty; i += 1) {
        pools[slot].push(price);
      }
    });

    Object.keys(pools).forEach(function (k) {
      pools[k].sort(function (a, b) {
        return b - a;
      });
    });

    var appliedMap = {};
    var appliedOrder = [];
    var totalSavings = 0;
    var totalComboCount = 0;

    while (true) {
      var bestRule = null;
      var bestSavings = 0;
      var bestRegular = 0;

      for (var r = 0; r < AUTO_COMBO_RULES.length; r += 1) {
        var rule = AUTO_COMBO_RULES[r];
        var p0 = pools[rule.slots[0]];
        var p1 = pools[rule.slots[1]];
        if (!p0.length || !p1.length) continue;
        var regularPrice = p0[0] + p1[0];
        var savings = regularPrice - rule.price;
        if (savings > bestSavings) {
          bestSavings = savings;
          bestRule = rule;
          bestRegular = regularPrice;
        }
      }

      if (!bestRule || bestSavings <= 0) break;

      pools[bestRule.slots[0]].shift();
      pools[bestRule.slots[1]].shift();

      if (!appliedMap[bestRule.id]) {
        appliedMap[bestRule.id] = {
          id: bestRule.id,
          name: bestRule.name,
          desc: bestRule.desc,
          unitPrice: bestRule.price,
          qty: 0,
          comboTotal: 0,
          regularTotal: 0,
          savings: 0
        };
        appliedOrder.push(appliedMap[bestRule.id]);
      }

      var entry = appliedMap[bestRule.id];
      entry.qty += 1;
      entry.comboTotal += bestRule.price;
      entry.regularTotal += bestRegular;
      entry.savings += bestSavings;
      totalSavings += bestSavings;
      totalComboCount += 1;
    }

    return {
      combos: appliedOrder,
      totalSavings: totalSavings,
      totalComboCount: totalComboCount
    };
  }

  function calcOrderSubtotal(order) {
    return (order.items || []).reduce(function (sum, it) {
      return sum + (Number(it.price) || 0) * (Number(it.qty) || 0);
    }, 0);
  }

  function calcOrderDiscount(order, subtotal) {
    var val = Number(order.discountValue) || 0;
    if (!val) return 0;
    if (order.discountType === 'percent') {
      return Math.min(subtotal, Math.round((subtotal * val) / 100));
    }
    return Math.min(subtotal, val);
  }

  function calcOrderTotal(order) {
    var subtotal = calcOrderSubtotal(order);
    var comboInfo = calcOrderCombos(order);
    var afterCombo = Math.max(0, subtotal - comboInfo.totalSavings);
    var discount = calcOrderDiscount(order, afterCombo);
    var ship = order.orderType === 'ship' ? Number(order.shipFee) || 0 : 0;
    return Math.max(0, afterCombo - discount + ship);
  }

  var STAFF_KPI_TARGETS = [
    { id: 'flan', name: 'Bánh plan', unit: 'Cốc', target: 12, icon: './assets/dishes/banh-flan.svg?v=2', tone: 'flan' },
    { id: 'milo', name: 'Milo nóng/ lạnh', unit: 'Cốc (360 ml)', target: 12, icon: './assets/dishes/milo.svg?v=2', tone: 'milo' },
    { id: 'banh_quy', name: 'Bánh quy que chấm sữa', unit: 'Gói kèm sữa (70g)', target: 12, icon: './assets/dishes/banh-quy-que.svg?v=2', tone: 'biscuit' },
    { id: 'banh_trang', name: 'Bánh tráng', unit: 'Túi', target: 19, icon: './assets/dishes/banh-trang.svg?v=2', tone: 'banhtrang' },
    { id: 'banh_da_lon_bo', name: 'Bánh da lợn/bánh bò', unit: 'Hộp (5 cái)', target: 12, icon: './assets/dishes/banh-da-lon-bo.svg?v=2', tone: 'layercake' },
    { id: 'banh_beo', name: 'Bánh bèo', unit: '10 cái', target: 12, icon: './assets/dishes/banh-beo.svg?v=2', tone: 'banhbeo' },
    { id: 'xoai_lac', name: 'Xoài lắc muối ớt', unit: 'Cốc (500ml)', target: 12, icon: './assets/dishes/xoai-lac.svg?v=2', tone: 'mango' }
  ];

  function classifyKpiProduct(itemName) {
    var norm = normalizeVi(itemName);
    if (!norm) return null;
    if (norm.indexOf('plan') !== -1 || norm.indexOf('flan') !== -1 || norm.indexOf('panna') !== -1) return 'flan';
    if (norm.indexOf('milo') !== -1 || norm.indexOf('cacao') !== -1 || norm.indexOf('ca cao') !== -1) return 'milo';
    if (norm.indexOf('banh quy') !== -1 || norm.indexOf('que cham') !== -1 || norm.indexOf('cookie') !== -1) return 'banh_quy';
    if (norm.indexOf('banh trang') !== -1) return 'banh_trang';
    if (norm.indexOf('da lon') !== -1 || norm.indexOf('banh bo') !== -1) return 'banh_da_lon_bo';
    if (norm.indexOf('banh beo') !== -1) return 'banh_beo';
    if (norm.indexOf('xoai') !== -1) return 'xoai_lac';
    return null;
  }

  function calcStaffProductKpi(staffId, orders, opts) {
    var options = opts || {};
    var completedOnly = Boolean(options.completedOnly);
    var dateIso = options.dateIso || '';

    var soldMap = {};
    STAFF_KPI_TARGETS.forEach(function (t) { soldMap[t.id] = 0; });

    var matchedOrders = 0;
    var matchedRevenue = 0;

    (orders || []).forEach(function (o) {
      if (!o || o.kpiStaffId !== staffId) return;
      if (dateIso && o.date !== dateIso) return;
      if (completedOnly) {
        if (o.status !== 'completed') return;
      } else {
        if (o.status === 'cancelled' || o.status === 'returned') return;
      }
      matchedOrders += 1;
      matchedRevenue += calcOrderTotal(o);
      (o.items || []).forEach(function (it) {
        var key = classifyKpiProduct(it.name);
        if (!key) return;
        var qty = Math.max(0, Number(it.qty) || 0);
        soldMap[key] = (soldMap[key] || 0) + qty;
      });
    });

    var totalTarget = 0;
    var totalSold = 0;
    var totalRemaining = 0;
    var totalCappedSold = 0;
    var completedDishes = 0;

    var rows = STAFF_KPI_TARGETS.map(function (t, idx) {
      var sold = soldMap[t.id] || 0;
      var remaining = Math.max(0, t.target - sold);
      var excess = Math.max(0, sold - t.target);
      var pct = t.target > 0 ? Math.min(100, Math.round((sold / t.target) * 100)) : 100;
      totalTarget += t.target;
      totalSold += sold;
      totalRemaining += remaining;
      totalCappedSold += Math.min(t.target, sold);
      if (remaining === 0) completedDishes += 1;
      return {
        stt: idx + 1,
        id: t.id,
        name: t.name,
        unit: t.unit,
        icon: t.icon,
        tone: t.tone,
        target: t.target,
        sold: sold,
        remaining: remaining,
        excess: excess,
        pct: pct
      };
    });

    var progressPct = totalTarget > 0 ? Math.min(100, Math.round((totalCappedSold / totalTarget) * 100)) : 100;

    return {
      rows: rows,
      totalTarget: totalTarget,
      totalSold: totalSold,
      totalRemaining: totalRemaining,
      completedDishes: completedDishes,
      totalDishes: STAFF_KPI_TARGETS.length,
      progressPct: progressPct,
      ordersCount: matchedOrders,
      revenue: matchedRevenue
    };
  }

  function buildVietQrUrl(bankCfg, amount, addInfo) {
    if (!bankCfg || !bankCfg.bankId || !bankCfg.accountNo) return '';
    var params = new URLSearchParams();
    if (amount > 0) params.set('amount', String(Math.round(amount)));
    if (addInfo) params.set('addInfo', addInfo);
    if (bankCfg.accountName) params.set('accountName', bankCfg.accountName);
    return (
      'https://img.vietqr.io/image/' +
      encodeURIComponent(bankCfg.bankId) +
      '-' +
      encodeURIComponent(bankCfg.accountNo) +
      '-compact2.png?' +
      params.toString()
    );
  }

  function statusMeta(status) {
    var map = {
      pending_approval: { label: 'Khách đặt chờ duyệt', cls: 'badge-amber' },
      scheduled: { label: 'Đặt trước', cls: 'badge-blue' },
      waiting_shipper: { label: 'Chờ shipper', cls: 'badge-accent' },
      picked_up: { label: 'Đã lấy hàng', cls: 'badge-blue' },
      delivering: { label: 'Đang giao', cls: 'badge-amber' },
      counter_ready: { label: 'Chờ nhận tại quầy', cls: 'badge-blue' },
      completed: { label: 'Hoàn thành', cls: 'badge-green' },
      returned: { label: 'Hoàn hàng', cls: 'badge-red' },
      cancelled: { label: 'Đã huỷ', cls: '' }
    };
    return map[status] || { label: status, cls: '' };
  }

  function roleLabel(role) {
    var map = {
      truong_ca: 'Trưởng ca',
      truc_don: 'Trực đơn',
      shipper: 'Shipper',
      off: 'Ngoài ca'
    };
    return map[role] || 'Ngoài ca';
  }

  function downloadCsv(filename, rows) {
    var csv = rows
      .map(function (r) {
        return r
          .map(function (cell) {
            var s = String(cell === null || cell === undefined ? '' : cell).replace(/"/g, '""');
            return '"' + s + '"';
          })
          .join(',');
      })
      .join('\r\n');
    var blob = new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8;' });
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }

  function playBeep() {
    try {
      var Ctx = window.AudioContext || window.webkitAudioContext;
      if (!Ctx) return;
      var ctx = new Ctx();
      var osc = ctx.createOscillator();
      var gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.value = 660;
      gain.gain.value = 0.05;
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + 0.12);
    } catch (e) {
      // Ignore audio errors when blocked by browser autoplay policy
    }
  }

  return {
    esc: esc,
    formatVnd: formatVnd,
    todayIso: todayIso,
    addDaysIso: addDaysIso,
    formatDateVi: formatDateVi,
    formatScheduledLabel: formatScheduledLabel,
    nowTimeStr: nowTimeStr,
    initials: initials,
    shortName: shortName,
    calcOrderSubtotal: calcOrderSubtotal,
    calcOrderDiscount: calcOrderDiscount,
    calcOrderCombos: calcOrderCombos,
    calcOrderTotal: calcOrderTotal,
    AUTO_COMBO_RULES: AUTO_COMBO_RULES,
    STAFF_KPI_TARGETS: STAFF_KPI_TARGETS,
    classifyKpiProduct: classifyKpiProduct,
    calcStaffProductKpi: calcStaffProductKpi,
    normalizeVi: normalizeVi,
    buildVietQrUrl: buildVietQrUrl,
    statusMeta: statusMeta,
    roleLabel: roleLabel,
    downloadCsv: downloadCsv,
    playBeep: playBeep
  };
})();
