window.AppViews = window.AppViews || {};

window.AppViews.Settings = (function () {
  var subTab = 'staff';
  var scheduleDate = window.AppUtils.todayIso();
  var scheduleDrafts = {};
  var lastSavedScheduleInfo = {};

  function cloneDayMap(dayMap) {
    if (!dayMap || typeof dayMap !== 'object') return {};
    return JSON.parse(JSON.stringify(dayMap));
  }

  function normalizeDayMap(state, dayMap) {
    var out = {};
    var src = dayMap && typeof dayMap === 'object' ? dayMap : {};
    (state.shifts || []).forEach(function (sh) {
      var slot = src[sh.id] || {};
      out[sh.id] = {
        truong_ca: Array.isArray(slot.truong_ca) ? slot.truong_ca.slice() : [],
        truc_don: Array.isArray(slot.truc_don) ? slot.truc_don.slice() : [],
        shipper: Array.isArray(slot.shipper) ? slot.shipper.slice() : []
      };
    });
    return out;
  }

  function hasAnyAssignment(dayMap) {
    if (!dayMap || typeof dayMap !== 'object') return false;
    return Object.keys(dayMap).some(function (shId) {
      var slot = dayMap[shId];
      if (!slot || typeof slot !== 'object') return false;
      return ['truong_ca', 'truc_don', 'shipper'].some(function (roleKey) {
        return Array.isArray(slot[roleKey]) && slot[roleKey].length > 0;
      });
    });
  }

  function isDayDraftDirty(state, dateIso) {
    if (!Object.prototype.hasOwnProperty.call(scheduleDrafts, dateIso)) return false;
    var saved = normalizeDayMap(state, state.schedule && state.schedule[dateIso]);
    var draft = normalizeDayMap(state, scheduleDrafts[dateIso]);
    return JSON.stringify(saved) !== JSON.stringify(draft);
  }

  function getPendingDraftDates(state) {
    return Object.keys(scheduleDrafts).filter(function (d) {
      return isDayDraftDirty(state, d);
    });
  }

  function getEffectiveDayMap(state, dateIso) {
    if (Object.prototype.hasOwnProperty.call(scheduleDrafts, dateIso)) {
      return scheduleDrafts[dateIso] || {};
    }
    return (state.schedule && state.schedule[dateIso]) || {};
  }

  function ensureDraftDay(state, dateIso) {
    if (!Object.prototype.hasOwnProperty.call(scheduleDrafts, dateIso)) {
      scheduleDrafts[dateIso] = normalizeDayMap(state, state.schedule && state.schedule[dateIso]);
    }
    return scheduleDrafts[dateIso];
  }

  function renderStaffTab(state) {
    var esc = window.AppUtils.esc;
    var ic = window.AppIcons.icon;
    var rows = state.staff
      .map(function (s) {
        return (
          '<tr>' +
          '<td><strong>' + esc(s.name) + '</strong> <span class="mono muted">@' + esc(s.username) + '</span></td>' +
          '<td class="mono">' + esc(s.pin) + '</td>' +
          '<td><button type="button" class="badge ' + (s.isAdmin ? 'badge-accent' : '') + '" data-toggle-admin="' + esc(s.id) + '">' + (s.isAdmin ? 'Admin' : 'Thành viên') + '</button></td>' +
          '<td class="mono muted">' + esc(s.tgChatId || '—') + '</td>' +
          '<td><button type="button" class="badge ' + (s.active ? 'badge-green' : 'badge-red') + '" data-toggle-active="' + esc(s.id) + '">' + (s.active ? 'Hoạt động' : 'Khoá') + '</button></td>' +
          '<td><button type="button" class="btn btn-sm btn-ghost" data-del-staff="' + esc(s.id) + '" title="Xoá">' + ic('trash') + '</button></td>' +
          '</tr>'
        );
      })
      .join('');

    return (
      '<div class="card card-pad" style="display:flex;flex-direction:column;gap:14px">' +
      '<strong>Thêm thành viên mới</strong>' +
      '<div class="grid-4">' +
      '<input id="ns-name" class="input" placeholder="Họ và tên" />' +
      '<input id="ns-user" class="input" placeholder="Tên đăng nhập (vd: hoa)" />' +
      '<input id="ns-pin" class="input mono" maxlength="4" placeholder="PIN 4 số (1111)" value="1111" />' +
      '<div class="row-gap">' +
      '<label class="row-gap" style="font-size:13px"><input type="checkbox" id="ns-admin" /> Admin</label>' +
      '<button type="button" class="btn btn-primary" id="add-staff-btn" style="flex:1">' + ic('plus') + ' Thêm</button>' +
      '</div>' +
      '</div>' +
      '</div>' +

      '<div class="card card-pad">' +
      '<strong style="display:block;margin-bottom:12px">Danh sách nhân sự (' + state.staff.length + ')</strong>' +
      '<div class="table-wrap"><table>' +
      '<thead><tr><th>Thành viên</th><th>PIN</th><th>Quyền</th><th>Telegram Chat ID</th><th>Trạng thái</th><th></th></tr></thead>' +
      '<tbody>' + rows + '</tbody>' +
      '</table></div>' +
      '</div>'
    );
  }

  function renderProductsTab(state) {
    var esc = window.AppUtils.esc;
    var ic = window.AppIcons.icon;

    var catOpts = state.categories
      .map(function (c) { return '<option value="' + esc(c.id) + '">' + esc(c.name) + '</option>'; })
      .join('');

    var rows = state.products
      .map(function (p) {
        var cat = state.categories.find(function (c) { return c.id === p.categoryId; });
        return (
          '<tr>' +
          '<td><div class="row-gap">' + window.AppIcons.renderProductIcon(p, cat, 'product-icon-sm') + '<strong>' + esc(p.name) + '</strong></div></td>' +
          '<td>' + esc(cat ? cat.name : '—') + '</td>' +
          '<td><input type="number" step="1000" min="0" class="input input-sm mono" style="width:110px" data-prod-price="' + esc(p.id) + '" value="' + Number(p.price) + '" /></td>' +
          '<td><input type="number" min="0" class="input input-sm mono" style="width:84px" data-prod-stock="' + esc(p.id) + '" value="' + Number(p.stock) + '" /></td>' +
          '<td><button type="button" class="badge ' + (p.visible ? 'badge-green' : '') + '" data-prod-vis="' + esc(p.id) + '">' + (p.visible ? 'Đang bán' : 'Ẩn') + '</button></td>' +
          '<td><button type="button" class="btn btn-sm btn-ghost" data-del-prod="' + esc(p.id) + '">' + ic('trash') + '</button></td>' +
          '</tr>'
        );
      })
      .join('');

    return (
      '<div class="card card-pad" style="display:flex;flex-direction:column;gap:14px">' +
      '<strong>Thêm sản phẩm mới</strong>' +
      '<div class="grid-4">' +
      '<input id="np-name" class="input" placeholder="Tên sản phẩm" />' +
      '<select id="np-cat" class="select">' + catOpts + '</select>' +
      '<input id="np-price" type="number" step="1000" min="0" class="input mono" placeholder="Giá bán (đ)" value="20000" />' +
      '<div class="row-gap">' +
      '<input id="np-stock" type="number" min="0" class="input mono" style="width:90px" placeholder="Kho" value="20" />' +
      '<button type="button" class="btn btn-primary" id="add-prod-btn" style="flex:1">' + ic('plus') + ' Thêm</button>' +
      '</div>' +
      '</div>' +
      '</div>' +

      '<div class="card card-pad">' +
      '<strong style="display:block;margin-bottom:12px">Sản phẩm & Tồn kho (' + state.products.length + ')</strong>' +
      '<div class="table-wrap"><table>' +
      '<thead><tr><th>Sản phẩm</th><th>Danh mục</th><th>Giá (đ)</th><th>Tồn kho</th><th>Hiển thị</th><th></th></tr></thead>' +
      '<tbody>' + rows + '</tbody>' +
      '</table></div>' +
      '</div>'
    );
  }

  function renderCategoriesTab(state) {
    var esc = window.AppUtils.esc;
    var ic = window.AppIcons.icon;
    var rows = state.categories
      .map(function (c, idx) {
        return (
          '<div class="status-row">' +
          '<span><strong>' + esc(c.name) + '</strong> <span class="mono muted">(' + esc(c.id) + ')</span></span>' +
          '<div class="row-gap">' +
          '<button type="button" class="btn btn-sm btn-secondary" data-cat-up="' + idx + '"' + (idx === 0 ? ' disabled' : '') + '>Lên</button>' +
          '<button type="button" class="btn btn-sm btn-secondary" data-cat-down="' + idx + '"' + (idx === state.categories.length - 1 ? ' disabled' : '') + '>Xuống</button>' +
          '<button type="button" class="btn btn-sm btn-ghost" data-del-cat="' + esc(c.id) + '">' + ic('trash') + '</button>' +
          '</div>' +
          '</div>'
        );
      })
      .join('');

    return (
      '<div class="card card-pad" style="display:flex;flex-direction:column;gap:14px">' +
      '<strong>Danh mục sản phẩm</strong>' +
      '<div class="row-gap">' +
      '<input id="nc-name" class="input" style="max-width:280px" placeholder="Tên danh mục mới" />' +
      '<button type="button" class="btn btn-primary" id="add-cat-btn">' + ic('plus') + ' Thêm danh mục</button>' +
      '</div>' +
      '<div style="display:flex;flex-direction:column;gap:8px">' + rows + '</div>' +
      '</div>'
    );
  }

  function renderScheduleTab(state) {
    var esc = window.AppUtils.esc;
    var ic = window.AppIcons.icon;
    var dayMap = getEffectiveDayMap(state, scheduleDate);
    var activeStaff = state.staff.filter(function (s) { return s.active; });
    var isCurrentDirty = isDayDraftDirty(state, scheduleDate);
    var pendingDates = getPendingDraftDates(state);
    var hasPending = pendingDates.length > 0;
    var dateVi = window.AppUtils.formatDateVi(scheduleDate);
    var savedInfo = lastSavedScheduleInfo[scheduleDate];

    var renderRoleCell = function (shiftId, roleKey) {
      var assigned = (dayMap[shiftId] && dayMap[shiftId][roleKey]) || [];
      var badges = assigned
        .map(function (uid) {
          var st = state.staff.find(function (s) { return s.id === uid; });
          if (!st) return '';
          return (
            '<span class="badge badge-accent">' +
            esc(window.AppUtils.shortName(st.name)) +
            '<button type="button" data-unassign="' + esc(shiftId + '|' + roleKey + '|' + uid) + '" style="margin-left:2px;color:inherit">×</button>' +
            '</span>'
          );
        })
        .join('');

      var addOpts = activeStaff
        .filter(function (s) { return assigned.indexOf(s.id) === -1; })
        .map(function (s) { return '<option value="' + esc(s.id) + '">' + esc(s.name) + '</option>'; })
        .join('');

      return (
        '<td>' +
        '<div style="display:flex;flex-direction:column;gap:6px">' +
        '<div class="row-gap">' + (badges || '<span class="muted" style="font-size:12px">Trống</span>') + '</div>' +
        '<select class="select select-sm" data-assign-role="' + esc(shiftId + '|' + roleKey) + '">' +
        '<option value="">+ Phân công</option>' + addOpts +
        '</select>' +
        '</div>' +
        '</td>'
      );
    };

    var rows = state.shifts
      .map(function (sh) {
        return (
          '<tr>' +
          '<td><strong>' + esc(sh.name) + '</strong><div class="mono muted" style="font-size:12px">' + esc(sh.start) + ' - ' + esc(sh.end) + '</div></td>' +
          renderRoleCell(sh.id, 'truong_ca') +
          renderRoleCell(sh.id, 'truc_don') +
          renderRoleCell(sh.id, 'shipper') +
          '</tr>'
        );
      })
      .join('');

    var otherPendingCount = pendingDates.filter(function (d) { return d !== scheduleDate; }).length;
    var saveStatusBadge = hasPending
      ? '<span class="badge badge-amber"><span class="status-dot"></span>Có thay đổi chưa lưu' +
        (otherPendingCount > 0 ? ' (+' + otherPendingCount + ' ngày khác)' : '') +
        '</span>'
      : '<span class="badge badge-green"><span class="status-dot"></span>' +
        (savedInfo ? 'Đã lưu lúc ' + esc(savedInfo.time) : 'Đã lưu lịch ca') +
        '</span>';

    var saveHintText = hasPending
      ? (isCurrentDirty
          ? 'Sau khi xếp ca xong cho ngày ' + dateVi + ', hãy bấm "Lưu lịch ca" để áp dụng và đồng bộ.'
          : 'Bạn đang có thay đổi lịch ca chưa lưu ở ' + otherPendingCount + ' ngày khác. Bấm "Lưu lịch ca" để áp dụng tất cả.')
      : 'Lịch phân công ngày ' + dateVi + ' đã được lưu. Mọi thay đổi mới sẽ chỉ áp dụng sau khi bấm "Lưu lịch ca".';

    return (
      '<div class="card card-pad" style="display:flex;flex-direction:column;gap:14px">' +
      '<div class="row-between">' +
      '<div><strong>Lịch ca & Phân công (3 vai trò: Trưởng ca · Trực đơn · Shipper)</strong>' +
      '<div class="muted" style="font-size:12px">Đã bỏ hoàn toàn vai trò Pha chế khỏi lịch phân công</div></div>' +
      '<div class="row-gap">' +
      '<input type="date" id="sch-date" class="input input-sm" style="width:150px" value="' + esc(scheduleDate) + '" />' +
      '<button type="button" class="btn btn-sm btn-secondary" id="sch-copy-prev">Sao chép từ hôm trước</button>' +
      '</div>' +
      '</div>' +
      '<div class="table-wrap"><table>' +
      '<thead><tr><th>Ca trực</th><th>Trưởng ca</th><th>Trực đơn</th><th>Shipper</th></tr></thead>' +
      '<tbody>' + rows + '</tbody>' +
      '</table></div>' +
      '<div class="schedule-save-bar' + (hasPending ? ' is-dirty' : '') + '">' +
      '<div class="schedule-save-meta">' +
      saveStatusBadge +
      '<span class="muted schedule-save-hint">' + esc(saveHintText) + '</span>' +
      '</div>' +
      '<div class="row-gap schedule-save-actions">' +
      (hasPending ? '<button type="button" class="btn btn-secondary" id="sch-discard-btn">Huỷ thay đổi</button>' : '') +
      '<button type="button" class="btn btn-primary" id="sch-save-btn">' + ic('check') + ' Lưu lịch ca</button>' +
      '</div>' +
      '</div>' +
      '</div>'
    );
  }

  function renderGeneralTab(state) {
    var esc = window.AppUtils.esc;
    var ic = window.AppIcons.icon;
    var cfg = state.settings;
    var syncInfo = window.AppStore.getSyncStatus();
    var syncBadgeCls = syncInfo.status === 'synced' ? 'badge-green' : syncInfo.status === 'error' ? 'badge-red' : 'badge-amber';
    var shareUrl = window.AppStore.getShareSyncUrl();

    var bankOpts = window.AppSeedData.BANKS
      .map(function (b) {
        return '<option value="' + esc(b.id) + '"' + (cfg.bankId === b.id ? ' selected' : '') + '>' + esc(b.id + ' - ' + b.name) + '</option>';
      })
      .join('');

    var supabaseSql =
      'create table if not exists public.babaybite_state (\n' +
      '  id text primary key,\n' +
      '  data jsonb not null,\n' +
      '  updated_at bigint not null default 0\n' +
      ');\n' +
      'grant usage on schema public to anon, authenticated;\n' +
      'grant select, insert, update on table public.babaybite_state to anon, authenticated;\n' +
      'alter table public.babaybite_state enable row level security;\n' +
      'drop policy if exists "Allow anon read write" on public.babaybite_state;\n' +
      'create policy "Allow anon read write" on public.babaybite_state\n' +
      '  for all to anon, authenticated using (true) with check (true);';

    return (
      '<div class="grid-2">' +
      '<div class="card card-pad" style="display:flex;flex-direction:column;gap:12px">' +
      '<strong>Cấu hình VietQR & Thương hiệu</strong>' +
      '<div class="field"><label class="field-label">Tên thương hiệu</label><input id="cfg-brand" class="input" value="' + esc(state.brandName) + '" /></div>' +
      '<div class="field"><label class="field-label">Ngân hàng VietQR</label><select id="cfg-bank" class="select">' + bankOpts + '</select></div>' +
      '<div class="field"><label class="field-label">Số tài khoản</label><input id="cfg-acc" class="input mono" value="' + esc(cfg.accountNo) + '" /></div>' +
      '<div class="field"><label class="field-label">Tên chủ tài khoản</label><input id="cfg-accname" class="input" value="' + esc(cfg.accountName) + '" /></div>' +
      '<div class="field"><label class="field-label">Thưởng thêm cho Shipper / đơn (đ)</label><input id="cfg-bonus" type="number" step="1000" min="0" class="input mono" value="' + Number(cfg.shipBonusPerOrder || 0) + '" /></div>' +
      '<div class="row-gap">' +
      '<button type="button" class="btn btn-primary" id="save-cfg-btn">' + ic('check') + ' Lưu cấu hình</button>' +
      '<button type="button" class="btn btn-secondary" id="preview-cfg-qr">' + ic('qr') + ' Xem trước QR</button>' +
      '</div>' +
      '</div>' +

      '<div class="card card-pad" style="display:flex;flex-direction:column;gap:12px">' +
      '<div class="row-between">' +
      '<strong>Đồng bộ Máy tính ↔ Điện thoại</strong>' +
      '<span class="badge ' + syncBadgeCls + '"><span class="status-dot"></span>' + esc(syncInfo.label) + '</span>' +
      '</div>' +
      '<div class="muted" style="font-size:12px">' + esc(syncInfo.detail) + '</div>' +
      '<div class="row-gap">' +
      '<button type="button" class="btn btn-sm btn-primary" id="show-phone-qr">' + ic('qr') + ' QR mở trên điện thoại</button>' +
      '<button type="button" class="btn btn-sm btn-secondary" id="force-sync-btn">' + ic('refresh') + ' Đồng bộ ngay</button>' +
      '</div>' +
      '<div class="field">' +
      '<label class="field-label">Đường dẫn đồng bộ nhanh (mở trên điện thoại)</label>' +
      '<input id="cfg-share-url" class="input input-sm mono" readonly value="' + esc(shareUrl) + '" />' +
      '</div>' +
      '<div class="field" style="padding-top:8px;border-top:1px solid var(--border)"><label class="field-label">Supabase Project URL (đồng bộ qua mạng 4G/Wi-Fi khác nhau)</label><input id="cfg-sb-url" class="input" placeholder="https://xxx.supabase.co" value="' + esc(cfg.supabaseUrl) + '" /></div>' +
      '<div class="field"><label class="field-label">Supabase Anon Key</label><input id="cfg-sb-key" type="password" class="input" placeholder="eyJ... hoặc sb_publishable_..." value="' + esc(cfg.supabaseKey) + '" /></div>' +
      '<div class="row-gap">' +
      '<button type="button" class="btn btn-primary" id="save-sync-btn">' + ic('check') + ' Lưu & Kết nối Supabase</button>' +
      '</div>' +
      '<details style="font-size:12px;color:var(--text-secondary)">' +
      '<summary style="cursor:pointer;font-weight:500">SQL tạo bảng đồng bộ Supabase (chạy 1 lần trong SQL Editor)</summary>' +
      '<pre class="mono" style="margin:8px 0 0;padding:10px;background:var(--surface-subtle);border:1px solid var(--border);border-radius:var(--radius-md);overflow-x:auto;font-size:11px;white-space:pre-wrap">' + esc(supabaseSql) + '</pre>' +
      '</details>' +
      '<div class="field"><label class="field-label">Telegram Bot Token (tuỳ chọn)</label><input id="cfg-tg" type="password" class="input" placeholder="123456:ABC-DEF..." value="' + esc(cfg.telegramToken) + '" /></div>' +
      '<div class="row-between" style="padding-top:8px;border-top:1px solid var(--border)">' +
      '<span class="muted" style="font-size:12px">Khôi phục lại dữ liệu mẫu mặc định</span>' +
      '<button type="button" class="btn btn-sm btn-danger-outline" id="reset-demo-btn">' + ic('refresh') + ' Khôi phục dữ liệu mẫu</button>' +
      '</div>' +
      '</div>' +
      '</div>'
    );
  }

  function render() {
    var state = window.AppStore.getState();
    var bodyHtml = '';
    if (subTab === 'staff') bodyHtml = renderStaffTab(state);
    else if (subTab === 'products') bodyHtml = renderProductsTab(state);
    else if (subTab === 'categories') bodyHtml = renderCategoriesTab(state);
    else if (subTab === 'schedule') bodyHtml = renderScheduleTab(state);
    else bodyHtml = renderGeneralTab(state);

    return (
      '<div class="subtabs">' +
      '<button type="button" class="chip ' + (subTab === 'staff' ? 'active' : '') + '" data-stab="staff">Nhân sự & Tài khoản</button>' +
      '<button type="button" class="chip ' + (subTab === 'products' ? 'active' : '') + '" data-stab="products">Sản phẩm & Tồn kho</button>' +
      '<button type="button" class="chip ' + (subTab === 'categories' ? 'active' : '') + '" data-stab="categories">Danh mục</button>' +
      '<button type="button" class="chip ' + (subTab === 'schedule' ? 'active' : '') + '" data-stab="schedule">Lịch ca & Phân công</button>' +
      '<button type="button" class="chip ' + (subTab === 'general' ? 'active' : '') + '" data-stab="general">VietQR & Đồng bộ PC/ĐT</button>' +
      '</div>' +
      bodyHtml
    );
  }

  function bind(root) {
    var state = window.AppStore.getState();
    var user = window.AppStore.getCurrentUser();
    var actor = user ? user.name : 'Admin';

    root.querySelectorAll('[data-stab]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        subTab = btn.getAttribute('data-stab');
        window.AppMain.render();
      });
    });

    // Staff
    var addStaff = root.querySelector('#add-staff-btn');
    if (addStaff) {
      addStaff.addEventListener('click', function () {
        var name = root.querySelector('#ns-name').value.trim();
        var uname = root.querySelector('#ns-user').value.trim().toLowerCase();
        var pin = root.querySelector('#ns-pin').value.trim() || '1111';
        var isAdm = root.querySelector('#ns-admin').checked;
        if (!name || !uname) {
          window.AppMain.toast('Nhập đầy đủ họ tên và tên đăng nhập');
          return;
        }
        if (state.staff.some(function (s) { return s.username.toLowerCase() === uname; })) {
          window.AppMain.toast('Tên đăng nhập đã tồn tại');
          return;
        }
        state.staff.push({
          id: 'st-' + Date.now(),
          username: uname,
          name: name,
          pin: pin.slice(0, 4),
          isAdmin: isAdm,
          active: true,
          tgChatId: ''
        });
        window.AppStore.commit(actor, 'Thêm nhân sự ' + name);
      });
    }

    root.querySelectorAll('[data-toggle-admin]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var st = state.staff.find(function (s) { return s.id === btn.getAttribute('data-toggle-admin'); });
        if (st) {
          st.isAdmin = !st.isAdmin;
          window.AppStore.commit(actor, 'Đổi quyền ' + st.name);
        }
      });
    });

    root.querySelectorAll('[data-toggle-active]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var st = state.staff.find(function (s) { return s.id === btn.getAttribute('data-toggle-active'); });
        if (st) {
          st.active = !st.active;
          window.AppStore.commit(actor, 'Đổi trạng thái ' + st.name);
        }
      });
    });

    root.querySelectorAll('[data-del-staff]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var id = btn.getAttribute('data-del-staff');
        if (user && user.id === id) {
          window.AppMain.toast('Không thể tự xoá tài khoản đang đăng nhập');
          return;
        }
        state.staff = state.staff.filter(function (s) { return s.id !== id; });
        window.AppStore.commit(actor, 'Xoá thành viên');
      });
    });

    // Products
    var addProd = root.querySelector('#add-prod-btn');
    if (addProd) {
      addProd.addEventListener('click', function () {
        var name = root.querySelector('#np-name').value.trim();
        var catId = root.querySelector('#np-cat').value;
        var price = Number(root.querySelector('#np-price').value) || 0;
        var stock = Number(root.querySelector('#np-stock').value) || 0;
        if (!name) {
          window.AppMain.toast('Vui lòng nhập tên sản phẩm');
          return;
        }
        state.products.push({
          id: 'p-' + Date.now(),
          name: name,
          categoryId: catId,
          price: price,
          stock: stock,
          visible: true
        });
        window.AppStore.commit(actor, 'Thêm sản phẩm ' + name);
      });
    }

    root.querySelectorAll('[data-prod-price]').forEach(function (inp) {
      inp.addEventListener('change', function (e) {
        var p = state.products.find(function (x) { return x.id === inp.getAttribute('data-prod-price'); });
        if (p) {
          p.price = Math.max(0, Number(e.target.value) || 0);
          window.AppStore.commit(actor, 'Cập nhật giá ' + p.name);
        }
      });
    });

    root.querySelectorAll('[data-prod-stock]').forEach(function (inp) {
      inp.addEventListener('change', function (e) {
        var p = state.products.find(function (x) { return x.id === inp.getAttribute('data-prod-stock'); });
        if (p) {
          p.stock = Math.max(0, Number(e.target.value) || 0);
          window.AppStore.commit(actor, 'Cập nhật tồn kho ' + p.name);
        }
      });
    });

    root.querySelectorAll('[data-prod-vis]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var p = state.products.find(function (x) { return x.id === btn.getAttribute('data-prod-vis'); });
        if (p) {
          p.visible = !p.visible;
          window.AppStore.commit(actor, 'Đổi hiển thị ' + p.name);
        }
      });
    });

    root.querySelectorAll('[data-del-prod]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var id = btn.getAttribute('data-del-prod');
        state.products = state.products.filter(function (x) { return x.id !== id; });
        window.AppStore.commit(actor, 'Xoá sản phẩm');
      });
    });

    // Categories
    var addCat = root.querySelector('#add-cat-btn');
    if (addCat) {
      addCat.addEventListener('click', function () {
        var name = root.querySelector('#nc-name').value.trim();
        if (!name) return;
        state.categories.push({ id: 'cat-' + Date.now(), name: name, icon: 'pkg' });
        window.AppStore.commit(actor, 'Thêm danh mục ' + name);
      });
    }
    root.querySelectorAll('[data-cat-up]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var idx = Number(btn.getAttribute('data-cat-up'));
        if (idx > 0) {
          var tmp = state.categories[idx - 1];
          state.categories[idx - 1] = state.categories[idx];
          state.categories[idx] = tmp;
          window.AppStore.commit(actor, 'Sắp xếp danh mục');
        }
      });
    });
    root.querySelectorAll('[data-cat-down]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var idx = Number(btn.getAttribute('data-cat-down'));
        if (idx < state.categories.length - 1) {
          var tmp = state.categories[idx + 1];
          state.categories[idx + 1] = state.categories[idx];
          state.categories[idx] = tmp;
          window.AppStore.commit(actor, 'Sắp xếp danh mục');
        }
      });
    });
    root.querySelectorAll('[data-del-cat]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var id = btn.getAttribute('data-del-cat');
        state.categories = state.categories.filter(function (c) { return c.id !== id; });
        window.AppStore.commit(actor, 'Xoá danh mục');
      });
    });

    // Schedule
    var schDate = root.querySelector('#sch-date');
    if (schDate) {
      schDate.addEventListener('change', function (e) {
        scheduleDate = e.target.value || window.AppUtils.todayIso();
        window.AppMain.render();
      });
    }
    var schCopy = root.querySelector('#sch-copy-prev');
    if (schCopy) {
      schCopy.addEventListener('click', function () {
        var prev = window.AppUtils.addDaysIso(scheduleDate, -1);
        var prevMap = getEffectiveDayMap(state, prev);
        if (hasAnyAssignment(prevMap)) {
          scheduleDrafts[scheduleDate] = normalizeDayMap(state, cloneDayMap(prevMap));
          window.AppMain.render();
          window.AppMain.toast('Đã sao chép lịch ca hôm trước — bấm "Lưu lịch ca" để áp dụng');
        } else {
          window.AppMain.toast('Không có lịch ca ngày hôm trước để sao chép');
        }
      });
    }
    root.querySelectorAll('[data-assign-role]').forEach(function (sel) {
      sel.addEventListener('change', function (e) {
        var uid = e.target.value;
        if (!uid) return;
        var parts = sel.getAttribute('data-assign-role').split('|');
        var shId = parts[0];
        var roleKey = parts[1];
        var draftDay = ensureDraftDay(state, scheduleDate);
        if (!draftDay[shId]) draftDay[shId] = { truong_ca: [], truc_don: [], shipper: [] };
        if (!draftDay[shId][roleKey]) draftDay[shId][roleKey] = [];
        if (draftDay[shId][roleKey].indexOf(uid) === -1) {
          draftDay[shId][roleKey].push(uid);
          if (!isDayDraftDirty(state, scheduleDate)) {
            delete scheduleDrafts[scheduleDate];
          }
          window.AppMain.render();
        }
      });
    });
    root.querySelectorAll('[data-unassign]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var parts = btn.getAttribute('data-unassign').split('|');
        var shId = parts[0];
        var roleKey = parts[1];
        var uid = parts[2];
        var draftDay = ensureDraftDay(state, scheduleDate);
        var slot = draftDay[shId];
        if (slot && slot[roleKey]) {
          slot[roleKey] = slot[roleKey].filter(function (x) { return x !== uid; });
          if (!isDayDraftDirty(state, scheduleDate)) {
            delete scheduleDrafts[scheduleDate];
          }
          window.AppMain.render();
        }
      });
    });
    var schDiscard = root.querySelector('#sch-discard-btn');
    if (schDiscard) {
      schDiscard.addEventListener('click', function () {
        scheduleDrafts = {};
        window.AppMain.render();
        window.AppMain.toast('Đã huỷ các thay đổi lịch ca chưa lưu');
      });
    }
    var schSave = root.querySelector('#sch-save-btn');
    if (schSave) {
      schSave.addEventListener('click', function () {
        if (!state.schedule || typeof state.schedule !== 'object') {
          state.schedule = {};
        }
        var pendingDates = getPendingDraftDates(state);
        var targetDates = pendingDates.length ? pendingDates.slice() : [scheduleDate];
        var savedTime = window.AppUtils.nowTimeStr();
        targetDates.forEach(function (d) {
          if (Object.prototype.hasOwnProperty.call(scheduleDrafts, d)) {
            state.schedule[d] = normalizeDayMap(state, scheduleDrafts[d]);
          } else {
            state.schedule[d] = normalizeDayMap(state, state.schedule[d]);
          }
          lastSavedScheduleInfo[d] = { time: savedTime };
        });
        scheduleDrafts = {};
        var labelDates = targetDates.map(function (d) { return window.AppUtils.formatDateVi(d); }).join(', ');
        window.AppStore.commit(actor, 'Lưu lịch ca & phân công ngày ' + labelDates);
        window.AppMain.toast('Đã lưu lịch ca ngày ' + labelDates);
      });
    }

    // General
    var saveGeneralConfig = function (isSyncOnly) {
      state.brandName = root.querySelector('#cfg-brand').value.trim() || 'BaBayBite';
      state.settings.bankId = root.querySelector('#cfg-bank').value;
      state.settings.accountNo = root.querySelector('#cfg-acc').value.trim();
      state.settings.accountName = root.querySelector('#cfg-accname').value.trim();
      state.settings.shipBonusPerOrder = Math.max(0, Number(root.querySelector('#cfg-bonus').value) || 0);
      state.settings.telegramToken = root.querySelector('#cfg-tg').value.trim();
      state.settings.supabaseUrl = root.querySelector('#cfg-sb-url').value.trim();
      state.settings.supabaseKey = root.querySelector('#cfg-sb-key').value.trim();
      window.AppStore.commit(actor, isSyncOnly ? 'Cập nhật cấu hình đồng bộ Supabase' : 'Cập nhật cấu hình hệ thống');
      window.AppStore.syncNow().then(function (info) {
        window.AppMain.toast(info.label + ' — ' + info.detail);
      });
    };
    var saveCfg = root.querySelector('#save-cfg-btn');
    if (saveCfg) {
      saveCfg.addEventListener('click', function () { saveGeneralConfig(false); });
    }
    var saveSyncBtn = root.querySelector('#save-sync-btn');
    if (saveSyncBtn) {
      saveSyncBtn.addEventListener('click', function () { saveGeneralConfig(true); });
    }
    var showPhoneQr = root.querySelector('#show-phone-qr');
    if (showPhoneQr) {
      showPhoneQr.addEventListener('click', function () {
        var syncInfo = window.AppStore.getSyncStatus();
        window.AppMain.openQrModal({
          mode: 'sync',
          title: 'Quét QR để mở & đồng bộ trên điện thoại',
          url: window.AppStore.getShareSyncUrl(),
          subtitle: syncInfo.mode === 'cloud'
            ? 'Điện thoại sẽ tự động nhận cấu hình Supabase và đồng bộ trực tiếp với máy tính.'
            : syncInfo.mode === 'lan'
              ? 'Kết nối điện thoại vào cùng mạng Wi-Fi với máy tính rồi quét mã này để đồng bộ trực tiếp.'
              : 'Để đồng bộ khác mạng Wi-Fi, hãy nhập Supabase URL & Anon Key rồi lưu cấu hình trước khi quét.'
        });
      });
    }
    var forceSync = root.querySelector('#force-sync-btn');
    if (forceSync) {
      forceSync.addEventListener('click', function () {
        window.AppStore.syncNow().then(function (info) {
          window.AppMain.toast(info.label + ' — ' + info.detail);
        });
      });
    }
    var previewQr = root.querySelector('#preview-cfg-qr');
    if (previewQr) {
      previewQr.addEventListener('click', function () {
        window.AppMain.openQrModal({
          title: 'Xem trước mã VietQR cấu hình',
          amount: 25000,
          addInfo: 'Kiem tra ma VietQR ' + state.brandName
        });
      });
    }
    var resetBtn = root.querySelector('#reset-demo-btn');
    if (resetBtn) {
      resetBtn.addEventListener('click', function () {
        scheduleDrafts = {};
        lastSavedScheduleInfo = {};
        window.AppStore.resetDemoData();
        window.AppMain.toast('Đã khôi phục dữ liệu mẫu');
      });
    }
  }

  return { render: render, bind: bind };
})();
