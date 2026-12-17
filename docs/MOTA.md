# Mô tả tổng thể hệ thống MediConnect

> Tài liệu này mô tả cấu trúc và chức năng được tìm thấy trong mã nguồn hiện tại của repository. Đây là mô tả triển khai, không thay thế đặc tả yêu cầu trong [SRS - MediConnect](<./SRS - MediConnect.md>).

## 1. Tổng quan dự án

**MediConnect** là nền tảng hỗ trợ quản lý quy trình khám chữa bệnh ngoại trú tại phòng khám đa chuyên khoa. Hệ thống hướng đến việc kết nối người bệnh với phòng khám, đồng thời hỗ trợ nhân viên quản lý các nghiệp vụ từ đặt lịch, tiếp đón, khám, theo dõi hồ sơ đến hóa đơn và đánh giá dịch vụ.

### Mục tiêu

- Số hóa quy trình đặt lịch và tra cứu thông tin bác sĩ, chuyên khoa.
- Hỗ trợ tiếp đón người bệnh, check-in và điều phối hàng chờ.
- Hỗ trợ bác sĩ ghi nhận nội dung khám, chẩn đoán, đơn thuốc, xét nghiệm và chuyển khám nội bộ.
- Quản lý hồ sơ bệnh nhân, hóa đơn, giao dịch thanh toán và đánh giá sau khám.
- Hỗ trợ quản trị người dùng, vai trò/quyền, lịch làm việc, thông báo và audit log.
- Cung cấp trợ lý AI để tra cứu thông tin hướng dẫn và dữ liệu danh mục/lịch khám.

### Đối tượng sử dụng

| Đối tượng | Nhu cầu chính |
|---|---|
| Bệnh nhân | Đăng ký/đăng nhập, đặt và theo dõi lịch, xem hồ sơ và hóa đơn, đánh giá dịch vụ, sử dụng trợ lý AI |
| Bác sĩ | Xem hàng đợi, thực hiện phiên khám, ghi chẩn đoán, đơn thuốc và yêu cầu cận lâm sàng |
| Lễ tân | Tiếp đón, check-in, tạo lượt khám walk-in, hỗ trợ hàng đợi và thanh toán |
| Quản trị viên | Quản lý tài khoản, bác sĩ, chuyên khoa, lịch làm việc, ngoại lệ, hóa đơn và audit |

### Sản phẩm hiện có trong repository

- **Patient Web**: cổng web dành cho bệnh nhân, Next.js App Router.
- **Staff Web**: cổng cho nhân viên, bác sĩ và quản trị viên, Next.js App Router.
- **Patient Mobile**: ứng dụng React Native/Expo dành cho bệnh nhân.
- **MediConnect API**: REST API nghiệp vụ chính.
- **AI service**: service riêng phục vụ hội thoại và tra cứu AI.

Repository sử dụng npm workspaces và Turborepo. `apps/patient-mobile` hiện được loại khỏi npm workspace và có lockfile riêng; cấu hình workspace có wildcard `packages/*` nhưng chưa có thư mục `packages/`. Xem [package.json](../package.json) và [turbo.json](../turbo.json).

## 2. Kiến trúc hệ thống

### 2.1 Kiểu kiến trúc

API nghiệp vụ chính được tổ chức theo **modular monolith**: một ứng dụng NestJS, chia thành các module theo năng lực nghiệp vụ, dùng chung một Prisma schema, một lịch sử migration và một PostgreSQL database.

AI được triển khai thành một service NestJS riêng để tách xử lý ngôn ngữ và retrieval khỏi API nghiệp vụ. Do đó, kiến trúc hiện tại **không phải hệ thống microservices hoàn chỉnh**: phần nghiệp vụ vẫn nằm trong một modular monolith; AI là service độc lập có giao tiếp HTTP với API.

Tài liệu SRS mô tả định hướng kiến trúc ở mức đặc tả. Khi đối chiếu với mã nguồn, cần lấy cấu trúc triển khai ở các thư mục `apps/` làm hiện trạng thực tế.

