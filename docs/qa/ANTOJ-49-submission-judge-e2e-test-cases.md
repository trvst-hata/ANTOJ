# [ANTOJ-49] Bộ Test Case E2E Luồng Nộp Bài & Chấm Tự Động — User Story ANTOJ-18 / ANTOJ-19

- **Mã Jira Task:** `ANTOJ-49` — `[FE/QA] Kết nối nút Nộp bài và kiểm thử luồng chấm tự động`
- **Liên kết:** `ANTOJ-18` / `ANTOJ-46` (Hiển thị đề bài & Monaco Editor), `ANTOJ-19` / `ANTOJ-47` (`POST /api/submissions`, `GET /api/submissions/{id}`), `ANTOJ-48` (Docker Sandbox Judge Worker).
- **Phạm vi:** Kiểm thử tích hợp End-to-End từ giao diện React (`ProblemDetailPage.tsx`) → FastAPI (`submissions.py`) → Redis Queue → Docker Judge Worker → SQL Server (`Submissions` & `SubmissionResults`), bao phủ đầy đủ 5 trạng thái (`AC`, `WA`, `TLE`, `RE`, `CE`) cho cả **C++** và **Python**.

---

## 1. Ma trận Acceptance Criteria (ANTOJ-49)

| Mã AC | Acceptance Criteria | Các Test Case bao phủ |
| :--- | :--- | :--- |
| **AC-01** | Nút Nộp bài gửi mã nguồn + ngôn ngữ lên `POST /api/submissions`, khóa nút khi đang gửi/chấm để tránh double-submit, cập nhật vòng đời `PENDING` / `RUNNING` → kết quả cuối. | `TC-JUDGE-001`, `TC-JUDGE-002`, `TC-JUDGE-003` |
| **AC-02** | Kiểm thử đủ 5 trạng thái (`AC`, `WA`, `TLE`, `RE`, `CE`) cho cả C++ và Python; kết quả hiển thị trên giao diện khớp 100% với bảng `Submissions` trong SQL Server. | `TC-JUDGE-004` → `TC-JUDGE-013` |
| **AC-03** | Chuyển đổi qua lại giữa C++ và Python trên Monaco Editor không làm mất mã nguồn đã soạn; sao chép test mẫu và xử lý lỗi (401, code rỗng, mất mạng) hoạt động an toàn. | `TC-JUDGE-014`, `TC-JUDGE-015` |

---

## 2. Điều kiện tiên quyết

1. SQL Server đang chạy với database `ANTOJ` và bài mẫu `APLUSB` (`time_limit_ms = 1000`, `memory_limit_mb = 256`, 1 sample test `1 2 -> 3`, 2 hidden tests).
2. Redis, FastAPI Backend (`uvicorn app.main:app`), Judge Worker (`judge-worker`) và Docker sandbox image đã khởi động.
3. Người dùng đã đăng nhập hợp lệ tại `/login` và mở `/problems/APLUSB`.

---

## 3. Bộ Test Case Chi Tiết

### Nhóm A: Tương tác Nút Nộp Bài, Double-Submit & Vòng đời Trạng thái

| ID | Kịch bản | Các bước thực hiện | Kết quả mong đợi | Trạng thái |
| :--- | :--- | :--- | :--- | :--- |
| `TC-JUDGE-001` | Khóa nút Nộp bài chống double-submit | 1. Nhập code C++ hợp lệ.<br>2. Click nhanh 2 lần liên tiếp vào nút **Nộp bài**. | Chỉ phát sinh duy nhất 1 request `POST /api/submissions`; nút chuyển sang trạng thái `disabled` (`Đang gửi bài...` → `Đang chấm bài...`) cho tới khi kết thúc polling. | Pending |
| `TC-JUDGE-002` | Theo dõi vòng đời `PENDING` → `RUNNING` → kết quả cuối | 1. Nộp bài hợp lệ.<br>2. Quan sát khung trạng thái bài nộp và Network tab. | Hiển thị `Submission #<id>` cùng badge `PENDING` ngay sau HTTP 201, chuyển `RUNNING` khi worker nhận job (`Judging`), và cập nhật verdict cuối kèm `execution_time_ms` + `memory_kb`. | Pending |
| `TC-JUDGE-003` | Nộp bài khi chưa đăng nhập hoặc mã nguồn rỗng | 1. Xóa sạch nội dung trong Monaco Editor và bấm **Nộp bài**.<br>2. Đăng xuất rồi thử bấm **Nộp bài** tại `/problems/APLUSB`. | Trường hợp 1: Hiện Alert lỗi `"Mã nguồn không được để trống."`, không gọi API.<br>Trường hợp 2: Hiện Alert `"Vui lòng đăng nhập trước khi nộp bài."` | Pending |

