# MediConnect Patient Web

Patient Web là cổng web dành cho người bệnh trong nền tảng MediConnect. Người bệnh có thể tra cứu thông tin bác sĩ và chuyên khoa, đặt và theo dõi lịch khám, quản lý hồ sơ cá nhân/sức khỏe, xem hóa đơn, gửi đánh giá và trao đổi với trợ lý AI.

Ứng dụng này là frontend độc lập trong monorepo MediConnect. Các nghiệp vụ và dữ liệu được cung cấp bởi [REST API](../api/src); Patient Web không truy cập cơ sở dữ liệu trực tiếp.

## 1. Kiến trúc

Ứng dụng được tổ chức theo **Next.js App Router kết hợp feature-based structure**:

```text
Patient Web
├── src/app/                 # Route, page và layout theo Next.js App Router
├── src/features/            # UI và logic theo nghiệp vụ
├── src/components/          # Thành phần giao diện dùng chung
└── src/lib/                 # API dùng chung, tiện ích và cấu hình phía frontend
        │
        │ HTTP/JSON qua REST API
        ▼
MediConnect API (NestJS, /api/v1)
├── Controllers và DTO       # HTTP, xác thực đầu vào và phân quyền
├── Services/repositories    # Nghiệp vụ và truy cập dữ liệu
├── Prisma                   # ORM và ánh xạ dữ liệu
├── PostgreSQL               # Dữ liệu nghiệp vụ
└── Redis                    # OTP, giới hạn yêu cầu và dữ liệu tạm theo nghiệp vụ
```

### Cấu trúc frontend

- [`src/app/`](./src/app/) chứa các URL và page do Next.js App Router quản lý. [`src/app/layout.tsx`](./src/app/layout.tsx) thiết lập layout chung, metadata, header/footer và các thao tác nổi.
- `src/features/<feature>/` nhóm component, service và kiểu dữ liệu theo năng lực nghiệp vụ; ví dụ [`features/appointments`](./src/features/appointments/) chứa phần làm việc với lịch hẹn, còn [`features/auth`](./src/features/auth/) chứa luồng xác thực.
- `src/components/` chứa component dùng chung như layout, điều hướng, thông báo và thành phần hiển thị thông tin.
- [`src/lib/`](./src/lib/) chứa tiện ích dùng xuyên feature, gồm gọi API công khai, xử lý ngày và các helper dùng chung.

Page thường ghép các component/feature tương ứng; phần gọi backend nằm trong service thay vì truy cập Prisma hoặc database từ trình duyệt.

### Luồng gọi API và xác thực

- API gốc mặc định là `http://localhost:4000/api/v1`, có thể thay bằng `NEXT_PUBLIC_API_URL`.
- Dữ liệu công khai như bác sĩ và chuyên khoa được gọi qua [`publicApi.ts`](./src/lib/api/publicApi.ts).
- Các yêu cầu cần đăng nhập dùng [`authenticatedFetch`](./src/features/auth/services/authenticatedFetch.ts). Request gửi cookie; khi nhận `401`, client thử refresh session rồi gửi lại request.
- Đăng nhập web sử dụng cookie `HttpOnly` do API cấp. API là nơi xác thực, kiểm tra vai trò/quyền và quyền sở hữu dữ liệu; việc ẩn/hiện giao diện không thay thế kiểm tra phân quyền phía backend.
- Các API trả dữ liệu theo contract `{ success, data }`; một số danh sách có thêm thông tin phân trang.
- Chatbot gọi API MediConnect trước. API chuyển tiếp yêu cầu tới AI service riêng; AI service có thể tra cứu dữ liệu danh mục/lịch qua API và sử dụng Gemini cho xử lý ngôn ngữ.

Patient Web gọi REST API trực tiếp từ frontend; trong mã nguồn hiện tại không có tầng BFF Next.js riêng để thay thế API nghiệp vụ.

## 2. Ngôn ngữ, framework và công nghệ

