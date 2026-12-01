# [ANTOJ-42] Bộ Test Case Luồng Xác Thực (Authentication) — User Story ANTOJ-16

- **Mã Jira QA Task:** `ANTOJ-42` — `[QA] Viết test case cho luồng xác thực`
- **User Story liên kết:** `ANTOJ-16` — `[US-01] Đăng ký và đăng nhập tài khoản hệ thống`
- **Phạm vi:** Kiểm thử chức năng & bảo mật cơ bản cho luồng Đăng ký, Đăng nhập, Quản lý phiên (JWT), Đăng xuất trên Backend (FastAPI), Frontend (React + Vite) và Database (SQL Server).
- **Tài liệu / Mã nguồn đối chiếu trong repo:**
  - `README.md` (Tech stack: FastAPI, React + Vite, SQL Server `antoj_mssql`)
  - `database/init_antoj.sql` (Bảng `Users`: `id`, `username NVARCHAR(50) UNIQUE`, `email NVARCHAR(100) UNIQUE`, `password_hash NVARCHAR(255)`, `role NVARCHAR(20) DEFAULT 'USER'`, `created_at DATETIME2`; tài khoản seed `admin` / `admin@antoj.local`)
  - `.env.example` (`JWT_SECRET_KEY`)

> **Lưu ý về endpoint & thông báo lỗi:** Trên nhánh `develop`/`main` hiện tại mới khởi tạo schema DB (`database/init_antoj.sql`), phần API/UI xác thực đang triển khai song song. Các endpoint minh họa trong bộ test case này (`/api/v1/auth/register`, `/api/v1/auth/login`, `/api/v1/auth/me`, `/api/v1/auth/logout` hoặc tương đương `/auth/*`) cần được ánh xạ đúng theo router thực tế của FastAPI khi thực thi kiểm thử.

---

## 1. Ma trận bám sát Acceptance Criteria (ANTOJ-16)

| Mã AC | Acceptance Criteria (ANTOJ-16) | Nhóm Test Case | Các Test Case bao phủ |
| :--- | :--- | :--- | :--- |
| **AC-01** | Người dùng đăng ký được tài khoản mới với dữ liệu hợp lệ; mật khẩu được băm an toàn và không lộ `password_hash` trong phản hồi. | Đăng ký hợp lệ | `TC-AUTH-001`, `TC-AUTH-002`, `TC-AUTH-003` |
| **AC-02** | Hệ thống từ chối đăng ký khi trùng `username`/`email`, thiếu trường bắt buộc, email sai định dạng, hoặc mật khẩu yếu/sai định dạng. | Đăng ký thất bại | `TC-AUTH-004` → `TC-AUTH-013` |
| **AC-03** | Người dùng đăng nhập thành công bằng `username` hoặc `email` và mật khẩu đúng, nhận JWT hợp lệ và giữ được trạng thái đăng nhập sau khi reload trang. | Đăng nhập hợp lệ | `TC-AUTH-014` → `TC-AUTH-017` |
| **AC-04** | Hệ thống xử lý đăng nhập thất bại (sai mật khẩu, không tồn tại tài khoản, bỏ trống dữ liệu) với HTTP status code và thông báo lỗi rõ ràng, an toàn. | Đăng nhập thất bại | `TC-AUTH-018` → `TC-AUTH-022` |
| **AC-05** | Kiểm soát phiên đăng nhập và bảo mật cơ bản: chặn truy cập endpoint/route yêu cầu xác thực khi thiếu token, token sai hoặc hết hạn; hỗ trợ đăng xuất sạch sẽ. | Phiên & Bảo mật cơ bản | `TC-AUTH-023` → `TC-AUTH-029` |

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
| `TC-AUTH-009` | Đăng ký thất bại | Đăng ký thất bại khi mật khẩu quá yếu / ngắn hơn độ dài tối thiểu | P0 | UI + API | AC-02 |
| `TC-AUTH-010` | Đăng ký thất bại | Đăng ký thất bại khi mật khẩu vượt quá giới hạn an toàn (VD: > 72 bytes với bcrypt) | P2 | API | AC-02 |
| `TC-AUTH-011` | Đăng ký thất bại | Đăng ký thất bại khi `email` sai định dạng | P0 | UI + API | AC-02 |
| `TC-AUTH-012` | Đăng ký thất bại | Đăng ký thất bại khi `username` sai định dạng hoặc vượt quá 50 ký tự | P1 | UI + API | AC-02 |
| `TC-AUTH-013` | Đăng ký thất bại | Đăng ký thất bại khi `email` vượt quá 100 ký tự (`NVARCHAR(100)`) | P2 | API + DB | AC-02 |
| `TC-AUTH-014` | Đăng nhập hợp lệ | Đăng nhập thành công bằng `username` và mật khẩu đúng, nhận JWT | P0 | UI + API | AC-03 |
| `TC-AUTH-015` | Đăng nhập hợp lệ | Đăng nhập thành công bằng `email` và mật khẩu đúng, nhận JWT | P0 | UI + API | AC-03 |
| `TC-AUTH-016` | Đăng nhập hợp lệ | Duy trì trạng thái đăng nhập sau khi reload trang (`F5` / `Ctrl+R`) | P0 | UI + API | AC-03 |
| `TC-AUTH-017` | Đăng nhập hợp lệ | Đăng nhập thành công với tài khoản quyền `ADMIN` và nhận đúng `role` | P1 | UI + API | AC-03 |
| `TC-AUTH-018` | Đăng nhập thất bại | Đăng nhập thất bại khi đúng tài khoản nhưng sai mật khẩu | P0 | UI + API | AC-04 |
| `TC-AUTH-019` | Đăng nhập thất bại | Đăng nhập thất bại khi `username`/`email` không tồn tại trong hệ thống | P0 | UI + API | AC-04 |
| `TC-AUTH-020` | Đăng nhập thất bại | Đăng nhập thất bại khi bỏ trống `username`/`email` hoặc `password` | P0 | UI + API | AC-04 |
| `TC-AUTH-021` | Đăng nhập thất bại | Đăng nhập thất bại khi mật khẩu chứa khoảng trắng thừa ở đầu/cuối | P2 | API | AC-04 |
| `TC-AUTH-022` | Đăng nhập thất bại | Từ chối chuỗi SQL Injection cơ bản trong biểu mẫu/API đăng nhập | P1 | UI + API + Security | AC-04 |
| `TC-AUTH-023` | Phiên & Bảo mật | Truy cập endpoint yêu cầu xác thực khi không gửi token (chưa đăng nhập) | P0 | API + Security | AC-05 |
| `TC-AUTH-024` | Phiên & Bảo mật | Truy cập endpoint yêu cầu xác thực với token sai định dạng hoặc bị chỉnh sửa chữ ký | P0 | API + Security | AC-05 |
| `TC-AUTH-025` | Phiên & Bảo mật | Truy cập endpoint yêu cầu xác thực với JWT đã hết hạn (`exp` quá hạn) | P0 | UI + API + Security | AC-05 |
| `TC-AUTH-026` | Phiên & Bảo mật | Truy cập trang bảo vệ trên Frontend khi chưa đăng nhập bị điều hướng về trang Login | P1 | UI + Security | AC-05 |
| `TC-AUTH-027` | Phiên & Bảo mật | Luồng đăng xuất (Logout) xóa phiên phía client và cập nhật UI về trạng thái khách | P0 | UI | AC-05 |
| `TC-AUTH-028` | Phiên & Bảo mật | Sau khi đăng xuất, reload hoặc dùng nút Back / gọi API không còn giữ phiên cũ | P1 | UI + API + Security | AC-05 |
| `TC-AUTH-029` | Phiên & Bảo mật | Endpoint lấy thông tin người dùng hiện tại (`/auth/me`) không làm lộ `password_hash` | P0 | API + Security | AC-01, AC-05 |