### 2.2 Sơ đồ thành phần và luồng giao tiếp

```text
┌─────────────────────┐       ┌─────────────────────┐
│ Patient Web         │       │ Staff Web           │
│ Next.js :3000       │       │ Next.js :3001       │
└──────────┬──────────┘       └──────────┬──────────┘
           │ HTTPS/HTTP, JSON, cookie/JWT │
           └──────────────┬───────────────┘
                          ▼
             ┌──────────────────────────┐
             │ MediConnect REST API      │
             │ NestJS :4000, /api/v1     │
             └──────┬─────────────┬─────┘
                    │             │
                    ▼             ▼
            ┌────────────┐  ┌─────────────────────┐
            │ PostgreSQL │  │ Redis               │
            │ 1 database │  │ OTP/rate limit/state│
            └────────────┘  └─────────────────────┘
                    │
                    │ gọi nội bộ bằng HTTP và token service
                    ▼
             ┌──────────────────────────┐
             │ AI service               │
             │ NestJS :4100             │
             └──────────┬───────────────┘
                        ├── tra cứu danh mục/lịch qua REST API
                        ├── retrieval trên kho kiến thức cục bộ
                        └── Gemini API

Patient Mobile (Expo)
└── Có giao diện và luồng điều hướng; nhiều service hiện dùng dữ liệu mock,
    chưa phải client đã kết nối đầy đủ với API.
```

- Hai web app gọi REST API qua HTTP/JSON. Web gửi cookie xác thực với credentials; API hỗ trợ JWT qua cookie hoặc Bearer token.
- API xử lý nghiệp vụ, xác thực/phân quyền và truy cập dữ liệu qua Prisma. Controller không phải nơi frontend truy cập database.
- API gọi AI service tại endpoint nội bộ `/internal/chats` với token riêng. AI service có health endpoint `/health`, không phải API công khai cho web app.
- AI dùng Gemini để phân loại/trả lời ngôn ngữ; với câu hỏi cần dữ liệu hiện thời, AI service gọi các API tra cứu bác sĩ, chuyên khoa và lịch.
- Mobile có UI cho các luồng bệnh nhân, nhưng service nghiệp vụ đang dùng dữ liệu giả/local; contract mobile ở API không đồng nghĩa với việc app đã tích hợp backend.

### 2.3 Cấu trúc backend

- [apps/api/src/modules](../apps/api/src/modules): module nghiệp vụ và module hạ tầng.
- [apps/api/src/common](../apps/api/src/common): DTO/utility/filter dùng chung ở phạm vi API.
- [apps/api/src/configs](../apps/api/src/configs): cấu hình môi trường, JWT, CORS, database, Redis và logging.
- [apps/api/prisma](../apps/api/prisma): schema, migration và seed.
- [apps/ai/src/modules](../apps/ai/src/modules): module chat, intent router, knowledge retrieval, LLM và API lookup.

Các module thường sử dụng controller cho HTTP, service cho nghiệp vụ và repository hoặc service sở hữu Prisma cho truy cập dữ liệu. Mức độ tách repository không hoàn toàn đồng nhất ở mọi module.

## 3. Ngôn ngữ và công nghệ

| Thành phần | Ngôn ngữ/công nghệ |
|---|---|
| Patient Web | TypeScript, React 19, Next.js 16 App Router, Tailwind CSS 4, Fetch API và Axios |
| Staff Web | TypeScript, React 19, Next.js 16 App Router, Tailwind CSS 4, Axios, Redux Toolkit/RTK Query; có React Hook Form và thư viện UI |
| Patient Mobile | TypeScript, React Native 0.88, Expo SDK 58, React Navigation |
| API nghiệp vụ | TypeScript, Node.js, NestJS 11, REST/Express, class-validator, Swagger, Pino |
| ORM/database | Prisma 7, PostgreSQL; PostgreSQL 16 trong Compose |
| Dữ liệu tạm | Redis; dùng trong một số luồng như OTP, giới hạn yêu cầu và trạng thái hội thoại AI |
| AI service | NestJS 11, Gemini API (mặc định `gemini-3.1-flash-lite`), Hugging Face Transformers với embedding model mặc định `Xenova/paraphrase-multilingual-MiniLM-L12-v2`, Zod để kiểm tra cấu trúc dữ liệu |
| Triển khai | Docker, Docker Compose; GitHub Actions build/test/deploy API và AI |