| Phần | Công nghệ |
|---|---|
| Ngôn ngữ | TypeScript |
| Framework UI | React 19 |
| Framework web | Next.js 16, App Router |
| CSS | Tailwind CSS 4 |
| Giao tiếp HTTP | Fetch API và Axios |
| Backend nghiệp vụ | NestJS 11, REST API |
| ORM và database | Prisma 7, PostgreSQL |
| Dữ liệu tạm/hỗ trợ | Redis |
| Xác thực | JWT; cookie `HttpOnly` cho web, refresh session qua API |
| AI | NestJS AI service, Gemini API và retrieval trên kho kiến thức |

Các phiên bản dependency được khai báo trong [`package.json`](./package.json) của ứng dụng. Backend AI là service riêng; Patient Web không gọi trực tiếp Gemini và không chứa secret của AI provider.

## 3. Các màn hình và URL

| URL | Màn hình/nội dung |
|---|---|
| `/` | Trang chủ, nội dung giới thiệu và lối vào các chức năng chính |
| `/chuyen-khoa` | Danh sách chuyên khoa |
| `/dat-lich` | Chọn thông tin khám, bác sĩ và khung giờ để đặt lịch |
| `/lich-su-lich-hen` | Danh sách và trạng thái các lịch hẹn của người bệnh |
| `/lich-su-lich-hen/[code]/danh-gia` | Xem/gửi đánh giá cho lượt khám tương ứng |
| `/ho-so-ca-nhan` | Thông tin hồ sơ, thông tin liên hệ và các thao tác tài khoản liên quan |
| `/ho-so-suc-khoe` | Hồ sơ sức khỏe và dữ liệu y tế của người bệnh |
| `/hoa-don` | Danh sách và chi tiết hóa đơn |
| `/login` | Đăng nhập |
| `/register` | Đăng ký và xác minh OTP |
| `/quen-mat-khau` | Khôi phục mật khẩu qua OTP |
| `/huong-dan` | Hướng dẫn sử dụng |
| `/chinh-sach-bao-mat` | Chính sách bảo mật |
| `/dieu-khoan` | Điều khoản sử dụng |
| `/dieu-khoan-chia-se-ho-so` | Điều khoản chia sẻ hồ sơ |

Header, footer, chatbot và các hành động nổi được bố trí qua layout/component dùng chung; chúng không nhất thiết tương ứng với một URL riêng. Một số thao tác được hiển thị trong dialog, tab hoặc thành phần bên trong page.

## 4. Các module chức năng

| Feature frontend | Trách nhiệm chính | Tích hợp backend tiêu biểu |
|---|---|---|
| [`home`](./src/features/home/) | Trang chủ, nội dung giới thiệu, lối vào tra cứu và đặt lịch | Dùng dữ liệu danh mục công khai ở các feature tương ứng |
| [`providers`](./src/features/providers/) | Lấy và hiển thị danh sách bác sĩ | `GET /providers` |
| [`specialties`](./src/features/specialties/) | Tra cứu và trình bày chuyên khoa | `GET /specialties` |
| [`auth`](./src/features/auth/) | Đăng ký, OTP, đăng nhập, logout, refresh session, đổi/khôi phục mật khẩu | `/authentication/*`, `/me` |
| [`booking`](./src/features/booking/) | Giao diện chọn điều kiện và thực hiện đặt lịch | Dùng service `appointments` |
| [`appointments`](./src/features/appointments/) | Xem lịch, tra cứu khung giờ, đặt/đổi/hủy lịch và xử lý đề xuất lịch | `/appointments/availability`, `/me/appointments`, `/me/schedule-proposals` |
| [`profiles`](./src/features/profiles/) | Hồ sơ cá nhân, thông tin liên hệ và hồ sơ sức khỏe | `/me`, `/me/patient-profile`, `/me/medical-records`, `/me/contact-change/*` |
| [`medical-records`](./src/features/medical-records/) | Lịch sử tư vấn, thông tin chẩn đoán/đơn thuốc và tệp kết quả liên quan | `/me/consultations*` |
| [`invoices`](./src/features/invoices/) | Danh sách, chi tiết hóa đơn và thông tin giao dịch được API trả về | `/me/invoices` |
| [`notifications`](./src/features/notifications/) | Danh sách thông báo, đánh dấu đã đọc hoặc đọc tất cả | `/me/notifications` |
| [`reviews`](./src/features/reviews/) | Danh sách lượt khám đủ điều kiện, tạo và cập nhật đánh giá | `/me/reviews/eligible-visits`, `/me/consultations/:id/review` |
| [`ai-assistant`](./src/features/ai-assistant/) | Widget/chat trợ lý AI trên giao diện người bệnh | `POST /ai-assistant/chat` |

