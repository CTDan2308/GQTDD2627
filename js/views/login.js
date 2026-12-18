window.AppViews = window.AppViews || {};

window.AppViews.Login = (function () {
  var LAST_USER_KEY = 'gqtdd_last_username';
  var username = localStorage.getItem(LAST_USER_KEY) || '';
  var pin = '';
  var errorMsg = '';
  var busy = false;

  function tryLogin() {
    if (!username.trim()) {
      errorMsg = 'Vui lòng nhập tên đăng nhập';
      window.AppMain.render();
      return;
    }
    if (busy) return;
    busy = true;
    window.AppStore.login(username, pin)
      .then(function (user) {
        errorMsg = user ? '' : 'Sai tên đăng nhập hoặc PIN, hoặc tài khoản đã ngừng hoạt động';
        if (user) {
          localStorage.setItem(LAST_USER_KEY, username.trim());
          sessionStorage.setItem('bb_welcome', '1');
        }
      })
      .catch(function (err) {
        errorMsg = 'Không kết nối được máy chủ: ' + (err.message || err);
      })
      .then(function () {
        busy = false;
        pin = '';
        window.AppMain.render();
      });
  }

  function renderShell(state, bodyHtml) {
    var esc = window.AppUtils.esc;
    var ic = window.AppIcons.icon;
    return (
      '<div class="login-page">' +
      '<div class="login-card">' +
      '<div class="login-brand">' +
      '<div class="brand-mark">' + ic('cart', 'icon-lg') + '</div>' +
      '<h1 class="login-title">' + esc(state.brandName) + '</h1>' +
      '<p class="login-sub">Phiên bản ' + esc(state.version) + '</p>' +
      '</div>' +
      bodyHtml +
      '</div>' +
      '</div>'
    );
  }

  function renderLoading(state) {
    var esc = window.AppUtils.esc;
    var info = window.AppStore.getSyncStatus();
    var failed = info.status === 'error';
    return renderShell(state,
      '<div style="display:flex;flex-direction:column;gap:12px;text-align:center">' +
      '<p class="muted" style="margin:0">' + (failed ? esc(info.label) + ': ' + esc(info.detail) : 'Đang tải dữ liệu…') + '</p>' +
      (failed ? '<button type="button" class="btn btn-primary" id="retry-load">Thử lại</button>' : '') +
      '</div>'
    );
  }

  function appendDigit(d) {
    if (pin.length >= 4) return;
    pin += d;
    errorMsg = '';
    window.AppMain.render();
    if (pin.length === 4) {
      setTimeout(tryLogin, 90);
    }
  }

  function render() {
    var state = window.AppStore.getState();
    var esc = window.AppUtils.esc;
    var ic = window.AppIcons.icon;
    if (window.AppStore.isSignedIn() && !window.AppStore.isReady()) return renderLoading(state);

    var boxes = [0, 1, 2, 3]
      .map(function (i) {
        var filled = i < pin.length;
        var cls = 'pin-box' + (filled ? ' filled' : '') + (errorMsg ? ' error' : '');
        return '<div class="' + cls + '">' + (filled ? '<span class="pin-dot"></span>' : '') + '</div>';
      })
      .join('');

    var digits = ['1', '2', '3', '4', '5', '6', '7', '8', '9', 'clear', '0', 'back'];
    var keypadHtml = digits
      .map(function (k) {
        if (k === 'clear') {
          return '<button type="button" class="key-btn key-btn-muted" data-key="clear">Xoá</button>';
        }
        if (k === 'back') {
          return (
            '<button type="button" class="key-btn key-btn-muted" data-key="back" aria-label="Xoá một ký tự">' +
            ic('backspace') +
            '</button>'
          );
        }
        return '<button type="button" class="key-btn tabular" data-key="' + k + '">' + k + '</button>';
      })
      .join('');

    return (
      '<div class="login-page">' +
      '<div class="login-card">' +
      '<div class="login-brand">' +
      '<div class="brand-mark brand-mark-logo"><img class="brand-mark-img" src="./assets/logo.svg?v=1" alt="BaBayBite" /></div>' +
      '<h1 class="login-title">' + esc(state.brandName) + '</h1>' +
      '<p class="login-sub">Phiên bản ' + esc(state.version) + ' · Nhập tên đăng nhập và mã PIN</p>' +
      '</div>' +
      '<div class="field">' +
      '<label class="field-label" for="login-username">Tên đăng nhập</label>' +
      '<input id="login-username" class="input" type="text" autocomplete="username" placeholder="vd: khanh, ha, minh" value="' +
      esc(username) +
      '" />' +
      '</div>' +
      '<div class="pin-boxes" aria-label="Mã PIN 4 số">' + boxes + '</div>' +
      (errorMsg
        ? '<p style="margin:0 0 12px;color:var(--red);font-size:13px;text-align:center">' + esc(errorMsg) + '</p>'
        : '') +
      '<div class="keypad">' + keypadHtml + '</div>' +
      '<p class="muted" style="margin:16px 0 0;font-size:12px;text-align:center">' +
      'Mỗi thành viên có 1 mã PIN riêng do quản trị cấp. Quên PIN liên hệ Trưởng ca hoặc Admin.' +
      '</p>' +
      '</div>' +
      '</div>'
    );
  }

  function bind(root) {
    var retry = root.querySelector('#retry-load');
    if (retry) {
      retry.addEventListener('click', function () {
        window.AppStore.syncNow();
      });
      return;
    }

    var input = root.querySelector('#login-username');
    if (input) {
      input.addEventListener('input', function (e) {
        username = e.target.value;
        errorMsg = '';
      });
      input.addEventListener('keydown', function (e) {
        if (/^[0-9]$/.test(e.key) && document.activeElement !== input) {
          appendDigit(e.key);
        }
      });
    }

    root.querySelectorAll('[data-key]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var k = btn.getAttribute('data-key');
        if (k === 'clear') {
          pin = '';
          errorMsg = '';
          window.AppMain.render();
        } else if (k === 'back') {
          pin = pin.slice(0, -1);
          errorMsg = '';
          window.AppMain.render();
        } else {
          appendDigit(k);
        }
      });
    });

  }

  return { render: render, bind: bind };
})();