### Nhóm B: Đủ 5 Trạng Thái Chấm (AC, WA, TLE, RE, CE) — C++ & Python

| ID | Ngôn ngữ | Verdict | Mã nguồn mẫu kiểm thử | Kết quả mong đợi trên UI & SQL Server |
| :--- | :--- | :---: | :--- | :--- |
| `TC-JUDGE-004` | C++ | `AC` | `#include <iostream>`<br>`int main(){ long long a,b; std::cin>>a>>b; std::cout<<a+b; }` | UI hiện badge xanh `AC · Accepted`; SQL Server `Submissions.status = 'Completed'`, `verdict = 'AC'`. |
| `TC-JUDGE-005` | Python | `AC` | `a, b = map(int, input().split())`<br>`print(a + b)` | UI hiện badge xanh `AC · Accepted`; SQL Server `Submissions.status = 'Completed'`, `verdict = 'AC'`. |
| `TC-JUDGE-006` | C++ | `WA` | `#include <iostream>`<br>`int main(){ long long a,b; std::cin>>a>>b; std::cout<<a-b; }` | UI hiện badge đỏ `WA · Wrong Answer`; SQL Server `verdict = 'WA'`. |
| `TC-JUDGE-007` | Python | `WA` | `a, b = map(int, input().split())`<br>`print(a - b)` | UI hiện badge đỏ `WA · Wrong Answer`; SQL Server `verdict = 'WA'`. |
| `TC-JUDGE-008` | C++ | `TLE` | `int main(){ while(true){} return 0; }` | UI hiện badge cam `TLE · Time Limit`; container bị dừng khi vượt `1000 ms`; SQL Server `verdict = 'TLE'`. |
| `TC-JUDGE-009` | Python | `TLE` | `while True:`<br>`    pass` | UI hiện badge cam `TLE · Time Limit`; container bị dừng khi vượt `1000 ms`; SQL Server `verdict = 'TLE'`. |
| `TC-JUDGE-010` | C++ | `RE` | `#include <cstdlib>`<br>`int main(){ abort(); }` | UI hiện badge tím `RE · Runtime Error`; SQL Server `verdict = 'RE'`. |
| `TC-JUDGE-011` | Python | `RE` | `raise RuntimeError("boom")` | UI hiện badge tím `RE · Runtime Error`; SQL Server `verdict = 'RE'`. |
| `TC-JUDGE-012` | C++ | `CE` | `int main() { syntax_error }` | UI hiện badge tím `CE · Compile Error`; SQL Server `verdict = 'CE'`. |
| `TC-JUDGE-013` | Python | `CE` | `def broken(:` | UI hiện badge tím `CE · Compile Error` (lỗi cú pháp khi kiểm tra/compile bytecode); SQL Server `verdict = 'CE'`. |

### Nhóm C: Monaco Editor, Sao Chép Test Mẫu & Đối Chiếu Database

| ID | Kịch bản | Các bước thực hiện | Kết quả mong đợi |
| :--- | :--- | :--- | :--- |
| `TC-JUDGE-014` | Bảo toàn mã nguồn khi chuyển đổi C++ ↔ Python | 1. Gõ code riêng ở tab C++.<br>2. Chuyển sang `Python 3`, gõ code Python.<br>3. Chuyển ngược lại `C++ (GCC)`. | Monaco Editor đổi tô sáng cú pháp tương ứng và giữ nguyên toàn bộ code đã nhập ở cả hai ngôn ngữ. |
| `TC-JUDGE-015` | Đối chiếu kết quả UI với SQL Server | Sau khi hoàn tất `TC-JUDGE-004`..`TC-JUDGE-013`, truy vấn `SELECT id, language, status, verdict, execution_time_ms, memory_kb FROM Submissions ORDER BY id DESC`. | Mọi `submission_id`, `verdict`, `execution_time_ms` và `memory_kb` hiển thị trên UI khớp chính xác với dòng tương ứng trong SQL Server. |
