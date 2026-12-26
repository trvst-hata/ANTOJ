-- Migration 013: Password reset tokens table for ANTOJ-116
USE ANTOJ;
GO

SET ANSI_NULLS ON;
SET QUOTED_IDENTIFIER ON;
GO

IF OBJECT_ID('dbo.PasswordResetTokens', 'U') IS NULL
BEGIN
    CREATE TABLE dbo.PasswordResetTokens (
        id INT IDENTITY(1,1) NOT NULL PRIMARY KEY,
        user_id INT NOT NULL,
        token_hash VARCHAR(64) NOT NULL,
        expires_at DATETIMEOFFSET NOT NULL,
        used_at DATETIMEOFFSET NULL,
        created_at DATETIMEOFFSET NOT NULL CONSTRAINT DF_PasswordResetTokens_created_at DEFAULT SYSUTCDATETIME(),
        CONSTRAINT UQ_PasswordResetTokens_token_hash UNIQUE (token_hash),
        CONSTRAINT FK_PasswordResetTokens_user FOREIGN KEY (user_id) REFERENCES dbo.Users(id) ON DELETE CASCADE
    );
    CREATE INDEX IX_PasswordResetTokens_user_id ON dbo.PasswordResetTokens(user_id);
    CREATE INDEX IX_PasswordResetTokens_expires_at ON dbo.PasswordResetTokens(expires_at);
END;
GO
