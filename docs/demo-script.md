# Kịch Bản Demo Hệ Thống MediConnect (Bản Chi Tiết Cho Nhóm)

> Tài liệu này bám sát 100% dữ liệu được tạo bởi `apps/api/prisma/seed-demo.ts` (**44 ca vận hành**, 14 ngày lịch sử + hàng chờ hôm nay + lịch tương lai, tự động tính giờ theo đúng thời điểm chạy seed).

---

## 1. Checklist chuẩn bị trước giờ trình bày (10 phút trước khi demo)

### 1.1. Chạy lại seed để đồng bộ giờ thực tế
Chạy tại thư mục `mediConnect`:

- **Nếu demo trên DB local:**
  ```powershell
  npm run prisma:seed:demo -w api
  ```
- **Nếu demo trên DB cloud:**
  ```powershell
  $env:ALLOW_REMOTE_DEMO_SEED="true"
  npm run prisma:seed:demo -w api
  Remove-Item Env:ALLOW_REMOTE_DEMO_SEED
  ```

> **Lưu ý:** Sau khi chạy xong, terminal sẽ in sẵn bảng **Tài khoản demo** và bảng **Các ca trọng tâm hôm nay** kèm đúng giờ đã tự động gán theo đồng hồ lúc đó. Nên chụp màn hình hoặc để mở terminal để tiện tra cứu.

### 1.2. Mở sẵn trình duyệt để không mất thời gian đăng xuất/đăng nhập
Nên mở sẵn **4 cửa sổ / Profile trình duyệt** (hoặc chia mỗi thành viên giữ 1 vai trò):
1. **Cửa sổ 1 (`patient-web`)**: đăng nhập Bệnh nhân chính `nguyenbaochau@mediconnect.com` (`BN-0001`).
2. **Cửa sổ 2 (`staff-web`)**: đăng nhập Lễ tân `phamthithao@mediconnect.com`.
3. **Cửa sổ 3 (`staff-web`)**: đăng nhập Bác sĩ chính `nguyenminhan@mediconnect.com` (`BS-001` — Nội tổng quát `P101`).
4. **Cửa sổ 4 (`staff-web`)**: đăng nhập Admin `nguyenhoangminh@mediconnect.com`.

*(Mật khẩu chung của **TẤT CẢ** tài khoản: **`123456`**)*

---

## 2. Phân vai trình bày gợi ý (cho nhóm 2–4 thành viên)

| Thành viên | Vai phụ trách | Tài khoản sử dụng | Thời lượng |
| :--- | :--- | :--- | :--- |
| **Người 1** | Bệnh nhân (`patient-web`) | `nguyenbaochau@mediconnect.com` (`BN-0001`)<br>`lethimyduyen@mediconnect.com` (`BN-0003` — nếu demo QR SePay) | ~2 phút |
| **Người 2** | Lễ tân (`staff-web`) | `phamthithao@mediconnect.com` | ~2 phút |
| **Người 3** | Bác sĩ lâm sàng & 3 Phòng CLS | `nguyenminhan@mediconnect.com` (`BS-001`)<br>`phamhoangnam@mediconnect.com` (`BS-004`)<br>`phanminhkhoa@mediconnect.com` (`P201`)<br>`nguyenhoaiphuong@mediconnect.com` (`P202`)<br>`tranquanghuy@mediconnect.com` (`P203`) | ~3 phút |
| **Người 4** | Quản trị viên (`staff-web`) | `nguyenhoangminh@mediconnect.com` | ~2–3 phút |

---

## 3. Kịch bản chi tiết từng màn (Đi trọn 1 vòng nghiệp vụ + Ngoại lệ)

### MÀN 1 — Cổng Bệnh nhân: Đặt lịch & Quản lý lịch hẹn (`patient-web`)
- **Tài khoản:** `nguyenbaochau@mediconnect.com` (`BN-0001` — Nguyễn Bảo Châu) / `123456`
- **Thao tác chi tiết:**
  1. **Xem hồ sơ sức khỏe**: mở mục Hồ sơ cá nhân → chỉ ra bệnh nhân đã có sẵn tiền sử dị ứng (*Penicillin*) và bệnh nền (*Trào ngược dạ dày thực quản*) đã được bác sĩ xác nhận.
  2. **Đặt lịch khám mới**: chọn chuyên khoa bất kỳ (ví dụ *Nội tổng quát* hoặc *Tai Mũi Họng*) → chọn bác sĩ → chọn 1 khung giờ trống sắp tới hôm nay (không trùng giờ của `MDC-2026-0029`) hoặc ngày mai → nhập lý do khám → xác nhận đặt lịch thành công.
  3. **Xem danh sách lịch hẹn**:
     - Chỉ rõ ca **`MDC-2026-0029`** (hôm nay, `BS-001`, trạng thái `Chờ check-in`) sẽ dùng để đi tiếp quy trình khám.
     - *(Tùy chọn nếu giảng viên hỏi về đổi/hủy lịch)*: mở ca tương lai **`MDC-2026-0043`** (`+2` ngày) → thao tác **Đổi khung giờ** (hợp lệ vì trước giờ khám > 2 tiếng).