Phiên bản cụ thể được khai báo trong các manifest ở [apps/patient-web](../apps/patient-web/package.json), [apps/staff-web](../apps/staff-web/package.json), [apps/patient-mobile](../apps/patient-mobile/package.json), [apps/api](../apps/api/package.json) và [apps/ai](../apps/ai/package.json).

## 4. Các module chức năng chính

### 4.1 Module trong API

Các endpoint API được đặt theo module sở hữu nghiệp vụ dưới `apps/api/src/modules`, thay vì chia source riêng theo từng frontend.

| Module | Trách nhiệm |
|---|---|
| `authentication` | Đăng ký, OTP, đăng nhập, refresh/logout, đổi/khôi phục mật khẩu, phiên đăng nhập và guards |
| `users` | Hồ sơ người dùng hiện tại và quản trị tài khoản |
| `patients` | Hồ sơ bệnh nhân |
| `providers` | Danh mục bác sĩ, quản trị bác sĩ và ảnh đại diện |
| `specialties` | Danh mục và quản trị chuyên khoa |
| `schedules` | Lịch bác sĩ/nhân viên, nghỉ phép, duyệt nghỉ và xử lý ngoại lệ lịch |
| `appointments` | Tra cứu khả dụng, đặt lịch, xem, đổi và hủy lịch |
| `reception` | Tiếp đón, check-in, tìm bệnh nhân và tiếp nhận walk-in |
| `queues` | Bảng hàng đợi, gọi lượt, bỏ qua, khôi phục và hoàn tất lượt |
| `examinations` | Phiên khám, chẩn đoán, đơn thuốc, lab order, referral và lịch sử khám |
| `diagnostic-results` | Tiếp nhận/hoàn tất kết quả cận lâm sàng và quản lý tệp |
| `medical-records` | Hồ sơ sức khỏe và dữ liệu tư vấn dành cho bệnh nhân |
| `invoices` | Tạo, xem và quản lý hóa đơn bệnh nhân/nhân viên |
| `payments` | QR SePay, thanh toán thủ công, webhook và đối soát giao dịch |
| `reviews` | Lượt khám đủ điều kiện đánh giá, tạo/cập nhật đánh giá |
| `notifications` | Thông báo người dùng và dịch vụ gửi OTP |
| `audit-logs` | Ghi nhận, truy vấn và xuất nhật ký thao tác |
| `ai-assistant` | Endpoint chat công khai có kiểm soát, giới hạn yêu cầu và chuyển tiếp sang AI service |
| `health-check` | Kiểm tra trạng thái API và dependency health |
| `database`, `redis` | Module hạ tầng dùng chung cho Prisma/PostgreSQL và Redis |

AI service có các module chat, intent routing, LLM, knowledge retrieval/embedding và lookup dữ liệu MediConnect tại [apps/ai/src/modules](../apps/ai/src/modules).

Trong phiên bản hiện tại, trợ lý AI tập trung vào hướng dẫn/FAQ và tra cứu bác sĩ, chuyên khoa, lịch trống. Chatbot không thực hiện đặt/đổi/hủy lịch, không chẩn đoán và không kê đơn.

### 4.2 Các giao diện và nhóm chức năng

#### Patient Web

Các URL page hiện có:

