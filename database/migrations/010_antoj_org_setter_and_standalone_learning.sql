-- Migration 010: OrgSetterRequests + allow standalone Courses/Quizzes (nullable org_id)
USE ANTOJ;
GO

SET ANSI_NULLS ON;
SET QUOTED_IDENTIFIER ON;
GO

-- 1. OrgSetterRequests (Đơn đăng ký làm Setter nội bộ trong nhóm)
IF OBJECT_ID('dbo.OrgSetterRequests', 'U') IS NULL
BEGIN
    CREATE TABLE dbo.OrgSetterRequests (
        id INT IDENTITY(1,1) NOT NULL PRIMARY KEY,
        org_id INT NOT NULL,
        user_id INT NOT NULL,
        reason NVARCHAR(MAX) NOT NULL,
        status VARCHAR(20) NOT NULL CONSTRAINT DF_OrgSetterRequests_status DEFAULT 'PENDING',
        review_note NVARCHAR(500) NULL,
        reviewed_by INT NULL,
        created_at DATETIME2 NOT NULL CONSTRAINT DF_OrgSetterRequests_created_at DEFAULT SYSUTCDATETIME(),
        reviewed_at DATETIME2 NULL,
        CONSTRAINT CK_OrgSetterRequests_status CHECK (status IN ('PENDING', 'APPROVED', 'REJECTED')),
        CONSTRAINT FK_OrgSetterRequests_org FOREIGN KEY (org_id) REFERENCES dbo.Organizations(id) ON DELETE CASCADE,
        CONSTRAINT FK_OrgSetterRequests_user FOREIGN KEY (user_id) REFERENCES dbo.Users(id) ON DELETE CASCADE,
        CONSTRAINT FK_OrgSetterRequests_reviewer FOREIGN KEY (reviewed_by) REFERENCES dbo.Users(id)
    );
    CREATE INDEX IX_OrgSetterRequests_org_status ON dbo.OrgSetterRequests(org_id, status);
END;
GO

-- 2. Make dbo.Courses.org_id nullable (drop & recreate index on SQL Server)
IF EXISTS (
    SELECT 1 FROM INFORMATION_SCHEMA.COLUMNS
    WHERE TABLE_SCHEMA = 'dbo' AND TABLE_NAME = 'Courses' AND COLUMN_NAME = 'org_id' AND IS_NULLABLE = 'NO'
)
BEGIN
    IF EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'IX_Courses_org_id' AND object_id = OBJECT_ID('dbo.Courses'))
        DROP INDEX IX_Courses_org_id ON dbo.Courses;

    ALTER TABLE dbo.Courses ALTER COLUMN org_id INT NULL;

    CREATE INDEX IX_Courses_org_id ON dbo.Courses(org_id);
END;
GO

-- 3. Make dbo.Quizzes.org_id nullable (drop & recreate index on SQL Server)
IF EXISTS (
    SELECT 1 FROM INFORMATION_SCHEMA.COLUMNS
    WHERE TABLE_SCHEMA = 'dbo' AND TABLE_NAME = 'Quizzes' AND COLUMN_NAME = 'org_id' AND IS_NULLABLE = 'NO'
)
BEGIN
    IF EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'IX_Quizzes_org_id' AND object_id = OBJECT_ID('dbo.Quizzes'))
        DROP INDEX IX_Quizzes_org_id ON dbo.Quizzes;

    ALTER TABLE dbo.Quizzes ALTER COLUMN org_id INT NULL;

    CREATE INDEX IX_Quizzes_org_id ON dbo.Quizzes(org_id);
END;
GO
