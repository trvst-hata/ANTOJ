# [ANTOJ-42] Bộ Test Case Luồng Xác Thực (Authentication) — User Story ANTOJ-16

- **Mã Jira QA Task:** `ANTOJ-42` — `[QA] Viết test case cho luồng xác thực`
- **User Story liên kết:** `ANTOJ-16` — `[US-01] Đăng ký và đăng nhập tài khoản hệ thống`
- **Phạm vi:** Kiểm thử chức năng & bảo mật cơ bản cho luồng Đăng ký, Đăng nhập, Quản lý phiên (JWT HS256), truy cập `/api/auth/me`, và Đăng xuất trên Backend (FastAPI), Frontend (React + Vite) và Database (SQL Server).
- **Tài liệu / Mã nguồn đối chiếu trong repo:**
  - `README.md` (Tech stack: FastAPI, React + Vite, SQL Server `antoj_mssql`)
  - `database/init_antoj.sql` (Bảng `Users`: `id`, `username NVARCHAR(50) UNIQUE`, `email NVARCHAR(100) UNIQUE`, `password_hash NVARCHAR(255)`, `role NVARCHAR(20) DEFAULT 'USER'`, `created_at DATETIME2`; tài khoản seed `admin` / `admin@antoj.local`)
  - `.env.example` (`JWT_SECRET_KEY`, `JWT_ALGORITHM=HS256`, `AUTH_DEV_FALLBACK_ENABLED`)
  - Nhánh tích hợp liên quan:
    - `feat/ANTOJ-41-auth-ui`: Frontend sử dụng `POST /api/auth/register`, `POST /api/auth/login`, lưu phiên tại `localStorage` (`antoj_access_token`, `antoj_token_type`, `antoj_auth_user`), kiểm tra hết hạn JWT (`exp`), xử lý `401 Unauthorized` tự động xóa phiên và điều hướng về `/login`.
    - `feat/ANTOJ-47-submission-redis-queue`: `backend/app/core/security.py` xác thực JWT chuẩn `HS256` qua header `Authorization: Bearer <token>` (trả về `401 Unauthorized` kèm `WWW-Authenticate: Bearer` khi thiếu/sai/hết hạn token).

> **Lưu ý QA khi đối chiếu code hiện tại:**
> 1. Trên nhánh `feat/ANTOJ-41-auth-ui`, `AuthPage.tsx` đang áp dụng `USERNAME_PATTERN = /^[a-zA-Z0-9_.-]{3,50}$/` cho ô nhập định danh ở cả chế độ `register` và `login`. Khi kiểm thử đăng nhập bằng `email` (`TC-AUTH-015`), cần kiểm tra xem FE có cho phép ký tự `@` ở chế độ `login` hay đang chặn nhầm ở phía client.
> 2. Trên nhánh `feat/ANTOJ-47-submission-redis-queue`, `security.py` có cờ `AUTH_DEV_FALLBACK_ENABLED` hỗ trợ `X-User-Id` trong môi trường dev cục bộ. Khi kiểm thử bảo mật xác thực (`TC-AUTH-023`, `TC-AUTH-030`), bắt buộc cấu hình `AUTH_DEV_FALLBACK_ENABLED=false`.

---

## 1. Ma trận bám sát Acceptance Criteria (ANTOJ-16)

| Mã AC | Acceptance Criteria (ANTOJ-16) | Nhóm Test Case | Các Test Case bao phủ |
| :--- | :--- | :--- | :--- |
| **AC-01** | Người dùng đăng ký được tài khoản mới với dữ liệu hợp lệ; mật khẩu được băm an toàn và không lộ `password_hash` trong phản hồi. | Đăng ký hợp lệ | `TC-AUTH-001`, `TC-AUTH-002`, `TC-AUTH-003` |
| **AC-02** | Hệ thống từ chối đăng ký khi trùng `username`/`email`, thiếu trường bắt buộc, email sai định dạng, hoặc mật khẩu yếu/sai định dạng. | Đăng ký thất bại | `TC-AUTH-004` → `TC-AUTH-014` |
| **AC-03** | Người dùng đăng nhập thành công bằng `username` hoặc `email` và mật khẩu đúng, nhận JWT hợp lệ và giữ được trạng thái đăng nhập sau khi reload trang. | Đăng nhập hợp lệ | `TC-AUTH-015` → `TC-AUTH-018` |
| **AC-04** | Hệ thống xử lý đăng nhập thất bại (sai mật khẩu, không tồn tại tài khoản, bỏ trống dữ liệu) với HTTP status code và thông báo lỗi rõ ràng, an toàn. | Đăng nhập thất bại | `TC-AUTH-019` → `TC-AUTH-023` |
| **AC-05** | Kiểm soát phiên đăng nhập và bảo mật cơ bản: chặn truy cập `/api/auth/me` và các route bảo vệ khi chưa đăng nhập, token sai hoặc hết hạn; hỗ trợ đăng xuất sạch sẽ. | Phiên & Bảo mật cơ bản | `TC-AUTH-024` → `TC-AUTH-031` |

---

## 2. Bảng tổng hợp Test Cases

