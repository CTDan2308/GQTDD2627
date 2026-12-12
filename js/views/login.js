window.AppViews = window.AppViews || {};

window.AppViews.Login = (function () {
  var username = '';
  var pin = '';
  var errorMsg = '';

  function tryLogin() {
    if (!username.trim()) {
      errorMsg = 'Vui lòng nhập tên đăng nhập';
      window.AppMain.render();
      return;
    }
    var user = window.AppStore.login(username, pin);
    if (!user) {
      errorMsg = 'Tên đăng nhập hoặc mã PIN không đúng';
      pin = '';
      window.AppMain.render();
      return;
    }
    errorMsg = '';
    pin = '';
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
      '<div class="brand-mark">' + ic('cart', 'icon-lg') + '</div>' +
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
      '<div class="demo-accounts">' +
      '<div class="demo-accounts-title">Đăng nhập nhanh tài khoản mẫu</div>' +
      '<div class="demo-accounts-row">' +
      '<button type="button" class="chip chip-sm" data-demo-user="thao" data-demo-pin="1234">Admin (thao · 1234)</button>' +
      '<button type="button" class="chip chip-sm" data-demo-user="khanh" data-demo-pin="1111">Trực đơn (khanh · 1111)</button>' +
      '<button type="button" class="chip chip-sm" data-demo-user="minh" data-demo-pin="1111">Shipper (minh · 1111)</button>' +
      '<button type="button" class="chip chip-sm" data-demo-user="an" data-demo-pin="1111">Trưởng ca (an · 1111)</button>' +
      '</div>' +
      '</div>' +
      '</div>' +
      '</div>'
    );
  }

  function bind(root) {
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

    root.querySelectorAll('[data-demo-user]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        username = btn.getAttribute('data-demo-user');
        pin = btn.getAttribute('data-demo-pin');
        tryLogin();
      });
    });
  }

  return { render: render, bind: bind };
})();
