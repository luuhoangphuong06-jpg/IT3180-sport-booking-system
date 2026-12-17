# Sân Xanh – Hệ thống đặt sân thể thao (IT3180)

Web đặt sân cho **một cụm sân** gồm 2 sân bóng đá mini, 2 sân cầu lông và 1 sân tennis. Hệ thống giải quyết bốn vấn đề của chủ sân: **trùng lịch, khách bùng kèo, khó theo dõi doanh thu, tốn công trực điện thoại**.

> **Trạng thái:** nhánh `main` hiện chỉ có khung thư mục và cấu hình, **chưa có code nên chưa chạy được**. Từng thành viên sẽ đưa phần của mình lên theo mục 1 và mục 2.

> Đây là sản phẩm thử nghiệm cho môn học: việc đặt cọc chỉ mang tính hình thức. Mã QR và thông tin chuyển khoản là **mô phỏng**, không có giao dịch thật.

## 1. Phân công

Mỗi file chỉ thuộc **một** thành viên. Không sửa file của người khác khi chưa trao đổi, nhờ vậy lúc gộp code không bị xung đột.

| Thành viên | Phần việc | Backend (`backend/`) | Frontend (`frontend/`) |
|---|---|---|---|
| TV1 | Nền tảng, đăng ký, đăng nhập, hồ sơ, dữ liệu mẫu | `src/app.js`, `src/server.js`, `src/db.js`, `src/seed.js`, `src/errors.js`, `src/validate.js`, `src/middleware/auth.js`, `src/routes/auth.js`, `src/routes/profile.js`, `tests/helpers.js`, `tests/auth.test.js` | `js/pages/auth.js`, `js/pages/profile.js` |
| TV2 | Quy tắc nghiệp vụ, quản lý sân và giá, báo cáo doanh thu | `src/rules/` (`time`, `slots`, `pricing`, `booking`, `index`), `src/routes/adminCourts.js`, `src/routes/reports.js`, `tests/rules.test.js`, `tests/admin-courts.test.js`, `tests/reports.test.js` | `js/pages/admin-courts.js`, `js/pages/report.js` |
| TV3 | Luồng đặt sân của khách, trang chủ | `src/bookingView.js`, `src/routes/courts.js`, `src/routes/bookings.js`, `tests/bookings.test.js` | `js/pages/courts.js`, `js/pages/court.js`, `js/pages/my-bookings.js`, `js/court-art.js`, `js/motion.js`, `css/home.css`, `img/` |
| TV4 | Quầy nhân viên: lịch sân, đặt hộ, nhận cọc, thu tiền, đổi ca, hủy | `src/routes/staff.js`, `tests/staff.test.js` | `js/pages/schedule.js` |
| TV5 | Khung giao diện, quản lý tài khoản, đánh giá sân | `src/routes/adminUsers.js`, `src/routes/reviews.js`, `tests/admin-users.test.js`, `tests/reviews.test.js` | `index.html`, `css/style.css`, `fonts/`, `js/api.js`, `js/ui.js`, `js/app.js`, `js/pages/admin-users.js` |

**Thứ tự gộp:** TV1 và TV2 trước, rồi TV3, cuối cùng TV4 và TV5. `src/app.js` nạp tất cả các route, nên ứng dụng và các test API chỉ chạy được khi đủ cả 5 phần. Riêng `tests/rules.test.js` chạy được ngay khi có `src/errors.js` và `src/rules/`.

## 2. Cách đưa phần của mình lên

```bash
git clone https://github.com/luuhoangphuong06-jpg/IT3180-sport-booking-system.git
cd IT3180-sport-booking-system
git switch -c feature/tv1-nen-tang     # đổi theo bảng dưới

# chép hoặc viết các file thuộc phần của mình vào đúng thư mục, rồi:
git status                             # chỉ nên thấy file của mình
git add backend frontend
git commit -m "feat(auth): đăng ký, đăng nhập, hồ sơ"
git push -u origin feature/tv1-nen-tang
```

Sau đó mở **Pull request** vào `main` trên GitHub, nhờ một thành viên khác xem rồi mới gộp.

