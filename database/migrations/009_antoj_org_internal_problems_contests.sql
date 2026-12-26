-- Migration 009: Add org_id to Problems and Contests for Organization internal problems & contests
USE ANTOJ;
GO

SET ANSI_NULLS ON;
SET QUOTED_IDENTIFIER ON;
GO

IF COL_LENGTH('dbo.Problems', 'org_id') IS NULL
BEGIN
    ALTER TABLE dbo.Problems ADD org_id INT NULL;
END;
GO

IF OBJECT_ID('dbo.FK_Problems_org', 'F') IS NULL
BEGIN
    ALTER TABLE dbo.Problems
        ADD CONSTRAINT FK_Problems_org FOREIGN KEY (org_id)
        REFERENCES dbo.Organizations(id) ON DELETE SET NULL;
END;
GO

IF NOT EXISTS (
    SELECT 1 FROM sys.indexes
    WHERE name = 'IX_Problems_org_id' AND object_id = OBJECT_ID('dbo.Problems')
)
BEGIN
    CREATE INDEX IX_Problems_org_id ON dbo.Problems(org_id);
END;
GO

IF COL_LENGTH('dbo.Contests', 'org_id') IS NULL
BEGIN
    ALTER TABLE dbo.Contests ADD org_id INT NULL;
END;
GO

IF OBJECT_ID('dbo.FK_Contests_org', 'F') IS NULL
BEGIN
    ALTER TABLE dbo.Contests
        ADD CONSTRAINT FK_Contests_org FOREIGN KEY (org_id)
        REFERENCES dbo.Organizations(id) ON DELETE SET NULL;
END;
GO

IF NOT EXISTS (
    SELECT 1 FROM sys.indexes
    WHERE name = 'IX_Contests_org_id' AND object_id = OBJECT_ID('dbo.Contests')
)
BEGIN
    CREATE INDEX IX_Contests_org_id ON dbo.Contests(org_id);
END;
GO
