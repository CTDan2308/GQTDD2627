window.AppIcons = (function () {
  var PATHS = {
    cart: '<circle cx="8" cy="21" r="1"/><circle cx="19" cy="21" r="1"/><path d="M2.05 2.05h2l2.66 12.42a2 2 0 0 0 2 1.58h9.78a2 2 0 0 0 1.95-1.57l1.65-7.43H5.12"/>',
    dashboard: '<rect width="7" height="9" x="3" y="3" rx="1"/><rect width="7" height="5" x="14" y="3" rx="1"/><rect width="7" height="9" x="14" y="12" rx="1"/><rect width="7" height="5" x="3" y="16" rx="1"/>',
    orders: '<rect width="8" height="4" x="8" y="2" rx="1" ry="1"/><path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2"/><path d="M12 11h4"/><path d="M12 16h4"/><path d="M8 11h.01"/><path d="M8 16h.01"/>',
    truck: '<path d="M14 18V6a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2v11a1 1 0 0 0 1 1h2"/><path d="M15 18H9"/><path d="M19 18h2a1 1 0 0 0 1-1v-3.65a1 1 0 0 0-.22-.624l-3.48-4.35A1 1 0 0 0 17.52 8H14"/><circle cx="17" cy="18" r="2"/><circle cx="7" cy="18" r="2"/>',
    users: '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/>',
    chart: '<path d="M3 3v18h18"/><path d="M18 17V9"/><path d="M13 17V5"/><path d="M8 17v-3"/>',
    trophy: '<path d="M6 9H4.5a2.5 2.5 0 0 1 0-5H6"/><path d="M18 9h1.5a2.5 2.5 0 0 0 0-5H18"/><path d="M4 22h16"/><path d="M10 14.66V17c0 .55-.47.98-.97 1.21C7.85 18.75 7 20.24 7 22"/><path d="M14 14.66V17c0 .55-.47.98-.97 1.21C16.15 18.75 17 20.24 17 22"/><path d="M18 2H6v7a6 6 0 0 0 12 0V2Z"/>',
    settings: '<path d="M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2z"/><circle cx="12" cy="12" r="3"/>',
    logout: '<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><polyline points="16 17 21 12 16 7"/><line x1="21" x2="9" y1="12" y2="12"/>',
    eye: '<path d="M2 12s3-7 10-7 10 7 10 7-3 7-10 7-10-7-10-7Z"/><circle cx="12" cy="12" r="3"/>',
    bell: '<path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9"/><path d="M10.3 21a1.94 1.94 0 0 0 3.4 0"/>',
    volume: '<polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><path d="M15.54 8.46a5 5 0 0 1 0 7.07"/><path d="M19.07 4.93a10 10 0 0 1 0 14.14"/>',
    volumeMute: '<polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><line x1="22" x2="16" y1="9" y2="15"/><line x1="16" x2="22" y1="9" y2="15"/>',
    help: '<circle cx="12" cy="12" r="10"/><path d="M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3"/><path d="M12 17h.01"/>',
    search: '<circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/>',
    plus: '<path d="M5 12h14"/><path d="M12 5v14"/>',
    minus: '<path d="M5 12h14"/>',
    check: '<path d="M20 6 9 17l-5-5"/>',
    x: '<path d="M18 6 6 18"/><path d="m6 6 12 12"/>',
    edit: '<path d="M17 3a2.85 2.83 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5Z"/><path d="m15 5 4 4"/>',
    trash: '<path d="M3 6h18"/><path d="M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6"/><path d="M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2"/>',
    qr: '<rect width="5" height="5" x="3" y="3" rx="1"/><rect width="5" height="5" x="16" y="3" rx="1"/><rect width="5" height="5" x="3" y="16" rx="1"/><path d="M21 16h-3a2 2 0 0 0-2 2v3"/><path d="M21 21v.01"/><path d="M12 7v3a2 2 0 0 1-2 2H7"/><path d="M3 12h.01"/><path d="M12 3h.01"/><path d="M12 16v.01"/><path d="M16 12h1"/><path d="M21 12v.01"/><path d="M12 21v-1"/>',
    clock: '<circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/>',
    mapPin: '<path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0Z"/><circle cx="12" cy="10" r="3"/>',
    pkg: '<path d="m7.5 4.27 9 5.15"/><path d="M21 8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16Z"/><path d="m3.3 7 8.7 5 8.7-5"/><path d="M12 22V12"/>',
    store: '<path d="m2 7 4.41-4.41A2 2 0 0 1 7.83 2h8.34a2 2 0 0 1 1.42.59L22 7"/><path d="M4 12v8a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-8"/><path d="M15 22v-4a2 2 0 0 0-2-2h-2a2 2 0 0 0-2 2v4"/><path d="M2 7h20"/><path d="M22 7v3a2 2 0 0 1-2 2v0a2.7 2.7 0 0 1-1.59-.63.7.7 0 0 0-.82 0A2.7 2.7 0 0 1 16 12a2.7 2.7 0 0 1-1.59-.63.7.7 0 0 0-.82 0A2.7 2.7 0 0 1 12 12a2.7 2.7 0 0 1-1.59-.63.7.7 0 0 0-.82 0A2.7 2.7 0 0 1 8 12a2.7 2.7 0 0 1-1.59-.63.7.7 0 0 0-.82 0A2.7 2.7 0 0 1 4 12v0a2 2 0 0 1-2-2V7"/>',
    menu: '<line x1="4" x2="20" y1="12" y2="12"/><line x1="4" x2="20" y1="6" y2="6"/><line x1="4" x2="20" y1="18" y2="18"/>',
    chevLeft: '<path d="m15 18-6-6 6-6"/>',
    chevRight: '<path d="m9 18 6-6-6-6"/>',
    download: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" x2="12" y1="15" y2="3"/>',
    printer: '<polyline points="6 9 6 2 18 2 18 9"/><path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"/><rect width="12" height="8" x="6" y="14"/>',
    send: '<path d="m22 2-7 20-4-9-9-4Z"/><path d="M22 2 11 13"/>',
    refresh: '<path d="M3 12a9 9 0 0 1 9-9 9.75 9.75 0 0 1 6.74 2.74L21 8"/><path d="M21 3v5h-5"/><path d="M21 12a9 9 0 0 1-9 9 9.75 9.75 0 0 1-6.74-2.74L3 16"/><path d="M8 16H3v5"/>',
    backspace: '<path d="M20 5H9l-7 7 7 7h11a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2Z"/><line x1="18" x2="12" y1="9" y2="15"/><line x1="12" x2="18" y1="9" y2="15"/>',
    shield: '<path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10"/>',
    cup: '<path d="M17 8h1a4 4 0 1 1 0 8h-1"/><path d="M3 8h14v9a4 4 0 0 1-4 4H7a4 4 0 0 1-4-4Z"/><line x1="6" x2="6" y1="2" y2="4"/><line x1="10" x2="10" y1="2" y2="4"/><line x1="14" x2="14" y1="2" y2="4"/>',
    utensils: '<path d="M3 2v7c0 1.1.9 2 2 2h4a2 2 0 0 0 2-2V2"/><path d="M7 2v20"/><path d="M21 15V2v0a5 5 0 0 0-5 5v6c0 1.1.9 2 2 2h3Zm0 0v7"/>',
    gift: '<rect x="3" y="8" width="18" height="4" rx="1"/><path d="M12 8v13"/><path d="M19 12v7a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2v-7"/><path d="M7.5 8a2.5 2.5 0 0 1 0-5A4.8 8 0 0 1 12 8a4.8 8 0 0 1 4.5-5 2.5 2.5 0 0 1 0 5"/>',
    flan: '<circle cx="12" cy="5.5" r="1.4"/><path d="M6.5 18 8 9.8a2 2 0 0 1 2-1.6h4a2 2 0 0 1 2 1.6L17.5 18Z"/><path d="M7.7 11.2c1 1.2 2.2 1.2 3 0 .8 1.2 1.8 1.2 2.6 0 .8 1.2 2 1.2 3 0"/><path d="M3.5 18.2h17"/><path d="M6.5 20.5h11"/>',
    milo: '<path d="M13.5 6 15.5 2.5H18"/><path d="M6.5 6h11l.8 2.2H5.7L6.5 6Z"/><path d="M6.5 8.2h11l-1.1 11.4a2 2 0 0 1-2 1.8H9.6a2 2 0 0 1-2-1.8L6.5 8.2Z"/><path d="M12.6 11.3 10.2 15h2l-.7 3.3 2.8-4h-2l.3-3Z"/>',
    biscuitStick: '<path d="M6 13h12l-1.1 6.5a2 2 0 0 1-2 1.5H9.1a2 2 0 0 1-2-1.5L6 13Z"/><path d="M6.5 15.8c1.6 1 3.4-.8 5.5 0s3.9-.8 5.5 0"/><path d="M8.8 13 6.6 4.5"/><path d="M12 13V3.5"/><path d="M15.2 13l2.2-8.5"/><path d="M6.6 4.5l.7 2.8"/><path d="M12 3.5v2.8"/><path d="M17.4 4.5l-.7 2.8"/>',
    banhTrang: '<path d="M4.2 18.2 11 4.6a1.1 1.1 0 0 1 2 0l6.8 13.6a1.1 1.1 0 0 1-1 1.6H5.2a1.1 1.1 0 0 1-1-1.6Z"/><path d="M8.5 13.6h7"/><circle cx="12" cy="10.2" r=".8"/><circle cx="9.6" cy="16.6" r=".8"/><circle cx="14.4" cy="16.6" r=".8"/><path d="M16.8 5.4c1.4-.7 2.8.3 2.4 1.8"/>',
    layerCake: '<path d="M4 10.5 12 5l8 5.5V17a1.5 1.5 0 0 1-1.5 1.5h-13A1.5 1.5 0 0 1 4 17v-6.5Z"/><path d="M4 10.5h16"/><path d="M4 13.5c2 1 4-1 6 0s4-1 6 0 2.5-.5 4 0"/><path d="M4 16.2h16"/>',
    banhBeo: '<path d="M3 13.2h18c0 4-3.8 6.8-9 6.8s-9-2.8-9-6.8Z"/><path d="M5.2 13.2c1.5-1.5 4-2.1 6.8-2.1s5.3.6 6.8 2.1"/><path d="M8.5 20h7"/><circle cx="10" cy="11.7" r=".6"/><circle cx="12.2" cy="11.1" r=".6"/><circle cx="14.2" cy="11.8" r=".6"/><path d="M16.5 10.6 20.5 5.5"/>',
    mangoCup: '<path d="M15.4 6.6c3.1 1.8 3.9 6.4 1.8 10.2-2 3.3-6.3 4.7-9.1 3.1-2.2-1.2-2.8-3.8-1.6-6.1 1-2 2.4-2.8 3.2-4.7.7-1.8 2.7-4.2 5.7-2.5Z"/><path d="M13 6.3c.2-1.8 1.5-3.2 3.3-3.4-.3 1.7-1.4 3.1-3.3 3.4Z"/><circle cx="5.5" cy="7.5" r=".7"/><circle cx="7.4" cy="4.8" r=".6"/><circle cx="19.5" cy="9.5" r=".7"/>'
  };

  function icon(name, cls) {
    var path = PATHS[name] || PATHS.pkg;
    return (
      '<span class="icon ' + (cls || '') + '" aria-hidden="true">' +
      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">' +
      path +
      '</svg></span>'
    );
  }

  function productIconMeta(product, category) {
    var raw = String((product && product.name) || '');
    var norm = window.AppUtils && window.AppUtils.normalizeVi
      ? window.AppUtils.normalizeVi(raw)
      : raw.toLowerCase();
    if (norm.indexOf('plan') !== -1 || norm.indexOf('flan') !== -1 || norm.indexOf('panna') !== -1) {
      return { icon: 'flan', tone: 'flan', img: './assets/dishes/banh-flan.svg?v=2' };
    }
    if (norm.indexOf('milo') !== -1 || norm.indexOf('cacao') !== -1 || norm.indexOf('ca cao') !== -1) {
      return { icon: 'milo', tone: 'milo', img: './assets/dishes/milo.svg?v=2' };
    }
    if (norm.indexOf('banh trang') !== -1) {
      return { icon: 'banhTrang', tone: 'banhtrang', img: './assets/dishes/banh-trang.svg?v=2' };
    }
    if (norm.indexOf('banh quy') !== -1 || norm.indexOf('que cham') !== -1 || norm.indexOf('cookie') !== -1) {
      return { icon: 'biscuitStick', tone: 'biscuit', img: './assets/dishes/banh-quy-que.svg?v=2' };
    }
    if (norm.indexOf('da lon') !== -1 || norm.indexOf('banh bo') !== -1) {
      return { icon: 'layerCake', tone: 'layercake', img: './assets/dishes/banh-da-lon-bo.svg?v=2' };
    }
    if (norm.indexOf('banh beo') !== -1) {
      return { icon: 'banhBeo', tone: 'banhbeo', img: './assets/dishes/banh-beo.svg?v=2' };
    }
    if (norm.indexOf('xoai') !== -1) {
      return { icon: 'mangoCup', tone: 'mango', img: './assets/dishes/xoai-lac.svg?v=2' };
    }
    if (product && product.categoryId === 'cat-drink') {
      return { icon: 'cup', tone: 'drink', img: '' };
    }
    return {
      icon: (category && category.icon) || 'utensils',
      tone: (product && product.categoryId === 'cat-snack') ? 'snack' : 'other',
      img: ''
    };
  }

  function renderProductIcon(product, category, extraCls) {
    var esc = window.AppUtils && window.AppUtils.esc ? window.AppUtils.esc : function (s) { return String(s || ''); };
    var meta = productIconMeta(product, category);
    var cls = 'product-icon' + (meta.img ? ' has-img' : '') + (extraCls ? ' ' + extraCls : '');
    if (meta.img) {
      var alt = (product && product.name) ? product.name : 'Món ăn';
      return (
        '<div class="' + cls + '" data-cat-tone="' + esc(meta.tone) + '">' +
        '<img class="product-icon-img" src="' + esc(meta.img) + '" alt="' + esc(alt) + '" loading="lazy" decoding="async" />' +
        '</div>'
      );
    }
    return (
      '<div class="' + cls + '" data-cat-tone="' + esc(meta.tone) + '">' +
      icon(meta.icon, 'icon-lg') +
      '</div>'
    );
  }

  return { icon: icon, productIconMeta: productIconMeta, renderProductIcon: renderProductIcon };
})();
