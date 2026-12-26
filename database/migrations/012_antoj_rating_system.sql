-- Migration 012: Rating system (Users rating columns, Contests is_rated, RatingHistory table)
USE ANTOJ;
GO

SET ANSI_NULLS ON;
SET QUOTED_IDENTIFIER ON;
GO

-- 1. Add rating columns to dbo.Users
IF COL_LENGTH('dbo.Users', 'rating') IS NULL
BEGIN
    ALTER TABLE dbo.Users ADD rating INT NOT NULL CONSTRAINT DF_Users_rating DEFAULT 0;
END;
GO

IF COL_LENGTH('dbo.Users', 'max_rating') IS NULL
BEGIN
    ALTER TABLE dbo.Users ADD max_rating INT NOT NULL CONSTRAINT DF_Users_max_rating DEFAULT 0;
END;
GO

IF COL_LENGTH('dbo.Users', 'contests_rated') IS NULL
BEGIN
    ALTER TABLE dbo.Users ADD contests_rated INT NOT NULL CONSTRAINT DF_Users_contests_rated DEFAULT 0;
END;
GO

-- Ensure existing databases migrated with DEFAULT 1200 switch to DEFAULT 0 (Unrated)
IF EXISTS (
    SELECT 1
    FROM sys.default_constraints dc
    INNER JOIN sys.columns c ON c.object_id = dc.parent_object_id AND c.column_id = dc.parent_column_id
    WHERE dc.parent_object_id = OBJECT_ID('dbo.Users')
      AND c.name = 'rating'
      AND dc.definition <> '((0))'
)
BEGIN
    DECLARE @df_rating sysname;
    DECLARE @sql_rating nvarchar(max);
    SELECT @df_rating = dc.name
    FROM sys.default_constraints dc
    INNER JOIN sys.columns c ON c.object_id = dc.parent_object_id AND c.column_id = dc.parent_column_id
    WHERE dc.parent_object_id = OBJECT_ID('dbo.Users') AND c.name = 'rating';
    SET @sql_rating = N'ALTER TABLE dbo.Users DROP CONSTRAINT ' + QUOTENAME(@df_rating);
    EXEC sp_executesql @sql_rating;
    ALTER TABLE dbo.Users ADD CONSTRAINT DF_Users_rating DEFAULT 0 FOR rating;
END;
GO

IF EXISTS (
    SELECT 1
    FROM sys.default_constraints dc
    INNER JOIN sys.columns c ON c.object_id = dc.parent_object_id AND c.column_id = dc.parent_column_id
    WHERE dc.parent_object_id = OBJECT_ID('dbo.Users')
      AND c.name = 'max_rating'
      AND dc.definition <> '((0))'
)
BEGIN
    DECLARE @df_max_rating sysname;
    DECLARE @sql_max_rating nvarchar(max);
    SELECT @df_max_rating = dc.name
    FROM sys.default_constraints dc
    INNER JOIN sys.columns c ON c.object_id = dc.parent_object_id AND c.column_id = dc.parent_column_id
    WHERE dc.parent_object_id = OBJECT_ID('dbo.Users') AND c.name = 'max_rating';
    SET @sql_max_rating = N'ALTER TABLE dbo.Users DROP CONSTRAINT ' + QUOTENAME(@df_max_rating);
    EXEC sp_executesql @sql_max_rating;
    ALTER TABLE dbo.Users ADD CONSTRAINT DF_Users_max_rating DEFAULT 0 FOR max_rating;
END;
GO

UPDATE dbo.Users
SET rating = 0, max_rating = 0
WHERE contests_rated = 0 AND rating = 1200 AND max_rating = 1200;
GO

-- 2. Add is_rated and rating_calculated_at to dbo.Contests
IF COL_LENGTH('dbo.Contests', 'is_rated') IS NULL
BEGIN
    ALTER TABLE dbo.Contests ADD is_rated BIT NOT NULL CONSTRAINT DF_Contests_is_rated DEFAULT 1;
END;
GO

IF COL_LENGTH('dbo.Contests', 'rating_calculated_at') IS NULL
BEGIN
    ALTER TABLE dbo.Contests ADD rating_calculated_at DATETIME2 NULL;
END;
GO

-- 3. Create dbo.RatingHistory
IF OBJECT_ID('dbo.RatingHistory', 'U') IS NULL
BEGIN
    CREATE TABLE dbo.RatingHistory (
        id INT IDENTITY(1,1) NOT NULL PRIMARY KEY,
        user_id INT NOT NULL,
        contest_id INT NOT NULL,
        rank INT NOT NULL,
        old_rating INT NOT NULL,
        new_rating INT NOT NULL,
        delta INT NOT NULL,
        recorded_at DATETIME2 NOT NULL CONSTRAINT DF_RatingHistory_recorded_at DEFAULT SYSUTCDATETIME(),
        CONSTRAINT UQ_RatingHistory_contest_user UNIQUE (contest_id, user_id),
        CONSTRAINT FK_RatingHistory_user FOREIGN KEY (user_id) REFERENCES dbo.Users(id) ON DELETE CASCADE,
        CONSTRAINT FK_RatingHistory_contest FOREIGN KEY (contest_id) REFERENCES dbo.Contests(id) ON DELETE CASCADE
    );
    CREATE INDEX IX_RatingHistory_user_recorded ON dbo.RatingHistory(user_id, recorded_at);
    CREATE INDEX IX_RatingHistory_contest ON dbo.RatingHistory(contest_id);
END;
GO