---

## 3. Chi tiết Test Cases

### Nhóm 1: Đăng ký hợp lệ

#### `TC-AUTH-001` — Đăng ký tài khoản mới thành công với đầy đủ dữ liệu hợp lệ
- **ID:** `TC-AUTH-001`
- **Mục tiêu / Kịch bản:** Xác minh người dùng mới có thể đăng ký thành công qua giao diện và API; bản ghi được tạo trong bảng `Users` với `role` mặc định `'USER'` và phản hồi không chứa `password_hash`.
- **Điều kiện tiên quyết (Pre-condition):**
  - Backend FastAPI, Frontend React và SQL Server (`antoj_mssql`) đang hoạt động.
  - Chưa tồn tại user có `username = "coder_01"` hoặc `email = "coder01@example.com"` trong bảng `Users`.
- **Các bước thực hiện:**
  1. Mở trang Đăng ký (`/register`) trên trình duyệt (hoặc gửi `POST /api/v1/auth/register`).
  2. Nhập đầy đủ `username`, `email`, `password` (và `confirm_password` nếu UI yêu cầu) với dữ liệu hợp lệ.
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
  - API trả về HTTP `201 Created` (hoặc `200 OK` theo quy ước spec) với dữ liệu người dùng mới (`id`, `username: "coder_01"`, `email: "coder01@example.com"`, `role: "USER"`, `created_at`).
  - JSON response **không** chứa trường `password` hay `password_hash`.
  - UI hiển thị thông báo đăng ký thành công và điều hướng sang trang đăng nhập (hoặc tự động đăng nhập vào hệ thống theo thiết kế).
  - Trong bảng `Users`, tồn tại đúng 1 bản ghi `username = 'coder_01'`, `role = 'USER'`, `created_at` khác `NULL`.

---

#### `TC-AUTH-002` — Xác minh băm mật khẩu (Password Hashing) và không lộ `password_hash`
- **ID:** `TC-AUTH-002`
- **Mục tiêu / Kịch bản:** Đảm bảo mật khẩu người dùng luôn được băm bằng thuật toán an toàn (như bcrypt `$2b$...`) với salt ngẫu nhiên trước khi lưu vào DB, và `password_hash` không bị rò rỉ ra bất kỳ phản hồi API hay giao diện nào.
- **Điều kiện tiên quyết (Pre-condition):**
  - Hệ thống hoạt động bình thường.
  - Có quyền truy vấn đọc bảng `Users` trong SQL Server để đối chiếu dữ liệu lưu trữ.
- **Các bước thực hiện:**
  1. Đăng ký tài khoản thứ nhất (`coder_hash_1`) với mật khẩu `SamePass@2026`.
  2. Đăng ký tài khoản thứ hai (`coder_hash_2`) với **cùng** mật khẩu `SamePass@2026`.
  3. Kiểm tra response body của cả 2 request đăng ký.
  4. Thực hiện `SELECT username, password_hash FROM Users WHERE username IN ('coder_hash_1', 'coder_hash_2')`.
- **Dữ liệu đầu vào:**
  - User 1: `username = "coder_hash_1"`, `email = "hash1@example.com"`, `password = "SamePass@2026"`
  - User 2: `username = "coder_hash_2"`, `email = "hash2@example.com"`, `password = "SamePass@2026"`
- **Kết quả mong đợi (Expected Result):**
  - Giá trị `password_hash` trong DB **không** bằng `"SamePass@2026"` (không lưu plaintext).
  - `password_hash` có định dạng hash chuẩn (ví dụ tiền tố `$2b$` / `$2a$` của bcrypt, độ dài phù hợp `NVARCHAR(255)`).
  - `password_hash` của `coder_hash_1` và `coder_hash_2` **khác nhau** (chứng tỏ có sử dụng salt ngẫu nhiên).
  - Response API đăng ký không chứa key `password_hash`.

