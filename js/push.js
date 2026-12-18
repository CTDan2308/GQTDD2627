// Web Push: bật/tắt thông báo trên máy này. Máy chủ gửi: supabase/functions/push-notify.
window.AppPush = (function () {
  var isIos = /iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  var standalone = window.matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
  var supported = 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
  // on | off | busy | denied | install (iPhone chưa thêm vào Màn hình chính) | unsupported
  var status = !supported ? (isIos && !standalone ? 'install' : 'unsupported') : 'off';
  var lastUserId = null;

  var LABELS = {
    on: ' Thông báo: bật',
    off: ' Bật thông báo',
    busy: ' Đang bật…',
    denied: ' Thông báo bị chặn',
    install: ' Bật thông báo',
    unsupported: ' Không có thông báo'
  };

  function toast(msg) {
    if (window.AppMain) window.AppMain.toast(msg);
  }

  function setStatus(s) {
    status = s;
    if (window.AppMain) window.AppMain.render();
  }

  function getSub() {
    return navigator.serviceWorker.getRegistration('./').then(function (reg) {
      return reg ? reg.pushManager.getSubscription() : null;
    });
  }

  function save(sub) {
    var j = sub.toJSON();
    return window.AppStore.rpc('push_subscribe', { p_endpoint: j.endpoint, p_p256dh: j.keys.p256dh, p_auth: j.keys.auth });
  }

  function b64ToBytes(b64url) {
    var b64 = b64url.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((b64url.length + 3) % 4);
    var raw = atob(b64);
    var out = new Uint8Array(raw.length);
    for (var i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
    return out;
  }

  // Sau mỗi lần đăng nhập: máy đã đăng ký thì gắn lại cho người đang dùng.
  function refresh() {
    if (!supported) return;
    if (Notification.permission === 'denied') return setStatus('denied');
    getSub()
      .then(function (sub) {
        setStatus(sub ? 'on' : 'off');
        if (sub) return save(sub);
      })
      .catch(function () {});
  }

  function enable() {
    setStatus('busy');
    // Xin quyền ngay trong lúc bấm nút (iPhone yêu cầu).
    Notification.requestPermission()
      .then(function (perm) {
        if (perm !== 'granted') {
          status = perm === 'denied' ? 'denied' : 'off';
          throw new Error(perm === 'denied'
            ? 'Bạn đã chặn thông báo. Mở cài đặt trình duyệt (iPhone: Cài đặt → Thông báo → BaBayBite) để cho phép.'
            : 'Chưa cho phép thông báo.');
        }
        return Promise.all([
          navigator.serviceWorker.register('./sw.js'),
          fetch(window.AppStore.pushFunctionUrl).then(function (r) { return r.json(); })
        ]);
      })
      .then(function (r) {
        if (!r[1] || !r[1].publicKey) throw new Error('Máy chủ thông báo chưa sẵn sàng.');
        return navigator.serviceWorker.ready.then(function (reg) {
          return reg.pushManager.getSubscription().then(function (sub) {
            return sub || reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64ToBytes(r[1].publicKey) });
          });
        });
      })
      .then(save)
      .then(function () {
        status = 'on';
        toast('Đã bật thông báo trên máy này');
      })
      .catch(function (e) {
        if (status === 'busy') status = 'off';
        toast('Chưa bật được thông báo: ' + (e.message || e));
      })
      .then(function () {
        setStatus(status);
      });
  }

  function disable() {
    return getSub().then(function (sub) {
      if (!sub) return;
      return window.AppStore.rpc('push_unsubscribe', { p_endpoint: sub.endpoint })
        .catch(function () {})
        .then(function () { return sub.unsubscribe(); });
    });
  }

  function toggle() {
    if (status === 'install') {
      window.alert(
        'Để nhận thông báo trên iPhone/iPad (iOS 16.4 trở lên):\n\n' +
        '1. Mở trang này bằng Safari, bấm nút Chia sẻ.\n' +
        '2. Chọn "Thêm vào MH chính".\n' +
        '3. Mở BaBayBite từ biểu tượng mới trên màn hình chính, đăng nhập, rồi bấm "Bật thông báo".'
      );
    } else if (status === 'unsupported') {
      toast('Trình duyệt này không hỗ trợ thông báo. Dùng Chrome (Android) hoặc Safari (iPhone).');
    } else if (status === 'denied') {
      toast('Thông báo đang bị chặn. Mở cài đặt trình duyệt (iPhone: Cài đặt → Thông báo → BaBayBite) để cho phép.');
    } else if (status === 'off') {
      enable();
    } else if (status === 'on') {
      disable()
        .then(function () { toast('Đã tắt thông báo trên máy này'); })
        .catch(function () {})
        .then(function () { setStatus('off'); });
    }
  }

  // Đăng xuất: máy này thôi nhận thông báo của người vừa thoát (giữ quyền để người sau dùng tiếp).
  function beforeLogout() {
    if (!supported) return Promise.resolve();
    return getSub()
      .then(function (sub) {
        if (sub) return window.AppStore.rpc('push_unsubscribe', { p_endpoint: sub.endpoint });
      })
      .catch(function () {});
  }

  window.AppStore.subscribe(function () {
    var u = window.AppStore.getCurrentUser();
    var id = u ? u.id : null;
    if (id === lastUserId) return;
    lastUserId = id;
    if (id) refresh();
  });

  return {
    toggle: toggle,
    beforeLogout: beforeLogout,
    label: function () { return LABELS[status]; },
    isOn: function () { return status === 'on'; }
  };
})();
