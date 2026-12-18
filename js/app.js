window.AppMain = (function () {
  var rootEl = null;
  var toastRoot = null;
  var modalRoot = null;
  var mobileMenuOpen = false;
  var qrModal = null;
  var shellMounted = false;
  var lastRenderedTab = null;

  function ensureOverlays() {
    if (!toastRoot) {
      toastRoot = document.getElementById('toast-root');
      if (!toastRoot) {
        toastRoot = document.createElement('div');
        toastRoot.id = 'toast-root';
        toastRoot.className = 'toast-stack';
        document.body.appendChild(toastRoot);
      }
    }
    if (!modalRoot) {
      modalRoot = document.getElementById('modal-root');
      if (!modalRoot) {
        modalRoot = document.createElement('div');
        modalRoot.id = 'modal-root';
        document.body.appendChild(modalRoot);
      }
    }
  }

  function toast(msg) {
    ensureOverlays();
    var el = document.createElement('div');
    el.className = 'toast toast-enter';
    el.textContent = String(msg || '');
    toastRoot.appendChild(el);
    setTimeout(function () {
      el.classList.remove('toast-enter');
      el.classList.add('toast-leave');
      setTimeout(function () {
        if (el.parentNode) el.parentNode.removeChild(el);
      }, 220);
    }, 3000);
  }

  function renderQrModalOverlay() {
    ensureOverlays();
    if (!qrModal) {
      modalRoot.innerHTML = '';
      return;
    }
    var state = window.AppStore.getState();
    var utils = window.AppUtils;
    var esc = utils.esc;
    var ic = window.AppIcons.icon;

    if (qrModal.mode === 'sync') {
      var shareUrl = qrModal.url || window.AppStore.getShareSyncUrl();
      var qrImg = 'https://api.qrserver.com/v1/create-qr-code/?size=240x240&margin=10&data=' + encodeURIComponent(shareUrl);
      modalRoot.innerHTML =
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
        '</div>';
    } else {
      var url = utils.buildVietQrUrl(state.settings, qrModal.amount, qrModal.addInfo);
      modalRoot.innerHTML =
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
        '</div>';
    }

    var closeQr = modalRoot.querySelector('#close-qr');
    var qrModalEl = modalRoot.querySelector('#qr-modal');
    if (closeQr) {
      closeQr.addEventListener('click', function () {
        qrModal = null;
        renderQrModalOverlay();
      });
    }
    if (qrModalEl) {
      qrModalEl.addEventListener('click', function (e) {
        if (e.target === qrModalEl) {
          qrModal = null;
          renderQrModalOverlay();
        }
      });
    }
    var copySyncBtn = modalRoot.querySelector('#copy-sync-share-url');
    if (copySyncBtn) {
      copySyncBtn.addEventListener('click', function () {
        var inp = modalRoot.querySelector('#sync-share-url-input');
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
  }

  function openQrModal(cfg) {
    qrModal = cfg;
    renderQrModalOverlay();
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
      { id: 'dashboard', label: 'Tổng quan', icon: 'dashboard', show: isAdmin },
      { id: 'orders', label: 'Trực đơn', icon: 'orders', count: activeCount, show: isAdmin || shiftRole === 'truong_ca' || shiftRole === 'truc_don' },
      { id: 'delivery', label: 'Giao hàng', icon: 'truck', count: waitingShipCount, show: isAdmin || shiftRole === 'truong_ca' || shiftRole === 'truc_don' || shiftRole === 'shipper' },
      { id: 'unpaid', label: 'Đơn chưa thu tiền', icon: 'clock', count: unpaidShipCount, countVariant: 'red', show: isAdmin || shiftRole === 'truong_ca' || shiftRole === 'truc_don' || shiftRole === 'shipper' },
      { id: 'completed', label: 'Đơn đã hoàn thành', icon: 'check', count: completedCount, countVariant: 'green', show: isAdmin || shiftRole === 'truong_ca' || shiftRole === 'truc_don' || shiftRole === 'shipper' },
      { id: 'staff_kpi', label: 'Nhân sự & KPI', icon: 'users', show: true },
      { id: 'reports', label: 'Báo cáo', icon: 'chart', show: isAdmin },
      { id: 'leaderboard', label: 'Bảng xếp hạng', icon: 'trophy', show: true },
      { id: 'settings', label: 'Cài đặt', icon: 'settings', show: isAdmin }
    ];
    return all.filter(function (it) { return it.show; });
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
    try {
      next.focus({ preventScroll: true });
    } catch (e) {
      next.focus();
    }
    if (typeof snap.start === 'number' && typeof next.setSelectionRange === 'function') {
      try {
        next.setSelectionRange(snap.start, snap.end);
      } catch (e) {
        // Ignore inputs that do not support selection ranges
      }
    }
  }

  function setMobileMenu(open) {
    mobileMenuOpen = Boolean(open);
    var sb = rootEl ? rootEl.querySelector('#app-sidebar') : null;
    var bd = rootEl ? rootEl.querySelector('#sb-backdrop') : null;
    if (sb) sb.classList.toggle('open', mobileMenuOpen);
    if (bd) bd.classList.toggle('open', mobileMenuOpen);
  }

  function mountShell() {
    var ic = window.AppIcons.icon;
    rootEl.innerHTML =
      '<div class="app-shell">' +
      '<div class="sidebar-backdrop" id="sb-backdrop"></div>' +
      '<aside class="sidebar" id="app-sidebar">' +
      '<div class="sidebar-brand">' +
      '<div class="brand-mark brand-mark-sm brand-mark-logo"><img class="brand-mark-img" src="./assets/logo.svg?v=1" alt="BaBayBite" /></div>' +
      '<div><div class="sidebar-brand-name" id="shell-brand-name"></div><div class="sidebar-brand-ver" id="shell-brand-ver"></div></div>' +
      '<button type="button" class="btn btn-sm btn-secondary sidebar-menu-btn" id="close-menu" aria-label="Đóng menu">' + ic('menu') + '</button>' +
      '</div>' +

      '<div class="sidebar-user">' +
      '<div class="sidebar-user-top">' +
      '<div class="avatar" id="shell-user-avatar"></div>' +
      '<div style="min-width:0"><div class="sidebar-user-name" id="shell-user-name"></div><div class="sidebar-user-role" id="shell-user-role"></div></div>' +
      '</div>' +
      '<div class="sidebar-online" id="shell-sidebar-online"><span class="status-dot" id="shell-sync-dot"></span><span id="shell-sync-label"></span></div>' +
      '</div>' +

      '<nav class="sidebar-nav" id="shell-nav"></nav>' +

      '<div class="sidebar-footer" id="shell-footer">' +
      '<button type="button" class="btn btn-sm btn-secondary" id="toggle-preview-member" style="display:none"></button>' +
      '<button type="button" class="btn btn-sm btn-danger-outline" id="logout-btn">' + ic('logout') + ' Đăng xuất</button>' +
      '</div>' +
      '</aside>' +

      '<div class="main-col">' +
      '<header class="topbar">' +
      '<div class="topbar-left">' +
      '<button type="button" class="btn btn-sm btn-secondary topbar-menu-btn" id="open-menu" aria-label="Mở menu">' + ic('menu') + '</button>' +
      '<div class="topbar-heading"><h1 class="topbar-title" id="topbar-title"></h1>' +
      '<div class="topbar-sub">Trực đơn phân Shipper · Thanh toán VietQR</div></div>' +
      '</div>' +
      '<div class="topbar-right">' +
      '<button type="button" class="badge topbar-sync-btn" id="manual-sync-btn"></button>' +
      '<span class="badge mono topbar-clock" id="topbar-clock"></span>' +
      '<button type="button" class="btn btn-sm btn-secondary topbar-action-btn" id="toggle-sound" aria-label="Âm thanh"></button>' +
      '<button type="button" class="btn btn-sm btn-secondary topbar-action-btn" id="toggle-notify" aria-label="Thông báo"></button>' +
      '</div>' +
      '</header>' +
      '<main class="page-content" id="page-content"></main>' +
      '</div>' +
      '</div>';

    var openMenu = rootEl.querySelector('#open-menu');
    if (openMenu) {
      openMenu.addEventListener('click', function () {
        setMobileMenu(true);
      });
    }
    var closeMenu = rootEl.querySelector('#close-menu');
    if (closeMenu) {
      closeMenu.addEventListener('click', function () {
        setMobileMenu(false);
      });
    }
    var backdrop = rootEl.querySelector('#sb-backdrop');
    if (backdrop) {
      backdrop.addEventListener('click', function () {
        setMobileMenu(false);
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

    var navEl = rootEl.querySelector('#shell-nav');
    if (navEl) {
      navEl.addEventListener('click', function (e) {
        var btn = e.target.closest ? e.target.closest('[data-nav]') : null;
        if (!btn) return;
        setMobileMenu(false);
        window.AppStore.setTab(btn.getAttribute('data-nav'));
      });
    }

    shellMounted = true;
  }

  function updateNavInPlace(navItems, activeTab) {
    var navEl = rootEl.querySelector('#shell-nav');
    if (!navEl) return;
    var esc = window.AppUtils.esc;
    var ic = window.AppIcons.icon;

    var existingBtns = navEl.querySelectorAll('[data-nav]');
    var sameStructure = existingBtns.length === navItems.length;
    if (sameStructure) {
      for (var i = 0; i < navItems.length; i++) {
        if (existingBtns[i].getAttribute('data-nav') !== navItems[i].id) {
          sameStructure = false;
          break;
        }
      }
    }

    if (sameStructure) {
      for (var j = 0; j < navItems.length; j++) {
        var it = navItems[j];
        var btn = existingBtns[j];
        btn.classList.toggle('active', it.id === activeTab);
        var countEl = btn.querySelector('.nav-count');
        var countCls = 'nav-count' + (it.countVariant === 'red' ? ' nav-count-red' : it.countVariant === 'green' ? ' nav-count-green' : '');
        if (it.count > 0) {
          if (!countEl) {
            countEl = document.createElement('span');
            btn.appendChild(countEl);
          }
          if (countEl.className !== countCls) countEl.className = countCls;
          var txt = String(it.count);
          if (countEl.textContent !== txt) countEl.textContent = txt;
        } else if (countEl) {
          countEl.parentNode.removeChild(countEl);
        }
      }
      return;
    }

    navEl.innerHTML = navItems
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
  }

  function render() {
    if (!rootEl) return;
    ensureOverlays();
    var focusSnap = captureFocus();
    var scrollX = window.scrollX || window.pageXOffset || 0;
    var scrollY = window.scrollY || window.pageYOffset || 0;

    var user = window.AppStore.getCurrentUser();
    if (!user) {
      shellMounted = false;
      lastRenderedTab = null;
      qrModal = null;
      renderQrModalOverlay();
      rootEl.innerHTML = window.AppViews.Login.render();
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
      shellMounted = false;
      lastRenderedTab = null;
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
        '</div>';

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

    if (!shellMounted || !rootEl.querySelector('#page-content')) {
      mountShell();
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

    // Patch shell chrome in-place (zero flicker on sidebar & topbar)
    setMobileMenu(mobileMenuOpen);
    rootEl.querySelector('#shell-brand-name').textContent = state.brandName;
    rootEl.querySelector('#shell-brand-ver').textContent = 'v' + state.version;
    rootEl.querySelector('#shell-user-avatar').textContent = utils.initials(user.name);
    rootEl.querySelector('#shell-user-name').textContent = user.name;
    rootEl.querySelector('#shell-user-role').textContent = roleText;
    rootEl.querySelector('#shell-sidebar-online').title = syncInfo.detail;
    rootEl.querySelector('#shell-sync-dot').style.color = syncDotColor;
    rootEl.querySelector('#shell-sync-label').textContent = syncInfo.label;

    var previewBtn = rootEl.querySelector('#toggle-preview-member');
    if (previewBtn) {
      if (user.isAdmin) {
        previewBtn.style.display = '';
        previewBtn.innerHTML = ic('eye') + (session.previewAsMember ? ' Về chế độ Admin' : ' Xem như Thành viên');
      } else {
        previewBtn.style.display = 'none';
      }
    }

    updateNavInPlace(navItems, activeTab);

    rootEl.querySelector('#topbar-title').textContent = activeNavObj.label;

    var syncBtn = rootEl.querySelector('#manual-sync-btn');
    syncBtn.className = 'badge ' + syncBadgeCls + ' topbar-sync-btn';
    syncBtn.title = syncInfo.detail + ' · Bấm để đồng bộ ngay';
    syncBtn.innerHTML = '<span class="status-dot"></span>' + esc(syncShortLabel);

    rootEl.querySelector('#topbar-clock').textContent = utils.nowTimeStr() + ' · ' + utils.formatDateVi(utils.todayIso());

    var soundBtn = rootEl.querySelector('#toggle-sound');
    soundBtn.innerHTML = ic(session.soundOn ? 'volume' : 'volumeMute') + '<span class="topbar-btn-label"> Âm thanh</span>';

    var notifyBtn = rootEl.querySelector('#toggle-notify');
    notifyBtn.innerHTML = ic('bell') + '<span class="topbar-btn-label">' + (session.notifyOn ? ' Thông báo' : ' Tắt thông báo') + '</span>';

    // Render active view inside #page-content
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

    var tabChanged = lastRenderedTab !== null && lastRenderedTab !== activeTab;
    lastRenderedTab = activeTab;

    var contentEl = rootEl.querySelector('#page-content');
    var activeModalCard = contentEl.querySelector('.modal-card');
    var modalScrollTop = activeModalCard ? activeModalCard.scrollTop : 0;

    contentEl.innerHTML = viewHtml;
    if (tabChanged) {
      contentEl.classList.remove('page-enter');
      void contentEl.offsetWidth;
      contentEl.classList.add('page-enter');
    }

    if (activeTab === 'dashboard') window.AppViews.Dashboard.bind(contentEl);
    else if (activeTab === 'orders') window.AppViews.Orders.bind(contentEl);
    else if (activeTab === 'delivery') window.AppViews.Delivery.bind(contentEl);
    else if (activeTab === 'unpaid') window.AppViews.Delivery.bindUnpaid(contentEl);
    else if (activeTab === 'completed') window.AppViews.Delivery.bindCompleted(contentEl);
    else if (activeTab === 'staff_kpi') window.AppViews.StaffKpi.bind(contentEl);
    else if (activeTab === 'reports') window.AppViews.Reports.bind(contentEl);
    else if (activeTab === 'leaderboard') window.AppViews.Leaderboard.bind(contentEl);
    else if (activeTab === 'settings') window.AppViews.Settings.bind(contentEl);

    if (tabChanged) {
      window.scrollTo({ top: 0, left: 0, behavior: 'smooth' });
    } else {
      window.scrollTo({ left: scrollX, top: scrollY, behavior: 'auto' });
      var nextModalCard = contentEl.querySelector('.modal-card');
      if (nextModalCard && modalScrollTop > 0) {
        nextModalCard.scrollTop = modalScrollTop;
      }
      restoreFocus(focusSnap);
    }
  }

  function init() {
    rootEl = document.getElementById('root');
    ensureOverlays();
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