---

#### `TC-AUTH-003` — Chặn leo thang đặc quyền (`role = 'ADMIN'`) khi đăng ký công khai
- **ID:** `TC-AUTH-003`
- **Mục tiêu / Kịch bản:** Kiểm tra bảo mật Mass Assignment: người dùng không thể tự cấp quyền `ADMIN` bằng cách chèn thêm trường `"role": "ADMIN"` vào payload API đăng ký.
- **Điều kiện tiên quyết (Pre-condition):**
  - Chưa có user `attacker_user` trong DB.
  - Có công cụ gửi HTTP request trực tiếp (Postman, curl, hoặc pytest).
- **Các bước thực hiện:**
  1. Gửi request `POST /api/v1/auth/register` kèm thêm trường `"role": "ADMIN"` trong JSON body.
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
  - Nếu request được chấp nhận (`201 Created`), trường `role` trong response và trong bảng `Users` **bắt buộc vẫn là `'USER'`** (schema Pydantic/BE bỏ qua trường `role` từ client).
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
  1. Mở trang Đăng ký (hoặc gọi `POST /api/v1/auth/register`).
  2. Nhập `username` trùng với tài khoản đã có (`"admin"`), nhưng sử dụng `email` mới hoàn toàn.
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
  - API trả về HTTP `409 Conflict` hoặc `400 Bad Request` (không trả `500 Internal Server Error`).
  - Response và UI hiển thị thông báo lỗi rõ ràng (ví dụ: `"Tên đăng nhập đã tồn tại"`).
  - Không có bản ghi mới nào được thêm vào bảng `Users`; tài khoản `admin` cũ không bị ghi đè.

---

#### `TC-AUTH-005` — Đăng ký thất bại do trùng `username` khác chữ hoa/chữ thường
- **ID:** `TC-AUTH-005`
- **Mục tiêu / Kịch bản:** Xác minh hệ thống không cho phép tạo tài khoản trùng `username` chỉ khác chữ hoa/thường (ví dụ `Admin` hoặc `ADMIN` khi đã có `admin`).
- **Điều kiện tiên quyết (Pre-condition):**
  - Tài khoản `username = "admin"` đã tồn tại trong bảng `Users`.
- **Các bước thực hiện:**
  1. Gửi request `POST /api/v1/auth/register` với `username = "Admin"` và email chưa tồn tại.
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
  - Không tạo bản ghi mới tránh gây nhầm lẫn danh tính trên hệ thống (SQL Server mặc định case-insensitive `CI` cũng chặn trùng ở tầng DB và BE không làm phát sinh lỗi `500`).

---

#### `TC-AUTH-006` — Đăng ký thất bại do trùng `email` đã tồn tại
- **ID:** `TC-AUTH-006`
- **Mục tiêu / Kịch bản:** Xác minh hệ thống từ chối tạo tài khoản mới khi `email` đã được đăng ký trước đó (`UNIQUE` constraint trên cột `email`).
- **Điều kiện tiên quyết (Pre-condition):**
  - Tài khoản có `email = "admin@antoj.local"` đã tồn tại trong bảng `Users`.
- **Các bước thực hiện:**
  1. Mở trang Đăng ký (hoặc gọi `POST /api/v1/auth/register`).
  2. Nhập `username` mới chưa tồn tại, nhưng nhập `email = "admin@antoj.local"`.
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
  1. Lần lượt gửi 3 request `POST /api/v1/auth/register`, mỗi lần lược bỏ 1 key (`username`, `email`, hoặc `password`).
  2. Trên UI, bỏ trống lần lượt từng ô nhập và bấm **Đăng ký**.
- **Dữ liệu đầu vào:**
  - Case A (thiếu `username`): `{"email": "a@example.com", "password": "StrongPassword@123"}`
  - Case B (thiếu `email`): `{"username": "coder_03", "password": "StrongPassword@123"}`
  - Case C (thiếu `password`): `{"username": "coder_03", "email": "a@example.com"}`
- **Kết quả mong đợi (Expected Result):**
  - Trên UI: Form ngăn gửi hoặc hiển thị lỗi validation ngay dưới trường bị thiếu.
  - Trên API: Trả về HTTP `422 Unprocessable Entity` (chuẩn Pydantic/FastAPI) hoặc `400 Bad Request`, nêu rõ tên trường bị thiếu (`Field required`).
  - Không tạo bản ghi trong DB.

---

#### `TC-AUTH-008` — Đăng ký thất bại khi các trường bắt buộc là chuỗi rỗng hoặc toàn khoảng trắng
- **ID:** `TC-AUTH-008`
- **Mục tiêu / Kịch bản:** Đảm bảo dữ liệu đầu vào rỗng (`""`) hoặc chỉ gồm dấu cách (`"   "`) không vượt qua validation.
- **Điều kiện tiên quyết (Pre-condition):**
  - Hệ thống hoạt động bình thường.
- **Các bước thực hiện:**
  1. Nhập hoặc gửi payload có `username`, `email`, hoặc `password` là `""` hoặc `"     "`.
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
  - UI chặn submit và hiển thị thông báo không được để trống.
  - API trả về HTTP `422 Unprocessable Entity` hoặc `400 Bad Request`.
  - Không tạo bản ghi chứa giá trị rỗng/khoảng trắng trong bảng `Users`.

---

