# Project Context — GQTDD2627

- **Repository:** `https://github.com/nant37ftu/GQTDD2627.git`
- **Mô tả:** Không gian ngữ cảnh chung và quy tắc phối hợp dành cho các **Distributor** tham gia phát triển dự án.

---

## Rules (Quy tắc bắt buộc)

### Rule 1: Ghi nhận lượt sửa & Bàn giao đầu phiên
1. **Ghi lại mỗi lượt sửa:**
   Mỗi lượt sửa của bất kỳ Distributor nào đều **phải** ghi lại đầy đủ vào bảng **Lịch sử chỉnh sửa** bên dưới trước khi kết thúc lượt sửa:
   - **Mốc thời gian:** theo định dạng `YYYY-MM-DD HH:mm (UTC+7)`.
   - **Tên người sửa (Distributor):** ghi rõ tên người sửa / tài khoản / agent thực hiện.
   - **Nội dung sửa:** tóm tắt ngắn gọn nhưng đủ rõ những gì đã thêm, sửa, xóa và các file liên quan.
2. **Nhắc lại ở mỗi phiên mới:**
   Khi bắt đầu một phiên làm việc mới, Distributor **phải** đọc mục **Lịch sử chỉnh sửa** trong file này và nhắc lại ngay đầu phiên về:
   - **Người sửa cuối cùng** (kèm mốc thời gian).
   - **Nội dung sửa** của lượt gần nhất đó.

---

## Lịch sử chỉnh sửa (Edit Log)

> Quy ước: Thêm lượt sửa **mới nhất lên đầu bảng** để dễ theo dõi lần chỉnh sửa cuối cùng.