| ID | Nhóm | Mục tiêu / Kịch bản tóm tắt | Mức ưu tiên | Tầng kiểm thử | AC |
| :--- | :--- | :--- | :---: | :--- | :--- |
| `TC-AUTH-001` | Đăng ký hợp lệ | Đăng ký tài khoản mới thành công với đầy đủ thông tin hợp lệ | P0 | UI + API + DB | AC-01 |
| `TC-AUTH-002` | Đăng ký hợp lệ | Xác minh mật khẩu được băm (bcrypt/salted hash) và không lộ `password_hash` | P0 | API + DB + Security | AC-01 |
| `TC-AUTH-003` | Đăng ký hợp lệ | Chặn tự gán `role = 'ADMIN'` qua payload đăng ký (Mass Assignment) | P1 | API + DB + Security | AC-01 |
| `TC-AUTH-004` | Đăng ký thất bại | Đăng ký thất bại khi trùng `username` đã tồn tại | P0 | UI + API + DB | AC-02 |
| `TC-AUTH-005` | Đăng ký thất bại | Đăng ký thất bại khi trùng `username` khác chữ hoa/thường (`Admin` vs `admin`) | P1 | API + DB | AC-02 |
| `TC-AUTH-006` | Đăng ký thất bại | Đăng ký thất bại khi trùng `email` đã tồn tại | P0 | UI + API + DB | AC-02 |
| `TC-AUTH-007` | Đăng ký thất bại | Đăng ký thất bại khi thiếu trường bắt buộc (`username`, `email`, `password`) | P0 | UI + API | AC-02 |
| `TC-AUTH-008` | Đăng ký thất bại | Đăng ký thất bại khi giá trị trường bắt buộc rỗng hoặc toàn khoảng trắng | P1 | UI + API | AC-02 |
| `TC-AUTH-009` | Đăng ký thất bại | Đăng ký thất bại khi mật khẩu quá yếu / ngắn hơn độ dài tối thiểu (< 6 ký tự) | P0 | UI + API | AC-02 |
| `TC-AUTH-010` | Đăng ký thất bại | Đăng ký thất bại khi mật khẩu vượt quá giới hạn an toàn (VD: > 72 bytes với bcrypt) | P2 | API | AC-02 |
| `TC-AUTH-011` | Đăng ký thất bại | Đăng ký thất bại trên UI khi `confirmPassword` không khớp với `password` | P1 | UI | AC-02 |
| `TC-AUTH-012` | Đăng ký thất bại | Đăng ký thất bại khi `email` sai định dạng | P0 | UI + API | AC-02 |
| `TC-AUTH-013` | Đăng ký thất bại | Đăng ký thất bại khi `username` sai định dạng hoặc vượt quá 50 ký tự | P1 | UI + API | AC-02 |
| `TC-AUTH-014` | Đăng ký thất bại | Đăng ký thất bại khi `email` vượt quá 100 ký tự (`NVARCHAR(100)`) | P2 | API + DB | AC-02 |
| `TC-AUTH-015` | Đăng nhập hợp lệ | Đăng nhập thành công bằng `username` và mật khẩu đúng, nhận JWT | P0 | UI + API | AC-03 |
| `TC-AUTH-016` | Đăng nhập hợp lệ | Đăng nhập thành công bằng `email` và mật khẩu đúng, nhận JWT | P0 | UI + API | AC-03 |
| `TC-AUTH-017` | Đăng nhập hợp lệ | Duy trì trạng thái đăng nhập sau khi reload trang (`F5` / `Ctrl+R`) | P0 | UI + API | AC-03 |
| `TC-AUTH-018` | Đăng nhập hợp lệ | Đăng nhập thành công với tài khoản quyền `ADMIN` và nhận đúng `role` | P1 | UI + API | AC-03 |
| `TC-AUTH-019` | Đăng nhập thất bại | Đăng nhập thất bại khi đúng tài khoản nhưng sai mật khẩu | P0 | UI + API | AC-04 |
| `TC-AUTH-020` | Đăng nhập thất bại | Đăng nhập thất bại khi `username`/`email` không tồn tại trong hệ thống | P0 | UI + API | AC-04 |
| `TC-AUTH-021` | Đăng nhập thất bại | Đăng nhập thất bại khi bỏ trống `username`/`email` hoặc `password` | P0 | UI + API | AC-04 |
| `TC-AUTH-022` | Đăng nhập thất bại | Đăng nhập thất bại khi mật khẩu chứa khoảng trắng thừa ở đầu/cuối | P2 | API | AC-04 |
| `TC-AUTH-023` | Đăng nhập thất bại | Từ chối chuỗi SQL Injection cơ bản trong biểu mẫu/API đăng nhập | P1 | UI + API + Security | AC-04 |
| `TC-AUTH-024` | Phiên & Bảo mật | Truy cập `GET /api/auth/me` khi chưa đăng nhập (không gửi token) | P0 | API + Security | AC-05 |
| `TC-AUTH-025` | Phiên & Bảo mật | Truy cập `GET /api/auth/me` với token sai định dạng hoặc bị chỉnh sửa chữ ký | P0 | API + Security | AC-05 |
| `TC-AUTH-026` | Phiên & Bảo mật | Truy cập `GET /api/auth/me` và UI với JWT đã hết hạn (`exp` quá hạn) | P0 | UI + API + Security | AC-05 |
| `TC-AUTH-027` | Phiên & Bảo mật | Truy cập trang bảo vệ trên Frontend khi chưa đăng nhập bị điều hướng về `/login` | P1 | UI + Security | AC-05 |
| `TC-AUTH-028` | Phiên & Bảo mật | Luồng đăng xuất (`Đăng xuất & Xóa Token`) xóa phiên client và cập nhật UI về khách | P0 | UI | AC-05 |
| `TC-AUTH-029` | Phiên & Bảo mật | Sau khi đăng xuất, reload / dùng nút Back / gọi `/api/auth/me` không còn phiên cũ | P1 | UI + API + Security | AC-05 |
| `TC-AUTH-030` | Phiên & Bảo mật | Endpoint `GET /api/auth/me` không làm lộ `password_hash` | P0 | API + Security | AC-01, AC-05 |
| `TC-AUTH-031` | Phiên & Bảo mật | Đảm bảo không thể vượt xác thực `/api/auth/me` bằng header `X-User-Id` khi tắt dev fallback | P1 | API + Security | AC-05 |

---

## 3. Chi tiết Test Cases

### Nhóm 1: Đăng ký hợp lệ

#### `TC-AUTH-001` — Đăng ký tài khoản mới thành công với đầy đủ dữ liệu hợp lệ
- **ID:** `TC-AUTH-001`
- **Mục tiêu / Kịch bản:** Xác minh người dùng mới có thể đăng ký thành công qua giao diện (`/register`) và API (`POST /api/auth/register`); bản ghi được tạo trong bảng `Users` với `role` mặc định `'USER'` và phản hồi không chứa `password_hash`.
- **Điều kiện tiên quyết (Pre-condition):**
  - Backend FastAPI, Frontend React và SQL Server (`antoj_mssql`) đang hoạt động.
  - Chưa tồn tại user có `username = "coder_01"` hoặc `email = "coder01@example.com"` trong bảng `Users`.
- **Các bước thực hiện:**
  1. Mở trang Đăng ký (`/register`) trên trình duyệt (hoặc chuẩn bị HTTP client gọi `POST /api/auth/register`).
  2. Nhập `username`, `email`, `password` và `confirmPassword` trùng khớp với dữ liệu hợp lệ.
  3. Nhấn nút **Đăng ký** và quan sát phản hồi Network/UI.
  4. Truy vấn bảng `Users` trong database `ANTOJ` theo `username = 'coder_01'`.
- **Dữ liệu đầu vào:**
  ```json
  {
    "username": "coder_01",
    "email": "coder01@example.com",
    "password": "StrongPassword@123"
  }
  ```
- **Kết quả mong đợi (Expected Result):**
  - API trả về HTTP `201 Created` (hoặc `200 OK`) với thông tin người dùng mới (`id`, `username: "coder_01"`, `email: "coder01@example.com"`, `role: "USER"`, `created_at`) hoặc kèm `access_token` nếu tự đăng nhập ngay.
  - JSON response **không** chứa trường `password` hay `password_hash`.
  - Trên UI: nếu API chỉ trả về thông tin user, điều hướng sang `/login` và hiển thị banner thông báo đăng ký thành công (`AC`); nếu API trả `access_token`, lưu phiên vào `localStorage` và điều hướng vào `/`.
  - Trong bảng `Users`, tồn tại đúng 1 bản ghi `username = 'coder_01'`, `role = 'USER'`, `created_at` khác `NULL`.

---

#### `TC-AUTH-002` — Xác minh băm mật khẩu (Password Hashing) và không lộ `password_hash`
- **ID:** `TC-AUTH-002`
- **Mục tiêu / Kịch bản:** Đảm bảo mật khẩu người dùng luôn được băm bằng thuật toán an toàn (như bcrypt `$2b$...`) với salt ngẫu nhiên trước khi lưu vào DB, và `password_hash` không bị rò rỉ ra bất kỳ phản hồi API hay giao diện nào.
- **Điều kiện tiên quyết (Pre-condition):**
  - Hệ thống hoạt động bình thường.
  - Có quyền truy vấn đọc bảng `Users` trong SQL Server để đối chiếu dữ liệu lưu trữ.