#### `TC-AUTH-009` — Đăng ký thất bại do mật khẩu quá yếu / không đạt độ dài tối thiểu
- **ID:** `TC-AUTH-009`
- **Mục tiêu / Kịch bản:** Xác minh hệ thống từ chối các mật khẩu quá ngắn hoặc quá đơn giản theo chính sách bảo mật (tối thiểu 6–8 ký tự tùy cấu hình BE/FE).
- **Điều kiện tiên quyết (Pre-condition):**
  - Hệ thống hoạt động bình thường.
- **Các bước thực hiện:**
  1. Mở trang Đăng ký (hoặc gọi `POST /api/v1/auth/register`).
  2. Nhập `username` và `email` hợp lệ.
  3. Nhập lần lượt mật khẩu quá ngắn (`"123"`, `"abc12"`) và mật khẩu yếu không đạt yêu cầu độ phức tạp (nếu BE/FE áp dụng rule chữ hoa/chữ thường/số).
  4. Nhấn **Đăng ký**.
- **Dữ liệu đầu vào:**
  - Case A: `password = "123"`
  - Case B: `password = "12345"`
  - Case C: `password = "password"` (nếu hệ thống yêu cầu có chữ hoa/số/ký tự đặc biệt)
- **Kết quả mong đợi (Expected Result):**
  - UI hiển thị thông báo lỗi cụ thể về yêu cầu độ dài/độ mạnh mật khẩu.
  - API trả về HTTP `422 Unprocessable Entity` hoặc `400 Bad Request`.
  - Tài khoản không được tạo trong bảng `Users`.

---

#### `TC-AUTH-010` — Đăng ký thất bại do mật khẩu vượt quá giới hạn an toàn
- **ID:** `TC-AUTH-010`
- **Mục tiêu / Kịch bản:** Kiểm tra hành vi khi mật khẩu dài bất thường (ví dụ > 72 bytes — giới hạn đầu vào của thuật toán bcrypt, hoặc > 128 ký tự) để tránh lỗi `500` hoặc bị cắt cụt âm thầm.
- **Điều kiện tiên quyết (Pre-condition):**
  - Hệ thống hoạt động bình thường.
- **Các bước thực hiện:**
  1. Gửi `POST /api/v1/auth/register` với `username`, `email` hợp lệ và `password` dài 200 ký tự.
  2. Quan sát HTTP status code và thông báo trả về.
- **Dữ liệu đầu vào:**
  - `username = "coder_longpass"`, `email = "longpass@example.com"`, `password = "A1@" + "a" * 197` (200 ký tự)
- **Kết quả mong đợi (Expected Result):**
  - API trả về HTTP `422 Unprocessable Entity` hoặc `400 Bad Request` báo mật khẩu vượt độ dài tối đa cho phép (hoặc nếu hệ thống hỗ trợ pre-hash SHA-256 trước bcrypt thì xử lý thành công ổn định, **tuyệt đối không** trả `500 Internal Server Error`).

---

#### `TC-AUTH-011` — Đăng ký thất bại do `email` sai định dạng
- **ID:** `TC-AUTH-011`
- **Mục tiêu / Kịch bản:** Xác minh validation định dạng email chuẩn (có `@`, tên miền hợp lệ, không chứa khoảng trắng) ở cả Frontend và Backend.
- **Điều kiện tiên quyết (Pre-condition):**
  - Hệ thống hoạt động bình thường.
- **Các bước thực hiện:**
  1. Thử đăng ký lần lượt với các chuỗi email sai định dạng trên UI và qua API `POST /api/v1/auth/register`.
- **Dữ liệu đầu vào:**
  - `"plainaddress"`
  - `"coder@"`
  - `"@antoj.local"`
  - `"coder@domain"`
  - `"coder name@example.com"`
- **Kết quả mong đợi (Expected Result):**
  - UI hiển thị lỗi định dạng email không hợp lệ (ví dụ: `"Email không đúng định dạng"`).
  - API trả về HTTP `422 Unprocessable Entity` hoặc `400 Bad Request`.
  - Không tạo tài khoản trong DB.

---

#### `TC-AUTH-012` — Đăng ký thất bại do `username` sai định dạng hoặc vượt quá 50 ký tự
- **ID:** `TC-AUTH-012`
- **Mục tiêu / Kịch bản:** Kiểm tra ràng buộc `username NVARCHAR(50)` trong `database/init_antoj.sql` và quy tắc ký tự hợp lệ của `username`.
- **Điều kiện tiên quyết (Pre-condition):**
  - Hệ thống hoạt động bình thường.
- **Các bước thực hiện:**
  1. Gửi request đăng ký với `username` có độ dài 51 ký tự.
  2. Gửi request đăng ký với `username` chứa khoảng trắng hoặc ký tự đặc biệt không hợp lệ (ví dụ `"coder 01"`, `"user<>!@#"`).
- **Dữ liệu đầu vào:**
  - Case A: `username = "u" * 51` (51 ký tự), `email = "len51@example.com"`, `password = "StrongPassword@123"`
  - Case B: `username = "coder 01"`, `email = "space@example.com"`, `password = "StrongPassword@123"`
  - Case C: `username = "user<script>"`, `email = "xss@example.com"`, `password = "StrongPassword@123"`
- **Kết quả mong đợi (Expected Result):**
  - API trả về HTTP `422 Unprocessable Entity` hoặc `400 Bad Request` (không để lọt xuống SQL Server gây lỗi truncation `500`).
  - UI hiển thị lỗi validation tương ứng; không có tài khoản nào được tạo.

---

#### `TC-AUTH-013` — Đăng ký thất bại do `email` vượt quá 100 ký tự
- **ID:** `TC-AUTH-013`
- **Mục tiêu / Kịch bản:** Kiểm tra ranh giới cột `email NVARCHAR(100)` trong `database/init_antoj.sql`.
- **Điều kiện tiên quyết (Pre-condition):**
  - Hệ thống hoạt động bình thường.
