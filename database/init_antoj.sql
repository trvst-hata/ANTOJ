IF NOT EXISTS (SELECT name FROM sys.databases WHERE name = N'ANTOJ')
BEGIN
    CREATE DATABASE ANTOJ;
END
GO

USE ANTOJ;
GO

-- 1. Bảng Users
IF OBJECT_ID('Users', 'U') IS NULL
CREATE TABLE Users (
    id INT IDENTITY(1,1) PRIMARY KEY,
    username NVARCHAR(50) NOT NULL UNIQUE,
    email NVARCHAR(100) NOT NULL UNIQUE,
    password_hash NVARCHAR(255) NOT NULL,
    role NVARCHAR(20) NOT NULL DEFAULT 'USER', -- 'USER', 'STUDENT', 'SETTER', 'ADMIN', 'SUPER_ADMIN'
    is_active BIT NOT NULL CONSTRAINT DF_Users_is_active DEFAULT 1,
    created_at DATETIME2 DEFAULT GETDATE()
);
GO

-- 2. Bảng Contests
IF OBJECT_ID('Contests', 'U') IS NULL
CREATE TABLE Contests (
    id INT IDENTITY(1,1) PRIMARY KEY,
    title NVARCHAR(200) NOT NULL,
    description NVARCHAR(MAX),
    start_time DATETIME2 NOT NULL,
    end_time DATETIME2 NOT NULL,
    created_by INT FOREIGN KEY REFERENCES Users(id),
    created_at DATETIME2 DEFAULT GETDATE()
);
GO

-- 3. Bảng Problems
IF OBJECT_ID('Problems', 'U') IS NULL
CREATE TABLE Problems (
    id INT IDENTITY(1,1) PRIMARY KEY,
    code NVARCHAR(30) NOT NULL UNIQUE, -- VD: APLUSB
    title NVARCHAR(200) NOT NULL,
    description NVARCHAR(MAX) NOT NULL,
    input_format NVARCHAR(MAX) NULL,
    output_format NVARCHAR(MAX) NULL,
    constraints NVARCHAR(MAX) NULL,
    difficulty NVARCHAR(20) NOT NULL DEFAULT 'EASY', -- 'EASY', 'MEDIUM', 'HARD'
    time_limit_ms INT NOT NULL DEFAULT 1000,
    memory_limit_mb INT NOT NULL DEFAULT 256,
    is_public BIT NOT NULL CONSTRAINT DF_Problems_is_public DEFAULT 1,
    contest_id INT NULL FOREIGN KEY REFERENCES Contests(id),
    created_by INT FOREIGN KEY REFERENCES Users(id),
    created_at DATETIME2 DEFAULT GETDATE()
);
GO

IF NOT EXISTS (
    SELECT 1 FROM sys.indexes
    WHERE name = N'IX_Problems_public_difficulty' AND object_id = OBJECT_ID(N'dbo.Problems')
)
BEGIN
    CREATE INDEX IX_Problems_public_difficulty ON dbo.Problems (is_public, difficulty);
END
GO

IF NOT EXISTS (
    SELECT 1 FROM sys.indexes
    WHERE name = N'IX_Problems_title' AND object_id = OBJECT_ID(N'dbo.Problems')
)
BEGIN
    CREATE INDEX IX_Problems_title ON dbo.Problems (title);
END
GO

-- 4. Bảng TestCases
IF OBJECT_ID('TestCases', 'U') IS NULL
CREATE TABLE TestCases (
    id INT IDENTITY(1,1) PRIMARY KEY,
    problem_id INT NOT NULL FOREIGN KEY REFERENCES Problems(id) ON DELETE CASCADE,
    input_data NVARCHAR(MAX) NOT NULL,
    expected_output NVARCHAR(MAX) NOT NULL,
    is_sample BIT NOT NULL DEFAULT 0,
    order_index INT NOT NULL DEFAULT 1
);
GO

-- 5. Bảng Submissions
IF OBJECT_ID('Submissions', 'U') IS NULL
CREATE TABLE Submissions (
    id INT IDENTITY(1,1) PRIMARY KEY,
    user_id INT NOT NULL FOREIGN KEY REFERENCES Users(id),
    problem_id INT NOT NULL FOREIGN KEY REFERENCES Problems(id),
    contest_id INT NULL FOREIGN KEY REFERENCES Contests(id),
    language NVARCHAR(20) NOT NULL, -- 'cpp', 'python'
    source_code NVARCHAR(MAX) NOT NULL,
    status NVARCHAR(20) NOT NULL CONSTRAINT DF_Submissions_status DEFAULT 'Pending', -- 'Pending', 'Judging', 'Completed', 'Failed'
    verdict NVARCHAR(10) NULL, -- NULL or 'AC', 'WA', 'TLE', 'MLE', 'RE', 'CE'
    execution_time_ms INT NULL,
    memory_kb INT NULL,
    compile_error NVARCHAR(MAX) NULL,
    created_at DATETIME2 NOT NULL CONSTRAINT DF_Submissions_created_at DEFAULT GETDATE()
);
GO