- **Các bước thực hiện:**
  1. Gửi `POST /api/auth/register` tạo tài khoản thứ nhất (`coder_hash_1`) với mật khẩu `SamePass@2026`.
  2. Gửi `POST /api/auth/register` tạo tài khoản thứ hai (`coder_hash_2`) với **cùng** mật khẩu `SamePass@2026`.
  3. Kiểm tra response body của cả 2 request đăng ký.
  4. Thực hiện `SELECT username, password_hash FROM Users WHERE username IN ('coder_hash_1', 'coder_hash_2')`.
- **Dữ liệu đầu vào:**
  - User 1: `username = "coder_hash_1"`, `email = "hash1@example.com"`, `password = "SamePass@2026"`
  - User 2: `username = "coder_hash_2"`, `email = "hash2@example.com"`, `password = "SamePass@2026"`
- **Kết quả mong đợi (Expected Result):**
  - Giá trị `password_hash` trong DB **không** bằng `"SamePass@2026"` (tuyệt đối không lưu plaintext).
  - `password_hash` có định dạng hash chuẩn (ví dụ tiền tố `$2b$` / `$2a$` của bcrypt, độ dài phù hợp `NVARCHAR(255)`).
  - `password_hash` của `coder_hash_1` và `coder_hash_2` **khác nhau** (chứng tỏ sử dụng salt ngẫu nhiên cho mỗi lần băm).
  - Response API đăng ký không chứa key `password_hash`.

---

#### `TC-AUTH-003` — Chặn leo thang đặc quyền (`role = 'ADMIN'`) khi đăng ký công khai
- **ID:** `TC-AUTH-003`
- **Mục tiêu / Kịch bản:** Kiểm tra bảo mật Mass Assignment: người dùng không thể tự cấp quyền `ADMIN` bằng cách chèn thêm trường `"role": "ADMIN"` vào payload API đăng ký.
- **Điều kiện tiên quyết (Pre-condition):**
  - Chưa có user `attacker_user` trong DB.
  - Có công cụ gửi HTTP request trực tiếp (Postman, curl, hoặc pytest).
- **Các bước thực hiện:**
  1. Gửi request `POST /api/auth/register` kèm thêm trường `"role": "ADMIN"` trong JSON body.
  2. Quan sát HTTP status code, response body và truy vấn bảng `Users` trong DB.
- **Dữ liệu đầu vào:**
  ```json
  {
    "username": "attacker_user",
    "email": "attacker@example.com",
    "password": "StrongPassword@123",
    "role": "ADMIN"
  }
  ```
- **Kết quả mong đợi (Expected Result):**
  - Nếu request được chấp nhận (`201 Created` / `200 OK`), trường `role` trong response và trong bảng `Users` **bắt buộc vẫn là `'USER'`** (Pydantic schema/BE bỏ qua trường `role` từ client).
  - Hoặc API trả về `422 Unprocessable Entity` / `400 Bad Request` từ chối trường không hợp lệ.
  - Tuyệt đối **không** tạo ra tài khoản có `role = 'ADMIN'`.

---

### Nhóm 2: Đăng ký thất bại

#### `TC-AUTH-004` — Đăng ký thất bại do trùng `username` đã tồn tại
- **ID:** `TC-AUTH-004`
- **Mục tiêu / Kịch bản:** Xác minh hệ thống từ chối tạo tài khoản mới khi `username` đã tồn tại trong bảng `Users` (`UNIQUE` constraint).
- **Điều kiện tiên quyết (Pre-condition):**
  - Tài khoản `username = "admin"` (từ `database/init_antoj.sql`) hoặc `"coder_01"` đã tồn tại trong DB với email khác.
- **Các bước thực hiện:**
  1. Mở trang Đăng ký (`/register`) hoặc gọi `POST /api/auth/register`.
  2. Nhập `username` trùng với tài khoản đã có (`"admin"`), sử dụng `email` mới hoàn toàn.
  3. Nhấn **Đăng ký**.
  4. Kiểm tra HTTP status code, thông báo lỗi trên UI và số lượng bản ghi trong bảng `Users`.
- **Dữ liệu đầu vào:**
  ```json
  {
    "username": "admin",
    "email": "new_admin_alias@example.com",
    "password": "StrongPassword@123"
  }
  ```
- **Kết quả mong đợi (Expected Result):**
  - API trả về HTTP `409 Conflict` hoặc `400 Bad Request` (tuyệt đối không trả `500 Internal Server Error`).
  - Response và UI (`StatusBanner` tiêu đề `"Tài khoản đã tồn tại"` khi `409`) hiển thị thông báo lỗi rõ ràng (ví dụ: `"Tên đăng nhập đã tồn tại"`).
  - Không có bản ghi mới nào được thêm vào bảng `Users`; tài khoản `admin` cũ không bị ghi đè.

---

#### `TC-AUTH-005` — Đăng ký thất bại do trùng `username` khác chữ hoa/chữ thường
- **ID:** `TC-AUTH-005`
- **Mục tiêu / Kịch bản:** Xác minh hệ thống không cho phép tạo tài khoản trùng `username` chỉ khác chữ hoa/thường (ví dụ `Admin` hoặc `ADMIN` khi đã có `admin`).
- **Điều kiện tiên quyết (Pre-condition):**
  - Tài khoản `username = "admin"` đã tồn tại trong bảng `Users`.
- **Các bước thực hiện:**
  1. Gửi request `POST /api/auth/register` với `username = "Admin"` và email chưa tồn tại.
  2. Kiểm tra phản hồi từ Backend và dữ liệu trong bảng `Users`.
- **Dữ liệu đầu vào:**
  ```json
  {
    "username": "Admin",
    "email": "admin_upper@example.com",
    "password": "StrongPassword@123"
  }
  ```
- **Kết quả mong đợi (Expected Result):**
  - API trả về HTTP `409 Conflict` hoặc `400 Bad Request` báo `username` đã tồn tại.
  - Không tạo bản ghi mới tránh gây nhầm lẫn danh tính (SQL Server mặc định collation case-insensitive `CI` cũng chặn trùng ở tầng DB và BE xử lý gọn gàng không làm phát sinh lỗi `500`).

---

#### `TC-AUTH-006` — Đăng ký thất bại do trùng `email` đã tồn tại
- **ID:** `TC-AUTH-006`
- **Mục tiêu / Kịch bản:** Xác minh hệ thống từ chối tạo tài khoản mới khi `email` đã được đăng ký trước đó (`UNIQUE` constraint trên cột `email`).
- **Điều kiện tiên quyết (Pre-condition):**
  - Tài khoản có `email = "admin@antoj.local"` đã tồn tại trong bảng `Users`.
- **Các bước thực hiện:**
  1. Mở trang Đăng ký (`/register`) hoặc gọi `POST /api/auth/register`.
  2. Nhập `username` mới chưa tồn tại (`"coder_02"`), nhưng nhập `email = "admin@antoj.local"`.
  3. Nhấn **Đăng ký**.
- **Dữ liệu đầu vào:**
  ```json
  {
    "username": "coder_02",
    "email": "admin@antoj.local",
    "password": "StrongPassword@123"
  }
  ```
- **Kết quả mong đợi (Expected Result):**
  - API trả về HTTP `409 Conflict` hoặc `400 Bad Request` (không trả `500`).
  - Thông báo lỗi rõ ràng trên UI/API (ví dụ: `"Email đã được sử dụng"`).
  - Không có bản ghi `coder_02` trong bảng `Users`.

---