- **Các bước thực hiện:**
  1. Gửi `POST /api/v1/auth/register` với `email` đúng cú pháp nhưng dài > 100 ký tự (ví dụ 105 ký tự).
- **Dữ liệu đầu vào:**
  - `username = "coder_longmail"`, `email = "a" * 93 + "@example.com"` (105 ký tự), `password = "StrongPassword@123"`
- **Kết quả mong đợi (Expected Result):**
  - API trả về HTTP `422 Unprocessable Entity` hoặc `400 Bad Request` báo email vượt quá 100 ký tự.
  - Không phát sinh lỗi `500 Internal Server Error` từ SQL Server.

---

### Nhóm 3: Đăng nhập hợp lệ

#### `TC-AUTH-014` — Đăng nhập hợp lệ bằng `username` và mật khẩu đúng
- **ID:** `TC-AUTH-014`
- **Mục tiêu / Kịch bản:** Xác minh người dùng đã đăng ký có thể đăng nhập thành công bằng `username` và mật khẩu đúng, nhận được JWT hợp lệ từ Backend và được cập nhật trạng thái đã đăng nhập trên Frontend.
- **Điều kiện tiên quyết (Pre-condition):**
  - Tài khoản `coder_01` (`email: "coder01@example.com"`, `password: "StrongPassword@123"`, `role: "USER"`) đã tồn tại trong bảng `Users`.
  - Trình duyệt đang ở trạng thái chưa đăng nhập (không có token).
- **Các bước thực hiện:**
  1. Mở trang Đăng nhập (`/login`).
  2. Nhập `username = "coder_01"` và `password = "StrongPassword@123"`.
  3. Nhấn nút **Đăng nhập**.
  4. Kiểm tra HTTP response của API đăng nhập, JWT lưu trên trình duyệt và giao diện sau khi đăng nhập.
- **Dữ liệu đầu vào:**
  - `username` (hoặc trường định danh): `"coder_01"`
  - `password`: `"StrongPassword@123"`
- **Kết quả mong đợi (Expected Result):**
  - API đăng nhập trả về HTTP `200 OK` kèm payload chứa JWT (`access_token` khác rỗng, `token_type: "bearer"`).
  - Giải mã phần payload của JWT (Base64) chứa thông tin định danh hợp lệ (như `sub` / `user_id` / `role`) và thời hạn `exp`.
  - API response **không** chứa `password_hash`.
  - Frontend lưu token (hoặc nhận `HttpOnly` cookie), điều hướng vào trang chính/dashboard và hiển thị tên người dùng `coder_01` cùng nút Đăng xuất.

---

#### `TC-AUTH-015` — Đăng nhập hợp lệ bằng `email` và mật khẩu đúng
- **ID:** `TC-AUTH-015`
- **Mục tiêu / Kịch bản:** Xác minh người dùng có thể đăng nhập bằng `email` (thay cho `username`) kết hợp với mật khẩu đúng và nhận JWT hợp lệ.
- **Điều kiện tiên quyết (Pre-condition):**
  - Tài khoản `coder_01` với `email = "coder01@example.com"` và `password = "StrongPassword@123"` đã tồn tại.
  - Chưa đăng nhập trên trình duyệt.
- **Các bước thực hiện:**
  1. Mở trang Đăng nhập (`/login`).
  2. Nhập `coder01@example.com` vào ô `username/email` và `StrongPassword@123` vào ô mật khẩu.
  3. Nhấn nút **Đăng nhập**.
- **Dữ liệu đầu vào:**
  - Định danh (`username`/`email`): `"coder01@example.com"`
  - `password`: `"StrongPassword@123"`
- **Kết quả mong đợi (Expected Result):**
  - API đăng nhập trả về HTTP `200 OK` và cấp JWT (`access_token`) cho đúng tài khoản `coder_01`.
  - Giao diện chuyển sang trạng thái đã đăng nhập với thông tin tài khoản `coder_01`.

---

#### `TC-AUTH-016` — Giữ trạng thái đăng nhập khi reload trang
- **ID:** `TC-AUTH-016`
- **Mục tiêu / Kịch bản:** Xác minh phiên đăng nhập được duy trì liên tục khi người dùng tải lại trang (`F5` / `Ctrl+R`) hoặc mở đường dẫn ứng dụng trong tab mới cùng trình duyệt.
- **Điều kiện tiên quyết (Pre-condition):**
  - Người dùng đã đăng nhập thành công (`TC-AUTH-014` hoặc `TC-AUTH-015`).
  - Token/cookie phiên đang tồn tại hợp lệ và chưa hết hạn.
- **Các bước thực hiện:**
  1. Tại màn hình sau khi đăng nhập thành công, nhấn `F5` (hoặc `Ctrl+R`) để reload trang.
  2. Quan sát tab Network (request đến `/api/v1/auth/me` hoặc API xác thực phiên) và giao diện hiển thị.
  3. Đóng tab hoặc mở thêm tab mới truy cập vào URL trang chủ của ANTOJ (nếu dùng `localStorage` hoặc persistent cookie).
- **Dữ liệu đầu vào:**
  - Không nhập lại thông tin; sử dụng JWT đang lưu tại client (`Authorization: Bearer <access_token>` hoặc cookie phiên).
- **Kết quả mong đợi (Expected Result):**
  - Sau khi reload, UI **không** bị đưa về trang `/login`.
  - Trình duyệt gửi kèm token/cookie hợp lệ, endpoint `/auth/me` trả về `200 OK` với thông tin `coder_01`.
  - Thanh điều hướng vẫn hiển thị trạng thái đã đăng nhập (`coder_01`, nút Đăng xuất) và truy cập được các chức năng của user.

---

