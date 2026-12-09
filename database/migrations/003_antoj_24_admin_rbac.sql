-- ANTOJ-24: Idempotent migration for Admin RBAC (ADMIN, SETTER, STUDENT, USER) & is_active

USE ANTOJ;
GO

SET NOCOUNT ON;
GO

IF OBJECT_ID(N'dbo.Users', N'U') IS NOT NULL
BEGIN
    IF COL_LENGTH(N'dbo.Users', N'is_active') IS NULL
    BEGIN
        ALTER TABLE dbo.Users
            ADD is_active BIT NOT NULL CONSTRAINT DF_Users_is_active DEFAULT 1;
    END

    IF OBJECT_ID(N'dbo.CK_Users_role', N'C') IS NOT NULL
    BEGIN
        ALTER TABLE dbo.Users DROP CONSTRAINT CK_Users_role;
    END

    ALTER TABLE dbo.Users
        ADD CONSTRAINT CK_Users_role CHECK (role IN (N'USER', N'STUDENT', N'SETTER', N'ADMIN'));

    IF NOT EXISTS (
        SELECT 1
        FROM sys.indexes
        WHERE name = N'IX_Users_role'
          AND object_id = OBJECT_ID(N'dbo.Users')
    )
    BEGIN
        CREATE INDEX IX_Users_role ON dbo.Users (role);
    END
END
GO
