# BaBayBite — Quản lý bán hàng & Giao nhận (GQTDD2627)

Ứng dụng web tĩnh quản lý bán hàng nội bộ (`Trực đơn`), điều phối giao nhận (`Shipper`), ca trực, KPI và báo cáo — triển khai trực tiếp được trên GitHub Pages hoặc mở trực tiếp bằng trình duyệt.

## Điểm thay đổi nghiệp vụ chính
- **Bỏ hoàn toàn role Pha chế:** Không có màn KDS pha chế, không có trạng thái `Đang pha` / `Sẵn sàng`, không có cột phân công pha chế trong lịch ca.
- **Trực đơn phân công trực tiếp Shipper:** Khi `Trực đơn` tạo đơn giao hàng (hoặc trên thẻ đơn đang xử lý), `Trực đơn` chọn và phân công luôn `Shipper` giao đơn (chuyển thẳng sang cột `Đang giao`); `Shipper` không tự nhận đơn mà chỉ xác nhận `Đã giao hàng và thu tiền` / `Đã giao hàng và chưa thu tiền` cho đơn được phân. Các đơn chưa thu tiền nằm ở mục riêng `Đơn chưa thu tiền` kèm nút xanh `Đã thu`, còn toàn bộ đơn đã hoàn thành tổng hợp ở mục `Đơn đã hoàn thành`.
- **Chỉ thanh toán qua VietQR / Chuyển khoản:** Bỏ hoàn toàn phương thức `Tiền mặt`, hỗ trợ tạo mã VietQR động theo tổng tiền đơn hàng và đối soát `Đã thu VietQR` / `Chưa thu`.
- **Đồng bộ Máy tính ↔ Điện thoại & tối ưu giao diện mobile:** Hỗ trợ đồng bộ tự động qua máy chủ LAN cùng Wi-Fi (`/api/state`) hoặc đồng bộ Cloud qua Supabase (cấu hình trong `Cài đặt → VietQR & Đồng bộ PC/ĐT`, có mã QR mở nhanh trên điện thoại).

## Cấu trúc dự án
- `index.html`, `styles.css` — Giao diện chính (tinh chỉnh theo [unslop](https://github.com/heydamir/unslop) của [@heydamir](https://x.com/heydamir), CC BY 4.0).
- `js/icons.js`, `js/utils.js`, `js/data.js`, `js/store.js` — Bộ icon SVG đồng nhất, hàm tiện ích/VietQR, dữ liệu mẫu và lưu trữ `localStorage` đồng bộ đa tab qua `BroadcastChannel`.
- `js/views/*`, `js/app.js` — Các màn hình `Đăng nhập`, `Tổng quan`, `Trực đơn`, `Giao hàng`, `Nhân sự & KPI`, `Báo cáo`, `Bảng xếp hạng`, `Cài đặt`.

## Tài khoản mẫu để kiểm thử nhanh
- **Admin:** `thao` · PIN `1234`
- **Trực đơn:** `khanh` · PIN `1111`
- **Shipper:** `minh` · PIN `1111`
- **Trưởng ca:** `an` · PIN `1111`
