# ANTOJ — Hệ thống đánh giá mã nguồn tự động trực tuyến

## Giới thiệu

- Nhóm: 16
- Đề tài: Hệ thống đánh giá mã nguồn tự động trực tuyến (ANT Online Judge — ANTOJ)
- Mô tả: ANTOJ là nền tảng chấm bài lập trình tự động trực tuyến phục vụ sinh viên, giảng viên và người học thuật toán trong việc luyện tập, giảng dạy và tổ chức thi đấu. Hệ thống hỗ trợ nộp và chấm mã nguồn đa ngôn ngữ (C, C++, Python, Java, JavaScript) trong Docker sandbox cô lập, cập nhật kết quả theo thời gian thực qua SSE và hàng đợi Redis. Kho bài tập hỗ trợ đề bài Markdown/KaTeX, lời giải (Editorial), hệ thống Tag, chạy thử với Custom Input và thảo luận/bình luận dưới đề bài. Ngoài ra, nền tảng tích hợp kỳ thi ICPC với tính điểm Elo Rating (hỗ trợ chọn Rated/Unrated), Nhóm/Lớp học nội bộ kèm Khóa học & Quiz, kiểm tra đạo văn, quản trị phân quyền RBAC (`USER`, `STUDENT`, `SETTER`, `ADMIN`, `SUPER_ADMIN`), đăng nhập Google OAuth 2.0 và luồng quên/đặt lại mật khẩu qua email.
- Công nghệ: Python 3.11+ (FastAPI, SQLAlchemy, PyODBC, PyJWT, bcrypt, Redis, Docker Sandbox), TypeScript, React 19, Vite, Tailwind CSS v4, shadcn/ui, Monaco Editor, KaTeX, SQL Server 2022 (`antoj_mssql`), Redis 7 (`antoj_redis`).
- Link Jira: https://buianhtaiyc.atlassian.net/jira/software/projects/ANTOJ/summary

## Cài đặt và chạy

1. Yêu cầu: Python 3.11+, Node.js 20+, Docker & Docker Compose, ODBC Driver 18 for SQL Server.
2. Cài thư viện:
   - Backend: `cd backend && python -m venv venv && source venv/bin/activate && pip install -r requirements.txt`
   - Judge Worker: `cd judge-worker && pip install -r requirements.txt && bash build_sandbox.sh`
   - Frontend: `cd frontend && npm install`
   - Biến môi trường: sao chép `.env.example` thành `.env` ở thư mục gốc và điền `DB_PASSWORD`, `JWT_SECRET_KEY` (tuỳ chọn thêm `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `SMTP_*` / `RESEND_API_KEY`).
3. Tạo cơ sở dữ liệu:
   - Khởi động SQL Server và Redis: `docker compose up -d`
   - Nạp schema gốc và dữ liệu mẫu bằng `database/init_antoj.sql`, sau đó chạy lần lượt các file migration trong `database/migrations/` (từ `001` đến `013`) vào database `ANTOJ` qua `sqlcmd`:
     ```bash
     docker exec -i antoj_mssql /opt/mssql-tools18/bin/sqlcmd -S localhost -U sa -P "$DB_PASSWORD" -C < database/init_antoj.sql
     for f in database/migrations/*.sql; do
       docker exec -i antoj_mssql /opt/mssql-tools18/bin/sqlcmd -S localhost -U sa -P "$DB_PASSWORD" -C -d ANTOJ < "$f"
     done
     ```
4. Chạy chương trình (mở 3 terminal):
   - Backend API (`:8000`): `cd backend && uvicorn app.main:app --host 0.0.0.0 --port 8000`
   - Judge Worker: `cd judge-worker && python -m worker.main`
   - Frontend (`:5173`): `cd frontend && npm run dev`
   - Truy cập ứng dụng tại `http://localhost:5173` (tài liệu API tại `http://localhost:8000/docs`).
5. Tài khoản dùng thử: Đăng ký tài khoản mới trực tiếp tại `http://localhost:5173/register` hoặc đăng nhập bằng Google OAuth (nếu đã cấu hình). Script `database/init_antoj.sql` có tạo sẵn bản ghi `admin` (`admin@antoj.local`) với mật khẩu placeholder; khi triển khai mới hãy cập nhật lại `password_hash` bằng bcrypt trước khi sử dụng.

## Thành viên

| Mã SV | Họ và tên | GitHub | Email commit | Vai trò |
|---|---|---|---|---|
| [Mã SV] | Lê Nhật | lenhat0201 | lnhat4109@gmail.com | Nhóm trưởng |
| [Mã SV] | Bùi Anh Tài | trvst-hata | buianhtaiyc@gmail.com, 341230956+trvst-hata@users.noreply.github.com | Tech Lead |
| [Mã SV] | Dương Thanh Trúc | ThanhTruc39 | trucduong860@gmail.com | Thành viên |
| [Mã SV] | Ngô Mai Anh | maianh2347 | maianh2347@gmail.com | Thành viên |

## Phân công và đóng góp

| Mã SV | Họ và tên | Nhiệm vụ chính | PR tiêu biểu | Đóng góp (%) |
|---|---|---|---|---|
| [Mã SV] | Lê Nhật | Quản lý nhóm; xây dựng API xác thực JWT, quản lý bài tập & phân quyền RBAC, API kỳ thi & bảng xếp hạng, thống kê AC, hệ thống Tag và quên/đặt lại mật khẩu | #7, #13, #16, #32, #33, #35, #42 | 80 |
| [Mã SV] | Bùi Anh Tài | Kiến trúc hệ thống & review PR; khởi tạo CSDL SQL Server, hàng đợi nộp bài Redis, Docker Judge Worker đa ngôn ngữ, chấm bài realtime SSE, chạy thử Custom Input, Google OAuth & JWT refresh, Nhóm/Khóa học/Quiz nội bộ và hệ thống Elo Rating | #1, #5, #9, #19, #20, #26, #27, #38, #40, #41 | 100 |
| [Mã SV] | Dương Thanh Trúc | Viết bộ test case QA & E2E; hoàn thiện trình soạn thảo Monaco, lịch sử & chi tiết bài nộp + top lời giải, phát hiện đạo văn & giao diện, Markdown/KaTeX/Editorial và bình luận đề bài | #6, #11, #17, #18, #34, #36, #37, #39 | 80 |
| [Mã SV] | Ngô Mai Anh | Xây dựng giao diện đăng nhập/đăng ký, quản trị người dùng & kho đề bài shadcn/ui, giao diện kỳ thi, trang chủ Dashboard, hồ sơ người dùng & bảng xếp hạng, giao diện nhóm/lớp học | #8, #12, #15, #28, #29, #30, #31 | 75 |

Ghi chú: Trong quá trình review và xử lý xung đột trước khi merge, tài khoản `trvst-hata` có thêm một số commit sửa lỗi tích hợp/xung đột trên các PR `#34`, `#36`, `#37`, `#39` và `#42`; phần triển khai tính năng chính trên các PR đó thuộc về tác giả PR (`ThanhTruc39`, `lenhat0201`).

## Quy ước Git & Jira

- Luôn rẽ nhánh từ `develop`/`main` (`feature/<MÃ-JIRA>-mo-ta`, `docs/...`, `fix/...`).
- Commit message và tiêu đề PR cần gắn mã thẻ Jira để tự động liên kết.
- Mọi thay đổi vào `develop` và `main` đều thông qua Pull Request và code review (đặc biệt mọi cập nhật mục **Phân công và đóng góp** phải được tất cả thành viên bấm Approve).