- **Ý chính cần nhấn mạnh:** Hệ thống tự động chặn đặt trùng giờ, chặn đặt quá 2 ca/bác sĩ/ngày, và chỉ cho đổi/hủy trước giờ khám tối thiểu 2 tiếng.

---

### MÀN 2 — Lễ tân: Tiếp nhận & Check-in (`staff-web`)
- **Tài khoản:** `phamthithao@mediconnect.com` (Phạm Thị Thảo) / `123456`
- **Thao tác chi tiết:**
  1. Mở màn hình **Tiếp nhận / Lịch hẹn hôm nay** → điểm qua các tab đều có dữ liệu vận hành thực:
     - Tab **Chờ check-in**: có **`MDC-2026-0029`** (`BN-0001`) và lịch mới đặt ở Màn 1.
     - Tab **Đã check-in**: có **`MDC-2026-0032`** (`BN-0005`, đã có STT) và **`MDC-2026-0031`** (khách vãng lai `BN-0009` tiếp nhận trực tiếp tại quầy).
     - Tab **Không đến (`NO_SHOW`)**: có **`MDC-2026-0028`** (`BN-0010`, quá hạn check-in 15 phút buổi sáng).
  2. Bấm **Check-in** cho ca **`MDC-2026-0029`** (`BN-0001`).
  3. Xem phiếu/STT vừa cấp (ví dụ `A-004`, đứng đúng sau ca có giờ hẹn sớm hơn `MDC-2026-0032` mang STT `A-003`).
- **Kết quả kỳ vọng:** Ca `MDC-2026-0029` chuyển sang trạng thái đã check-in và xuất hiện ngay trên bảng hàng chờ của phòng `P101`.

---

### MÀN 3 — Bác sĩ lâm sàng: Gọi hàng chờ & Khám bệnh (`staff-web`)
- **Tài khoản:** `nguyenminhan@mediconnect.com` (`BS-001` — TS.BS Nguyễn Minh An, Nội tổng quát `P101`) / `123456`
- **Thao tác chi tiết:**
  1. Mở màn hình **Hàng chờ khám (`P101`)**:
     - Thấy bệnh nhân **`MDC-2026-0032`** (`BN-0005` — Hoàng Thị Hồng) đứng đầu danh sách chờ gọi, phía sau là **`MDC-2026-0029`** (`BN-0001` vừa check-in).
     - *(Ghi chú thêm: nếu muốn show tab **Đang gọi (`CALLED`)**, có sẵn ca `MDC-2026-0030` ở `BS-007` `buithaolinh@mediconnect.com`.)*
  2. Bấm **Gọi** → **Bắt đầu khám** cho **`MDC-2026-0032`** (`BN-0005`):
     - Trong màn hình khám, chỉ vào phần **Tiền sử/Dị ứng chờ xác nhận** (*Dị ứng hải sản*, *Tiền sử phẫu thuật ruột thừa*) → bác sĩ bấm **Xác nhận** để lưu vào hồ sơ chính thức.
     - Nhập ghi chú lâm sàng, chọn chẩn đoán chính ICD-10 (ví dụ `K21.9` hoặc `K30`), kê 1–2 loại thuốc trong đơn thuốc, ghi dặn dò sau khám.
     - Bấm **Hoàn tất khám** → ca khóa bệnh án và chuyển sang trạng thái **`WAITING_PAYMENT`** (Chờ thanh toán).
  3. *(Tùy chọn)* Gọi tiếp **`MDC-2026-0029`** (`BN-0001`) để đi tiếp vòng khép kín của `BN-0001` (có thể chỉ định thêm CLS hoặc hoàn tất khám ngay).
- **Kết quả kỳ vọng:** Bệnh án được khóa (`lockedAt`), lưu đầy đủ chẩn đoán + đơn thuốc, chuyển mượt sang bộ phận Thu ngân/Lễ tân.

---

### MÀN 4 — Cận lâm sàng (CLS — 3 phòng `P201`, `P202`, `P203`)
Có 2 cách trình bày tùy quỹ thời gian:

- **Cách A — Demo nhanh (30 giây, khuyến nghị nếu thời gian gấp):**
  1. Đăng nhập `BS-004` (`phamhoangnam@mediconnect.com` — Ngoại tổng quát `P102`).
  2. Mở ca **`MDC-2026-0037`** (`BN-0004`) → chỉ ra **cả 3 phòng CLS** (*Xét nghiệm máu*, *Siêu âm ổ bụng*, *X-quang ngực*) đều đã trả kết quả chi tiết kèm **file ảnh kết quả đính kèm**.
  3. Bác sĩ xem kết quả và bấm **Hoàn tất khám**.