#### `TC-AUTH-017` — Đăng nhập thành công với tài khoản có quyền `ADMIN`
- **ID:** `TC-AUTH-017`
- **Mục tiêu / Kịch bản:** Xác minh tài khoản quản trị (`role = 'ADMIN'`) đăng nhập thành công và phản ánh đúng `role` trong phiên làm việc.
- **Điều kiện tiên quyết (Pre-condition):**
  - Có tài khoản `ADMIN` với `password_hash` hợp lệ trong môi trường kiểm thử (ví dụ cập nhật hash bcrypt thật cho tài khoản seed `admin` / `admin@antoj.local` trong `Users`).
- **Các bước thực hiện:**
  1. Mở trang Đăng nhập và đăng nhập bằng tài khoản `admin`.
  2. Kiểm tra JWT / kết quả gọi `/auth/me` và quyền hiển thị trên UI.
- **Dữ liệu đầu vào:**
  - `username`: `"admin"`
  - `password`: `"<mật_khẩu_admin_môi_trường_test>"`
- **Kết quả mong đợi (Expected Result):**
  - API trả về `200 OK` cùng `access_token`.
  - Thông tin phiên trả về `role: "ADMIN"`.
  - Giao diện hiển thị đúng trạng thái đăng nhập của quản trị viên.

---

### Nhóm 4: Đăng nhập thất bại

#### `TC-AUTH-018` — Đăng nhập thất bại do nhập sai mật khẩu
- **ID:** `TC-AUTH-018`
- **Mục tiêu / Kịch bản:** Kiểm tra hệ thống từ chối đăng nhập khi tài khoản tồn tại nhưng mật khẩu không chính xác; trả về đúng HTTP status code và thông báo lỗi an toàn.
- **Điều kiện tiên quyết (Pre-condition):**
  - Tài khoản `coder_01` tồn tại với mật khẩu `"StrongPassword@123"`.
  - Chưa đăng nhập.
- **Các bước thực hiện:**
  1. Mở trang Đăng nhập (`/login`) hoặc gọi API đăng nhập.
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
  - UI hiển thị thông báo lỗi chung an toàn (ví dụ: `"Tên đăng nhập/email hoặc mật khẩu không chính xác"`), không tiết lộ rằng `username` tồn tại và chỉ sai mật khẩu.
  - Không lưu bất kỳ token nào vào `localStorage`/`cookie`.

---

#### `TC-AUTH-019` — Đăng nhập thất bại do tài khoản không tồn tại
- **ID:** `TC-AUTH-019`
- **Mục tiêu / Kịch bản:** Kiểm tra hệ thống xử lý khi người dùng nhập `username` hoặc `email` chưa từng đăng ký trên hệ thống.
- **Điều kiện tiên quyết (Pre-condition):**
  - Chưa tồn tại `non_existent_user` và `ghost@example.com` trong bảng `Users`.
- **Các bước thực hiện:**
  1. Thử đăng nhập với `username = "non_existent_user"` và mật khẩu bất kỳ.
  2. Thử đăng nhập với `email = "ghost@example.com"` và mật khẩu bất kỳ.
- **Dữ liệu đầu vào:**
  - Case A: `{"username": "non_existent_user", "password": "AnyPassword@123"}`
  - Case B: `{"username": "ghost@example.com", "password": "AnyPassword@123"}`
- **Kết quả mong đợi (Expected Result):**
  - API trả về HTTP `401 Unauthorized` (không trả `500`, khuyến nghị không trả `404` kèm thông báo `"User not found"` để tránh user enumeration).
  - Thông báo lỗi hiển thị trên UI đồng nhất với `TC-AUTH-018` (`"Tên đăng nhập/email hoặc mật khẩu không chính xác"`).
  - Không cấp token, ứng dụng không bị crash.

---

#### `TC-AUTH-020` — Đăng nhập thất bại do bỏ trống dữ liệu
- **ID:** `TC-AUTH-020`
- **Mục tiêu / Kịch bản:** Kiểm tra xử lý validation ở cả FE và BE khi người dùng bỏ trống `username`/`email`, bỏ trống `password`, hoặc bỏ trống cả hai trường.
- **Điều kiện tiên quyết (Pre-condition):**
  - Đang ở màn hình Đăng nhập (`/login`) hoặc sử dụng API client.
- **Các bước thực hiện:**
  1. Trên UI: Để trống cả 2 ô và bấm **Đăng nhập**; sau đó chỉ nhập `username` và để trống `password`; rồi chỉ nhập `password` và để trống `username`.
  2. Trên API: Gửi `POST /api/v1/auth/login` với payload thiếu trường hoặc chuỗi rỗng `""`.
- **Dữ liệu đầu vào:**
  - Case A: `{"username": "", "password": ""}`
  - Case B: `{"username": "coder_01", "password": ""}`
  - Case C: `{"username": "", "password": "StrongPassword@123"}`
- **Kết quả mong đợi (Expected Result):**
  - Trên UI: Form hiển thị cảnh báo lỗi ngay tại các ô bị bỏ trống (ví dụ `"Vui lòng nhập tên đăng nhập/email"`, `"Vui lòng nhập mật khẩu"`) và không gửi request rác lên server.
  - Trên API: Trả về HTTP `422 Unprocessable Entity` hoặc `400 Bad Request` kèm chi tiết trường thiếu/rỗng.
  - Không cấp JWT.

---

#### `TC-AUTH-021` — Đăng nhập thất bại khi mật khẩu có khoảng trắng thừa
- **ID:** `TC-AUTH-021`
- **Mục tiêu / Kịch bản:** Đảm bảo Backend không tự động cắt khoảng trắng (`trim/strip`) mật khẩu khi xác thực vì khoảng trắng là ký tự hợp lệ của mật khẩu.
- **Điều kiện tiên quyết (Pre-condition):**
  - Tài khoản `coder_01` có mật khẩu `"StrongPassword@123"` (không có dấu cách đầu/cuối).
