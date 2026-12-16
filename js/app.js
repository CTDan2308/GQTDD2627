window.AppMain = (function () {
  var rootEl = null;
  var mobileMenuOpen = false;
  var qrModal = null;
  var toasts = [];

  function toast(msg) {
    var id = Date.now() + Math.random();
    toasts.push({ id: id, msg: msg });
    render();
    setTimeout(function () {
      toasts = toasts.filter(function (t) { return t.id !== id; });
      render();
    }, 3200);
  }

  function openQrModal(cfg) {
    qrModal = cfg;
    render();
  }

  function getNavItems(isAdmin, shiftRole) {
    var state = window.AppStore.getState();
    var activeCount = state.orders.filter(function (o) {
      return ['waiting_shipper', 'picked_up', 'delivering', 'counter_ready', 'scheduled'].indexOf(o.status) !== -1;
    }).length;
    var waitingShipCount = state.orders.filter(function (o) {
      return o.status === 'waiting_shipper';
    }).length;
    var unpaidShipCount = state.orders.filter(function (o) {
      return o.orderType === 'ship' && o.status === 'completed' && !o.isPaid;
    }).length;
    var isShipperOnly = !isAdmin && shiftRole === 'shipper';
    var completedCount = state.orders.filter(function (o) {
      if (o.status !== 'completed' || !o.isPaid) return false;
      if (isShipperOnly && o.orderType !== 'ship') return false;
      return true;
    }).length;

    var all = [
      { id: 'dashboard', label: 'Tổng quan', icon: 'dashboard', show: isAdmin || shiftRole === 'truong_ca' },
      { id: 'orders', label: 'Trực đơn', icon: 'orders', count: activeCount, show: isAdmin || shiftRole === 'truong_ca' || shiftRole === 'truc_don' },
      { id: 'delivery', label: 'Giao hàng', icon: 'truck', count: waitingShipCount, show: isAdmin || shiftRole === 'truong_ca' || shiftRole === 'truc_don' || shiftRole === 'shipper' },
      { id: 'unpaid', label: 'Đơn chưa thu tiền', icon: 'clock', count: unpaidShipCount, countVariant: 'red', show: isAdmin || shiftRole === 'truong_ca' || shiftRole === 'truc_don' || shiftRole === 'shipper' },
      { id: 'completed', label: 'Đơn đã hoàn thành', icon: 'check', count: completedCount, countVariant: 'green', show: isAdmin || shiftRole === 'truong_ca' || shiftRole === 'truc_don' || shiftRole === 'shipper' },
      { id: 'staff_kpi', label: 'Nhân sự & KPI', icon: 'users', show: true },
      { id: 'reports', label: 'Báo cáo', icon: 'chart', show: isAdmin || shiftRole === 'truong_ca' },
      { id: 'leaderboard', label: 'Bảng xếp hạng', icon: 'trophy', show: true },
      { id: 'settings', label: 'Cài đặt', icon: 'settings', show: isAdmin }
    ];
    return all.filter(function (it) { return it.show; });
  }

  function renderQrModal() {
    if (!qrModal) return '';
    var state = window.AppStore.getState();
    var utils = window.AppUtils;
    var esc = utils.esc;
    var ic = window.AppIcons.icon;

    if (qrModal.mode === 'sync') {
      var shareUrl = qrModal.url || window.AppStore.getShareSyncUrl();
      var qrImg = 'https://api.qrserver.com/v1/create-qr-code/?size=240x240&margin=10&data=' + encodeURIComponent(shareUrl);
      return (
        '<div class="modal-backdrop" id="qr-modal">' +
        '<div class="modal-card" style="max-width:440px;text-align:center">' +
        '<div class="modal-head">' +
        '<h3 class="modal-title">' + esc(qrModal.title || 'Kết nối điện thoại') + '</h3>' +
        '<button type="button" class="btn btn-sm btn-ghost" id="close-qr">' + ic('x') + '</button>' +
        '</div>' +
        '<img src="' + esc(qrImg) + '" alt="Mã QR kết nối điện thoại" style="width:240px;max-width:100%;border-radius:12px;border:1px solid var(--border);margin:0 auto 12px;display:block;background:#fff" />' +
        (qrModal.subtitle ? '<p class="muted" style="font-size:13px;margin:0 0 10px">' + esc(qrModal.subtitle) + '</p>' : '') +
        '<div style="display:flex;flex-direction:column;gap:8px;padding:12px;background:var(--surface-subtle);border:1px solid var(--border);border-radius:var(--radius-md);text-align:left">' +
        '<input type="text" readonly class="input input-sm mono" id="sync-share-url-input" value="' + esc(shareUrl) + '" />' +
        '<button type="button" class="btn btn-sm btn-primary" id="copy-sync-share-url" style="width:100%">Sao chép đường dẫn kết nối</button>' +
        '</div>' +
        '</div>' +
        '</div>'
      );
    }

    var url = utils.buildVietQrUrl(state.settings, qrModal.amount, qrModal.addInfo);

    return (
      '<div class="modal-backdrop" id="qr-modal">' +
      '<div class="modal-card" style="max-width:420px;text-align:center">' +
      '<div class="modal-head">' +
      '<h3 class="modal-title">' + esc(qrModal.title) + '</h3>' +
      '<button type="button" class="btn btn-sm btn-ghost" id="close-qr">' + ic('x') + '</button>' +
      '</div>' +
      (url
        ? '<img src="' + esc(url) + '" alt="Mã thanh toán VietQR" style="width:260px;max-width:100%;border-radius:12px;border:1px solid var(--border);margin:0 auto 12px;display:block" />'
        : '<p class="muted">Chưa cấu hình tài khoản ngân hàng trong Cài đặt</p>') +
      '<div style="display:flex;flex-direction:column;gap:4px;padding:12px;background:var(--surface-subtle);border:1px solid var(--border);border-radius:var(--radius-md)">' +
      '<div class="mono" style="font-size:20px;font-weight:600;color:var(--accent-hover)">' + utils.formatVnd(qrModal.amount) + '</div>' +
      '<div style="font-size:13px">' + esc(state.settings.bankId) + ' · <strong class="mono">' + esc(state.settings.accountNo) + '</strong></div>' +
      '<div class="muted" style="font-size:12px">' + esc(state.settings.accountName) + '</div>' +
      '<div class="muted" style="font-size:12px">Nội dung: ' + esc(qrModal.addInfo) + '</div>' +
      '</div>' +
      '</div>' +
      '</div>'
    );
  }

  function renderToasts() {
    if (!toasts.length) return '';
    var esc = window.AppUtils.esc;
    return (
      '<div class="toast-stack">' +
      toasts.map(function (t) {
        return '<div class="toast">' + esc(t.msg) + '</div>';
      }).join('') +
      '</div>'
    );
  }

  function captureFocus() {
    var el = document.activeElement;
    if (!el || !el.id) return null;
    var snap = { id: el.id };
    if (typeof el.selectionStart === 'number') {
      snap.start = el.selectionStart;
      snap.end = el.selectionEnd;
    }
    return snap;
  }

  function restoreFocus(snap) {
    if (!snap || !snap.id) return;
    var next = document.getElementById(snap.id);
    if (!next) return;
    next.focus();
    if (typeof snap.start === 'number' && typeof next.setSelectionRange === 'function') {
      try {
        next.setSelectionRange(snap.start, snap.end);
      } catch (e) {
        // Ignore inputs that do not support selection ranges
      }
    }
  }

  function render() {
    if (!rootEl) return;
    var focusSnap = captureFocus();
    var user = window.AppStore.getCurrentUser();
    if (!user) {
      rootEl.innerHTML = window.AppViews.Login.render() + renderToasts();
      window.AppViews.Login.bind(rootEl);
      restoreFocus(focusSnap);
      return;
    }

    var state = window.AppStore.getState();
    var session = window.AppStore.getSession();
    var utils = window.AppUtils;
    var esc = utils.esc;
    var ic = window.AppIcons.icon;
    var isAdmin = window.AppStore.isAdminView();
    var shiftRole = window.AppStore.getUserShiftRole(user.id);

    // Non-admin off-shift guard
    if (!isAdmin && shiftRole === 'off' && session.activeTab !== 'leaderboard' && session.activeTab !== 'staff_kpi') {
      rootEl.innerHTML =
        '<div class="offshift-wrap">' +
        '<div class="card offshift-card">' +
        '<div class="brand-mark">' + ic('clock', 'icon-lg') + '</div>' +
        '<h2 style="margin:0;font-size:18px">Bạn đang ngoài ca trực</h2>' +
        '<p class="muted" style="margin:0">Tài khoản <strong>' + esc(user.name) + '</strong> hiện chưa được phân công vào ca đang hoạt động.</p>' +
        '<div class="row-gap">' +
        '<button type="button" class="btn btn-primary" id="off-check">' + ic('refresh') + ' Kiểm tra lại</button>' +
        '<button type="button" class="btn btn-secondary" id="off-staff-kpi">' + ic('users') + ' Nhân sự & KPI</button>' +
        '<button type="button" class="btn btn-secondary" id="off-bxh">' + ic('trophy') + ' Bảng xếp hạng</button>' +
        '<button type="button" class="btn btn-danger-outline" id="off-logout">' + ic('logout') + ' Đăng xuất</button>' +
        '</div>' +
        '</div>' +
        '</div>' +
        renderToasts();

      rootEl.querySelector('#off-check').addEventListener('click', render);
      rootEl.querySelector('#off-staff-kpi').addEventListener('click', function () {
        window.AppStore.setTab('staff_kpi');
      });
      rootEl.querySelector('#off-bxh').addEventListener('click', function () {
        window.AppStore.setTab('leaderboard');
      });
      rootEl.querySelector('#off-logout').addEventListener('click', function () {
        window.AppStore.logout();
      });
      return;
    }

    var navItems = getNavItems(isAdmin, shiftRole);
    var activeTab = session.activeTab;
    if (!navItems.some(function (n) { return n.id === activeTab; })) {
      activeTab = navItems[0] ? navItems[0].id : 'leaderboard';
    }

    var activeNavObj = navItems.find(function (n) { return n.id === activeTab; }) || { label: state.brandName };
    var roleText = isAdmin ? 'Admin' : utils.roleLabel(shiftRole);
    var syncInfo = window.AppStore.getSyncStatus();
    var syncBadgeCls = syncInfo.status === 'synced' ? 'badge-green' : syncInfo.status === 'error' ? 'badge-red' : 'badge-amber';
    var syncDotColor = syncInfo.status === 'synced' ? 'var(--green)' : syncInfo.status === 'error' ? 'var(--red)' : 'var(--amber)';
    var syncShortLabel = syncInfo.mode === 'cloud' ? 'Cloud' : syncInfo.mode === 'lan' ? 'LAN' : 'Cục bộ';

    var navHtml = navItems
      .map(function (it) {
        var countCls = it.countVariant === 'red' ? ' nav-count-red' : it.countVariant === 'green' ? ' nav-count-green' : '';
        return (
          '<button type="button" class="nav-item ' + (it.id === activeTab ? 'active' : '') + '" data-nav="' + esc(it.id) + '">' +
          ic(it.icon) +
          '<span>' + esc(it.label) + '</span>' +
          (it.count > 0 ? '<span class="nav-count' + countCls + '">' + it.count + '</span>' : '') +
          '</button>'
        );
      })
      .join('');

    var viewHtml = '';
    if (activeTab === 'dashboard') viewHtml = window.AppViews.Dashboard.render();
    else if (activeTab === 'orders') viewHtml = window.AppViews.Orders.render();
    else if (activeTab === 'delivery') viewHtml = window.AppViews.Delivery.render();
    else if (activeTab === 'unpaid') viewHtml = window.AppViews.Delivery.renderUnpaid();
    else if (activeTab === 'completed') viewHtml = window.AppViews.Delivery.renderCompleted();
    else if (activeTab === 'staff_kpi') viewHtml = window.AppViews.StaffKpi.render();
    else if (activeTab === 'reports') viewHtml = window.AppViews.Reports.render();
    else if (activeTab === 'leaderboard') viewHtml = window.AppViews.Leaderboard.render();
    else if (activeTab === 'settings') viewHtml = window.AppViews.Settings.render();

    rootEl.innerHTML =
      '<div class="app-shell">' +
      (mobileMenuOpen ? '<div class="sidebar-backdrop" id="sb-backdrop"></div>' : '') +
      '<aside class="sidebar' + (mobileMenuOpen ? ' open' : '') + '">' +
      '<div class="sidebar-brand">' +
      '<div class="brand-mark brand-mark-sm">' + ic('cart') + '</div>' +
      '<div><div class="sidebar-brand-name">' + esc(state.brandName) + '</div><div class="sidebar-brand-ver">v' + esc(state.version) + '</div></div>' +
      '</div>' +

      '<div class="sidebar-user">' +
      '<div class="sidebar-user-top">' +
      '<div class="avatar">' + esc(utils.initials(user.name)) + '</div>' +
      '<div style="min-width:0"><div class="sidebar-user-name">' + esc(user.name) + '</div><div class="sidebar-user-role">' + esc(roleText) + '</div></div>' +
      '</div>' +
      '<div class="sidebar-online" title="' + esc(syncInfo.detail) + '"><span class="status-dot" style="color:' + syncDotColor + '"></span><span>' + esc(syncInfo.label) + '</span></div>' +
      '</div>' +

      '<nav class="sidebar-nav">' + navHtml + '</nav>' +

      '<div class="sidebar-footer">' +
      (user.isAdmin
        ? '<button type="button" class="btn btn-sm btn-secondary" id="toggle-preview-member">' + ic('eye') +
          (session.previewAsMember ? ' Về chế độ Admin' : ' Xem như Thành viên') + '</button>'
        : '') +
      '<button type="button" class="btn btn-sm btn-danger-outline" id="logout-btn">' + ic('logout') + ' Đăng xuất</button>' +
      '</div>' +
      '</aside>' +

      '<div class="main-col">' +
      '<header class="topbar">' +
      '<div class="topbar-left">' +
      '<button type="button" class="btn btn-sm btn-secondary topbar-menu-btn" id="open-menu" aria-label="Mở menu">' + ic('menu') + '</button>' +
      '<div class="topbar-heading"><h1 class="topbar-title">' + esc(activeNavObj.label) + '</h1>' +
      '<div class="topbar-sub">Trực đơn phân Shipper · Thanh toán VietQR</div></div>' +
      '</div>' +
      '<div class="topbar-right">' +
      '<button type="button" class="badge ' + syncBadgeCls + ' topbar-sync-btn" id="manual-sync-btn" title="' + esc(syncInfo.detail) + ' · Bấm để đồng bộ ngay"><span class="status-dot"></span>' + esc(syncShortLabel) + '</button>' +
      '<span class="badge mono topbar-clock">' + utils.nowTimeStr() + ' · ' + utils.formatDateVi(utils.todayIso()) + '</span>' +
      '<button type="button" class="btn btn-sm btn-secondary topbar-action-btn" id="toggle-sound" aria-label="Âm thanh">' + ic(session.soundOn ? 'volume' : 'volumeMute') + '<span class="topbar-btn-label"> Âm thanh</span></button>' +
      '<button type="button" class="btn btn-sm btn-secondary topbar-action-btn" id="toggle-notify" aria-label="Thông báo">' + ic('bell') + '<span class="topbar-btn-label">' + (session.notifyOn ? ' Thông báo' : ' Tắt thông báo') + '</span></button>' +
      '</div>' +
      '</header>' +
      '<main class="page-content" id="page-content">' + viewHtml + '</main>' +
      '</div>' +
      '</div>' +
      renderQrModal() +
      renderToasts();

    bindGlobal(activeTab);
    restoreFocus(focusSnap);
  }

  function bindGlobal(activeTab) {
    rootEl.querySelectorAll('[data-nav]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        mobileMenuOpen = false;
        window.AppStore.setTab(btn.getAttribute('data-nav'));
      });
    });

    var openMenu = rootEl.querySelector('#open-menu');
    if (openMenu) {
      openMenu.addEventListener('click', function () {
        mobileMenuOpen = true;
        render();
      });
    }
    var backdrop = rootEl.querySelector('#sb-backdrop');
    if (backdrop) {
      backdrop.addEventListener('click', function () {
        mobileMenuOpen = false;
        render();
      });
    }

    var previewBtn = rootEl.querySelector('#toggle-preview-member');
    if (previewBtn) {
      previewBtn.addEventListener('click', function () {
        window.AppStore.togglePreviewAsMember();
      });
    }
    var logoutBtn = rootEl.querySelector('#logout-btn');
    if (logoutBtn) {
      logoutBtn.addEventListener('click', function () {
        window.AppStore.logout();
      });
    }
    var soundBtn = rootEl.querySelector('#toggle-sound');
    if (soundBtn) {
      soundBtn.addEventListener('click', function () {
        window.AppStore.toggleSound();
      });
    }
    var notifyBtn = rootEl.querySelector('#toggle-notify');
    if (notifyBtn) {
      notifyBtn.addEventListener('click', function () {
        window.AppStore.toggleNotify();
      });
    }

    var syncBtn = rootEl.querySelector('#manual-sync-btn');
    if (syncBtn) {
      syncBtn.addEventListener('click', function () {
        window.AppStore.syncNow().then(function (info) {
          toast(info.label + ' — ' + info.detail);
        });
      });
    }

    var closeQr = rootEl.querySelector('#close-qr');
    var qrModalEl = rootEl.querySelector('#qr-modal');
    if (closeQr) {
      closeQr.addEventListener('click', function () {
        qrModal = null;
        render();
      });
    }
    if (qrModalEl) {
      qrModalEl.addEventListener('click', function (e) {
        if (e.target === qrModalEl) {
          qrModal = null;
          render();
        }
      });
    }
    var copySyncBtn = rootEl.querySelector('#copy-sync-share-url');
    if (copySyncBtn) {
      copySyncBtn.addEventListener('click', function () {
        var inp = rootEl.querySelector('#sync-share-url-input');
        if (inp) {
          inp.select();
          if (navigator.clipboard && navigator.clipboard.writeText) {
            navigator.clipboard.writeText(inp.value).then(function () {
              toast('Đã sao chép đường dẫn kết nối điện thoại');
            }).catch(function () {
              document.execCommand('copy');
              toast('Đã sao chép đường dẫn kết nối điện thoại');
            });
          } else {
            document.execCommand('copy');
            toast('Đã sao chép đường dẫn kết nối điện thoại');
          }
        }
      });
    }

    var contentEl = rootEl.querySelector('#page-content');
    if (contentEl) {
      if (activeTab === 'dashboard') window.AppViews.Dashboard.bind(contentEl);
      else if (activeTab === 'orders') window.AppViews.Orders.bind(contentEl);
      else if (activeTab === 'delivery') window.AppViews.Delivery.bind(contentEl);
      else if (activeTab === 'unpaid') window.AppViews.Delivery.bindUnpaid(contentEl);
      else if (activeTab === 'completed') window.AppViews.Delivery.bindCompleted(contentEl);
      else if (activeTab === 'staff_kpi') window.AppViews.StaffKpi.bind(contentEl);
      else if (activeTab === 'reports') window.AppViews.Reports.bind(contentEl);
      else if (activeTab === 'leaderboard') window.AppViews.Leaderboard.bind(contentEl);
      else if (activeTab === 'settings') window.AppViews.Settings.bind(contentEl);
    }
  }

  function init() {
    rootEl = document.getElementById('root');
    window.AppStore.subscribe(render);
    render();
  }

  document.addEventListener('DOMContentLoaded', init);

  return {
    render: render,
    toast: toast,
    openQrModal: openQrModal
  };
})();