- **Cách B — Demo đầy đủ quy trình 3 phòng CLS (2 phút):**
  1. Ca **`MDC-2026-0036`** (`BN-0008`, do `BS-001` chỉ định) đang ở trạng thái `WAITING_LAB` chờ cả 3 phòng tiếp nhận.
  2. Đăng nhập lần lượt 3 tài khoản CLS (mật khẩu `123456`):
     - **P201 Xét nghiệm:** `phanminhkhoa@mediconnect.com` → Tiếp nhận → Nhập kết quả → Trả kết quả.
     - **P202 Siêu âm:** `nguyenhoaiphuong@mediconnect.com` → Tiếp nhận → Nhập kết quả → Trả kết quả.
     - **P203 X-quang:** `tranquanghuy@mediconnect.com` → Tiếp nhận → Nhập kết quả → Trả kết quả.
  3. Quay lại `BS-001` (`nguyenminhan@mediconnect.com`) → thấy đủ 3 kết quả đã trả về → kết luận & hoàn tất ca **`MDC-2026-0036`**.

---

### MÀN 5 — Chuyển chuyên khoa nội bộ (`staff-web`)
- **Tài khoản Lễ tân:** `phamthithao@mediconnect.com`
- **Thao tác chi tiết:**
  1. Mở mục **Chuyển chuyên khoa**:
     - Tab **Chờ xếp lịch (`PENDING`)**: thấy phiếu chuyển khoa từ ca **`MDC-2026-0034`** (`BN-0002`, `BS-002` đang khám có sẵn kết quả HbA1c) → Lễ tân chọn khung giờ trống để xếp lịch chuyển khoa.
     - Tab **Đã xếp lịch (`SCHEDULED`)**: chỉ ra ca **`MDC-2026-0040`** (`BN-0007`) đã chuyển từ Mắt (`BS-015`) sang Tai Mũi Họng (`BS-009`) và đang nằm sẵn trong hàng chờ ưu tiên `REFERRAL`.
     - Tab **Đã hoàn tất (`COMPLETED`)**: chỉ ra lịch sử ca **`MDC-2026-0024`** hôm qua (1 lịch hẹn đi qua 2 chuyên khoa, 2 bệnh án, 2 hóa đơn riêng biệt).

---

### MÀN 6 — Thu ngân: Lập hóa đơn, Thanh toán & Hoàn tiền
- **Tài khoản Lễ tân:** `phamthithao@mediconnect.com`
- **Thao tác chi tiết:**
  1. **Lập hóa đơn**: mở ca **`MDC-2026-0039`** (`BN-0006`, `WAITING_PAYMENT` chưa có hóa đơn) hoặc ca vừa hoàn tất khám ở Màn 3 → bấm **Lập hóa đơn** (hệ thống tự lấy đúng phí khám theo chuyên khoa và sinh mã `MDC...` chuẩn SePay).
  2. **Thu tiền mặt tại quầy**: mở hóa đơn có sẵn **`MDC-2026-0038`** (`BN-0003`, `UNPAID`, 250.000đ) → xác nhận thu tiền mặt → trạng thái ca tự động chuyển thành **`COMPLETED`**.
     - *(Nếu muốn demo thanh toán chuyển khoản QR SePay thay vì tiền mặt: đăng nhập `lethimyduyen@mediconnect.com` trên `patient-web` → mở hóa đơn `MDC-2026-0038` → hiển thị mã QR chuyển khoản tự động).*
  3. **Xử lý ngoại lệ Hoàn tiền**:
     - Tab **Yêu cầu hoàn tiền**: mở **`MDC-2026-0026`** (`BN-0008`, yêu cầu hoàn một phần 50.000đ) → Lễ tân xác nhận xử lý hoàn tiền.
     - Tab **Đã hoàn tiền**: chỉ ra ca lịch sử **`MDC-2026-0017`** (`BN-0007`) đã hoàn đủ 100% và hóa đơn ở trạng thái `VOID`.

---

### MÀN 7 — Cổng Bệnh nhân: Xem Bệnh án & Gửi Đánh giá (`patient-web`)
- **Tài khoản:** `nguyenbaochau@mediconnect.com` (`BN-0001`)
- **Thao tác chi tiết:**
  1. Vào mục **Lịch sử khám / Bệnh án**: xem lại các lần khám trong 14 ngày qua (chẩn đoán ICD-10, đơn thuốc chi tiết, dặn dò bác sĩ).
  2. Mở ca **`MDC-2026-0023`** (hoàn tất hôm qua, đã thanh toán SePay, chưa đánh giá) → chọn 5 sao các tiêu chí (Bác sĩ, Thời gian chờ, Cơ sở vật chất, Hướng dẫn) + nhập nhận xét → bấm **Gửi đánh giá**.
