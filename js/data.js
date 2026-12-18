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

  var CATEGORIES = [
    { id: 'cat-drink', name: 'Đồ uống', icon: 'cup' },
    { id: 'cat-snack', name: 'Đồ ăn vặt', icon: 'utensils' }
  ];

  var PICKUP_POINTS = [
    { id: 'pk-1', name: 'Quầy Sảnh Tòa A' },
    { id: 'pk-2', name: 'Bàn Trực KTX D2' }
  ];

  var QUICK_LOCATIONS = ['Tòa A', 'Tòa B', 'Tòa C', 'KTX C1', 'KTX D2', 'Thư viện'];

  var SHIP_ZONES = [
    { id: 'z-1', label: '< 1km', fee: 0 },
    { id: 'z-2', label: '1 - 3km', fee: 5000 },
    { id: 'z-3', label: '3 - 5km', fee: 10000 },
    { id: 'z-4', label: '5 - 10km', fee: 15000 },
    { id: 'z-5', label: 'Trên 10km', fee: 25000 }
  ];

  // Cấu hình mặc định khi database chưa có giá trị tương ứng (bảng config).
  var DEFAULTS = {
    brandName: 'BaBayBite',
    categories: CATEGORIES,
    pickupPoints: PICKUP_POINTS,
    quickLocations: QUICK_LOCATIONS,
    shipZones: SHIP_ZONES,
    shifts: SHIFTS,
    settings: {
      bankId: 'MB',
      accountNo: '',
      accountName: '',
      shipBonusPerOrder: 0
    }
  };

  return {
    BANKS: BANKS,
    DEFAULTS: DEFAULTS
  };
})();