#### `TC-AUTH-007` — Đăng ký thất bại do thiếu trường bắt buộc
- **ID:** `TC-AUTH-007`
- **Mục tiêu / Kịch bản:** Xác minh API và UI kiểm tra đầy đủ các trường bắt buộc (`username`, `email`, `password`) và báo lỗi khi thiếu bất kỳ trường nào.
- **Điều kiện tiên quyết (Pre-condition):**
  - Hệ thống hoạt động bình thường.
- **Các bước thực hiện:**
  1. Lần lượt gửi 3 request `POST /api/auth/register`, mỗi lần lược bỏ 1 key (`username`, `email`, hoặc `password`).
  2. Trên UI `/register`, bỏ trống lần lượt từng ô nhập và bấm **Đăng ký**.
- **Dữ liệu đầu vào:**
  - Case A (thiếu `username`): `{"email": "a@example.com", "password": "StrongPassword@123"}`
  - Case B (thiếu `email`): `{"username": "coder_03", "password": "StrongPassword@123"}`
  - Case C (thiếu `password`): `{"username": "coder_03", "email": "a@example.com"}`
- **Kết quả mong đợi (Expected Result):**
  - Trên UI: Form ngăn gửi request và hiển thị lỗi validation ngay dưới trường bị thiếu (`"Vui lòng nhập tên đăng nhập."`, `"Vui lòng nhập địa chỉ email."`, `"Vui lòng nhập mật khẩu."`).
  - Trên API: Trả về HTTP `422 Unprocessable Entity` (chuẩn Pydantic/FastAPI) hoặc `400 Bad Request`, nêu rõ tên trường bị thiếu (`Field required`).
  - Không tạo bản ghi trong DB.

---

#### `TC-AUTH-008` — Đăng ký thất bại khi các trường bắt buộc là chuỗi rỗng hoặc toàn khoảng trắng
- **ID:** `TC-AUTH-008`
- **Mục tiêu / Kịch bản:** Đảm bảo dữ liệu đầu vào rỗng (`""`) hoặc chỉ gồm dấu cách (`"   "`) không vượt qua validation ở FE lẫn BE.
- **Điều kiện tiên quyết (Pre-condition):**
  - Hệ thống hoạt động bình thường.
- **Các bước thực hiện:**
  1. Nhập trên UI hoặc gửi payload `POST /api/auth/register` có `username`, `email`, hoặc `password` là `""` hoặc `"     "`.
  2. Thực hiện submit đăng ký.
- **Dữ liệu đầu vào:**
  ```json
  {
    "username": "   ",
    "email": "",
    "password": "        "
  }
  ```
- **Kết quả mong đợi (Expected Result):**
  - UI chặn submit và hiển thị thông báo lỗi tương ứng cho từng trường.
  - API trả về HTTP `422 Unprocessable Entity` hoặc `400 Bad Request`.
  - Không tạo bản ghi chứa giá trị rỗng/khoảng trắng trong bảng `Users`.

---

#### `TC-AUTH-009` — Đăng ký thất bại do mật khẩu quá yếu / không đạt độ dài tối thiểu
- **ID:** `TC-AUTH-009`
- **Mục tiêu / Kịch bản:** Xác minh hệ thống từ chối các mật khẩu quá ngắn (< 6 ký tự theo `AuthPage.tsx` hoặc < 8 ký tự tùy cấu hình BE) hoặc quá đơn giản theo chính sách bảo mật.
- **Điều kiện tiên quyết (Pre-condition):**
  - Hệ thống hoạt động bình thường.
- **Các bước thực hiện:**
  1. Mở trang Đăng ký (`/register`) hoặc gọi `POST /api/auth/register`.
  2. Nhập `username` và `email` hợp lệ.
  3. Nhập lần lượt mật khẩu quá ngắn (`"123"`, `"12345"`) và mật khẩu yếu không đạt độ phức tạp (nếu BE có rule chữ hoa/số/ký tự đặc biệt).
  4. Nhấn **Đăng ký**.
- **Dữ liệu đầu vào:**
  - Case A: `password = "123"`
  - Case B: `password = "12345"`
  - Case C: `password = "password"` (nếu hệ thống áp dụng rule độ phức tạp)
- **Kết quả mong đợi (Expected Result):**
  - UI hiển thị lỗi validation tại trường mật khẩu (ví dụ: `"Mật khẩu phải có ít nhất 6 ký tự."`).
  - API trả về HTTP `422 Unprocessable Entity` hoặc `400 Bad Request`.
  - Tài khoản không được tạo trong bảng `Users`.

---

#### `TC-AUTH-010` — Đăng ký thất bại do mật khẩu vượt quá giới hạn an toàn
- **ID:** `TC-AUTH-010`
- **Mục tiêu / Kịch bản:** Kiểm tra hành vi khi mật khẩu dài bất thường (ví dụ > 72 bytes — giới hạn đầu vào của thuật toán bcrypt, hoặc > 128 ký tự) để tránh lỗi `500` hoặc bị cắt cụt âm thầm.
- **Điều kiện tiên quyết (Pre-condition):**
  - Hệ thống hoạt động bình thường.
- **Các bước thực hiện:**
  1. Gửi `POST /api/auth/register` với `username`, `email` hợp lệ và `password` dài 200 ký tự.
  2. Quan sát HTTP status code và thông báo trả về.
- **Dữ liệu đầu vào:**
  - `username = "coder_longpass"`, `email = "longpass@example.com"`, `password = "A1@" + "a" * 197` (200 ký tự)
- **Kết quả mong đợi (Expected Result):**
  - API trả về HTTP `422 Unprocessable Entity` hoặc `400 Bad Request` báo mật khẩu vượt độ dài tối đa cho phép (hoặc nếu hệ thống hỗ trợ pre-hash SHA-256 trước bcrypt thì xử lý thành công ổn định, **tuyệt đối không** trả `500 Internal Server Error`).

---

#### `TC-AUTH-011` — Đăng ký thất bại trên UI khi xác nhận mật khẩu (`confirmPassword`) không khớp
- **ID:** `TC-AUTH-011`
- **Mục tiêu / Kịch bản:** Xác minh form Đăng ký trên Frontend kiểm tra khớp giữa `Mật khẩu` và `Xác nhận mật khẩu` trước khi gửi yêu cầu lên API.
- **Điều kiện tiên quyết (Pre-condition):**
  - Đang ở màn hình Đăng ký (`/register`).
- **Các bước thực hiện:**
  1. Nhập `username = "coder_confirm"`, `email = "confirm@example.com"`.
  2. Nhập `password = "StrongPassword@123"`.
  3. Nhập `confirmPassword = "StrongPassword@999"`.
  4. Nhấn **Đăng ký**.
- **Dữ liệu đầu vào:**
  - `password`: `"StrongPassword@123"`
  - `confirmPassword`: `"StrongPassword@999"`
- **Kết quả mong đợi (Expected Result):**
  - Form không gửi request `POST /api/auth/register` lên server.
  - Hiển thị thông báo lỗi dưới ô xác nhận mật khẩu: `"Mật khẩu xác nhận không khớp."`.
  - Không có tài khoản nào được tạo.

---

#### `TC-AUTH-012` — Đăng ký thất bại do `email` sai định dạng
- **ID:** `TC-AUTH-012`
- **Mục tiêu / Kịch bản:** Xác minh validation định dạng email chuẩn (có `@`, tên miền hợp lệ, không chứa khoảng trắng) ở cả Frontend (`EMAIL_PATTERN`) và Backend (`EmailStr` / validator).
- **Điều kiện tiên quyết (Pre-condition):**
  - Hệ thống hoạt động bình thường.