| URL | Nội dung |
|---|---|
| `/` | Trang chủ |
| `/chuyen-khoa` | Danh sách chuyên khoa |
| `/dat-lich` | Chọn điều kiện khám và đặt lịch |
| `/lich-su-lich-hen` | Lịch sử và trạng thái lịch hẹn |
| `/lich-su-lich-hen/[code]/danh-gia` | Đánh giá lượt khám |
| `/ho-so-ca-nhan` | Hồ sơ cá nhân và thông tin tài khoản |
| `/ho-so-suc-khoe` | Hồ sơ sức khỏe |
| `/hoa-don` | Danh sách/chi tiết hóa đơn |
| `/login`, `/register`, `/quen-mat-khau` | Đăng nhập, đăng ký OTP và khôi phục mật khẩu |
| `/huong-dan` | Hướng dẫn |
| `/chinh-sach-bao-mat` | Chính sách bảo mật |
| `/dieu-khoan` | Điều khoản sử dụng |
| `/dieu-khoan-chia-se-ho-so` | Điều khoản chia sẻ hồ sơ |

Các feature chính gồm home, providers, specialties, auth, booking/appointments, profiles, medical-records, invoices, notifications, reviews và AI assistant. Xem [Patient Web README](../apps/patient-web/README.md).

#### Staff Web

Giao diện staff bao gồm các nhóm:

- Quản trị: tài khoản, bác sĩ, chuyên khoa, audit log, ngoại lệ lịch, lịch làm việc, hóa đơn, tiếp đón, hàng đợi và kết quả cận lâm sàng.
- Bác sĩ: danh sách/hàng đợi khám, quản lý phiên khám, hồ sơ tư vấn và kết quả liên quan.
- Xác thực: đăng nhập và kiểm tra quyền truy cập theo vai trò.

Next.js route groups `(admin)` và `(doctor)` tổ chức source/layout; tên group không trở thành một đoạn URL. Giao diện được triển khai trong [apps/staff-web/src/app](../apps/staff-web/src/app).

Các URL chính gồm `/login`, `/doctors`, `/users`, `/audit-logs`, `/diagnostic-results`, `/exceptions`, `/invoices`, `/invoices/candidates`, `/invoices/list`, `/queues`, `/reception`, `/schedules`, `/schedules/approvals`, `/schedules/calendar`, `/examinations` và `/examinations/queue`.

#### Patient Mobile

Ứng dụng Expo có các nhóm màn hình đăng nhập/OTP, trang chủ, tìm bác sĩ, đặt/đổi/hủy lịch, lịch sử lịch hẹn, hồ sơ sức khỏe, hóa đơn/thanh toán, đánh giá, thông tin cá nhân và AI chat. Hiện nhiều service sử dụng `MOCK_*`; một số tab/thao tác còn là placeholder. Vì vậy đây là giao diện/luồng minh họa, chưa tương đương một ứng dụng production đã kết nối API.

## 5. API và xử lý lỗi

### 5.1 Quy ước chung

- Base path API: `/api/v1`.
- API theo REST, sử dụng HTTP methods và JSON DTO.
- Controller/DTO/module được đặt cạnh nghiệp vụ trong [apps/api/src/modules](../apps/api/src/modules).
- Swagger được sinh từ controller/DTO, tại `http://localhost:4000/api/docs`.
- Source hiện có khoảng **116 khai báo route handler** trong các controller. Danh sách chi tiết nhất được sinh từ Swagger.
- Response thành công theo dạng `{ "success": true, "data": ..., "pagination": ... }`; `pagination` chỉ có ở response phân trang.
- Response lỗi theo dạng `{ "success": false, "statusCode": ..., "message": ..., "code": ... }`; một số trường có thể không xuất hiện.

### 5.2 Các nhóm API hiện có

Các đường dẫn sau được rút gọn theo nhóm chức năng; tiền tố `/api/v1` áp dụng cho API nghiệp vụ.

