-- Migration 007: Hệ thống Tag và Chủ đề thuật toán (ANTOJ-104 / US-18)
-- Tạo bảng dbo.tags, dbo.problem_tags (many-to-many) và seed 10 chuyên đề thuật toán phổ biến.

IF DB_ID(N'ANTOJ') IS NULL
BEGIN
    RAISERROR(N'Database ANTOJ does not exist. Run database/init_antoj.sql first.', 16, 1);
    RETURN;
END
GO

USE ANTOJ;
GO

SET NOCOUNT ON;
GO

-- 1. Bảng lưu danh sách Tag thuật toán
IF OBJECT_ID(N'dbo.tags', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.tags (
        id INT IDENTITY(1,1) NOT NULL,
        name NVARCHAR(100) NOT NULL,
        slug VARCHAR(100) NOT NULL,
        created_at DATETIME2 NOT NULL CONSTRAINT DF_tags_created_at DEFAULT SYSUTCDATETIME(),
        CONSTRAINT PK_tags PRIMARY KEY (id),
        CONSTRAINT UQ_tags_name UNIQUE (name),
        CONSTRAINT UQ_tags_slug UNIQUE (slug)
    );
END
GO

-- 2. Bảng trung gian many-to-many giữa Problems và tags
IF OBJECT_ID(N'dbo.problem_tags', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.problem_tags (
        problem_id INT NOT NULL,
        tag_id INT NOT NULL,
        CONSTRAINT PK_problem_tags PRIMARY KEY (problem_id, tag_id),
        CONSTRAINT FK_problem_tags_problem
            FOREIGN KEY (problem_id) REFERENCES dbo.Problems(id) ON DELETE CASCADE,
        CONSTRAINT FK_problem_tags_tag
            FOREIGN KEY (tag_id) REFERENCES dbo.tags(id) ON DELETE CASCADE
    );

    CREATE INDEX IX_problem_tags_tag_id ON dbo.problem_tags(tag_id);
END
GO

-- 3. Seed dữ liệu 10 chuyên đề thuật toán phổ biến (không thêm trùng slug)
DECLARE @SeedTags TABLE (
    name NVARCHAR(100) NOT NULL,
    slug VARCHAR(100) NOT NULL
);

INSERT INTO @SeedTags (name, slug) VALUES
    (N'Mảng', 'mang'),
    (N'Chuỗi', 'chuoi'),
    (N'Số học', 'so-hoc'),
    (N'Quy hoạch động', 'quy-hoach-dong'),
    (N'Đồ thị', 'do-thi'),
    (N'Tham lam', 'tham-lam'),
    (N'Tìm kiếm nhị phân', 'tim-kiem-nhi-phan'),
    (N'Cấu trúc dữ liệu', 'cau-truc-du-lieu'),
    (N'Đệ quy & Quay lui', 'de-quy-quay-lui'),
    (N'Sắp xếp', 'sap-xep');

INSERT INTO dbo.tags (name, slug)
SELECT s.name, s.slug
FROM @SeedTags s
WHERE NOT EXISTS (
    SELECT 1
    FROM dbo.tags t
    WHERE t.slug = s.slug
);
GO

-- 4. Kiểm tra nhanh kết quả sau khi chạy
SELECT * FROM dbo.tags ORDER BY id;
SELECT * FROM dbo.problem_tags;
GO