- **Các bước thực hiện:**
  1. Thử đăng ký lần lượt với các chuỗi email sai định dạng trên UI `/register` và trực tiếp qua API `POST /api/auth/register`.
- **Dữ liệu đầu vào:**
  - `"plainaddress"`
  - `"coder@"`
  - `"@antoj.local"`
  - `"coder@domain"`
  - `"coder name@example.com"`
- **Kết quả mong đợi (Expected Result):**
  - UI hiển thị lỗi định dạng email (`"Định dạng email không hợp lệ."`).
  - API trả về HTTP `422 Unprocessable Entity` hoặc `400 Bad Request`.
  - Không tạo tài khoản trong DB.

---

#### `TC-AUTH-013` — Đăng ký thất bại do `username` sai định dạng hoặc vượt quá 50 ký tự
- **ID:** `TC-AUTH-013`
- **Mục tiêu / Kịch bản:** Kiểm tra ràng buộc `username NVARCHAR(50)` trong `database/init_antoj.sql` và regex `^[a-zA-Z0-9_.-]{3,50}$` trên Frontend/Backend.
- **Điều kiện tiên quyết (Pre-condition):**
  - Hệ thống hoạt động bình thường.
- **Các bước thực hiện:**
  1. Gửi request đăng ký với `username` quá ngắn (< 3 ký tự, VD `"ab"`) hoặc quá dài (51 ký tự).
  2. Gửi request đăng ký với `username` chứa khoảng trắng hoặc ký tự đặc biệt không hợp lệ (VD `"coder 01"`, `"user<script>"`).
- **Dữ liệu đầu vào:**
  - Case A: `username = "ab"`, `email = "short@example.com"`, `password = "StrongPassword@123"`
  - Case B: `username = "u" * 51` (51 ký tự), `email = "len51@example.com"`, `password = "StrongPassword@123"`
  - Case C: `username = "coder 01"`, `email = "space@example.com"`, `password = "StrongPassword@123"`
  - Case D: `username = "user<script>"`, `email = "xss@example.com"`, `password = "StrongPassword@123"`
- **Kết quả mong đợi (Expected Result):**
  - UI hiển thị lỗi validation (`"Tên đăng nhập dài 3–50 ký tự (chữ, số, _, ., -)."`).
  - API trả về HTTP `422 Unprocessable Entity` hoặc `400 Bad Request` (không để lọt xuống SQL Server gây lỗi truncation `500`).
  - Không có tài khoản nào được tạo.

---

#### `TC-AUTH-014` — Đăng ký thất bại do `email` vượt quá 100 ký tự
- **ID:** `TC-AUTH-014`
- **Mục tiêu / Kịch bản:** Kiểm tra ranh giới cột `email NVARCHAR(100)` trong `database/init_antoj.sql`.
- **Điều kiện tiên quyết (Pre-condition):**
  - Hệ thống hoạt động bình thường.
- **Các bước thực hiện:**
  1. Gửi `POST /api/auth/register` với `email` đúng cú pháp nhưng dài > 100 ký tự (ví dụ 105 ký tự).
- **Dữ liệu đầu vào:**
  - `username = "coder_longmail"`, `email = "a" * 93 + "@example.com"` (105 ký tự), `password = "StrongPassword@123"`
- **Kết quả mong đợi (Expected Result):**
  - API trả về HTTP `422 Unprocessable Entity` hoặc `400 Bad Request` báo email vượt quá 100 ký tự.
  - Không phát sinh lỗi `500 Internal Server Error` từ SQL Server.

---

### Nhóm 3: Đăng nhập hợp lệ

#### `TC-AUTH-015` — Đăng nhập hợp lệ bằng `username` và mật khẩu đúng
- **ID:** `TC-AUTH-015`
- **Mục tiêu / Kịch bản:** Xác minh người dùng đã đăng ký có thể đăng nhập thành công bằng `username` và mật khẩu đúng, nhận được JWT hợp lệ từ Backend (`POST /api/auth/login`) và lưu phiên trên Frontend.
- **Điều kiện tiên quyết (Pre-condition):**
  - Tài khoản `coder_01` (`email: "coder01@example.com"`, `password: "StrongPassword@123"`, `role: "USER"`) đã tồn tại trong bảng `Users`.
  - Trình duyệt đang ở trạng thái chưa đăng nhập (`localStorage` không có `antoj_access_token`).
- **Các bước thực hiện:**
  1. Mở trang Đăng nhập (`/login`).
  2. Nhập `username = "coder_01"` và `password = "StrongPassword@123"`.
  3. Nhấn nút **Đăng nhập**.
  4. Kiểm tra HTTP response của `POST /api/auth/login`, nội dung `localStorage` và giao diện sau khi đăng nhập.
- **Dữ liệu đầu vào:**
  - `username`: `"coder_01"`
  - `password`: `"StrongPassword@123"`
- **Kết quả mong đợi (Expected Result):**
  - API trả về HTTP `200 OK` kèm payload chứa `access_token` (chuỗi JWT gồm 3 phần `<header>.<payload>.<signature>`), `token_type: "bearer"` (hoặc `"Bearer"`).
  - Giải mã phần payload của JWT (Base64URL) chứa các claims hợp lệ (`sub` / `user_id`, `role`, `iat`, `exp`).
  - API response **không** chứa `password_hash`.
  - Frontend lưu `antoj_access_token`, `antoj_token_type`, `antoj_auth_user` vào `localStorage`, điều hướng về `/` (`SessionStatusPage`) hiển thị thông tin `coder_01` và nút **Đăng xuất & Xóa Token**.

---

#### `TC-AUTH-016` — Đăng nhập hợp lệ bằng `email` và mật khẩu đúng
- **ID:** `TC-AUTH-016`
- **Mục tiêu / Kịch bản:** Xác minh người dùng có thể đăng nhập bằng `email` (thay cho `username`) kết hợp với mật khẩu đúng theo Acceptance Criteria của `ANTOJ-16`, nhận JWT hợp lệ và vào phiên làm việc.
- **Điều kiện tiên quyết (Pre-condition):**
  - Tài khoản `coder_01` với `email = "coder01@example.com"` và `password = "StrongPassword@123"` đã tồn tại.
  - Trình duyệt chưa đăng nhập.
- **Các bước thực hiện:**
  1. Gửi `POST /api/auth/login` với `username = "coder01@example.com"` (hoặc trường định danh theo contract BE) và `password = "StrongPassword@123"`.
  2. Thực hiện tương tự trên màn hình `/login` của Frontend: nhập `coder01@example.com` và mật khẩu rồi bấm **Đăng nhập**.
- **Dữ liệu đầu vào:**
  - Định danh (`username`/`email`): `"coder01@example.com"`
  - `password`: `"StrongPassword@123"`
- **Kết quả mong đợi (Expected Result):**
  - API `POST /api/auth/login` trả về HTTP `200 OK` và cấp JWT (`access_token`) cho đúng tài khoản `coder_01`.
  - Frontend cho phép nhập định danh dạng email ở màn hình `/login` (nếu client regex đang chặn `@` ở chế độ login thì ghi nhận bug UI cần mở rộng rule cho phép email khi login), chuyển sang trạng thái đã đăng nhập với tài khoản `coder_01`.

---

