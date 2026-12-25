-- Migration 008: Organizations (Groups/Classes), Courses, Lessons, and Quizzes
USE ANTOJ;
GO

SET ANSI_NULLS ON;
SET QUOTED_IDENTIFIER ON;
GO

-- 1. Organizations (Nhóm / Lớp học)
IF OBJECT_ID('dbo.Organizations', 'U') IS NULL
BEGIN
    CREATE TABLE dbo.Organizations (
        id INT IDENTITY(1,1) NOT NULL PRIMARY KEY,
        code VARCHAR(32) NOT NULL,
        name NVARCHAR(200) NOT NULL,
        description NVARCHAR(MAX) NULL,
        is_public BIT NOT NULL CONSTRAINT DF_Organizations_is_public DEFAULT 1,
        created_by INT NULL,
        created_at DATETIME2 NOT NULL CONSTRAINT DF_Organizations_created_at DEFAULT SYSUTCDATETIME(),
        CONSTRAINT UQ_Organizations_code UNIQUE (code),
        CONSTRAINT FK_Organizations_created_by FOREIGN KEY (created_by) REFERENCES dbo.Users(id)
    );
END;
GO

-- 2. OrganizationMembers
IF OBJECT_ID('dbo.OrganizationMembers', 'U') IS NULL
BEGIN
    CREATE TABLE dbo.OrganizationMembers (
        id INT IDENTITY(1,1) NOT NULL PRIMARY KEY,
        org_id INT NOT NULL,
        user_id INT NOT NULL,
        role VARCHAR(20) NOT NULL CONSTRAINT DF_OrganizationMembers_role DEFAULT 'MEMBER',
        joined_at DATETIME2 NOT NULL CONSTRAINT DF_OrganizationMembers_joined_at DEFAULT SYSUTCDATETIME(),
        CONSTRAINT UQ_OrganizationMembers_org_user UNIQUE (org_id, user_id),
        CONSTRAINT CK_OrganizationMembers_role CHECK (role IN ('OWNER', 'INSTRUCTOR', 'MEMBER')),
        CONSTRAINT FK_OrganizationMembers_org FOREIGN KEY (org_id) REFERENCES dbo.Organizations(id) ON DELETE CASCADE,
        CONSTRAINT FK_OrganizationMembers_user FOREIGN KEY (user_id) REFERENCES dbo.Users(id) ON DELETE CASCADE
    );
    CREATE INDEX IX_OrganizationMembers_org_id ON dbo.OrganizationMembers(org_id);
    CREATE INDEX IX_OrganizationMembers_user_id ON dbo.OrganizationMembers(user_id);
END;
GO

-- 3. Courses (Khóa học trong nhóm)
IF OBJECT_ID('dbo.Courses', 'U') IS NULL
BEGIN
    CREATE TABLE dbo.Courses (
        id INT IDENTITY(1,1) NOT NULL PRIMARY KEY,
        org_id INT NOT NULL,
        title NVARCHAR(200) NOT NULL,
        description NVARCHAR(MAX) NULL,
        order_index INT NOT NULL CONSTRAINT DF_Courses_order_index DEFAULT 1,
        created_by INT NULL,
        created_at DATETIME2 NOT NULL CONSTRAINT DF_Courses_created_at DEFAULT SYSUTCDATETIME(),
        CONSTRAINT FK_Courses_org FOREIGN KEY (org_id) REFERENCES dbo.Organizations(id) ON DELETE CASCADE,
        CONSTRAINT FK_Courses_created_by FOREIGN KEY (created_by) REFERENCES dbo.Users(id)
    );
    CREATE INDEX IX_Courses_org_id ON dbo.Courses(org_id);
END;
GO

