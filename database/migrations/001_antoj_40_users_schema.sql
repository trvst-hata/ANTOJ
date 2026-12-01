-- ANTOJ-40: Idempotent schema creation & migration script for dbo.Users
-- Safe to run repeatedly on both fresh and existing ANTOJ SQL Server databases.

IF DB_ID(N'ANTOJ') IS NULL
BEGIN
    CREATE DATABASE ANTOJ;
END
GO

USE ANTOJ;
GO

SET NOCOUNT ON;
GO

-- 1. Create dbo.Users table if it does not exist, or safely reconcile columns/constraints
IF OBJECT_ID(N'dbo.Users', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.Users (
        id INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_Users PRIMARY KEY,
        username NVARCHAR(50) NOT NULL,
        email NVARCHAR(100) NOT NULL,
        password_hash NVARCHAR(255) NOT NULL,
        role NVARCHAR(20) NOT NULL CONSTRAINT DF_Users_role DEFAULT N'USER',
        created_at DATETIME2 NOT NULL CONSTRAINT DF_Users_created_at DEFAULT GETDATE(),
        CONSTRAINT UQ_Users_username UNIQUE (username),
        CONSTRAINT UQ_Users_email UNIQUE (email),
        CONSTRAINT CK_Users_role CHECK (role IN (N'USER', N'ADMIN'))
    );
END
ELSE
BEGIN
    IF COL_LENGTH(N'dbo.Users', N'username') IS NULL
    BEGIN
        ALTER TABLE dbo.Users ADD username NVARCHAR(50) NOT NULL;
    END

    IF COL_LENGTH(N'dbo.Users', N'email') IS NULL
    BEGIN
        ALTER TABLE dbo.Users ADD email NVARCHAR(100) NOT NULL;
    END

    IF COL_LENGTH(N'dbo.Users', N'password_hash') IS NULL
    BEGIN
        ALTER TABLE dbo.Users ADD password_hash NVARCHAR(255) NOT NULL;
    END

    IF COL_LENGTH(N'dbo.Users', N'role') IS NULL
    BEGIN
        ALTER TABLE dbo.Users
            ADD role NVARCHAR(20) NOT NULL CONSTRAINT DF_Users_role DEFAULT N'USER';
    END

    IF COL_LENGTH(N'dbo.Users', N'created_at') IS NULL
    BEGIN
        ALTER TABLE dbo.Users
            ADD created_at DATETIME2 NOT NULL CONSTRAINT DF_Users_created_at DEFAULT GETDATE();
    END

    -- Ensure default constraint exists on role
    IF NOT EXISTS (
        SELECT 1
        FROM sys.default_constraints dc
        INNER JOIN sys.columns c
            ON dc.parent_object_id = c.object_id AND dc.parent_column_id = c.column_id
        WHERE dc.parent_object_id = OBJECT_ID(N'dbo.Users')
          AND c.name = N'role'
    )
    BEGIN
        ALTER TABLE dbo.Users
            ADD CONSTRAINT DF_Users_role DEFAULT N'USER' FOR role;
    END

    -- Ensure default constraint exists on created_at and backfill NULL timestamps
    IF NOT EXISTS (
        SELECT 1
        FROM sys.default_constraints dc
        INNER JOIN sys.columns c
            ON dc.parent_object_id = c.object_id AND dc.parent_column_id = c.column_id
        WHERE dc.parent_object_id = OBJECT_ID(N'dbo.Users')
          AND c.name = N'created_at'
    )
    BEGIN
        ALTER TABLE dbo.Users
            ADD CONSTRAINT DF_Users_created_at DEFAULT GETDATE() FOR created_at;
    END

    UPDATE dbo.Users SET created_at = GETDATE() WHERE created_at IS NULL;

    IF EXISTS (
        SELECT 1
        FROM sys.columns
        WHERE object_id = OBJECT_ID(N'dbo.Users')
          AND name = N'created_at'
          AND is_nullable = 1
    )
    BEGIN
        ALTER TABLE dbo.Users ALTER COLUMN created_at DATETIME2 NOT NULL;
    END

    -- Ensure unique constraint on username without creating duplicates
    IF NOT EXISTS (
        SELECT 1
        FROM sys.indexes i
        INNER JOIN sys.index_columns ic
            ON i.object_id = ic.object_id AND i.index_id = ic.index_id
        INNER JOIN sys.columns c
            ON ic.object_id = c.object_id AND ic.column_id = c.column_id
        WHERE i.object_id = OBJECT_ID(N'dbo.Users')
          AND i.is_unique = 1
          AND ic.is_included_column = 0
        GROUP BY i.index_id
        HAVING COUNT(*) = 1 AND MAX(c.name) = N'username'
    )
    BEGIN
        ALTER TABLE dbo.Users ADD CONSTRAINT UQ_Users_username UNIQUE (username);
    END

    -- Ensure unique constraint on email without creating duplicates
    IF NOT EXISTS (
        SELECT 1
        FROM sys.indexes i
        INNER JOIN sys.index_columns ic
            ON i.object_id = ic.object_id AND i.index_id = ic.index_id
        INNER JOIN sys.columns c
            ON ic.object_id = c.object_id AND ic.column_id = c.column_id
        WHERE i.object_id = OBJECT_ID(N'dbo.Users')
          AND i.is_unique = 1
          AND ic.is_included_column = 0
        GROUP BY i.index_id
        HAVING COUNT(*) = 1 AND MAX(c.name) = N'email'
    )
    BEGIN
        ALTER TABLE dbo.Users ADD CONSTRAINT UQ_Users_email UNIQUE (email);
    END

    -- Normalize role values and enforce allowed role check constraint
    UPDATE dbo.Users
    SET role = UPPER(role)
    WHERE role COLLATE Latin1_General_CS_AS IN (N'user', N'admin');

    IF OBJECT_ID(N'dbo.CK_Users_role', N'C') IS NULL
    BEGIN
        ALTER TABLE dbo.Users
            ADD CONSTRAINT CK_Users_role CHECK (role IN (N'USER', N'ADMIN'));
    END
END
GO
