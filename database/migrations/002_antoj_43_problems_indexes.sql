-- ANTOJ-43 / ANTOJ-45: Idempotent migration for dbo.Problems & dbo.TestCases
-- Adds visibility, I/O specification columns, and query indexes for fast listing/filtering.

USE ANTOJ;
GO

SET NOCOUNT ON;
GO

IF OBJECT_ID(N'dbo.Problems', N'U') IS NOT NULL
BEGIN
    IF COL_LENGTH(N'dbo.Problems', N'is_public') IS NULL
    BEGIN
        ALTER TABLE dbo.Problems
            ADD is_public BIT NOT NULL CONSTRAINT DF_Problems_is_public DEFAULT 1;
    END

    IF COL_LENGTH(N'dbo.Problems', N'input_format') IS NULL
    BEGIN
        ALTER TABLE dbo.Problems ADD input_format NVARCHAR(MAX) NULL;
    END

    IF COL_LENGTH(N'dbo.Problems', N'output_format') IS NULL
    BEGIN
        ALTER TABLE dbo.Problems ADD output_format NVARCHAR(MAX) NULL;
    END

    IF COL_LENGTH(N'dbo.Problems', N'constraints') IS NULL
    BEGIN
        ALTER TABLE dbo.Problems ADD constraints NVARCHAR(MAX) NULL;
    END

    IF NOT EXISTS (
        SELECT 1
        FROM sys.indexes
        WHERE name = N'IX_Problems_public_difficulty'
          AND object_id = OBJECT_ID(N'dbo.Problems')
    )
    BEGIN
        CREATE INDEX IX_Problems_public_difficulty
            ON dbo.Problems (is_public, difficulty);
    END

    IF NOT EXISTS (
        SELECT 1
        FROM sys.indexes
        WHERE name = N'IX_Problems_title'
          AND object_id = OBJECT_ID(N'dbo.Problems')
    )
    BEGIN
        CREATE INDEX IX_Problems_title
            ON dbo.Problems (title);
    END
END
GO

IF OBJECT_ID(N'dbo.TestCases', N'U') IS NOT NULL
BEGIN
    IF NOT EXISTS (
        SELECT 1
        FROM sys.indexes
        WHERE name = N'IX_TestCases_problem_sample_order'
          AND object_id = OBJECT_ID(N'dbo.TestCases')
    )
    BEGIN
        CREATE INDEX IX_TestCases_problem_sample_order
            ON dbo.TestCases (problem_id, is_sample, order_index);
    END
END
GO