| Thành viên | Tên nhánh |
|---|---|
| TV1 | `feature/tv1-nen-tang` |
| TV2 | `feature/tv2-quy-tac-doanh-thu` |
| TV3 | `feature/tv3-khach-dat-san` |
| TV4 | `feature/tv4-quay-nhan-vien` |
| TV5 | `feature/tv5-giao-dien-tai-khoan` |

- Trước commit đầu tiên, kiểm tra `git config user.name` và `git config user.email` là của mình, để GitHub ghi đúng người.
- Commit message viết tiếng Việt, theo dạng `feat(...)`, `fix(...)`, `test(...)`, `docs(...)`, `chore(...)`.
- Không push thẳng lên `main`. Không commit `node_modules/`, `.env`, `backend/data/`.
- File `.gitkeep` chỉ để Git giữ thư mục rỗng, cứ để nguyên.

## 3. Cấu trúc thư mục

```
backend/
  src/
    middleware/     JWT, phân quyền theo vai trò
    routes/         các API, mỗi nhóm chức năng một file
    rules/          quy tắc nghiệp vụ BR-01..12
  tests/            test tự động (node:test)
frontend/
  css/  fonts/  img/
  js/
    pages/          mỗi trang một file
```

Công nghệ: Node.js 20+, Express 4, SQLite (better-sqlite3), JWT, bcryptjs. Frontend là HTML, CSS, JS thuần; Express phục vụ luôn thư mục `frontend/`.

Khi đã đủ code:

```bash
cd backend
npm install
npm run dev     # http://localhost:3000
npm test
```

## 4. Chức năng

| Vai trò | Chức năng |
|---|---|
| Khách | Đăng ký và đăng nhập. Xem sân, xem ca trống theo ngày kèm giá. Đặt ca và xem thông tin cọc (QR mô phỏng). Xem lượt đặt của tôi, hủy lượt. Đánh giá sân sau khi chơi. Sửa hồ sơ, đổi mật khẩu |
| Nhân viên | **Lịch sân** (lưới sân × ca theo ngày). Đặt hộ khách gọi điện. Xác nhận đã nhận cọc, thu đủ tiền. Đổi sân hoặc ca, hủy lượt |
| Chủ sân | Mọi chức năng của nhân viên. Thêm, sửa, ẩn sân. Sửa bảng giá thường và giờ vàng. Tạo tài khoản nhân viên, khóa hoặc mở khóa tài khoản. **Báo cáo doanh thu** theo ngày, tuần, tháng |

## 5. Quy tắc nghiệp vụ

| Mã | Quy tắc |
|---|---|
| BR-01 | Ca cố định 90 phút, từ 06:00 đến 22:30, tổng 11 ca mỗi ngày |
| BR-02 | Mỗi sân, mỗi ca chỉ có 1 lượt đặt đang hiệu lực (unique index ở tầng DB, chặn được cả khi 2 người bấm cùng lúc) |
| BR-03 | Chỉ đặt được ca chưa bắt đầu, trong vòng 7 ngày tới |
| BR-04 | Mỗi khách giữ tối đa 3 lượt chưa chơi. Nhân viên đặt hộ thì không bị giới hạn |
| BR-05 | Có 2 mức giá: thường và **giờ vàng** (các ca từ 16:30, cùng cả ngày thứ 7 và chủ nhật). Giá được chốt tại thời điểm đặt |
| BR-06 | Cọc 30% giá ca, làm tròn đến 1.000đ. Phải cọc trong 30 phút, quá hạn thì lượt đặt tự hủy và nhả sân |
| BR-07 | Cọc là hình thức: QR mô phỏng, nội dung chuyển khoản `DATSAN <mã>`, nhân viên bấm "Đã nhận cọc" |
| BR-08 | Hủy khi còn ≥ 24 giờ trước giờ chơi thì được hoàn cọc, muộn hơn thì mất cọc. Lượt chưa cọc hủy tự do |
| BR-09 | Phần tiền còn lại trả tiền mặt tại quầy |
| BR-10 | Chỉ đánh giá được lượt đã thanh toán của mình, sau khi ca kết thúc. Mỗi lượt chỉ đánh giá 1 lần |
| BR-11 | Tài khoản bị khóa thì không đăng nhập được, và phiên đang mở cũng bị đăng xuất |
| BR-12 | Mật khẩu ≥ 8 ký tự, lưu dạng băm bcrypt. Số điện thoại gồm 10 chữ số |

