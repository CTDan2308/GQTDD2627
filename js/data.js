window.AppSeedData = (function () {
  var BANKS = [
    { id: 'MB', name: 'MB Bank' },
    { id: 'VCB', name: 'Vietcombank' },
    { id: 'TCB', name: 'Techcombank' },
    { id: 'BIDV', name: 'BIDV' },
    { id: 'ICB', name: 'VietinBank' },
    { id: 'ACB', name: 'ACB' },
    { id: 'TPB', name: 'TPBank' },
    { id: 'VPB', name: 'VPBank' },
    { id: 'VIB', name: 'VIB' },
    { id: 'MSB', name: 'MSB' }
  ];

  var SHIFTS = [
    { id: 'ca1', name: 'Ca 1', start: '07:15', end: '09:10' },
    { id: 'ca2', name: 'Ca 2', start: '09:15', end: '11:30' },
    { id: 'ca3', name: 'Ca 3', start: '12:30', end: '14:45' },
    { id: 'ca4', name: 'Ca 4', start: '15:00', end: '17:00' },
    { id: 'ca5', name: 'Ca 5', start: '17:00', end: '23:59' }
  ];

  var STAFF = [
    { id: 'st-thao', username: 'thao', name: 'Nguyễn Lê Dạ Thảo', pin: '1234', isAdmin: true, active: true, tgChatId: '501928311' },
    { id: 'st-dan', username: 'dan', name: 'Cao Thành Đan', pin: '1234', isAdmin: true, active: true, tgChatId: '501928312' },
    { id: 'st-an', username: 'an', name: 'Trần Minh An', pin: '1111', isAdmin: false, active: true, tgChatId: '501928313' },
    { id: 'st-khanh', username: 'khanh', name: 'Phạm Gia Khánh', pin: '1111', isAdmin: false, active: true, tgChatId: '501928314' },
    { id: 'st-ha', username: 'ha', name: 'Lê Ngọc Hà', pin: '1111', isAdmin: false, active: true, tgChatId: '' },
    { id: 'st-minh', username: 'minh', name: 'Nguyễn Hoàng Minh', pin: '1111', isAdmin: false, active: true, tgChatId: '501928316' },
    { id: 'st-duc', username: 'duc', name: 'Võ Anh Đức', pin: '1111', isAdmin: false, active: true, tgChatId: '' },
    { id: 'st-linh', username: 'linh', name: 'Đặng Thùy Linh', pin: '1111', isAdmin: false, active: true, tgChatId: '' },
    { id: 'st-tuan', username: 'tuan', name: 'Hoàng Quốc Tuấn', pin: '1111', isAdmin: false, active: true, tgChatId: '' },
    { id: 'st-vy', username: 'vy', name: 'Trần Thảo Vy', pin: '1111', isAdmin: false, active: true, tgChatId: '' }
  ];

  var CATEGORIES = [
    { id: 'cat-drink', name: 'Đồ uống đóng chai', icon: 'cup' },
    { id: 'cat-snack', name: 'Đồ ăn vặt', icon: 'utensils' },
    { id: 'cat-combo', name: 'Combo & Quà tặng', icon: 'gift' }
  ];

  var PRODUCTS = [
    { id: 'p-tra-bi-dao', name: 'Trà bí đao hạt chia', categoryId: 'cat-drink', price: 15000, stock: 24, visible: true },
    { id: 'p-sua-chua', name: 'Sữa chua uống vị đào', categoryId: 'cat-drink', price: 18000, stock: 18, visible: true },
    { id: 'p-panna', name: 'Panna cotta dâu', categoryId: 'cat-drink', price: 22000, stock: 12, visible: true },
    { id: 'p-tra-tac', name: 'Trà tắc mật ong chai 330ml', categoryId: 'cat-drink', price: 15000, stock: 20, visible: true },
    { id: 'p-com-chay', name: 'Cơm cháy chà bông', categoryId: 'cat-snack', price: 25000, stock: 16, visible: true },
    { id: 'p-cheese', name: '5 Bánh cheese dẻo', categoryId: 'cat-snack', price: 28000, stock: 9, visible: true },
    { id: 'p-theo-leo', name: 'Bánh thèo lèo giòn', categoryId: 'cat-snack', price: 20000, stock: 14, visible: true },
    { id: 'p-rong-bien', name: 'Snack rong biển kẹp hạt', categoryId: 'cat-snack', price: 32000, stock: 6, visible: true },
    { id: 'p-combo-1', name: 'Combo Cơm cháy + Trà bí đao', categoryId: 'cat-combo', price: 38000, stock: 15, visible: true },
    { id: 'p-combo-2', name: 'Combo 2 Cheese dẻo + 2 Sữa chua', categoryId: 'cat-combo', price: 85000, stock: 2, visible: true },
    { id: 'p-pony', name: 'Hộp bánh Pony đặc biệt', categoryId: 'cat-combo', price: 60000, stock: 0, visible: true }
  ];

  var PICKUP_POINTS = [
    { id: 'pk-1', name: 'Quầy Sảnh Tòa A' },
    { id: 'pk-2', name: 'Bàn Trực KTX D2' }
  ];

  var QUICK_LOCATIONS = ['Tòa A', 'Tòa B', 'Tòa C', 'KTX C1', 'KTX D2', 'Thư viện'];

  var SHIP_ZONES = [
    { id: 'z-1', label: '< 1km', fee: 0 },
    { id: 'z-2', label: '1 - 3km', fee: 7000 },
    { id: 'z-3', label: '3 - 5km', fee: 15000 },
    { id: 'z-4', label: '5 - 7km', fee: 20000 },
    { id: 'z-5', label: '7 - 10km', fee: 30000 },
    { id: 'z-6', label: '10 - 20km', fee: 45000 }
  ];

  function createInitialState(today) {
    var yesterday = window.AppUtils.addDaysIso(today, -1);
    var twoDaysAgo = window.AppUtils.addDaysIso(today, -2);

    var schedule = {};
    schedule[today] = {
      ca1: { truong_ca: ['st-an'], truc_don: ['st-khanh'], shipper: ['st-minh', 'st-duc'] },
      ca2: { truong_ca: ['st-an'], truc_don: ['st-khanh', 'st-ha'], shipper: ['st-minh', 'st-tuan'] },
      ca3: { truong_ca: ['st-an'], truc_don: ['st-khanh', 'st-linh'], shipper: ['st-minh', 'st-duc', 'st-tuan'] },
      ca4: { truong_ca: ['st-an'], truc_don: ['st-khanh', 'st-ha'], shipper: ['st-minh'] },
      ca5: { truong_ca: ['st-an'], truc_don: ['st-khanh', 'st-ha'], shipper: ['st-minh', 'st-duc', 'st-tuan'] }
    };
    schedule[yesterday] = {
      ca1: { truong_ca: ['st-an'], truc_don: ['st-khanh'], shipper: ['st-minh'] },
      ca2: { truong_ca: ['st-thao'], truc_don: ['st-ha'], shipper: ['st-duc'] },
      ca3: { truong_ca: ['st-an'], truc_don: ['st-linh'], shipper: ['st-tuan'] },
      ca4: { truong_ca: ['st-thao'], truc_don: ['st-khanh'], shipper: ['st-minh'] },
      ca5: { truong_ca: ['st-an'], truc_don: ['st-ha'], shipper: ['st-duc'] }
    };

    var orders = [
      {
        id: 'ĐH526',
        date: today,
        time: '22:41',
        customerName: 'Nguyễn Minh Quân',
        customerPhone: '0912345678',
        orderType: 'ship',
        address: 'KTX D2, phòng 304',
        pickupPoint: 'Quầy Sảnh Tòa A',
        shipFee: 7000,
        scheduledTime: '',
        status: 'waiting_shipper',
        paymentMethod: 'vietqr',
        isPaid: true,
        createdBy: 'st-khanh',
        kpiStaffId: 'st-khanh',
        shipperId: '',
        discountType: 'amount',
        discountValue: 0,
        note: 'Giao cổng sau KTX',
        items: [
          { productId: 'p-com-chay', name: 'Cơm cháy chà bông', price: 25000, qty: 1, note: '' },
          { productId: 'p-tra-bi-dao', name: 'Trà bí đao hạt chia', price: 15000, qty: 1, note: 'Ít đá' }
        ]
      },
      {
        id: 'ĐH525',
        date: today,
        time: '22:32',
        customerName: 'Trần Bảo Ngọc',
        customerPhone: '0987654321',
        orderType: 'ship',
        address: 'Thư viện tầng 2',
        pickupPoint: 'Quầy Sảnh Tòa A',
        shipFee: 0,
        scheduledTime: '',
        status: 'delivering',
        paymentMethod: 'vietqr',
        isPaid: false,
        createdBy: 'st-khanh',
        kpiStaffId: 'st-ha',
        shipperId: 'st-minh',
        discountType: 'amount',
        discountValue: 0,
        note: '',
        items: [
          { productId: 'p-cheese', name: '5 Bánh cheese dẻo', price: 28000, qty: 1, note: '' }
        ]
      },
      {
        id: 'ĐH524',
        date: today,
        time: '21:15',
        customerName: 'Lê Tuấn Kiệt',
        customerPhone: '0903111222',
        orderType: 'ship',
        address: 'Tòa B, phòng B205',
        pickupPoint: 'Quầy Sảnh Tòa A',
        shipFee: 7000,
        scheduledTime: '',
        status: 'completed',
        paymentMethod: 'vietqr',
        isPaid: true,
        createdBy: 'st-ha',
        kpiStaffId: 'st-ha',
        shipperId: 'st-duc',
        discountType: 'amount',
        discountValue: 0,
        note: '',
        items: [
          { productId: 'p-combo-1', name: 'Combo Cơm cháy + Trà bí đao', price: 38000, qty: 2, note: '' }
        ]
      },
      {
        id: 'ĐH523',
        date: today,
        time: '19:40',
        customerName: 'Phạm Thu Trang',
        customerPhone: '0938444555',
        orderType: 'pickup',
        address: '',
        pickupPoint: 'Quầy Sảnh Tòa A',
        shipFee: 0,
        scheduledTime: '',
        status: 'completed',
        paymentMethod: 'vietqr',
        isPaid: true,
        createdBy: 'st-khanh',
        kpiStaffId: 'st-khanh',
        shipperId: '',
        discountType: 'amount',
        discountValue: 5000,
        note: 'Khách lấy tại quầy',
        items: [
          { productId: 'p-sua-chua', name: 'Sữa chua uống vị đào', price: 18000, qty: 2, note: '' },
          { productId: 'p-theo-leo', name: 'Bánh thèo lèo giòn', price: 20000, qty: 1, note: '' }
        ]
      },
      {
        id: 'ĐH522',
        date: yesterday,
        time: '16:20',
        customerName: 'Đỗ Hải Nam',
        customerPhone: '0918777888',
        orderType: 'ship',
        address: 'KTX C1, phòng 108',
        pickupPoint: 'Bàn Trực KTX D2',
        shipFee: 15000,
        scheduledTime: '',
        status: 'completed',
        paymentMethod: 'vietqr',
        isPaid: true,
        createdBy: 'st-linh',
        kpiStaffId: 'st-linh',
        shipperId: 'st-tuan',
        discountType: 'amount',
        discountValue: 0,
        note: '',
        items: [
          { productId: 'p-combo-2', name: 'Combo 2 Cheese dẻo + 2 Sữa chua', price: 85000, qty: 1, note: '' }
        ]
      },
      {
        id: 'ĐH521',
        date: twoDaysAgo,
        time: '10:05',
        customerName: 'Vũ Mai Phương',
        customerPhone: '0977999000',
        orderType: 'ship',
        address: 'Tòa A, sảnh chính',
        pickupPoint: 'Quầy Sảnh Tòa A',
        shipFee: 0,
        scheduledTime: '',
        status: 'completed',
        paymentMethod: 'vietqr',
        isPaid: true,
        createdBy: 'st-khanh',
        kpiStaffId: 'st-khanh',
        shipperId: 'st-minh',
        discountType: 'amount',
        discountValue: 0,
        note: '',
        items: [
          { productId: 'p-panna', name: 'Panna cotta dâu', price: 22000, qty: 2, note: '' }
        ]
      }
    ];

    var logs = [
      { id: 'log-1', date: today, time: '22:41', actor: 'Phạm Gia Khánh', action: 'Tạo đơn ĐH526 (Ship) chuyển thẳng sang Chờ shipper (VietQR đã thu)' },
      { id: 'log-2', date: today, time: '22:34', actor: 'Nguyễn Hoàng Minh', action: 'Nhận giao đơn ĐH525 đến Thư viện tầng 2' },
      { id: 'log-3', date: today, time: '21:30', actor: 'Võ Anh Đức', action: 'Hoàn thành giao đơn ĐH524' }
    ];

    return {
      version: '2.0.0',
      brandName: 'BaBayBite',
      nextOrderNum: 527,
      staff: STAFF,
      categories: CATEGORIES,
      products: PRODUCTS,
      shifts: SHIFTS,
      schedule: schedule,
      pickupPoints: PICKUP_POINTS,
      quickLocations: QUICK_LOCATIONS,
      shipZones: SHIP_ZONES,
      orders: orders,
      logs: logs,
      settings: {
        bankId: 'MB',
        accountNo: '0123456789',
        accountName: 'NGUYEN LE DA THAO',
        shipBonusPerOrder: 0,
        telegramToken: '',
        supabaseUrl: '',
        supabaseKey: ''
      }
    };
  }

  return {
    BANKS: BANKS,
    createInitialState: createInitialState
  };
})();
