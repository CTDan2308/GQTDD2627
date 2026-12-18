// Thay supabase-js khi chạy thử nghiệm: cùng hình dạng API mà js/store.js dùng, gọi tới tests/e2e/server.mjs.
// Phiên đăng nhập lưu trong sessionStorage nên mỗi tab trình duyệt là 1 "máy" riêng.
(function () {
  var SESSION = 'e2e_auth_session';

  function post(url, body) {
    var sess = JSON.parse(sessionStorage.getItem(SESSION) || 'null');
    return fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: sess ? sess.token : '' },
      body: JSON.stringify(body)
    }).then(function (r) { return r.json(); });
  }

  function builder(table) {
    var q = { table: table, op: 'select', filters: [], range: null, order: null, limit: null, single: false };
    var b = {
      select: function () { return b; },
      order: function (col, opts) { q.order = [col, !opts || opts.ascending !== false]; return b; },
      limit: function (n) { q.limit = n; return b; },
      range: function (a, z) { q.range = [a, z]; return b; },
      eq: function (col, v) { q.filters.push([col, v]); return b; },
      lt: function (col, v) { q.filters.push([col, v, 'lt']); return b; },
      gt: function (col, v) { q.filters.push([col, v, 'gt']); return b; },
      in: function (col, v) { q.filters.push([col, v, 'in']); return b; },
      single: function () { q.single = true; return b; },
      insert: function (row) { q.op = 'insert'; q.row = row; return b; },
      update: function (row) { q.op = 'update'; q.row = row; return b; },
      upsert: function (row) { q.op = 'upsert'; q.row = row; return b; },
      delete: function () { q.op = 'delete'; return b; },
      then: function (ok, fail) { return post('/api/query', q).then(ok, fail); }
    };
    return b;
  }

  window.supabase = {
    createClient: function () {
      var authCbs = [];
      function fire(event, sess) {
        authCbs.forEach(function (cb) { cb(event, sess ? { user: sess.user } : null); });
      }
      return {
        from: builder,
        rpc: function (fn, args) { return post('/api/rpc', { fn: fn, args: args }); },
        auth: {
          onAuthStateChange: function (cb) {
            authCbs.push(cb);
            var sess = JSON.parse(sessionStorage.getItem(SESSION) || 'null');
            setTimeout(function () { cb('INITIAL_SESSION', sess ? { user: sess.user } : null); }, 0);
            return { data: { subscription: { unsubscribe: function () {} } } };
          },
          signInWithPassword: function (cred) {
            return post('/api/auth', cred).then(function (res) {
              if (res.error) return { data: null, error: res.error };
              sessionStorage.setItem(SESSION, JSON.stringify(res.data));
              fire('SIGNED_IN', res.data);
              return { data: res.data, error: null };
            });
          },
          signOut: function () {
            sessionStorage.removeItem(SESSION);
            fire('SIGNED_OUT', null);
            return Promise.resolve({ error: null });
          }
        },
        channel: function () {
          var handlers = [];
          var es = null;
          var ch = {
            on: function (_type, filter, cb) { handlers.push({ table: filter.table, cb: cb }); return ch; },
            subscribe: function (cb) {
              // Kèm token để máy chủ giả lọc tin chat theo quyền như RLS của Realtime.
              var sess = JSON.parse(sessionStorage.getItem(SESSION) || 'null');
              es = new EventSource('/api/events' + (sess ? '?token=' + encodeURIComponent(sess.token) : ''));
              es.onopen = function () { cb('SUBSCRIBED'); };
              es.onerror = function () { cb('CHANNEL_ERROR'); };
              es.onmessage = function (e) {
                var m = JSON.parse(e.data);
                handlers.forEach(function (h) {
                  if (h.table === m.table) h.cb({ eventType: m.eventType, new: m.new, old: m.old });
                });
              };
              ch._es = es;
              return ch;
            }
          };
          return ch;
        },
        removeChannel: function (ch) { if (ch && ch._es) ch._es.close(); }
      };
    }
  };
})();
