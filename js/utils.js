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
    var discount = calcOrderDiscount(order, subtotal);
    var ship = order.orderType === 'ship' ? Number(order.shipFee) || 0 : 0;
    return Math.max(0, subtotal - discount + ship);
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
    nowTimeStr: nowTimeStr,
    initials: initials,
    shortName: shortName,
    calcOrderSubtotal: calcOrderSubtotal,
    calcOrderDiscount: calcOrderDiscount,
    calcOrderTotal: calcOrderTotal,
    buildVietQrUrl: buildVietQrUrl,
    statusMeta: statusMeta,
    roleLabel: roleLabel,
    downloadCsv: downloadCsv,
    playBeep: playBeep
  };
})();
