-- Migration 011: ProblemComments for discussions and 1-level replies under problems (ANTOJ-120)
USE ANTOJ;
GO

SET ANSI_NULLS ON;
SET QUOTED_IDENTIFIER ON;
GO

IF OBJECT_ID('dbo.ProblemComments', 'U') IS NULL
BEGIN
    CREATE TABLE dbo.ProblemComments (
        id INT IDENTITY(1,1) NOT NULL PRIMARY KEY,
        problem_id INT NOT NULL,
        user_id INT NOT NULL,
        parent_id INT NULL,
        content NVARCHAR(MAX) NOT NULL,
        is_pinned BIT NOT NULL CONSTRAINT DF_ProblemComments_is_pinned DEFAULT 0,
        created_at DATETIME2 NOT NULL CONSTRAINT DF_ProblemComments_created_at DEFAULT SYSUTCDATETIME(),
        updated_at DATETIME2 NOT NULL CONSTRAINT DF_ProblemComments_updated_at DEFAULT SYSUTCDATETIME(),
        CONSTRAINT FK_ProblemComments_problem FOREIGN KEY (problem_id) REFERENCES dbo.Problems(id) ON DELETE CASCADE,
        -- Không đặt CASCADE trên user_id / parent_id để tránh multiple cascade paths trên SQL Server
        CONSTRAINT FK_ProblemComments_user FOREIGN KEY (user_id) REFERENCES dbo.Users(id),
        CONSTRAINT FK_ProblemComments_parent FOREIGN KEY (parent_id) REFERENCES dbo.ProblemComments(id)
    );
    CREATE INDEX IX_ProblemComments_problem_id ON dbo.ProblemComments(problem_id);
    CREATE INDEX IX_ProblemComments_parent_id ON dbo.ProblemComments(parent_id);
END;
GO
