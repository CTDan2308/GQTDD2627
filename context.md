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
| 2026-12-12 23:29 (UTC+7) | ngoctram-lab (Antigravity) | Xây dựng ứng dụng web POS & điều phối giao nhận (`index.html`, `styles.css`, `js/*`, `README.md`): giữ role `Trực đơn`, bỏ phương thức tiền mặt (chỉ thu qua VietQR), bỏ hoàn toàn role `Pha chế`, đẩy đơn giao hàng mới trực tiếp từ `Trực đơn` sang `Giao hàng (Shipper)`, tinh chỉnh giao diện theo `/unslop` và push lên `main`. |
| 2026-12-12 22:00 (UTC+7) | CTDan2308 (Antigravity) | Khởi tạo repo local, tạo `context.md` với Rule 1 (ghi nhận mốc thời gian, tên người sửa và nhắc lại lượt sửa cuối cùng ở mỗi phiên mới) và push lên `origin/main`. |