-- 4. CourseLessons (Bài học & bài tập gắn kèm)
IF OBJECT_ID('dbo.CourseLessons', 'U') IS NULL
BEGIN
    CREATE TABLE dbo.CourseLessons (
        id INT IDENTITY(1,1) NOT NULL PRIMARY KEY,
        course_id INT NOT NULL,
        title NVARCHAR(200) NOT NULL,
        content_md NVARCHAR(MAX) NULL,
        problem_id INT NULL,
        order_index INT NOT NULL CONSTRAINT DF_CourseLessons_order_index DEFAULT 1,
        created_at DATETIME2 NOT NULL CONSTRAINT DF_CourseLessons_created_at DEFAULT SYSUTCDATETIME(),
        CONSTRAINT FK_CourseLessons_course FOREIGN KEY (course_id) REFERENCES dbo.Courses(id) ON DELETE CASCADE,
        CONSTRAINT FK_CourseLessons_problem FOREIGN KEY (problem_id) REFERENCES dbo.Problems(id) ON DELETE SET NULL
    );
    CREATE INDEX IX_CourseLessons_course_id ON dbo.CourseLessons(course_id);
END;
GO

-- 5. Quizzes (Trắc nghiệm tự chấm; course_id dùng NO ACTION để tránh multiple cascade paths trên SQL Server)
IF OBJECT_ID('dbo.Quizzes', 'U') IS NULL
BEGIN
    CREATE TABLE dbo.Quizzes (
        id INT IDENTITY(1,1) NOT NULL PRIMARY KEY,
        org_id INT NOT NULL,
        course_id INT NULL,
        title NVARCHAR(200) NOT NULL,
        description NVARCHAR(MAX) NULL,
        time_limit_minutes INT NOT NULL CONSTRAINT DF_Quizzes_time_limit DEFAULT 15,
        created_by INT NULL,
        created_at DATETIME2 NOT NULL CONSTRAINT DF_Quizzes_created_at DEFAULT SYSUTCDATETIME(),
        CONSTRAINT FK_Quizzes_org FOREIGN KEY (org_id) REFERENCES dbo.Organizations(id) ON DELETE CASCADE,
        CONSTRAINT FK_Quizzes_course FOREIGN KEY (course_id) REFERENCES dbo.Courses(id) ON DELETE NO ACTION,
        CONSTRAINT FK_Quizzes_created_by FOREIGN KEY (created_by) REFERENCES dbo.Users(id)
    );
    CREATE INDEX IX_Quizzes_org_id ON dbo.Quizzes(org_id);
END;
GO

-- 6. QuizQuestions
IF OBJECT_ID('dbo.QuizQuestions', 'U') IS NULL
BEGIN
    CREATE TABLE dbo.QuizQuestions (
        id INT IDENTITY(1,1) NOT NULL PRIMARY KEY,
        quiz_id INT NOT NULL,
        question_text NVARCHAR(MAX) NOT NULL,
        option_a NVARCHAR(500) NOT NULL,
        option_b NVARCHAR(500) NOT NULL,
        option_c NVARCHAR(500) NOT NULL,
        option_d NVARCHAR(500) NOT NULL,
        correct_option CHAR(1) NOT NULL,
        explanation NVARCHAR(MAX) NULL,
        order_index INT NOT NULL CONSTRAINT DF_QuizQuestions_order_index DEFAULT 1,
        CONSTRAINT CK_QuizQuestions_correct_option CHECK (correct_option IN ('A', 'B', 'C', 'D')),
        CONSTRAINT FK_QuizQuestions_quiz FOREIGN KEY (quiz_id) REFERENCES dbo.Quizzes(id) ON DELETE CASCADE
    );
    CREATE INDEX IX_QuizQuestions_quiz_id ON dbo.QuizQuestions(quiz_id);
END;
GO

-- 7. QuizAttempts
IF OBJECT_ID('dbo.QuizAttempts', 'U') IS NULL
BEGIN
    CREATE TABLE dbo.QuizAttempts (
        id INT IDENTITY(1,1) NOT NULL PRIMARY KEY,
        quiz_id INT NOT NULL,
        user_id INT NOT NULL,
        score INT NOT NULL,
        total_questions INT NOT NULL,
        answers_json NVARCHAR(MAX) NOT NULL,
        submitted_at DATETIME2 NOT NULL CONSTRAINT DF_QuizAttempts_submitted_at DEFAULT SYSUTCDATETIME(),
        CONSTRAINT FK_QuizAttempts_quiz FOREIGN KEY (quiz_id) REFERENCES dbo.Quizzes(id) ON DELETE CASCADE,
        CONSTRAINT FK_QuizAttempts_user FOREIGN KEY (user_id) REFERENCES dbo.Users(id) ON DELETE CASCADE
    );
    CREATE INDEX IX_QuizAttempts_quiz_user ON dbo.QuizAttempts(quiz_id, user_id);