| Nhóm | Route tiêu biểu |
|---|---|
| Sức khỏe | `GET /health-check` |
| Xác thực | `/authentication/register`, `/login`, `/refresh`, `/logout`, `/verify`, `/send_otp`, `/forgot_password`, `/reset_password`, `/sessions` |
| Tài khoản/contact | `GET/PATCH /me`, `/me/contact-change/*`, `/admin/users/*` |
| Danh mục công khai | `/providers`, `/providers/ai-search`, `/providers/:id`, `/specialties`, `/specialties/ai-search`, `/specialties/:id` |
| Bác sĩ/chuyên khoa quản trị | `/admin/doctors/*`, `/admin/specialties/*`, `/admin/doctors/avatar` |
| Đặt lịch | `/appointments/availability`, `/me/appointments/*`, `/me/schedule-proposals/*` |
| Lịch làm việc/nghỉ | `/schedules/ai-availability`, `/me/work-schedules/*`, `/me/leave-requests/*`, `/admin/work-schedules/*`, `/admin/leave-requests/*`, `/admin/schedule-exceptions/*` |
| Tiếp đón/hàng đợi | `/reception/*`, `/queues/*` |
| Khám và hồ sơ | `/examinations/*`, `/diagnostic-results/*`, `/me/patient-profile`, `/me/medical-records/*`, `/me/consultations/*` |
| Hóa đơn/thanh toán | `/me/invoices/*`, `/staff/invoices/*`, `/staff/billing-candidates`, `/payments/sepay/webhook` |
| Đánh giá/thông báo | `/me/reviews/eligible-visits`, `/me/consultations/:id/review`, `/me/notifications/*` |
| Audit | `/admin/audit-logs/*` |
| AI | `POST /ai-assistant/chat` |

AI service có interface nội bộ `POST /internal/chats`, được API gọi kèm `X-AI-Internal-Token`; endpoint này không phải API frontend công khai.

### 5.3 Auth, validation và ngoại lệ

Không tìm thấy một sản phẩm API Gateway riêng như Kong/Traefik trong kiến trúc ứng dụng. API NestJS là ranh giới HTTP chính: cấu hình ở [configure-app.ts](../apps/api/src/configs/configure-app.ts), đăng ký guards toàn cục trong [authentication.module.ts](../apps/api/src/modules/authentication/authentication.module.ts), và xử lý exception trong [http-exception.filter.ts](../apps/api/src/common/filters/http-exception.filter.ts).

- `ValidationPipe` bật `transform`, `whitelist` và `forbidNonWhitelisted`: chuyển kiểu theo DTO, chỉ cho phép field đã khai báo và từ chối request có field ngoài whitelist.
- Auth, role và permission guards kiểm tra JWT, phiên, vai trò và quyền. Endpoint công khai phải được đánh dấu rõ; API vẫn chịu trách nhiệm kiểm tra quyền/ownership.
- `configureApp` áp dụng CORS credentials, cookie parser, global prefix `/api/v1` và exception filter.
- Validation lỗi trả HTTP 400 với danh sách message validation.
- `HttpException` giữ status/message/code phù hợp từ exception.
- Một số Prisma error được ánh xạ: `P2002` → 409 (trùng tài nguyên), `P2025` → 404 (không tìm thấy), `P2034` → 409 (xung đột cập nhật đồng thời), `P1017` → 503 (database không khả dụng).
- Lỗi chưa xử lý trả 500 với message tổng quát; chi tiết lỗi được ghi log phía server, không trả stack trace cho client.

Có cấu hình Nginx tại [nginx.conf](../apps/api/deploy/nginx.conf) làm reverse proxy: chuyển HTTP sang HTTPS, kết thúc TLS và forward request tới API. Nginx không nằm trong service của [Compose](../apps/api/deploy/compose.yml) hiện tại và cấu hình này không thay thế validation, auth hay exception filter trong NestJS.

## 6. Cơ sở dữ liệu và ERD

### 6.1 Công nghệ, số lượng và cách tổ chức

