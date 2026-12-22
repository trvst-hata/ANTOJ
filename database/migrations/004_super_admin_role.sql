-- Add supreme SUPER_ADMIN role above ADMIN in dbo.Users

USE ANTOJ;
GO

SET NOCOUNT ON;
GO

IF OBJECT_ID(N'dbo.Users', N'U') IS NOT NULL
BEGIN
    IF OBJECT_ID(N'dbo.CK_Users_role', N'C') IS NOT NULL
    BEGIN
        ALTER TABLE dbo.Users DROP CONSTRAINT CK_Users_role;
    END

    ALTER TABLE dbo.Users
        ADD CONSTRAINT CK_Users_role
        CHECK (role IN (N'USER', N'STUDENT', N'SETTER', N'ADMIN', N'SUPER_ADMIN'));
END
GO
