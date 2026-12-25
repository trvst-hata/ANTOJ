-- Migration 006: Add compile_error to Submissions and memory_kb to SubmissionResults (ANTOJ-76 / US-12)
-- Idempotent script compatible with existing ANTOJ SQL Server schema.

IF COL_LENGTH('Submissions', 'compile_error') IS NULL
BEGIN
    ALTER TABLE Submissions ADD compile_error NVARCHAR(MAX) NULL;
END
GO

IF COL_LENGTH('SubmissionResults', 'memory_kb') IS NULL
BEGIN
    ALTER TABLE SubmissionResults ADD memory_kb INT NULL;
END
GO