- **Các bước thực hiện:**
  1. Gửi request đăng nhập với `username = "coder_01"` và `password = " StrongPassword@123 "`.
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

#### `TC-AUTH-022` — Từ chối payload SQL Injection cơ bản khi đăng nhập
- **ID:** `TC-AUTH-022`
- **Mục tiêu / Kịch bản:** Kiểm tra lớp truy vấn SQL Server (SQLAlchemy/pyodbc parameterized query) chống lại SQL Injection cơ bản tại luồng đăng nhập.
- **Điều kiện tiên quyết (Pre-condition):**
  - Hệ thống hoạt động bình thường.
- **Các bước thực hiện:**
  1. Nhập chuỗi SQL Injection phổ biến vào ô `username` và mật khẩu bất kỳ trên UI hoặc gửi qua API.
  2. Quan sát status code, response body và dữ liệu DB.
- **Dữ liệu đầu vào:**
  - Case A: `{"username": "' OR '1'='1", "password": "' OR '1'='1"}`
  - Case B: `{"username": "admin' --", "password": "anything"}`
- **Kết quả mong đợi (Expected Result):**
  - API trả về HTTP `401 Unauthorized` (hoặc `422`).
  - Không đăng nhập được vào tài khoản `admin` hay bất kỳ tài khoản nào.
  - Không rò rỉ thông báo lỗi cú pháp SQL Server / stack trace trong response.

---

### Nhóm 5: Phiên đăng nhập & Bảo mật cơ bản

#### `TC-AUTH-023` — Truy cập endpoint yêu cầu xác thực khi chưa đăng nhập (thiếu token)
- **ID:** `TC-AUTH-023`
- **Mục tiêu / Kịch bản:** Xác minh các endpoint bảo vệ (protected endpoints như `GET /api/v1/auth/me` hoặc endpoint nộp bài) từ chối truy cập khi request không đính kèm token xác thực.
- **Điều kiện tiên quyết (Pre-condition):**
  - Backend FastAPI đang chạy.
  - Request không có header `Authorization` và không có cookie phiên.
- **Các bước thực hiện:**
  1. Gửi request `GET /api/v1/auth/me` (và thử thêm 1 endpoint yêu cầu đăng nhập khác như `POST /api/v1/submissions`) mà không truyền header `Authorization`.
  2. Kiểm tra HTTP status code và response body.
- **Dữ liệu đầu vào:**
  - Headers: `{}` (không có `Authorization`)
- **Kết quả mong đợi (Expected Result):**
  - API trả về HTTP `401 Unauthorized` (kèm header `WWW-Authenticate: Bearer` theo chuẩn FastAPI OAuth2/JWT).
  - Không trả về dữ liệu người dùng hoặc thực thi hành động nghiệp vụ.

---

#### `TC-AUTH-024` — Truy cập endpoint yêu cầu xác thực với token sai định dạng hoặc bị giả mạo
- **ID:** `TC-AUTH-024`
- **Mục tiêu / Kịch bản:** Kiểm tra Backend xác thực chữ ký JWT bằng `JWT_SECRET_KEY` và từ chối mọi token sai cấu trúc hoặc bị chỉnh sửa payload.
- **Điều kiện tiên quyết (Pre-condition):**
  - Đã có một JWT hợp lệ của `coder_01` để tạo biến thể giả mạo.
- **Các bước thực hiện:**
  1. Gửi `GET /api/v1/auth/me` với header `Authorization` thiếu tiền tố `Bearer` (chỉ truyền `<token>`).
  2. Gửi `GET /api/v1/auth/me` với token chuỗi rác (`Bearer invalid.token.string`).
  3. Giải mã payload JWT thật, sửa `role` thành `"ADMIN"` hoặc sửa `sub` sang user khác nhưng giữ nguyên chữ ký (hoặc ký bằng secret giả), rồi gửi lên `/auth/me`.
- **Dữ liệu đầu vào:**
  - Case A: `Authorization: <valid_jwt_without_bearer_prefix>`
  - Case B: `Authorization: Bearer abc.def.ghi`
  - Case C: `Authorization: Bearer <tampered_payload_jwt>`
- **Kết quả mong đợi (Expected Result):**
  - Cả 3 trường hợp đều bị từ chối với HTTP `401 Unauthorized`.
  - Không cho phép leo thang quyền hay đọc thông tin tài khoản khác; không trả lỗi `500`.

---

#### `TC-AUTH-025` — Truy cập endpoint yêu cầu xác thực với token đã hết hạn (`exp`)
- **ID:** `TC-AUTH-025`
- **Mục tiêu / Kịch bản:** Xác minh Backend từ chối JWT quá hạn (`exp` < thời điểm hiện tại) và Frontend xử lý dọn dẹp phiên cũ, điều hướng về màn hình đăng nhập.
- **Điều kiện tiên quyết (Pre-condition):**
  - Có một JWT hợp lệ chữ ký nhưng đã hết thời gian sống (`exp` trong quá khứ), hoặc cấu hình TTL ngắn trong môi trường test rồi chờ hết hạn.
- **Các bước thực hiện:**
  1. Gửi `GET /api/v1/auth/me` trực tiếp với `Authorization: Bearer <expired_jwt>`.
  2. Trên trình duyệt đang lưu `<expired_jwt>`, reload trang hoặc thực hiện thao tác gọi API yêu cầu đăng nhập.
- **Dữ liệu đầu vào:**
  - `Authorization: Bearer <expired_jwt>` (chữ ký đúng `JWT_SECRET_KEY`, nhưng `exp` đã qua)
