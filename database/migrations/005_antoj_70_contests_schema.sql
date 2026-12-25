-- Migration 005: Contests, ContestProblems, ContestRegistrations, and Submissions.contest_id (ANTOJ-70 / US-11)
-- Idempotent script compatible with existing ANTOJ SQL Server schema.

IF OBJECT_ID('Contests', 'U') IS NULL
CREATE TABLE Contests (
    id INT IDENTITY(1,1) PRIMARY KEY,
    title NVARCHAR(200) NOT NULL,
    description NVARCHAR(MAX) NULL,
    start_time DATETIME2 NOT NULL,
    end_time DATETIME2 NOT NULL,
    created_by INT NULL FOREIGN KEY REFERENCES Users(id),
    created_at DATETIME2 NOT NULL CONSTRAINT DF_Contests_created_at DEFAULT GETDATE()
);
GO

IF OBJECT_ID('ContestProblems', 'U') IS NULL
CREATE TABLE ContestProblems (
    id INT IDENTITY(1,1) PRIMARY KEY,
    contest_id INT NOT NULL FOREIGN KEY REFERENCES Contests(id) ON DELETE CASCADE,
    problem_id INT NOT NULL FOREIGN KEY REFERENCES Problems(id),
    label NVARCHAR(10) NOT NULL,
    points INT NOT NULL CONSTRAINT DF_ContestProblems_points DEFAULT 100,
    order_index INT NOT NULL CONSTRAINT DF_ContestProblems_order_index DEFAULT 1,
    CONSTRAINT UQ_ContestProblems_contest_problem UNIQUE (contest_id, problem_id),
    CONSTRAINT UQ_ContestProblems_contest_label UNIQUE (contest_id, label)
);
GO

IF OBJECT_ID('ContestRegistrations', 'U') IS NULL
CREATE TABLE ContestRegistrations (
    id INT IDENTITY(1,1) PRIMARY KEY,
    contest_id INT NOT NULL FOREIGN KEY REFERENCES Contests(id) ON DELETE CASCADE,
    user_id INT NOT NULL FOREIGN KEY REFERENCES Users(id),
    registered_at DATETIME2 NOT NULL CONSTRAINT DF_ContestRegistrations_registered_at DEFAULT GETDATE(),
    CONSTRAINT UQ_ContestRegistrations_contest_user UNIQUE (contest_id, user_id)
);
GO

IF COL_LENGTH('Submissions', 'contest_id') IS NULL
BEGIN
    ALTER TABLE Submissions ADD contest_id INT NULL;
END
GO

IF NOT EXISTS (
    SELECT 1 FROM sys.foreign_keys
    WHERE name = N'FK_Submissions_Contests' AND parent_object_id = OBJECT_ID(N'dbo.Submissions')
)
BEGIN
    ALTER TABLE Submissions
    ADD CONSTRAINT FK_Submissions_Contests FOREIGN KEY (contest_id) REFERENCES Contests(id);
END
GO

IF NOT EXISTS (
    SELECT 1 FROM sys.indexes
    WHERE name = N'IX_Submissions_contest_user_problem' AND object_id = OBJECT_ID(N'dbo.Submissions')
)
BEGIN
    CREATE INDEX IX_Submissions_contest_user_problem ON dbo.Submissions (contest_id, user_id, problem_id);
END
GO