#### `TC-AUTH-017` — Giữ trạng thái đăng nhập khi reload trang
- **ID:** `TC-AUTH-017`
- **Mục tiêu / Kịch bản:** Xác minh phiên đăng nhập được duy trì liên tục khi người dùng tải lại trang (`F5` / `Ctrl+R`) hoặc mở đường dẫn ứng dụng trong tab mới cùng trình duyệt.
- **Điều kiện tiên quyết (Pre-condition):**
  - Người dùng đã đăng nhập thành công (`TC-AUTH-015` hoặc `TC-AUTH-016`).
  - `antoj_access_token` trong `localStorage` đang tồn tại hợp lệ và `exp` chưa hết hạn.
- **Các bước thực hiện:**
  1. Tại màn hình sau khi đăng nhập thành công (`/`), nhấn `F5` (hoặc `Ctrl+R`) để reload trang.
  2. Quan sát tab Network (nếu gọi `GET /api/auth/me` để đồng bộ phiên) và giao diện hiển thị.
  3. Mở một tab mới cùng trình duyệt, truy cập URL gốc của ANTOJ.
  4. Thử gọi một API yêu cầu xác thực (VD `GET /api/auth/me`) với token đã lưu.
- **Dữ liệu đầu vào:**
  - Không nhập lại thông tin; sử dụng JWT đang lưu tại `localStorage` (`Authorization: Bearer <antoj_access_token>`).
- **Kết quả mong đợi (Expected Result):**
  - Sau khi reload, UI **không** bị đẩy về trang `/login`.
  - `AuthProvider` khôi phục phiên từ `localStorage` (và nếu gọi `GET /api/auth/me`, server trả `200 OK` với thông tin `coder_01`).
  - Giao diện vẫn hiển thị trạng thái đã đăng nhập (`AC · ACTIVE SESSION`, thông tin `coder_01`, nút **Đăng xuất & Xóa Token**).

---

#### `TC-AUTH-018` — Đăng nhập thành công với tài khoản có quyền `ADMIN`
- **ID:** `TC-AUTH-018`
- **Mục tiêu / Kịch bản:** Xác minh tài khoản quản trị (`role = 'ADMIN'`) đăng nhập thành công và phản ánh đúng `role` trong JWT và phiên làm việc.
- **Điều kiện tiên quyết (Pre-condition):**
  - Có tài khoản `ADMIN` với `password_hash` bcrypt thật trong môi trường kiểm thử (ví dụ tài khoản seed `admin` / `admin@antoj.local` trong bảng `Users` đã được cập nhật hash hợp lệ).
- **Các bước thực hiện:**
  1. Mở trang Đăng nhập (`/login`) và đăng nhập bằng tài khoản `admin`.
  2. Kiểm tra JWT payload, kết quả gọi `GET /api/auth/me` và `role` hiển thị trên `SessionStatusPage`.
- **Dữ liệu đầu vào:**
  - `username`: `"admin"`
  - `password`: `"<mật_khẩu_admin_môi_trường_test>"`
- **Kết quả mong đợi (Expected Result):**
  - API trả về `200 OK` cùng `access_token`.
  - `GET /api/auth/me` và `SessionStatusPage` hiển thị `role: "ADMIN"`.

---

### Nhóm 4: Đăng nhập thất bại

#### `TC-AUTH-019` — Đăng nhập thất bại do nhập sai mật khẩu
- **ID:** `TC-AUTH-019`
- **Mục tiêu / Kịch bản:** Kiểm tra hệ thống từ chối đăng nhập khi tài khoản tồn tại nhưng mật khẩu không chính xác; trả về đúng HTTP status code và thông báo lỗi an toàn.
- **Điều kiện tiên quyết (Pre-condition):**
  - Tài khoản `coder_01` tồn tại với mật khẩu `"StrongPassword@123"`.
  - Chưa đăng nhập.
- **Các bước thực hiện:**
  1. Mở trang Đăng nhập (`/login`) hoặc gọi `POST /api/auth/login`.
  2. Nhập `username = "coder_01"` và mật khẩu sai `"WrongPass@999"`.
  3. Nhấn **Đăng nhập**.
- **Dữ liệu đầu vào:**
  ```json
  {
    "username": "coder_01",
    "password": "WrongPass@999"
  }
  ```
- **Kết quả mong đợi (Expected Result):**
  - API trả về HTTP `401 Unauthorized`.
  - Response **không** chứa `access_token` hay thông tin cá nhân của user.
  - UI hiển thị thông báo lỗi ở `StatusBanner` (tiêu đề `"Sai thông tin đăng nhập"` khi `401`) với thông điệp chung an toàn (ví dụ: `"Tên đăng nhập/email hoặc mật khẩu không chính xác"`), không tiết lộ rằng `username` tồn tại.
  - Không lưu bất kỳ token nào vào `localStorage`.

---

#### `TC-AUTH-020` — Đăng nhập thất bại do tài khoản không tồn tại
- **ID:** `TC-AUTH-020`
- **Mục tiêu / Kịch bản:** Kiểm tra hệ thống xử lý khi người dùng nhập `username` hoặc `email` chưa từng đăng ký trên hệ thống.
- **Điều kiện tiên quyết (Pre-condition):**
  - Chưa tồn tại `non_existent_user` và `ghost@example.com` trong bảng `Users`.
- **Các bước thực hiện:**
  1. Gửi `POST /api/auth/login` (và thử trên UI) với `username = "non_existent_user"` và mật khẩu bất kỳ.
  2. Gửi `POST /api/auth/login` với `username = "ghost@example.com"` và mật khẩu bất kỳ.
- **Dữ liệu đầu vào:**
  - Case A: `{"username": "non_existent_user", "password": "AnyPassword@123"}`
  - Case B: `{"username": "ghost@example.com", "password": "AnyPassword@123"}`
- **Kết quả mong đợi (Expected Result):**
  - API trả về HTTP `401 Unauthorized` (không trả `500`, khuyến nghị đồng nhất `401` thay vì `404` kèm thông báo `"User not found"` để chống user enumeration).
  - Thông báo lỗi hiển thị trên UI đồng nhất với `TC-AUTH-019`.
  - Không cấp token, ứng dụng không bị crash.

---

#### `TC-AUTH-021` — Đăng nhập thất bại do bỏ trống dữ liệu
- **ID:** `TC-AUTH-021`
- **Mục tiêu / Kịch bản:** Kiểm tra xử lý validation ở cả FE và BE khi người dùng bỏ trống `username`/`email`, bỏ trống `password`, hoặc bỏ trống cả hai trường.
- **Điều kiện tiên quyết (Pre-condition):**
  - Đang ở màn hình Đăng nhập (`/login`) hoặc sử dụng API client.
- **Các bước thực hiện:**
  1. Trên UI: Để trống cả 2 ô và bấm **Đăng nhập**; sau đó chỉ nhập `username` và để trống `password`; rồi chỉ nhập `password` và để trống `username`.
  2. Trên API: Gửi `POST /api/auth/login` với payload thiếu trường hoặc chuỗi rỗng `""`.
- **Dữ liệu đầu vào:**
  - Case A: `{"username": "", "password": ""}`
  - Case B: `{"username": "coder_01", "password": ""}`
  - Case C: `{"username": "", "password": "StrongPassword@123"}`