| Mốc thời gian | Người sửa (Distributor) | Nội dung sửa |
|---|---|---|
| 2026-12-16 23:06 (UTC+7) | ngoctram-lab (Antigravity) | Sửa lỗi không chọn được giờ hẹn giao ở màn `Trực đơn`: chặn `setSyncStatus` re-render toàn trang mỗi 1.5s do `lastSyncAt` thay đổi (`js/store.js`); bỏ re-render khi đang chọn giờ `#ord-sched`, thêm nút xoá giờ hẹn và chip chọn nhanh `+30 phút` / `+1 giờ` / `+2 giờ`, nâng cấp `#ed-sched` sang `type="time"` (`js/views/orders.js`, `styles.css`, `index.html`, `context.md`). |
| 2026-12-16 22:39 (UTC+7) | ngoctram-lab (Antigravity) | Gắn sẵn cấu hình Supabase Cloud (`https://xcljtypacuzhihqccjhf.supabase.co` + publishable key) vào `DEFAULT_CLOUD_SYNC`, tự chuẩn hoá URL `/rest/v1`, hiển thị chi tiết mã lỗi PostgREST, bổ sung `GRANT` trong SQL mẫu và deploy lên nhánh `main` (`js/store.js`, `js/views/settings.js`, `index.html`, `context.md`). |
| 2026-12-16 22:07 (UTC+7) | ngoctram-lab (Antigravity) | Deploy/push toàn bộ cập nhật mới lên nhánh `main` (đồng bộ đa thiết bị chống ghi đè + hỗ trợ Supabase publishable key, nút Lưu & Kết nối Supabase, hiệu ứng hover cam đậm, bộ font `Plus Jakarta Sans` + `Be Vietnam Pro` và logo `Baloo 2` cho **BaBayBite**; `index.html`, `styles.css`, `js/store.js`, `js/views/settings.js`, `context.md`). |
| 2026-12-16 21:54 (UTC+7) | ngoctram-lab (Antigravity) | Thêm nút **Lưu & Kết nối Supabase** ngay dưới 2 ô nhập URL/Key trong `Cài đặt → VietQR & Đồng bộ PC/ĐT` kèm thông báo trạng thái kết nối trực tiếp (`js/views/settings.js`, `index.html`). |
| 2026-12-16 21:35 (UTC+7) | ngoctram-lab (Antigravity) | Đổi font tên thương hiệu **BaBayBite** (`.sidebar-brand-name`, `.login-title`) sang `Baloo 2` ExtraBold (`800`), cỡ lớn nổi bật màu cam thương hiệu `--accent` (`index.html`, `styles.css`). |
| 2026-12-16 21:31 (UTC+7) | ngoctram-lab (Antigravity) | Nâng cấp hệ thống font chữ sang `Plus Jakarta Sans` (tiêu đề, thương hiệu, giá tiền, số liệu lớn, độ đậm 700, tracking gọn `-0.02em`) kết hợp `Be Vietnam Pro` (nội dung & dấu tiếng Việt tối ưu), tăng độ tương phản màu chữ phụ (`index.html`, `styles.css`). |
| 2026-12-16 21:26 (UTC+7) | ngoctram-lab (Antigravity) | Đổi toàn bộ hiệu ứng hover khi di chuột tới sang tông **cam đậm** (`#c73d22` / `--accent-hover`, chữ trắng độ tương phản cao) cho menu, nút bấm, chip, badge, thẻ thống kê, thẻ sản phẩm, hàng bảng, dòng xếp hạng, bục podium và cột biểu đồ (`styles.css`, `index.html`). |
| 2026-12-16 21:22 (UTC+7) | ngoctram-lab (Antigravity) | Tăng phản hồi tương tác màu sắc khi di chuột tới (hover) cho nút bấm, menu điều hướng, chip lọc, badge bấm được, thẻ thống kê, thẻ sản phẩm, thẻ đơn hàng, hàng bảng, dòng xếp hạng và cột biểu đồ (`styles.css`, `index.html`). |
| 2026-12-16 21:20 (UTC+7) | ngoctram-lab (Antigravity) | Nâng cấp cơ chế đồng bộ đa thiết bị chống ghi đè (`mergeStates` theo `_updatedAt` từng đơn + `deletedOrders` + pull-merge-push + chu kỳ đồng bộ 1.5s) và sẵn sàng cấu hình mặc định `DEFAULT_CLOUD_SYNC` cho Supabase Cloud (`js/store.js`, `index.html`). |
| 2026-12-16 18:45 (UTC+7) | ngoctram-lab (Antigravity) | Deploy/push toàn bộ thay đổi lên nhánh `main` (`index.html`, `styles.css`, `js/app.js`, `js/store.js`, `js/views/orders.js`, `js/views/delivery.js`, `js/views/settings.js`, `README.md`, `context.md`). |
| 2026-12-16 18:36 (UTC+7) | ngoctram-lab (Antigravity) | Bỏ nút & modal Hướng dẫn sử dụng (`js/app.js`, `styles.css`); chuyển quyền phân công Shipper về cho Trực đơn/Trưởng ca/Admin và chặn Shipper tự nhận đơn (`js/store.js`, `js/views/orders.js`, `js/views/delivery.js`); thêm cơ chế đồng bộ Máy tính ↔ Điện thoại (Supabase Cloud + LAN `/api/state` + QR kết nối nhanh trong `js/store.js`, `js/views/settings.js`, `js/app.js`); tối ưu giao diện hiển thị trên điện thoại (`styles.css`, `index.html`). |
| 2026-12-16 18:24 (UTC+7) | ngoctram-lab (Antigravity) | Mở luôn mục **Nhân sự & KPI** (`show: true`) cho mọi tài khoản (kể cả `Shipper` / `Trực đơn` đang ngoài ca trực), thêm nút vào thẳng **Nhân sự & KPI** ở màn ngoài ca (`js/app.js`) và thêm query version cho `js/app.js?v=2.0.1` trong `index.html` để tránh cache trình duyệt. |
| 2026-12-16 18:10 (UTC+7) | ngoctram-lab (Antigravity) | Mở quyền xem mục **Nhân sự & KPI** (`staff_kpi`) cho vai trò `Trực đơn` (`truc_don`) và `Shipper` (`shipper`) trong thanh điều hướng và cập nhật mô tả phân quyền trong modal hướng dẫn (`js/app.js`). |
| 2026-12-15 22:43 (UTC+7) | ngoctram-lab (Antigravity) | Cập nhật luồng `Shipper` & `Trực ca` và push toàn bộ thay đổi lên nhánh `main` (`README.md`, `styles.css`, `js/app.js`, `js/store.js`, `js/views/delivery.js`, `js/views/orders.js`, `js/views/dashboard.js`, `js/views/reports.js`, `context.md`). |
| 2026-12-15 22:34 (UTC+7) | ngoctram-lab (Antigravity) | Bỏ hoàn toàn 3 thẻ thống kê (`Tổng đơn hoàn thành`, `Tổng doanh thu đã thu`, `Tổng phí ship`) trong màn `Đơn đã hoàn thành` (`js/views/delivery.js`) cho tất cả vai trò (kể cả `Admin`), chỉ giữ thanh tìm kiếm/lọc và danh sách đơn hàng đã hoàn thành. |
| 2026-12-15 22:26 (UTC+7) | ngoctram-lab (Antigravity) | Giới hạn quyền hiển thị 3 thẻ tổng hợp (`Tổng đơn hoàn thành`, `Tổng doanh thu đã thu`, `Tổng phí ship`) trong màn `Đơn đã hoàn thành` (`js/views/delivery.js`) chỉ hiển thị cho `Admin` (`isAdminView()`); các nhân sự khác chỉ xem danh sách thông tin đơn hàng. |
| 2026-12-15 22:19 (UTC+7) | ngoctram-lab (Antigravity) | Tổng hợp toàn bộ các đơn hàng đã hoàn thành vào mục riêng **Đơn đã hoàn thành** nằm ngay dưới `Đơn chưa thu tiền` trên thanh menu / thanh 3 gạch ngang (`js/app.js`, `js/views/delivery.js`, `styles.css`, `README.md`), kèm badge đếm màu xanh lá cây, ô tìm kiếm, bộ lọc đơn của tôi và thống kê tổng đơn/doanh thu/phí ship; màn `Giao hàng` gọn lại còn 2 cột đang xử lý (`Chờ shipper`, `Đang giao`) với 2 thẻ thống kê `Chưa thu tiền` và `Hoàn thành` bấm chuyển nhanh. |
| 2026-12-15 22:10 (UTC+7) | ngoctram-lab (Antigravity) | Chuyển mục **Đơn chưa thu tiền** thành tab riêng nằm ngay dưới `Giao hàng` (Shipper) trên thanh menu điều hướng bên trái / thanh 3 gạch ngang (`js/app.js`, `js/views/delivery.js`, `styles.css`, `README.md`), kèm badge đếm màu đỏ, màn hình riêng hiển thị các đơn đã giao chưa thu tiền với nút xanh `Đã thu` + `Mã VietQR`, và trả bảng `Giao hàng` về 3 cột (`Chờ shipper`, `Đang giao`, `Hoàn thành`) kèm thẻ thống kê `Chưa thu tiền` bấm chuyển nhanh. |
| 2026-12-15 22:04 (UTC+7) | ngoctram-lab (Antigravity) | Cập nhật màn `Giao hàng (Shipper)` (`js/views/delivery.js`, `styles.css`, `js/app.js`, `README.md`): đổi nút & nhãn `Đã giao hàng và chưa thu tiền` sang màu đỏ (`.btn-red`, `.badge-red`), tách các đơn đã giao nhưng chưa thu tiền sang danh mục mới `Những đơn chưa thu tiền` (4 cột) và thêm nút `Đã thu` màu xanh lá cây (`.btn-green`) bên dưới mỗi đơn chưa thu để chốt chuyển sang `Hoàn thành`. |
| 2026-12-15 21:55 (UTC+7) | ngoctram-lab (Antigravity) | Cập nhật luồng giao hàng của `Shipper` (`js/views/delivery.js`, `styles.css`, `js/store.js`, `js/views/orders.js`, `js/views/dashboard.js`, `js/app.js`, `README.md`): bỏ bước trung gian `Đã lấy hàng` để sau khi bấm `Nhận giao đơn` đơn chuyển thẳng sang `Đang giao`, thêm 2 lựa chọn chốt đơn (`Đã giao hàng và thu tiền` / `Đã giao hàng và chưa thu tiền`), bỏ nút trạng thái VietQR nhỏ phía trên trên thẻ giao hàng (giữ nút mở mã VietQR) và hiển thị trạng thái `Đã thu tiền` / `Chưa thu tiền` ở cột `Hoàn thành`. |
| 2026-12-15 21:40 (UTC+7) | ngoctram-lab (Antigravity) | Cập nhật nghiệp vụ **Người tạo đơn là người trực ca**: thêm `getActiveShiftStaff` và dùng `payload.createdBy` trong `js/store.js`; chuyển ô `Người tạo` ở form `Trực đơn` và modal sửa đơn (`js/views/orders.js`) sang chọn từ danh sách nhân sự đang trực ca hiện tại (mặc định tài khoản đang đăng nhập nếu có trong ca, ngược lại chọn người trực ca đầu tiên, giữ riêng ô `Người nhận KPI`); hiển thị thêm thông tin `Người tạo` trên thẻ đơn, bảng `Tổng quan` (`js/views/dashboard.js`) và file xuất CSV (`js/views/reports.js`). |
| 2026-12-12 23:29 (UTC+7) | ngoctram-lab (Antigravity) | Xây dựng ứng dụng web POS & điều phối giao nhận (`index.html`, `styles.css`, `js/*`, `README.md`): giữ role `Trực đơn`, bỏ phương thức tiền mặt (chỉ thu qua VietQR), bỏ hoàn toàn role `Pha chế`, đẩy đơn giao hàng mới trực tiếp từ `Trực đơn` sang `Giao hàng (Shipper)`, tinh chỉnh giao diện theo `/unslop` và push lên `main`. |
| 2026-12-12 22:00 (UTC+7) | CTDan2308 (Antigravity) | Khởi tạo repo local, tạo `context.md` với Rule 1 (ghi nhận mốc thời gian, tên người sửa và nhắc lại lượt sửa cuối cùng ở mỗi phiên mới) và push lên `origin/main`. |