- **Kết quả mong đợi (Expected Result):**
  - API trả về HTTP `401 Unauthorized` với thông báo token không hợp lệ / đã hết hạn.
  - Trên Frontend: interceptor/auth context phát hiện `401`, xóa token hết hạn khỏi bộ nhớ client, hiển thị thông báo phiên đã hết hạn (nếu có) và điều hướng người dùng về trang `/login`.

---

#### `TC-AUTH-026` — Truy cập trang yêu cầu đăng nhập trên Frontend khi chưa đăng nhập
- **ID:** `TC-AUTH-026`
- **Mục tiêu / Kịch bản:** Kiểm tra cơ chế Protected Route trên React Router: người dùng chưa đăng nhập không thể truy cập trực tiếp các trang cần xác thực qua thanh địa chỉ URL.
- **Điều kiện tiên quyết (Pre-condition):**
  - Trình duyệt ở trạng thái chưa đăng nhập (không có token trong `localStorage`/`sessionStorage`/`cookie`).
- **Các bước thực hiện:**
  1. Nhập trực tiếp URL của trang yêu cầu đăng nhập (ví dụ `/profile`, `/submissions/new`, hoặc trang dashboard cá nhân) vào thanh địa chỉ trình duyệt.
  2. Quan sát điều hướng và nội dung hiển thị.
- **Dữ liệu đầu vào:**
  - Điều hướng trực tiếp đến protected route trên Frontend.
- **Kết quả mong đợi (Expected Result):**
  - Hệ thống tự động chuyển hướng (redirect) về trang `/login`.
  - Không hiển thị nhấp nháy hay rò rỉ dữ liệu cá nhân của bất kỳ tài khoản nào.

---

#### `TC-AUTH-027` — Luồng đăng xuất (Logout) thành công
- **ID:** `TC-AUTH-027`
- **Mục tiêu / Kịch bản:** Xác minh người dùng có thể đăng xuất chủ động; phiên đăng nhập bị xóa sạch phía client và giao diện trở về trạng thái khách (Guest).
- **Điều kiện tiên quyết (Pre-condition):**
  - Người dùng `coder_01` đang ở trạng thái đã đăng nhập thành công.
- **Các bước thực hiện:**
  1. Nhấn nút **Đăng xuất** (Logout) trên thanh điều hướng / menu tài khoản.
  2. Kiểm tra DevTools (`Application -> Local Storage / Session Storage / Cookies`).
  3. Thực hiện reload trang (`F5`).
- **Dữ liệu đầu vào:**
  - Thao tác click nút **Đăng xuất**.
- **Kết quả mong đợi (Expected Result):**
  - Nếu hệ thống có API `POST /api/v1/auth/logout`, request trả về `200 OK` / `204 No Content`.
  - Token lưu tại `localStorage` / `sessionStorage` / cookie phiên bị xóa hoàn toàn.
  - Giao diện chuyển về trạng thái chưa đăng nhập (hiển thị nút **Đăng nhập** / **Đăng ký** hoặc redirect về `/login`).
  - Sau khi reload trang (`F5`), người dùng vẫn ở trạng thái chưa đăng nhập.

---

#### `TC-AUTH-028` — Kiểm tra bảo mật phiên sau khi đăng xuất
- **ID:** `TC-AUTH-028`
- **Mục tiêu / Kịch bản:** Đảm bảo sau khi đăng xuất, người dùng không thể dùng nút Back của trình duyệt hoặc tiếp tục gửi request với phiên đã kết thúc để truy cập tài nguyên bảo vệ.
- **Điều kiện tiên quyết (Pre-condition):**
  - Người dùng vừa thực hiện đăng xuất thành công theo `TC-AUTH-027`.
- **Các bước thực hiện:**
  1. Sau khi đăng xuất, nhấn nút **Back** trên trình duyệt để quay lại trang bảo vệ vừa xem trước đó (nếu có).
  2. Mở tab mới hoặc thực hiện thao tác yêu cầu xác thực trên UI.
  3. (Nếu hệ thống có cơ chế revoke/blacklist token phía server với Redis): Gửi lại `GET /api/v1/auth/me` với token cũ vừa đăng xuất.
- **Dữ liệu đầu vào:**
  - Thao tác nút Back trình duyệt; token cũ trước khi logout (nếu kiểm tra revoke phía server).
- **Kết quả mong đợi (Expected Result):**
  - Khi quay lại trang bảo vệ hoặc reload, Protected Route vẫn chặn và điều hướng về `/login` (không gọi được dữ liệu bảo vệ).
  - Nếu hệ thống áp dụng server-side token revocation/cookie session, request dùng lại token/session cũ phải nhận `401 Unauthorized`.

---

#### `TC-AUTH-029` — Endpoint thông tin phiên (`/auth/me`) không làm lộ `password_hash`
- **ID:** `TC-AUTH-029`
- **Mục tiêu / Kịch bản:** Xác minh toàn bộ phản hồi API liên quan đến tài khoản đang đăng nhập chỉ trả về các trường an toàn (`id`, `username`, `email`, `role`, `created_at`) và tuyệt đối loại bỏ `password_hash`.
- **Điều kiện tiên quyết (Pre-condition):**
  - Đã đăng nhập thành công và có `access_token` hợp lệ của `coder_01`.
- **Các bước thực hiện:**
  1. Gửi `GET /api/v1/auth/me` kèm header `Authorization: Bearer <access_token>`.
  2. Kiểm tra toàn bộ cấu trúc JSON trả về trong response body.
- **Dữ liệu đầu vào:**
  - Header: `Authorization: Bearer <access_token>`
- **Kết quả mong đợi (Expected Result):**
  - API trả về HTTP `200 OK` với thông tin của `coder_01` (`id`, `username`, `email`, `role`, `created_at`).
  - Trong JSON response **không** tồn tại trường `password`, `password_hash`, hay `JWT_SECRET_KEY`.
