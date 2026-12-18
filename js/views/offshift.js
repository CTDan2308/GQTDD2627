// Màn "đang nghỉ ca" cho thành viên không có tên trong ca hiện tại (theo mẫu app năm ngoái).
(function () {
  var ROLE = {
    truong_ca: { label: 'Trưởng ca', cls: 'role-truong-ca' },
    truc_don: { label: 'Trực đơn', cls: 'role-truc-don' },
    shipper: { label: 'Shipper', cls: 'role-shipper' }
  };
  var WEEKDAY = ['Chủ nhật', 'Thứ 2', 'Thứ 3', 'Thứ 4', 'Thứ 5', 'Thứ 6', 'Thứ 7'];

  function isoAdd(iso, days) {
    var d = new Date(iso + 'T00:00:00');
    d.setDate(d.getDate() + days);
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  }

  function rolesIn(schedule, date, shiftId, userId) {
    var slot = ((schedule || {})[date] || {})[shiftId] || {};
    return ['truong_ca', 'truc_don', 'shipper'].filter(function (r) {
      return (slot[r] || []).indexOf(userId) !== -1;
    });
  }

  // Ca sắp tới gần nhất (14 ngày tới); không có thì ca gần nhất đã qua (14 ngày trước).
  function nearestShift(state, userId, today, now) {
    var shifts = state.shifts || [];
    for (var i = 0; i <= 14; i++) {
      var day = isoAdd(today, i);
      for (var j = 0; j < shifts.length; j++) {
        if (i === 0 && shifts[j].start <= now) continue;
        var roles = rolesIn(state.schedule, day, shifts[j].id, userId);
        if (roles.length) return { future: true, day: day, shift: shifts[j], roles: roles };
      }
    }
    for (var k = 0; k <= 14; k++) {
      var past = isoAdd(today, -k);
      for (var m = shifts.length - 1; m >= 0; m--) {
        if (k === 0 && shifts[m].start > now) continue;
        var pr = rolesIn(state.schedule, past, shifts[m].id, userId);
        if (pr.length) return { future: false, day: past, shift: shifts[m], roles: pr };
      }
    }
    return null;
  }

  function initials(name) {
    var p = String(name || '').trim().split(/\s+/);
    return ((p.length > 1 ? p[p.length - 2][0] : '') + (p[p.length - 1] || '?')[0]).toUpperCase();
  }

  function render(user) {
    var store = window.AppStore;
    var utils = window.AppUtils;
    var esc = utils.esc;
    var state = store.getState();
    var today = utils.todayIso();
    var now = utils.nowTimeStr();
    // Không dùng getActiveShift(): hàm đó trả Ca cuối khi ngoài mọi khung giờ.
    var current = (state.shifts || []).find(function (s) { return now >= s.start && now <= s.end; });
    var next = nearestShift(state, user.id, today, now);

    var nextHtml;
    if (next) {
      var d = new Date(next.day + 'T00:00:00');
      var dayLabel = WEEKDAY[d.getDay()] + ', ' + next.day.slice(8, 10) + '/' + next.day.slice(5, 7) + (next.day === today ? ' · hôm nay' : '');
      nextHtml =
        '<div class="offs-next' + (next.future ? '' : ' is-past') + '">' +
        '<div class="offs-next-k">' + (next.future ? 'Ca tiếp theo của bạn' : 'Ca gần nhất (đã qua)') + '</div>' +
        '<div class="offs-next-t">' + esc(next.shift.name) + ' · ' + esc(next.shift.start) + '–' + esc(next.shift.end) + '</div>' +
        '<div class="offs-next-d">' + esc(dayLabel) + '</div>' +
        '<div class="offs-next-r">Vai trò: ' + next.roles.map(function (r) {
          return '<b class="' + ROLE[r].cls + '">' + ROLE[r].label + '</b>';
        }).join(', ') + '</div>' +
        '</div>';
    } else {
      nextHtml = '<div class="offs-next is-empty">Bạn chưa được phân ca nào. Liên hệ Admin hoặc Trưởng ca để được xếp lịch.</div>';
    }

    return (
      '<div class="offs-wrap">' +
      '<div class="offs-card">' +
      '<div class="offs-emoji" role="img" aria-label="Đang nghỉ">\u{1F634}</div>' +
      '<h1 class="offs-title">Bạn đang nghỉ ca này</h1>' +
      '<p class="offs-sub">' + (current
        ? 'Ca hiện tại: <b>' + esc(current.name) + '</b> (' + esc(current.start) + '–' + esc(current.end) + ')'
        : 'Hiện chưa trong giờ làm việc') + '</p>' +
      '<div class="offs-me">' +
      '<span class="offs-avatar">' + esc(initials(user.name)) + '</span>' +
      '<span class="offs-me-text"><b>' + esc(user.name) + '</b><small>' + (user.isAdmin ? 'Admin' : 'Thành viên') + '</small></span>' +
      '</div>' +
      nextHtml +
      '<div class="offs-actions">' +
      '<button type="button" class="btn btn-secondary" id="off-check">Kiểm tra lại</button>' +
      '<button type="button" class="btn btn-secondary offs-logout" id="off-logout">Đăng xuất</button>' +
      '</div>' +
      '<div class="offs-links">' +
      '<button type="button" class="btn btn-ghost btn-sm" id="off-staff-kpi">KPI của tôi</button>' +
      '<button type="button" class="btn btn-ghost btn-sm" id="off-bxh">Bảng xếp hạng</button>' +
      '</div>' +
      '<div class="offs-foot">Nếu lịch sai, liên hệ Admin hoặc Trưởng ca</div>' +
      '</div>' +
      '</div>'
    );
  }

  function bind(root, rerender) {
    root.querySelector('#off-check').addEventListener('click', rerender);
    root.querySelector('#off-staff-kpi').addEventListener('click', function () { window.AppStore.setTab('staff_kpi'); });
    root.querySelector('#off-bxh').addEventListener('click', function () { window.AppStore.setTab('leaderboard'); });
    root.querySelector('#off-logout').addEventListener('click', function () { window.AppStore.logout(); });
  }

  window.AppViews = window.AppViews || {};
  window.AppViews.OffShift = { render: render, bind: bind, _nearestShift: nearestShift };
})();
