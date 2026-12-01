-- ANTOJ-47: Idempotent schema creation & migration script for dbo.Submissions
-- Safe to run repeatedly on both fresh and existing ANTOJ SQL Server databases.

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

-- 1. Create Submissions table if it does not exist, or add/rename missing columns safely
IF OBJECT_ID(N'dbo.Submissions', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.Submissions (
        id INT IDENTITY(1,1) PRIMARY KEY,
        user_id INT NOT NULL FOREIGN KEY REFERENCES dbo.Users(id),
        problem_id INT NOT NULL FOREIGN KEY REFERENCES dbo.Problems(id),
        language NVARCHAR(20) NOT NULL,
        source_code NVARCHAR(MAX) NOT NULL,
        status NVARCHAR(20) NOT NULL CONSTRAINT DF_Submissions_status DEFAULT N'Pending',
        verdict NVARCHAR(10) NULL,
        execution_time_ms INT NULL,
        memory_kb INT NULL,
        created_at DATETIME2 NOT NULL CONSTRAINT DF_Submissions_created_at DEFAULT GETDATE()
    );
END
ELSE
BEGIN
    IF COL_LENGTH(N'dbo.Submissions', N'verdict') IS NULL
    BEGIN
        ALTER TABLE dbo.Submissions ADD verdict NVARCHAR(10) NULL;
    END

    IF COL_LENGTH(N'dbo.Submissions', N'memory_kb') IS NULL
    BEGIN
        IF COL_LENGTH(N'dbo.Submissions', N'memory_used_kb') IS NOT NULL
        BEGIN
            EXEC sp_rename N'dbo.Submissions.memory_used_kb', N'memory_kb', N'COLUMN';
        END
        ELSE
        BEGIN
            ALTER TABLE dbo.Submissions ADD memory_kb INT NULL;
        END
    END

    IF COL_LENGTH(N'dbo.Submissions', N'created_at') IS NULL
    BEGIN
        IF COL_LENGTH(N'dbo.Submissions', N'submitted_at') IS NOT NULL
        BEGIN
            DECLARE @submittedAtDefault NVARCHAR(128);
            DECLARE @dropSubmittedAtSql NVARCHAR(MAX);

            SELECT @submittedAtDefault = dc.name
            FROM sys.default_constraints dc
            INNER JOIN sys.columns c
                ON dc.parent_object_id = c.object_id AND dc.parent_column_id = c.column_id
            WHERE dc.parent_object_id = OBJECT_ID(N'dbo.Submissions')
              AND c.name = N'submitted_at';

            IF @submittedAtDefault IS NOT NULL
            BEGIN
                SET @dropSubmittedAtSql =
                    N'ALTER TABLE dbo.Submissions DROP CONSTRAINT ' + QUOTENAME(@submittedAtDefault) + N';';
                EXEC sp_executesql @dropSubmittedAtSql;
            END

            EXEC sp_rename N'dbo.Submissions.submitted_at', N'created_at', N'COLUMN';
            EXEC sp_executesql N'UPDATE dbo.Submissions SET created_at = GETDATE() WHERE created_at IS NULL;';
            EXEC sp_executesql N'ALTER TABLE dbo.Submissions ALTER COLUMN created_at DATETIME2 NOT NULL;';
            EXEC sp_executesql
                N'ALTER TABLE dbo.Submissions ADD CONSTRAINT DF_Submissions_created_at DEFAULT GETDATE() FOR created_at;';
        END
        ELSE
        BEGIN
            ALTER TABLE dbo.Submissions
                ADD created_at DATETIME2 NOT NULL CONSTRAINT DF_Submissions_created_at DEFAULT GETDATE();
        END
    END

    -- Ensure status default constraint is 'Pending'
    DECLARE @statusDefaultName NVARCHAR(128);
    DECLARE @statusDefaultDef NVARCHAR(MAX);
    DECLARE @dropStatusDefaultSql NVARCHAR(MAX);

    SELECT
        @statusDefaultName = dc.name,
        @statusDefaultDef = dc.definition
    FROM sys.default_constraints dc
    INNER JOIN sys.columns c
        ON dc.parent_object_id = c.object_id AND dc.parent_column_id = c.column_id
    WHERE dc.parent_object_id = OBJECT_ID(N'dbo.Submissions')
      AND c.name = N'status';

    IF @statusDefaultName IS NOT NULL
        AND (@statusDefaultDef COLLATE Latin1_General_CS_AS) NOT LIKE N'%''Pending''%'
    BEGIN
        SET @dropStatusDefaultSql =
            N'ALTER TABLE dbo.Submissions DROP CONSTRAINT ' + QUOTENAME(@statusDefaultName) + N';';
        EXEC sp_executesql @dropStatusDefaultSql;
        SET @statusDefaultName = NULL;
    END

    IF @statusDefaultName IS NULL
    BEGIN
        ALTER TABLE dbo.Submissions
            ADD CONSTRAINT DF_Submissions_status DEFAULT N'Pending' FOR status;
    END

    -- Normalize legacy uppercase PENDING rows if any exist
    UPDATE dbo.Submissions SET status = N'Pending' WHERE status = N'PENDING';
END
GO

-- 2. Idempotent check constraints for allowed languages & verdicts
IF OBJECT_ID(N'dbo.CK_Submissions_language', N'C') IS NULL
BEGIN
    ALTER TABLE dbo.Submissions
        ADD CONSTRAINT CK_Submissions_language CHECK (language IN (N'cpp', N'python'));
END
GO

IF OBJECT_ID(N'dbo.CK_Submissions_verdict', N'C') IS NULL
BEGIN
    ALTER TABLE dbo.Submissions
        ADD CONSTRAINT CK_Submissions_verdict CHECK (
            verdict IS NULL OR verdict IN (N'AC', N'WA', N'TLE', N'MLE', N'RE', N'CE')
        );
END
GO

-- 3. Idempotent indexes for lookup & polling queries
IF NOT EXISTS (
    SELECT 1 FROM sys.indexes
    WHERE name = N'IX_Submissions_user_id' AND object_id = OBJECT_ID(N'dbo.Submissions')
)
BEGIN
    CREATE NONCLUSTERED INDEX IX_Submissions_user_id ON dbo.Submissions (user_id, created_at DESC);
END
GO

IF NOT EXISTS (
    SELECT 1 FROM sys.indexes
    WHERE name = N'IX_Submissions_problem_id' AND object_id = OBJECT_ID(N'dbo.Submissions')
)
BEGIN
    CREATE NONCLUSTERED INDEX IX_Submissions_problem_id ON dbo.Submissions (problem_id, created_at DESC);
END
GO

IF NOT EXISTS (
    SELECT 1 FROM sys.indexes
    WHERE name = N'IX_Submissions_status_created_at' AND object_id = OBJECT_ID(N'dbo.Submissions')
)
BEGIN
    CREATE NONCLUSTERED INDEX IX_Submissions_status_created_at ON dbo.Submissions (status, created_at);
END
GO
