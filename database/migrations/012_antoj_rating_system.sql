-- Migration 012: Rating system (Users rating columns, Contests is_rated, RatingHistory table)
USE ANTOJ;
GO

SET ANSI_NULLS ON;
SET QUOTED_IDENTIFIER ON;
GO

-- 1. Add rating columns to dbo.Users
IF COL_LENGTH('dbo.Users', 'rating') IS NULL
BEGIN
    ALTER TABLE dbo.Users ADD rating INT NOT NULL CONSTRAINT DF_Users_rating DEFAULT 1200;
END;
GO

IF COL_LENGTH('dbo.Users', 'max_rating') IS NULL
BEGIN
    ALTER TABLE dbo.Users ADD max_rating INT NOT NULL CONSTRAINT DF_Users_max_rating DEFAULT 1200;
END;
GO

IF COL_LENGTH('dbo.Users', 'contests_rated') IS NULL
BEGIN
    ALTER TABLE dbo.Users ADD contests_rated INT NOT NULL CONSTRAINT DF_Users_contests_rated DEFAULT 0;
END;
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