- **Kết quả kỳ vọng:** Điểm đánh giá trung bình của bác sĩ `BS-009` được cập nhật ngay.

---

### MÀN 8 — Quản trị viên: Báo cáo, Nghỉ phép & Ngoại lệ đổi bác sĩ (`staff-web`)
- **Tài khoản:** `nguyenhoangminh@mediconnect.com` (Admin — Nguyễn Hoàng Minh) / `123456`
- **Thao tác chi tiết:**
  1. **Dashboard & Thống kê**: chỉ ra biểu đồ lượt khám và doanh thu 14 ngày qua (dữ liệu đều đặn across 8 chuyên khoa, cả tiền mặt và SePay).
  2. **Thông báo & Duyệt đơn nghỉ phép**:
     - Bấm chuông thông báo → thấy ngay **Đơn xin nghỉ đột xuất (`URGENT_ABSENCE`)** ca chiều hôm nay của Lễ tân `Lê Minh Trang` → Admin bấm **Duyệt**.
     - Vào danh sách đơn nghỉ phép → chỉ ra tab Đã duyệt (đơn cũ của `BS-002`) và duyệt thêm đơn nghỉ phép thường (`+5` ngày) của `BS-002`.
  3. **Xử lý ngoại lệ bác sĩ nghỉ & Đổi bác sĩ thay thế (`BS-003` → `BS-004`)**:
     - Tab **Chờ phân công lại (`PENDING_REASSIGNMENT`)**: mở **`MDC-2026-0046`** (`BN-0002`, `+3` ngày) → Admin chọn bác sĩ thay thế cùng chuyên khoa **`BS-004` (Phạm Hoàng Nam)** → bấm **Gửi đề xuất cho bệnh nhân**.
     - Chuyển nhanh sang Cửa sổ 1 (`patient-web` — `nguyenbaochau@mediconnect.com`): mở **`MDC-2026-0047`** (`+4` ngày, đang ở trạng thái `PROPOSED`) → bệnh nhân bấm **Đồng ý chuyển sang BS. Phạm Hoàng Nam** → lịch tự động cập nhật sang `BS-004`!
     - Quay lại Admin: chỉ tab **Đã xử lý (`RESOLVED`)** có sẵn **`MDC-2026-0048`** (`BN-0004`).
  4. **Quản lý lịch làm việc, tài khoản & Nhật ký (Audit Log)**:
     - Xuất bản 1 ca làm việc nháp (`DRAFT`) của `BS-014`.
     - Lọc danh sách tài khoản theo trạng thái (`ACTIVE`, `PENDING_VERIFICATION` — Lê Văn Khải, `LOCKED` — Trần Quốc Đạt).
     - Mở **Nhật ký nghiệp vụ (`Audit Logs`)**: chỉ ra toàn bộ hành động từ đặt lịch, check-in, khám, thu tiền vừa thao tác đều được ghi vết đầy đủ.

---

## 4. Bảng tra cứu nhanh khi giảng viên hỏi (Q&A)

- **Nếu lỡ thao tác nhầm / muốn chạy lại từ đầu trong lúc chuẩn bị:** chạy lại `npm run prisma:seed:demo -w api` (hoặc kèm `$env:ALLOW_REMOTE_DEMO_SEED="true"` cho DB cloud), mất ~15 giây để khôi phục nguyên trạng 100%.
- **Vì sao 1 số ca không cho đổi/hủy lịch?** Theo quy tắc nghiệp vụ, bệnh nhân chỉ được tự đổi/hủy lịch trước giờ khám tối thiểu **2 tiếng**, tối đa **2 lần đổi lịch**, và mỗi bệnh nhân đặt tối đa **2 ca/ngày với cùng 1 bác sĩ**, không trùng khung giờ.
- **Quy tắc quá hạn check-in:** Lịch hẹn quá giờ hẹn **15 phút** mà chưa check-in sẽ tự chuyển sang `NO_SHOW` (ví dụ ca `MDC-2026-0028` sáng nay).
- **Lịch sử 14 ngày & danh mục CLS:** Toàn bộ 14 ngày quá khứ đều ở trạng thái kết thúc chuẩn vận hành (`COMPLETED` / `CANCELLED` / `NO_SHOW`), và 100% chỉ định CLS tuân thủ đúng danh mục `diagnostic-catalog.ts` (`LAB-CBC`, `LAB-HBA1C`, `LAB-URIC`, `US-ABDOMEN`, `US-PREGNANCY`, `XRAY-CHEST`, `XRAY-JOINT`).