END;
GO

-- Seed dữ liệu mẫu (idempotent: chỉ chạy khi dbo.Organizations đang trống)
IF NOT EXISTS (SELECT 1 FROM dbo.Organizations)
BEGIN
    DECLARE @owner_id INT;
    SELECT TOP 1 @owner_id = id
    FROM dbo.Users
    WHERE UPPER(role) IN ('ADMIN', 'SUPER_ADMIN')
    ORDER BY id ASC;

    IF @owner_id IS NULL
    BEGIN
        SELECT TOP 1 @owner_id = id FROM dbo.Users ORDER BY id ASC;
    END;

    IF @owner_id IS NOT NULL
    BEGIN
        DECLARE @aplusb_id INT;
        SELECT TOP 1 @aplusb_id = id FROM dbo.Problems WHERE UPPER(code) = 'APLUSB';

        -- 3 Organizations
        INSERT INTO dbo.Organizations (code, name, description, is_public, created_by)
        VALUES (
            'NMLT-2026',
            N'Nhập môn Lập trình 2026',
            N'Lớp học nền tảng lập trình C++/Python từ con số 0: nhập xuất, câu lệnh rẽ nhánh, vòng lặp và mảng cơ bản.',
            1,
            @owner_id
        );
        DECLARE @org_nmlt INT = SCOPE_IDENTITY();

        INSERT INTO dbo.Organizations (code, name, description, is_public, created_by)
        VALUES (
            'DSA-2026',
            N'Cấu trúc Dữ liệu & Giải thuật',
            N'Chuyên sâu độ phức tạp thuật toán, tìm kiếm nhị phân, sắp xếp, đồ thị và quy hoạch động.',
            1,
            @owner_id
        );
        DECLARE @org_dsa INT = SCOPE_IDENTITY();

        INSERT INTO dbo.Organizations (code, name, description, is_public, created_by)
        VALUES (
            'ICPC-2026',
            N'Đội tuyển ICPC ANTOJ',
            N'Nhóm luyện tập thi đấu ICPC, chia sẻ editorial, contest nội bộ và chiến thuật giải quyết bài khó.',
            1,
            @owner_id
        );
        DECLARE @org_icpc INT = SCOPE_IDENTITY();

        -- Owner membership
        INSERT INTO dbo.OrganizationMembers (org_id, user_id, role)
        VALUES
            (@org_nmlt, @owner_id, 'OWNER'),
            (@org_dsa, @owner_id, 'OWNER'),
            (@org_icpc, @owner_id, 'OWNER');

        -- Courses & Lessons cho NMLT-2026
        INSERT INTO dbo.Courses (org_id, title, description, order_index, created_by)
        VALUES (
            @org_nmlt,
            N'Tuần 1: Nhập xuất & Kiểu dữ liệu cơ bản',
            N'Làm quen với hệ thống chấm bài tự động ANTOJ, biến, kiểu dữ liệu nguyên và thực.',
            1,
            @owner_id
        );
        DECLARE @course_nmlt_1 INT = SCOPE_IDENTITY();

        INSERT INTO dbo.CourseLessons (course_id, title, content_md, problem_id, order_index)
        VALUES
        (
            @course_nmlt_1,
            N'Bài 1: Đọc dữ liệu chuẩn & tính tổng A + B',
            N'## Mục tiêu bài học' + CHAR(10) +
            N'Biết cách đọc dữ liệu từ `stdin` và in kết quả ra `stdout` theo đúng định dạng của hệ thống chấm.' + CHAR(10) + CHAR(10) +
            N'### Ví dụ Python' + CHAR(10) +
            N'```python' + CHAR(10) +
            N'a, b = map(int, input().split())' + CHAR(10) +
            N'print(a + b)' + CHAR(10) +
            N'```' + CHAR(10) + CHAR(10) +
            N'### Ví dụ C++' + CHAR(10) +
            N'```cpp' + CHAR(10) +
            N'#include <iostream>' + CHAR(10) +
            N'using namespace std;' + CHAR(10) +
            N'int main() {' + CHAR(10) +
            N'    long long a, b;' + CHAR(10) +
            N'    cin >> a >> b;' + CHAR(10) +
            N'    cout << a + b << "\n";' + CHAR(10) +
            N'    return 0;' + CHAR(10) +
            N'}' + CHAR(10) +
            N'```' + CHAR(10) + CHAR(10) +
            N'> Lưu ý: Dùng kiểu `long long` (64-bit) trong C++ khi giá trị có thể vượt quá $2 \times 10^9$.',
            @aplusb_id,
            1
        ),
        (
            @course_nmlt_1,
            N'Bài 2: Toán tử số học và chia lấy dư',
            N'## Các phép toán cơ bản' + CHAR(10) +
            N'- Cộng `+`, trừ `-`, nhân `*`, chia nguyên (`//` trong Python, `/` với số nguyên trong C++).' + CHAR(10) +
            N'- Phép chia lấy dư `%` rất hữu ích khi kiểm tra tính chẵn/lẻ hoặc làm việc với số học đồng dư.' + CHAR(10) + CHAR(10) +
            N'Công thức cơ bản: $a = q \cdot b + r$ với $0 \le r < b$.',
            NULL,
            2
        );

        -- Courses & Lessons cho DSA-2026
        INSERT INTO dbo.Courses (org_id, title, description, order_index, created_by)
        VALUES (
            @org_dsa,
            N'Chuyên đề 1: Độ phức tạp & Tìm kiếm nhị phân',
            N'Phân tích ký hiệu Big-O và áp dụng chặt nhị phân trên mảng đã sắp xếp.',
            1,
            @owner_id
        );
        DECLARE @course_dsa_1 INT = SCOPE_IDENTITY();

        INSERT INTO dbo.CourseLessons (course_id, title, content_md, problem_id, order_index)
        VALUES (
            @course_dsa_1,
            N'Bài 1: Đánh giá độ phức tạp thời gian (Big-O)',
            N'## Quy tắc ước lượng trong thi đấu' + CHAR(10) +
            N'Với giới hạn thời gian $1\text{s}$, máy chấm thường thực hiện khoảng $10^7 \sim 10^8$ phép toán cơ bản.' + CHAR(10) + CHAR(10) +
            N'| Kích thước $N$ | Độ phức tạp phù hợp |' + CHAR(10) +
            N'| --- | --- |' + CHAR(10) +
            N'| $N \le 10^6$ | $O(N)$ hoặc $O(N \log N)$ |' + CHAR(10) +
            N'| $N \le 5000$ | $O(N^2)$ |' + CHAR(10) +
            N'| $N \le 20$ | $O(2^N)$ |',
            NULL,
            1
        );

        -- Course mẫu cho ICPC-2026
        INSERT INTO dbo.Courses (org_id, title, description, order_index, created_by)
        VALUES (
            @org_icpc,
            N'Lộ trình luyện thi ICPC Khu vực',
            N'Tổng hợp chủ đề trọng tâm và hướng dẫn quản lý thời gian cho đội 3 người.',
            1,
            @owner_id
        );
        DECLARE @course_icpc_1 INT = SCOPE_IDENTITY();

        INSERT INTO dbo.CourseLessons (course_id, title, content_md, problem_id, order_index)
        VALUES (
            @course_icpc_1,
            N'Chiến thuật đọc đề và phân công trong 30 phút đầu',
            N'1. Chia đề cho cả 3 thành viên cùng đọc để tìm bài dễ nhất (balloon đầu tiên).' + CHAR(10) +
            N'2. Một người code bài dễ, hai người còn lại thiết kế thuật toán cho các bài tiếp theo.' + CHAR(10) +
            N'3. Luôn kiểm tra biên ($N=0, 1$, số âm, tràn số `int64`) trước khi nộp để tránh phạt $+20$ phút.',
            NULL,
            1
        );

        -- Quiz 1: NMLT-2026 (4 câu)
        INSERT INTO dbo.Quizzes (org_id, course_id, title, description, time_limit_minutes, created_by)
        VALUES (
            @org_nmlt,
            @course_nmlt_1,
            N'Quiz 1: Kiến thức nền tảng Nhập môn Lập trình',
            N'Kiểm tra nhanh về kiểu dữ liệu, phép toán và verdict trên hệ thống chấm.',
            10,
            @owner_id
        );
        DECLARE @quiz_nmlt INT = SCOPE_IDENTITY();

        INSERT INTO dbo.QuizQuestions (quiz_id, question_text, option_a, option_b, option_c, option_d, correct_option, explanation, order_index)
        VALUES
        (
            @quiz_nmlt,
            N'Trong C++, kiểu dữ liệu số nguyên 64-bit có dấu thường dùng để tránh tràn số khi giá trị lên tới $10^{18}$ là gì?',
            N'int',
            N'short',
            N'long long',
            N'bool',
            'C',
            N'Kiểu `int` chỉ lưu được khoảng $\pm 2.1 \times 10^9$. Với giá trị tới $10^{18}$, ta dùng `long long` (64-bit, phạm vi khoảng $\pm 9.2 \times 10^{18}$).',
            1
        ),
        (
            @quiz_nmlt,
            N'Trên hệ thống ANTOJ, kết quả (verdict) nào cho biết chương trình chạy đúng toàn bộ test case?',
            N'WA',
            N'AC',
            N'TLE',
            N'CE',
            'B',
            N'AC (Accepted) nghĩa là bài nộp vượt qua mọi test case trong giới hạn thời gian và bộ nhớ.',
            2
        ),
        (
            @quiz_nmlt,
            N'Kết quả của biểu thức `17 % 5` là bao nhiêu?',
            N'3',
            N'2',
            N'5',
            N'12',
            'B',
            N'17 chia 5 được thương 3 và dư 2, nên `17 % 5 = 2`.',
            3
        ),
        (
            @quiz_nmlt,
            N'Trong Python, hàm nào dùng để đọc một dòng dữ liệu từ bàn phím/stdin dưới dạng chuỗi?',
            N'scan()',
            N'readln()',
            N'input()',
            N'gets()',
            'C',
            N'`input()` đọc một dòng từ luồng nhập chuẩn và trả về đối tượng `str`.',
            4
        );

        -- Quiz 2: DSA-2026 (3 câu)
        INSERT INTO dbo.Quizzes (org_id, course_id, title, description, time_limit_minutes, created_by)
        VALUES (
            @org_dsa,
            @course_dsa_1,
            N'Quiz 1: Độ phức tạp & Tìm kiếm nhị phân',
            N'Ôn tập ký hiệu Big-O và điều kiện áp dụng thuật toán tìm kiếm nhị phân.',
            10,
            @owner_id
        );
        DECLARE @quiz_dsa INT = SCOPE_IDENTITY();

        INSERT INTO dbo.QuizQuestions (quiz_id, question_text, option_a, option_b, option_c, option_d, correct_option, explanation, order_index)
        VALUES
        (
            @quiz_dsa,
            N'Độ phức tạp thời gian tệ nhất của tìm kiếm nhị phân trên mảng đã sắp xếp gồm $N$ phần tử là gì?',
            N'O(1)',
            N'O(log N)',
            N'O(N)',
            N'O(N log N)',
            'B',
            N'Mỗi bước so sánh giúp loại bỏ một nửa khoảng tìm kiếm nên số bước tối đa là $O(\log N)$.',
            1
        ),
        (
            @quiz_dsa,
            N'Điều kiện bắt buộc để áp dụng tìm kiếm nhị phân chuẩn trên một mảng là gì?',
            N'Mảng chỉ gồm số dương',
            N'Mảng không có phần tử trùng nhau',
            N'Mảng đã được sắp xếp theo thứ tự đơn điệu',
            N'Số phần tử của mảng là lũy thừa của 2',
            'C',
            N'Tìm kiếm nhị phân dựa trên tính đơn điệu (đã sắp xếp tăng dần hoặc giảm dần) để quyết định bỏ nửa trái hay nửa phải.',
            2
        ),
        (
            @quiz_dsa,
            N'Với $N = 10^5$ và giới hạn 1 giây, thuật toán có độ phức tạp nào sau đây dễ bị TLE nhất?',
            N'O(N)',
            N'O(N log N)',
            N'O(N^2)',
            N'O(log N)',
            'C',
            N'Khi $N = 10^5$, $N^2 = 10^{10}$ phép toán, vượt xa ngưỡng ~$10^8$ phép toán/giây của máy chấm thông thường.',
            3
        );
    END;
END;
GO
