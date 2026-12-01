# ANTOJ Judge Worker (ANTOJ-48)

Worker Python lắng nghe hàng đợi Redis (`antoj:judge:queue`), lấy thông tin bài nộp & test case từ SQL Server, biên dịch/thực thi mã nguồn C++ và Python bên trong Docker container cô lập, rồi ghi ngược kết quả về `Submissions` và `SubmissionResults`.

## 1. Build Docker Sandbox Image

```bash
./judge-worker/build_sandbox.sh
```

Image `antoj-judge-sandbox:latest` cài sẵn `python:3.12-slim`, `g++`, user không đặc quyền `runner` (`10001:10001`) và runner nội bộ `/opt/sandbox/run_case.py`.

## 2. Cấu hình biến môi trường

Tạo `.env` ở thư mục gốc repo (tham khảo `.env.example`), đảm bảo điền đúng:
- `DB_SERVER`, `DB_PORT`, `DB_NAME`, `DB_USER`, `DB_PASSWORD`, `DB_DRIVER`, `DB_TRUST_SERVER_CERTIFICATE`
- `REDIS_HOST`, `REDIS_PORT`, `REDIS_DB`, `JUDGE_QUEUE_KEY` (mặc định `antoj:judge:queue`)

## 3. Chạy worker local

```bash
cd judge-worker
../backend/venv/bin/python -m worker.main
```

(Hoặc cài đặt từ `judge-worker/requirements.txt` trong virtualenv riêng rồi chạy `python -m worker.main`.)

## 4. Cơ chế cô lập & giới hạn tài nguyên

- Tắt mạng hoàn toàn: `--network none`
- Chạy bằng non-root user: `--user 10001:10001`
- Chặn leo thang quyền & drop capabilities: `--cap-drop=ALL --security-opt=no-new-privileges:true`
- Root filesystem chỉ đọc: `--read-only` (thư mục `/work` mount `:ro` khi chạy test; `/tmp` dùng `tmpfs` giới hạn dung lượng và `noexec` khi thực thi)
- Giới hạn tài nguyên: `--cpus`, `--memory` + `--memory-swap` (tắt swap), `--pids-limit` và hard timeout ở cả trong container lẫn host watchdog
- Dọn dẹp container (`docker rm -f`) và thư mục tạm (`tempfile.mkdtemp`) trong `finally` sau mỗi job.