Toàn bộ các quy tắc trên đặt trong `backend/src/rules/`. Muốn đổi luật (ví dụ hủy trước 12 giờ) thì chỉ cần sửa ở đó.

**Vòng đời lượt đặt:** `Chờ cọc → Đã cọc → Đã thanh toán`. Các nhánh còn lại:
- `Quá hạn cọc`: tự chuyển khi hết hạn cọc
- `Đã hủy`: khách hủy và được hoàn cọc (hoặc chưa cọc)
- `Hủy muộn (mất cọc)`: khách hủy khi còn dưới 24 giờ
- `Sân đã hủy`: nhân viên hủy, hoàn cọc nếu khách đã cọc

## 6. API

Lỗi luôn trả về dạng `{ "error": "thông báo tiếng Việt" }` kèm mã HTTP:

| Mã | Ý nghĩa |
|---|---|
| 400 | Dữ liệu sai |
| 401 | Chưa đăng nhập |
| 403 | Không đủ quyền, hoặc tài khoản bị khóa |
| 404 | Không tìm thấy |
| 409 | Xung đột (trùng ca, vượt giới hạn) |

| Method | Đường dẫn | Ai gọi | Mô tả |
|---|---|---|---|
| POST | /api/auth/register | Khách vãng lai | Đăng ký `{name, email, phone, password}` |
| POST | /api/auth/login | Khách vãng lai | Đăng nhập, nhận token |
| GET / PUT | /api/me | Đã đăng nhập | Xem / sửa hồ sơ `{name, phone}` |
| PUT | /api/me/password | Đã đăng nhập | Đổi mật khẩu `{current_password, new_password}` |
| GET | /api/court-types | Ai cũng gọi được | Bảng giá |
| GET | /api/courts?type= | Ai cũng gọi được | Danh sách sân, kèm điểm đánh giá |
| GET | /api/courts/:id/slots?date= | Ai cũng gọi được | 11 ca của một sân trong một ngày, kèm giá và trạng thái |
| GET | /api/courts/:id/reviews | Ai cũng gọi được | Đánh giá của sân |
| POST | /api/bookings | Khách | Đặt ca `{court_id, date, slot}` |
| GET | /api/bookings/mine | Khách | Lượt đặt của tôi |
| POST | /api/bookings/:id/cancel | Khách | Hủy lượt đặt |
| POST | /api/bookings/:id/review | Khách | Đánh giá `{rating, comment}` |
| GET | /api/staff/schedule?date= | Nhân viên, chủ sân | Lưới sân × ca |
| POST | /api/staff/bookings | Nhân viên, chủ sân | Đặt hộ `{court_id, date, slot, customer_name, customer_phone}` |
| POST | /api/staff/bookings/:id/deposit | Nhân viên, chủ sân | Xác nhận đã nhận cọc |
| POST | /api/staff/bookings/:id/complete | Nhân viên, chủ sân | Thu đủ tiền |
| POST | /api/staff/bookings/:id/move | Nhân viên, chủ sân | Đổi sân/ca `{court_id, date, slot}`. Trả thêm `refund_due`: tiền cọc thừa phải hoàn khi ca mới rẻ hơn số đã cọc |
| POST | /api/staff/bookings/:id/cancel | Nhân viên, chủ sân | Hủy lượt đặt |
| GET / POST | /api/admin/courts | Chủ sân | Xem tất cả / thêm sân |
| PUT | /api/admin/courts/:id | Chủ sân | Sửa, ẩn/hiện sân |
| PUT | /api/admin/court-types/:code | Chủ sân | Sửa giá `{normal_price, gold_price}` |
| GET / POST | /api/admin/users | Chủ sân | Tìm tài khoản / tạo tài khoản nhân viên |
| PUT | /api/admin/users/:id/lock | Chủ sân | Khóa / mở khóa `{locked}` |
| GET | /api/admin/reports/revenue?from=&to=&group= | Chủ sân | Doanh thu theo `day`, `week` hoặc `month` |