- Database quan hệ: PostgreSQL; provider được khai báo trong [schema.prisma](../apps/api/prisma/schema.prisma).
- Schema hiện tại có **28 Prisma models**, tương ứng **28 bảng** được tạo trong migration.
- Có **19 migration** trong lịch sử migration hiện tại.
- Schema khai báo 52 `@@index`, 7 `@@unique` ở cấp tổ hợp, cùng primary key và unique constraint ở các trường như mã người dùng, email/điện thoại, mã lịch/hóa đơn và khóa idempotency.
- Các index hỗ trợ truy vấn thường gặp theo bệnh nhân, trạng thái, lịch/ngày, hàng đợi, hóa đơn, giao dịch và audit.
- Nhiều quan hệ dùng foreign key; nghiệp vụ đặt lịch, hóa đơn/thanh toán và cập nhật trạng thái được xử lý trong service/repository, có thể dùng transaction khi cần đảm bảo nhất quán.

Hiện tại đây là **một PostgreSQL database dùng chung**, một schema Prisma và một lịch sử migration. Không thấy cấu hình sharding, database phân tán, read replica hoặc partitioning trong repository. Redis là datastore bổ trợ cho một số dữ liệu tạm, không phải database phân vùng cho các domain.

### 6.2 Nhóm bảng

| Nhóm | Bảng |
|---|---|
| Định danh, phân quyền và tài khoản (8) | `roles`, `permissions`, `info_permissions`, `users`, `patients`, `user_auth_identities`, `auth_sessions`, `notifications` |
| Danh mục và lịch (9) | `specialties`, `doctors`, `doctor_schedules`, `staff_work_schedules`, `leave_requests`, `leave_request_schedules`, `appointment_slots`, `schedule_exceptions`, `schedule_reassignments` |
| Lịch khám và hồ sơ (7) | `appointments`, `care_sessions`, `patient_medical_records`, `consultations`, `diagnoses`, `internal_referrals`, `reviews` |
| Thanh toán, kiểm toán và AI (4) | `invoices`, `payment_transactions`, `audit_logs`, `ai_conversation_logs` |
| **Tổng cộng** | **28 bảng** |

### 6.3 ERD khái quát

Sơ đồ tập trung vào quan hệ nghiệp vụ chính; các quan hệ audit actor, người tạo, người xác nhận và một số trường optional phụ không được biểu diễn hết để giữ sơ đồ dễ đọc.

```mermaid
erDiagram
    roles ||--o{ users : assigns
    roles ||--o{ info_permissions : grants
    permissions ||--o{ info_permissions : includes
    users o|--o| patients : patient_profile
    users ||--o| doctors : doctor_profile
    users ||--o{ user_auth_identities : has
    users ||--o{ auth_sessions : opens
    users ||--o{ notifications : receives
    users o|--o{ audit_logs : acts_in

    patients ||--o{ patient_medical_records : owns
    patients ||--o{ appointments : books
    patients ||--o{ ai_conversation_logs : has

    specialties ||--o{ doctors : classifies
    specialties ||--o{ care_sessions : concerns
    doctors ||--o{ doctor_schedules : works
    doctor_schedules ||--o{ appointment_slots : contains

    users ||--o{ staff_work_schedules : assigned
    leave_requests ||--o{ leave_request_schedules : links
    staff_work_schedules ||--o{ leave_request_schedules : links

    appointments ||--o{ care_sessions : has
    appointment_slots ||--o{ care_sessions : booked_for
    care_sessions ||--o| consultations : examined_in
    consultations ||--o{ diagnoses : records
    consultations ||--o| reviews : receives
    consultations ||--o{ internal_referrals : creates
    specialties ||--o{ internal_referrals : target
    internal_referrals o|--o| care_sessions : fulfilled_by

    appointments ||--o{ invoices : billed
    consultations o|--o| invoices : may_generate
    invoices o|--o{ payment_transactions : settled_by

    leave_requests ||--o{ schedule_exceptions : triggers
    care_sessions ||--o{ schedule_exceptions : affects
    schedule_exceptions ||--o{ schedule_reassignments : resolved_by
```

### 6.4 Diễn giải quan hệ chính