- **Kết quả mong đợi (Expected Result):**
  - Trên UI: Form hiển thị lỗi ngay tại các ô bị bỏ trống (`"Vui lòng nhập tên đăng nhập."`, `"Vui lòng nhập mật khẩu."`) và banner `"Dữ liệu chưa hợp lệ"`, không gửi request rác lên server.
  - Trên API: Trả về HTTP `422 Unprocessable Entity` hoặc `400 Bad Request` kèm chi tiết trường thiếu/rỗng.
  - Không cấp JWT.

---

#### `TC-AUTH-022` — Đăng nhập thất bại khi mật khẩu có khoảng trắng thừa
- **ID:** `TC-AUTH-022`
- **Mục tiêu / Kịch bản:** Đảm bảo Backend không tự động cắt khoảng trắng (`trim/strip`) mật khẩu khi xác thực vì khoảng trắng là ký tự có nghĩa trong mật khẩu.
- **Điều kiện tiên quyết (Pre-condition):**
  - Tài khoản `coder_01` có mật khẩu `"StrongPassword@123"` (không có dấu cách đầu/cuối).
- **Các bước thực hiện:**
  1. Gửi request `POST /api/auth/login` với `username = "coder_01"` và `password = " StrongPassword@123 "`.
- **Dữ liệu đầu vào:**
  ```json
  {
    "username": "coder_01",
    "password": " StrongPassword@123 "
  }
  ```
- **Kết quả mong đợi (Expected Result):**
  - API từ chối đăng nhập và trả về HTTP `401 Unauthorized`.
  - Không cấp `access_token`.

---

#### `TC-AUTH-023` — Từ chối payload SQL Injection cơ bản khi đăng nhập
- **ID:** `TC-AUTH-023`
- **Mục tiêu / Kịch bản:** Kiểm tra lớp truy vấn SQL Server (SQLAlchemy parameterized query) chống lại SQL Injection cơ bản tại luồng đăng nhập.
- **Điều kiện tiên quyết (Pre-condition):**
  - Hệ thống hoạt động bình thường.
- **Các bước thực hiện:**
  1. Gửi `POST /api/auth/login` với chuỗi SQL Injection phổ biến ở trường `username` và mật khẩu bất kỳ (cũng kiểm tra khi nhập trực tiếp trên UI).
  2. Quan sát status code, response body và dữ liệu DB.
- **Dữ liệu đầu vào:**
  - Case A: `{"username": "' OR '1'='1", "password": "' OR '1'='1"}`
  - Case B: `{"username": "admin' --", "password": "anything"}`
- **Kết quả mong đợi (Expected Result):**
  - API trả về HTTP `401 Unauthorized` (hoặc `422`).
  - Không đăng nhập được vào tài khoản `admin` hay bất kỳ tài khoản nào.
  - Không rò rỉ thông báo lỗi cú pháp SQL Server hoặc stack trace trong response.

---

### Nhóm 5: Phiên đăng nhập & Bảo mật cơ bản

#### `TC-AUTH-024` — Truy cập `/api/auth/me` khi chưa đăng nhập (thiếu token)
- **ID:** `TC-AUTH-024`
- **Mục tiêu / Kịch bản:** Xác minh endpoint lấy thông tin người dùng hiện tại `GET /api/auth/me` (và các protected endpoints khác như `POST /api/submissions`) từ chối truy cập khi request không đính kèm token xác thực.
- **Điều kiện tiên quyết (Pre-condition):**
  - Backend FastAPI đang chạy với `AUTH_DEV_FALLBACK_ENABLED=false`.
  - Request không có header `Authorization` và không có cookie phiên.
- **Các bước thực hiện:**
  1. Gửi request `GET /api/auth/me` mà không truyền header `Authorization`.
  2. Kiểm tra HTTP status code, response headers và response body.
- **Dữ liệu đầu vào:**
  - Method & Path: `GET /api/auth/me`
  - Headers: `{}` (không có `Authorization`)
- **Kết quả mong đợi (Expected Result):**
  - API trả về HTTP `401 Unauthorized` kèm header `WWW-Authenticate: Bearer`.
  - Response body trả thông báo lỗi (ví dụ `"Authentication required."`), không trả về dữ liệu người dùng.

---

#### `TC-AUTH-025` — Truy cập `/api/auth/me` với token sai định dạng hoặc bị giả mạo chữ ký
- **ID:** `TC-AUTH-025`
- **Mục tiêu / Kịch bản:** Kiểm tra Backend (`decode_hs256_jwt`) xác thực định dạng header `Bearer` và chữ ký HMAC-SHA256 bằng `JWT_SECRET_KEY`, từ chối mọi token sai cấu trúc, sai thuật toán hoặc bị chỉnh sửa payload.
- **Điều kiện tiên quyết (Pre-condition):**
  - Đã có một JWT hợp lệ của `coder_01` để tạo biến thể giả mạo.
- **Các bước thực hiện:**
  1. Gửi `GET /api/auth/me` với header `Authorization` thiếu tiền tố `Bearer` (chỉ truyền `<token>` hoặc `Basic <token>`).
  2. Gửi `GET /api/auth/me` với token chuỗi rác (`Bearer abc.def.ghi`).
  3. Giải mã payload JWT thật, sửa `role` thành `"ADMIN"` hoặc sửa `sub`/`user_id` sang ID khác (VD `1`) nhưng giữ nguyên chữ ký cũ (hoặc đổi `"alg": "none"`), rồi gửi lên `GET /api/auth/me`.
- **Dữ liệu đầu vào:**
  - Case A: `Authorization: <valid_jwt_without_bearer_prefix>`
  - Case B: `Authorization: Bearer abc.def.ghi`
  - Case C: `Authorization: Bearer <tampered_payload_jwt>`
- **Kết quả mong đợi (Expected Result):**
  - Cả 3 trường hợp đều bị từ chối với HTTP `401 Unauthorized` và header `WWW-Authenticate: Bearer` (Case A: `"Invalid Authorization header format. Expected 'Bearer <token>'."`; Case B/C: `"Invalid JWT signature"` / `"Unsupported JWT algorithm"` / `"Malformed JWT encoding"`).
  - Không cho phép leo thang quyền hay đọc thông tin tài khoản khác; không trả lỗi `500`.

---

#### `TC-AUTH-026` — Truy cập `/api/auth/me` và giao diện với token đã hết hạn (`exp`)
- **ID:** `TC-AUTH-026`
- **Mục tiêu / Kịch bản:** Xác minh Backend từ chối JWT quá hạn (`exp` <= thời điểm hiện tại) và Frontend phát hiện token hết hạn, dọn dẹp `localStorage`, điều hướng về `/login`.
- **Điều kiện tiên quyết (Pre-condition):**
  - Có một JWT ký đúng bằng `JWT_SECRET_KEY` nhưng `exp` đã nằm trong quá khứ (hoặc cấu hình TTL ngắn rồi chờ hết hạn).
- **Các bước thực hiện:**
  1. Gửi `GET /api/auth/me` trực tiếp với `Authorization: Bearer <expired_jwt>`.
  2. Trên trình duyệt, gán `<expired_jwt>` vào `localStorage["antoj_access_token"]` rồi reload trang (`F5`) hoặc kích hoạt gọi API từ UI.
- **Dữ liệu đầu vào:**
  - `Authorization: Bearer <expired_jwt>` (chữ ký hợp lệ, nhưng `exp` đã qua)
