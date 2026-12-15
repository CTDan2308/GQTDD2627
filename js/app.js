window.AppMain = (function () {
  var rootEl = null;
  var mobileMenuOpen = false;
  var helpOpen = false;
  var helpTab = 'overview';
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
      { id: 'staff_kpi', label: 'Nhân sự & KPI', icon: 'users', show: isAdmin || shiftRole === 'truong_ca' },
      { id: 'reports', label: 'Báo cáo', icon: 'chart', show: isAdmin || shiftRole === 'truong_ca' },
      { id: 'leaderboard', label: 'Bảng xếp hạng', icon: 'trophy', show: true },
      { id: 'settings', label: 'Cài đặt', icon: 'settings', show: isAdmin }
    ];
    return all.filter(function (it) { return it.show; });
  }

  function renderHelpModal() {
    if (!helpOpen) return '';
    var esc = window.AppUtils.esc;
    var ic = window.AppIcons.icon;

    var body = '';
    if (helpTab === 'overview') {
      body =
        '<p>Hệ thống quản lý bán hàng và điều phối giao nhận nội bộ với luồng xử lý rút gọn:</p>' +
        '<ul>' +
        '<li><strong>Chỉ thanh toán qua VietQR / Chuyển khoản:</strong> Không sử dụng tiền mặt.</li>' +
        '<li><strong>Bỏ hẳn khâu Pha chế:</strong> Đơn giao hàng mới do Trực đơn tạo sẽ chuyển thẳng sang cột <strong>Chờ shipper</strong>.</li>' +
        '<li><strong>Đồng bộ tức thời:</strong> Khi mở nhiều tab Trực đơn và Shipper trên cùng trình duyệt, thay đổi trạng thái cập nhật ngay lập tức.</li>' +
        '</ul>';
    } else if (helpTab === 'roles') {
      body =
        '<ul>' +
        '<li><strong>Admin:</strong> Toàn quyền cấu hình hệ thống, nhân sự, sản phẩm, lịch ca và xoá đơn.</li>' +
        '<li><strong>Trưởng ca:</strong> Giám sát ca trực, theo dõi Tổng quan, Nhân sự & KPI và Báo cáo.</li>' +
        '<li><strong>Trực đơn:</strong> Nhận đơn, tạo mã VietQR và xác nhận đã thu; đơn giao hàng đẩy thẳng qua Shipper.</li>' +
        '<li><strong>Shipper:</strong> Nhận đơn từ cột Chờ shipper để chuyển thẳng sang Đang giao, mở mã VietQR khi cần và chốt <em>Đã giao hàng và thu tiền</em> hoặc <em>Đã giao hàng và chưa thu tiền</em>.</li>' +
        '</ul>';
    } else {
      body =
        '<p><strong>Quy trình 4 bước cho đơn giao hàng:</strong></p>' +
        '<ol>' +
        '<li><strong>Trực đơn</strong> nhập thông tin khách, địa chỉ, sản phẩm và bấm <em>Tạo đơn & chuyển Shipper</em>.</li>' +
        '<li>Đơn xuất hiện ngay ở cột <strong>Chờ shipper</strong> trong màn hình Giao hàng.</li>' +
        '<li><strong>Shipper</strong> bấm <em>Nhận giao đơn</em> để chuyển thẳng sang cột <strong>Đang giao</strong>.</li>' +
        '<li>Khi giao xong, Shipper chọn <em>Đã giao hàng và thu tiền</em> (tổng hợp vào mục <strong>Đơn đã hoàn thành</strong>) hoặc <em>Đã giao hàng và chưa thu tiền</em> (chuyển sang mục <strong>Đơn chưa thu tiền</strong> trên thanh menu để bấm <em>Đã thu</em> sau khi nhận tiền).</li>' +
        '</ol>';
    }

    return (
      '<div class="modal-backdrop" id="help-modal">' +
      '<div class="modal-card modal-lg">' +
      '<div class="modal-head">' +
      '<h3 class="modal-title">Hướng dẫn sử dụng</h3>' +
      '<button type="button" class="btn btn-sm btn-ghost" id="close-help">' + ic('x') + '</button>' +
      '</div>' +
      '<div class="subtabs" style="margin-bottom:14px">' +
      '<button type="button" class="chip chip-sm ' + (helpTab === 'overview' ? 'active' : '') + '" data-htab="overview">Tổng quan</button>' +
      '<button type="button" class="chip chip-sm ' + (helpTab === 'roles' ? 'active' : '') + '" data-htab="roles">Phân quyền (3 vai trò)</button>' +
      '<button type="button" class="chip chip-sm ' + (helpTab === 'flow' ? 'active' : '') + '" data-htab="flow">Quy trình đơn hàng</button>' +
      '</div>' +
      '<div style="font-size:14px;line-height:1.6;color:var(--text-secondary)">' + body + '</div>' +
      '</div>' +
      '</div>'
    );
  }

  function renderQrModal() {
    if (!qrModal) return '';
    var state = window.AppStore.getState();
    var utils = window.AppUtils;
    var esc = utils.esc;
    var ic = window.AppIcons.icon;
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
    if (!isAdmin && shiftRole === 'off' && session.activeTab !== 'leaderboard') {
      rootEl.innerHTML =
        '<div class="offshift-wrap">' +
        '<div class="card offshift-card">' +
        '<div class="brand-mark">' + ic('clock', 'icon-lg') + '</div>' +
        '<h2 style="margin:0;font-size:18px">Bạn đang ngoài ca trực</h2>' +
        '<p class="muted" style="margin:0">Tài khoản <strong>' + esc(user.name) + '</strong> hiện chưa được phân công vào ca đang hoạt động.</p>' +
        '<div class="row-gap">' +
        '<button type="button" class="btn btn-primary" id="off-check">' + ic('refresh') + ' Kiểm tra lại</button>' +
        '<button type="button" class="btn btn-secondary" id="off-bxh">' + ic('trophy') + ' Bảng xếp hạng</button>' +
        '<button type="button" class="btn btn-danger-outline" id="off-logout">' + ic('logout') + ' Đăng xuất</button>' +
        '</div>' +
        '</div>' +
        '</div>' +
        renderToasts();

      rootEl.querySelector('#off-check').addEventListener('click', render);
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
      '<div class="sidebar-online"><span class="status-dot" style="color:var(--green)"></span><span>Đồng bộ trực tiếp đang bật</span></div>' +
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
      '<button type="button" class="btn btn-sm btn-secondary topbar-menu-btn" id="open-menu">' + ic('menu') + '</button>' +
      '<div><h1 class="topbar-title">' + esc(activeNavObj.label) + '</h1>' +
      '<div class="topbar-sub">Trực đơn chuyển thẳng Shipper · Thanh toán VietQR</div></div>' +
      '</div>' +
      '<div class="topbar-right">' +
      '<span class="badge badge-green"><span class="status-dot"></span>Realtime</span>' +
      '<span class="badge mono">' + utils.nowTimeStr() + ' · ' + utils.formatDateVi(utils.todayIso()) + '</span>' +
      '<button type="button" class="btn btn-sm btn-secondary" id="toggle-sound">' + ic(session.soundOn ? 'volume' : 'volumeMute') + ' Âm thanh</button>' +
      '<button type="button" class="btn btn-sm btn-secondary" id="toggle-notify">' + ic('bell') + (session.notifyOn ? ' Thông báo' : ' Tắt thông báo') + '</button>' +
      '</div>' +
      '</header>' +
      '<main class="page-content" id="page-content">' + viewHtml + '</main>' +
      '</div>' +
      '</div>' +
      '<button type="button" class="help-fab" id="open-help" aria-label="Hướng dẫn sử dụng">' + ic('help', 'icon-lg') + '</button>' +
      renderHelpModal() +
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

    var openHelp = rootEl.querySelector('#open-help');
    if (openHelp) {
      openHelp.addEventListener('click', function () {
        helpOpen = true;
        render();
      });
    }
    var closeHelp = rootEl.querySelector('#close-help');
    var helpModalEl = rootEl.querySelector('#help-modal');
    if (closeHelp) {
      closeHelp.addEventListener('click', function () {
        helpOpen = false;
        render();
      });
    }
    if (helpModalEl) {
      helpModalEl.addEventListener('click', function (e) {
        if (e.target === helpModalEl) {
          helpOpen = false;
          render();
        }
      });
    }
    rootEl.querySelectorAll('[data-htab]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        helpTab = btn.getAttribute('data-htab');
        render();
      });
    });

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