1. **Tài khoản và phân quyền:** `roles` liên kết với `permissions` qua bảng nối `info_permissions`; `users` thuộc vai trò. Một `User` có thể gắn hồ sơ `Patient` hoặc `Doctor`. Phiên đăng nhập và định danh đăng nhập liên kết về `users`.
2. **Danh mục và lịch:** `specialties` phân loại bác sĩ. Bác sĩ có nhiều `doctor_schedules`; mỗi lịch có các `appointment_slots`. Lịch nhân viên và đơn nghỉ được liên kết qua `leave_request_schedules`.
3. **Đặt lịch và khám:** `patients` tạo `appointments`. Một appointment có thể gồm nhiều `care_sessions`, mỗi phiên gắn slot và chuyên khoa; phiên có thể sinh một consultation. Consultation chứa diagnosis, review, referral và có thể gắn hóa đơn.
4. **Xử lý nghỉ/đổi lịch:** `leave_requests` có thể tạo `schedule_exceptions` ảnh hưởng các phiên khám; `schedule_reassignments` lưu đề xuất bác sĩ/slot thay thế và trạng thái xác nhận.
5. **Thanh toán:** `invoices` liên kết với appointment và có thể liên kết consultation; `payment_transactions` lưu các giao dịch thanh toán/hoàn tiền/đối soát. `idempotencyKey` và external transaction id có unique constraints để hỗ trợ xử lý retry/trùng giao dịch.
6. **Hồ sơ và vận hành:** `patient_medical_records` gắn bệnh nhân, có thể được tạo/xác nhận bởi người dùng/bác sĩ và xác nhận trong consultation. `notifications`, `audit_logs` và `ai_conversation_logs` lưu dữ liệu hỗ trợ tài khoản, kiểm toán và AI.

## 7. Thiết kế giao diện (GUI)

### 7.1 Cách tổ chức và pattern giao diện

Frontend sử dụng **component-based UI**: page ghép từ React components, layout và component dùng chung. Source được chia theo feature/miền nghiệp vụ để gom component, service và kiểu dữ liệu liên quan. Các route web dùng Next.js App Router.

Đây là mô tả pattern quan sát được từ cấu trúc source; không thấy tài liệu hoặc ràng buộc cho thấy toàn bộ UI áp dụng một phương pháp hình thức như Atomic Design hay MVC/MVVM. Các app có bộ component và token giao diện riêng; hiện chưa có một design-system package dùng chung trong `packages/`.

### 7.2 Màu sắc và font

| Giao diện | Tone màu và font theo source |
|---|---|
| Patient Web | Nền sáng xanh nhạt `#F6FAFE`, surface trắng, primary xanh y tế `#0A5A84`, brand primary `#174A8F`, border `#D7E8F4`; font ưu tiên Inter với fallback system UI |
| Staff Web | Giao diện sáng; primary xanh `#2D74A8`, secondary xanh cyan `#55B3D9`, nền `#E9EFF5`, surface trắng; font Inter |
| Patient Mobile | Primary xanh đậm `#005B8D`, nền `#F6F9FF`/gradient xanh nhạt, tile/card trắng và xanh; Plus Jakarta Sans với các trọng lượng Regular/SemiBold/Bold/ExtraBold |

Token Patient Web được khai báo trong [globals.css](../apps/patient-web/src/app/globals.css), token Staff Web trong [globals.css](../apps/staff-web/src/app/globals.css), còn mobile dùng [theme.ts](../apps/patient-mobile/src/constants/theme.ts).

### 7.3 Bố cục và component dùng chung

- **Patient Web:** layout chung có header/footer theo trạng thái, breadcrumb, nội dung page dạng container/card, hành động nổi và widget AI. Component tiêu biểu nằm trong `apps/patient-web/src/components/layout` và các feature components.
- **Staff Web:** shell nghiệp vụ gồm sidebar và header; các màn quản trị dùng bảng, filter, pagination, dialog/drawer và form. Có nhóm component UI dùng lại như Button, Input, Select, Dialog, Table, Tabs, Calendar.
- **Patient Mobile:** điều hướng stack/tab bằng React Navigation; màn hình dùng `ScreenContainer`, `ScreenHeader`, `BookingStepper`, `OptionSheet` và các component icon/theme dùng chung.