### Luồng đặt lịch điển hình

1. Người bệnh tra cứu bác sĩ hoặc chuyên khoa từ danh mục công khai.
2. Ở trang đặt lịch, frontend yêu cầu API cung cấp các khung giờ phù hợp.
3. Người bệnh đăng nhập nếu API yêu cầu xác thực, chọn khung giờ và gửi yêu cầu đặt lịch.
4. API kiểm tra quyền, dữ liệu và tình trạng slot; frontend hiển thị kết quả từ phản hồi API.
5. Lịch đã tạo có thể được xem, đổi hoặc hủy theo các điều kiện nghiệp vụ ở backend.

### Phạm vi hóa đơn và thanh toán

Patient Web hiện có giao diện xem danh sách/chi tiết hóa đơn và thông tin thanh toán API trả về. Trong các service frontend hiện có, chưa thấy tích hợp riêng để tạo QR hoặc gọi endpoint thanh toán của bệnh nhân; vì vậy không nên hiểu trang hóa đơn đồng nghĩa với việc toàn bộ luồng thanh toán trực tuyến đã được nối từ giao diện này.

## 5. Cấu hình và chạy local

Yêu cầu Node.js theo cấu hình monorepo (Node.js `>=20.11.0`) và các dependency đã được cài ở root.

### Cấu hình API URL

Tạo hoặc cập nhật `apps/patient-web/.env.local`:

```env
NEXT_PUBLIC_API_URL=http://localhost:4000/api/v1
```

Giá trị mặc định trong frontend cũng trỏ tới URL trên. Nếu API chạy ở host/cổng khác, cập nhật biến môi trường và cấu hình CORS của API cho đúng origin của Patient Web.

### Khởi động

1. Nếu dependency chưa được cài, chạy `npm install` từ root monorepo.
2. Cấu hình môi trường backend, PostgreSQL và Redis theo hướng dẫn của [API](../api/README.md).
3. Từ root monorepo, tạo Prisma Client và áp dụng migration local nếu database chưa được khởi tạo:

   ```sh
   npm run prisma:generate --workspace=api
   npm run prisma:migrate --workspace=api
   ```

4. Khởi động API trong một terminal:

   ```sh
   npm run dev:api
   ```

5. Khởi động Patient Web từ root monorepo trong terminal khác:

   ```sh
   npm run dev --workspace=patient-web
   ```

6. Truy cập `http://localhost:3000`.

API phải đang hoạt động và có database/Redis được cấu hình thì các chức năng lấy dữ liệu hoặc yêu cầu xác thực mới hoạt động đầy đủ. Có thể chạy frontend độc lập để phát triển layout, nhưng các luồng phụ thuộc API sẽ không có dữ liệu thật.

## 6. Kiểm tra chất lượng

Chạy các lệnh từ root monorepo:

```sh
npm run lint --workspace=patient-web
npm run check-types --workspace=patient-web
npm run build --workspace=patient-web
```

Hiện [`package.json`](./package.json) của Patient Web khai báo lint, kiểm tra TypeScript và build; chưa khai báo script `test` riêng cho workspace này.

## 7. Giới hạn và lưu ý khi đọc mã nguồn

- Nguồn dữ liệu nghiệp vụ và quyền truy cập thuộc backend; không sử dụng dữ liệu frontend làm nguồn sự thật cho lịch hẹn, hồ sơ hoặc thanh toán.
- Cần chạy API và cấu hình CORS/cookie phù hợp để kiểm tra các luồng đăng nhập trên môi trường local.
- Backend có endpoint thanh toán, nhưng frontend hiện tập trung vào xem hóa đơn; hãy kiểm tra service/API client trước khi mô tả một luồng thanh toán là đã hoàn chỉnh.
- Patient Web là ứng dụng web cho bệnh nhân. Ứng dụng React Native/Expo nằm ở [`apps/patient-mobile`](../patient-mobile/) là client riêng, không phải một route của Patient Web.