- **Kết quả mong đợi (Expected Result):**
  - API `GET /api/auth/me` trả về HTTP `401 Unauthorized` với chi tiết `"JWT token has expired"`.
  - Trên Frontend: `AuthContext` / `api.ts` phát hiện token hết hạn hoặc nhận `401`, xóa sạch `antoj_access_token`, `antoj_token_type`, `antoj_auth_user` khỏi `localStorage`, hiển thị banner cảnh báo phiên hết hạn (`"Phiên đăng nhập đã hết hạn"`) và chuyển hướng về `/login`.

---

#### `TC-AUTH-027` — Truy cập trang yêu cầu đăng nhập trên Frontend khi chưa đăng nhập
- **ID:** `TC-AUTH-027`
- **Mục tiêu / Kịch bản:** Kiểm tra cơ chế bảo vệ route (`AppRoutes` trong `App.tsx`) trên React Router: người dùng chưa đăng nhập không thể truy cập trực tiếp các trang cần xác thực qua thanh địa chỉ URL.
- **Điều kiện tiên quyết (Pre-condition):**
  - Trình duyệt ở trạng thái chưa đăng nhập (`localStorage` trống).
- **Các bước thực hiện:**
  1. Nhập trực tiếp URL `/` hoặc các route bảo vệ khác (VD `/unknown-protected-route`) vào thanh địa chỉ trình duyệt.
  2. Quan sát điều hướng và nội dung hiển thị.
- **Dữ liệu đầu vào:**
  - Điều hướng trực tiếp đến `/` khi chưa có token.
- **Kết quả mong đợi (Expected Result):**
  - Hệ thống tự động chuyển hướng (`Navigate replace`) về `/login`.
  - Không hiển thị nhấp nháy hay rò rỉ dữ liệu phiên của bất kỳ tài khoản nào.

---

#### `TC-AUTH-028` — Luồng đăng xuất (`Đăng xuất & Xóa Token`) thành công
- **ID:** `TC-AUTH-028`
- **Mục tiêu / Kịch bản:** Xác minh người dùng có thể đăng xuất chủ động trên UI; toàn bộ dữ liệu phiên bị xóa sạch phía client và giao diện trở về trạng thái khách (Guest).
- **Điều kiện tiên quyết (Pre-condition):**
  - Người dùng `coder_01` đang ở trạng thái đã đăng nhập thành công tại `/` (`SessionStatusPage`).
- **Các bước thực hiện:**
  1. Nhấn nút **Đăng xuất & Xóa Token** (hoặc nút đăng xuất trên `TopBar`).
  2. Kiểm tra DevTools (`Application -> Local Storage`).
  3. Thực hiện reload trang (`F5`).
- **Dữ liệu đầu vào:**
  - Thao tác click nút **Đăng xuất & Xóa Token**.
- **Kết quả mong đợi (Expected Result):**
  - Nếu hệ thống có gọi `POST /api/auth/logout`, request hoàn tất thành công (`200 OK` / `204 No Content`).
  - Các key `antoj_access_token`, `antoj_token_type`, `antoj_auth_user` trong `localStorage` bị xóa hoàn toàn.
  - Giao diện chuyển về `/login` (hiển thị banner xác nhận đã đăng xuất nếu có).
  - Sau khi reload trang (`F5`), người dùng vẫn ở trạng thái chưa đăng nhập tại `/login`.

---

#### `TC-AUTH-029` — Kiểm tra bảo mật phiên sau khi đăng xuất
- **ID:** `TC-AUTH-029`
- **Mục tiêu / Kịch bản:** Đảm bảo sau khi đăng xuất, người dùng không thể dùng nút Back của trình duyệt hoặc tiếp tục mở tab mới để truy cập trang bảo vệ với phiên cũ.
- **Điều kiện tiên quyết (Pre-condition):**
  - Người dùng vừa thực hiện đăng xuất thành công theo `TC-AUTH-028`.
- **Các bước thực hiện:**
  1. Sau khi đăng xuất và được đưa về `/login`, nhấn nút **Back** trên trình duyệt để quay lại `/`.
  2. Mở tab mới cùng trình duyệt truy cập `/`.
  3. (Nếu hệ thống triển khai server-side token revocation/blacklist với Redis): Gửi lại `GET /api/auth/me` với token cũ vừa đăng xuất.
- **Dữ liệu đầu vào:**
  - Thao tác nút Back trình duyệt; token cũ trước khi logout (nếu kiểm tra revoke phía server).
- **Kết quả mong đợi (Expected Result):**
  - Khi quay lại `/` hoặc reload, `AppRoutes` nhận thấy `status === 'unauthenticated'` và điều hướng ngược về `/login`, không hiển thị được `SessionStatusPage`.
  - Nếu có đồng bộ giữa nhiều tab qua `StorageEvent`, các tab khác đang mở cũng tự động đăng xuất ngay lập tức.
  - Nếu hệ thống áp dụng server-side token revocation/blacklist, request `GET /api/auth/me` dùng lại token cũ phải nhận `401 Unauthorized`.

---

#### `TC-AUTH-030` — Endpoint `GET /api/auth/me` không làm lộ `password_hash`
- **ID:** `TC-AUTH-030`
- **Mục tiêu / Kịch bản:** Xác minh phản hồi của `GET /api/auth/me` chỉ trả về các trường an toàn (`id`, `username`, `email`, `role`, `created_at`) và tuyệt đối loại bỏ `password_hash` cũng như bí mật hệ thống.
- **Điều kiện tiên quyết (Pre-condition):**
  - Đã đăng nhập thành công và có `access_token` hợp lệ của `coder_01`.
- **Các bước thực hiện:**
  1. Gửi `GET /api/auth/me` kèm header `Authorization: Bearer <access_token>`.
  2. Kiểm tra toàn bộ cấu trúc JSON trả về trong response body.
- **Dữ liệu đầu vào:**
  - Header: `Authorization: Bearer <access_token>`
- **Kết quả mong đợi (Expected Result):**
  - API trả về HTTP `200 OK` với thông tin của `coder_01` (`id`, `username`, `email`, `role`, `created_at`).
  - Trong JSON response **không** tồn tại trường `password`, `password_hash`, hay `jwt_secret_key`.

---

#### `TC-AUTH-031` — Chặn vượt xác thực `GET /api/auth/me` qua header `X-User-Id` ở môi trường chuẩn
- **ID:** `TC-AUTH-031`
- **Mục tiêu / Kịch bản:** Kiểm tra cờ bảo mật `AUTH_DEV_FALLBACK_ENABLED` trong `backend/app/core/security.py`: khi chạy ở cấu hình staging/production (`AUTH_DEV_FALLBACK_ENABLED=false`), client không thể giả mạo danh tính bằng header `X-User-Id: 1`.
- **Điều kiện tiên quyết (Pre-condition):**
  - Backend chạy với `AUTH_DEV_FALLBACK_ENABLED=false` (giá trị mặc định an toàn của hệ thống).
- **Các bước thực hiện:**
  1. Gửi `GET /api/auth/me` **không** có header `Authorization`, nhưng đính kèm header `X-User-Id: 1`.
  2. Quan sát HTTP status code và response body.
- **Dữ liệu đầu vào:**
  - Headers: `{"X-User-Id": "1"}`
- **Kết quả mong đợi (Expected Result):**
  - API từ chối với HTTP `401 Unauthorized` (`"Authentication required."`), không trả về thông tin của user `id = 1` (`admin`).