Tên component dùng chung tiêu biểu: Patient Web có `HeaderGate`, `FooterGate`, `FloatingActions`, `PatientBreadcrumb` và `AiChatWidget`; Staff Web có `StaffLayoutShell`, `StaffHeader`, `StaffSidebar`, `Pagination` và các UI primitive như `Button`, `Input`, `Dialog`, `Table`; Mobile có `ScreenContainer`, `ScreenHeader`, `BookingStepper` và `OptionSheet`.

### 7.4 Nguyên tắc thiết kế thể hiện trong code

- Phân biệt khu vực theo vai trò sản phẩm: bệnh nhân và nhân viên có app/luồng riêng; backend vẫn kiểm tra quyền.
- Tái sử dụng layout và component trong từng ứng dụng để thống nhất header, navigation, form, modal và thông báo.
- Ưu tiên nền sáng, màu xanh chủ đạo, bề mặt/card rõ ràng và phân cấp tiêu đề/nội dung phù hợp môi trường y tế.
- Patient Web có container giới hạn chiều rộng và thay đổi padding theo breakpoint; Staff Web bố trí sidebar responsive; mobile dùng điều hướng native và màn hình dọc.
- Form có trạng thái validation/error; bảng/danh sách dùng filter, trạng thái rỗng, loading và phân trang tùy feature.

Các điểm trên mô tả cách triển khai hiện tại, không phải tuyên bố rằng toàn bộ màn hình đã được kiểm định theo một tiêu chuẩn accessibility cụ thể.

## 8. Chạy và kiểm tra dự án

Từ root repository, cài dependency bằng `npm install`. Patient Web mặc định đọc API từ `http://localhost:4000/api/v1`; có thể đặt `NEXT_PUBLIC_API_URL` trong `apps/patient-web/.env.local`.

Để chạy đầy đủ luồng cần khởi động PostgreSQL, Redis và API đã cấu hình môi trường:

```sh
npm run prisma:generate --workspace=api
npm run prisma:migrate --workspace=api
npm run dev:api
```

Ở terminal khác:

```sh
npm run dev --workspace=patient-web
npm run dev --workspace=staff-web
npm run dev:ai
```

Patient Web mặc định chạy ở cổng 3000, Staff Web ở 3001, API ở 4000. AI service mặc định chạy ở 4100 và được API gọi nội bộ. Cấu hình database/Redis, secret, CORS và migration cần được hoàn tất trước khi kiểm tra nghiệp vụ; xem thêm [API README](../apps/api/README.md).

## 9. Hiện trạng và giới hạn cần lưu ý

- Backend chính đã có các module nghiệp vụ lớn; AI được tách thành service riêng, còn PostgreSQL vẫn là một database dùng chung.
- Patient Web và Staff Web có service/client gọi API. Cần phân biệt trạng thái từng feature; việc có page không tự động chứng minh mọi nghiệp vụ đã hoàn chỉnh.
- Patient Mobile hiện có nhiều dữ liệu mock và placeholder, chưa nên mô tả như một client mobile đã đồng bộ dữ liệu production.
- Backend có API thanh toán và webhook; mức độ hoàn chỉnh của luồng từ giao diện bệnh nhân cần kiểm tra riêng, không suy ra chỉ từ sự tồn tại của API.
- Compose hiện khai báo PostgreSQL, API và AI; Redis được cấp từ cấu hình/infra bên ngoài Compose.
- Nginx có cấu hình reverse proxy riêng nhưng không được khai báo như một service trong Compose.
- Không có bằng chứng trong repository về sharding, replica hay distributed database; không nên đưa các năng lực này vào mô tả triển khai.