-- 5b. Bảng ContestProblems (bài tập gắn vào kỳ thi)
IF OBJECT_ID('ContestProblems', 'U') IS NULL
CREATE TABLE ContestProblems (
    id INT IDENTITY(1,1) PRIMARY KEY,
    contest_id INT NOT NULL FOREIGN KEY REFERENCES Contests(id) ON DELETE CASCADE,
    problem_id INT NOT NULL FOREIGN KEY REFERENCES Problems(id),
    label NVARCHAR(10) NOT NULL,
    points INT NOT NULL CONSTRAINT DF_ContestProblems_points DEFAULT 100,
    order_index INT NOT NULL CONSTRAINT DF_ContestProblems_order_index DEFAULT 1,
    CONSTRAINT UQ_ContestProblems_contest_problem UNIQUE (contest_id, problem_id),
    CONSTRAINT UQ_ContestProblems_contest_label UNIQUE (contest_id, label)
);
GO

-- 5c. Bảng ContestRegistrations (đăng ký tham gia kỳ thi)
IF OBJECT_ID('ContestRegistrations', 'U') IS NULL
CREATE TABLE ContestRegistrations (
    id INT IDENTITY(1,1) PRIMARY KEY,
    contest_id INT NOT NULL FOREIGN KEY REFERENCES Contests(id) ON DELETE CASCADE,
    user_id INT NOT NULL FOREIGN KEY REFERENCES Users(id),
    registered_at DATETIME2 NOT NULL CONSTRAINT DF_ContestRegistrations_registered_at DEFAULT GETDATE(),
    CONSTRAINT UQ_ContestRegistrations_contest_user UNIQUE (contest_id, user_id)
);
GO

-- 6. Bảng SubmissionResults (chi tiết từng test case)
IF OBJECT_ID('SubmissionResults', 'U') IS NULL
CREATE TABLE SubmissionResults (
    id INT IDENTITY(1,1) PRIMARY KEY,
    submission_id INT NOT NULL FOREIGN KEY REFERENCES Submissions(id) ON DELETE CASCADE,
    test_case_id INT NOT NULL FOREIGN KEY REFERENCES TestCases(id),
    status NVARCHAR(20) NOT NULL,
    execution_time_ms INT NULL,
    memory_kb INT NULL,
    actual_output NVARCHAR(MAX) NULL
);
GO

-- Seed dữ liệu mẫu
IF NOT EXISTS (SELECT 1 FROM Users WHERE username = 'admin')
BEGIN
    INSERT INTO Users (username, email, password_hash, role)
    VALUES ('admin', 'admin@antoj.local', '$2b$12$placeholderhashforadminaccount', 'ADMIN');
END
GO

IF NOT EXISTS (SELECT 1 FROM Problems WHERE code = 'APLUSB')
BEGIN
    DECLARE @adminId INT = (SELECT TOP 1 id FROM Users WHERE username = 'admin');
    INSERT INTO Problems (
        code, title, description, input_format, output_format, constraints,
        difficulty, time_limit_ms, memory_limit_mb, is_public, created_by
    )
    VALUES (
        'APLUSB',
        N'Tính tổng A + B',
        N'Cho hai số nguyên A và B. Hãy in ra tổng của chúng.',
        N'Một dòng duy nhất chứa hai số nguyên A và B cách nhau bởi khoảng trắng.',
        N'In ra một số nguyên duy nhất là giá trị của A + B.',
        N'-10^9 ≤ A, B ≤ 10^9',
        'EASY',
        1000,
        256,
        1,
        @adminId
    );

    DECLARE @probId INT = SCOPE_IDENTITY();
    INSERT INTO TestCases (problem_id, input_data, expected_output, is_sample, order_index)
    VALUES
        (@probId, N'1 2', N'3', 1, 1),
        (@probId, N'100 250', N'350', 0, 2),
        (@probId, N'-5 10', N'5', 0, 3);
END
GO