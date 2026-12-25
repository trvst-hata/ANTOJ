-- Migration 014: LQDOJ upgrades — partial scoring, problem max_score, contest passwords,
-- rich Markdown/HTML announcements, community proposals, and community reports.
USE ANTOJ;
GO

SET ANSI_NULLS ON;
SET QUOTED_IDENTIFIER ON;
GO

-- 1. Problems.max_score
IF COL_LENGTH('dbo.Problems', 'max_score') IS NULL
BEGIN
    ALTER TABLE dbo.Problems ADD max_score INT NOT NULL CONSTRAINT DF_Problems_max_score DEFAULT 100;
END;
GO

-- 2. Submissions.score & Submissions.max_score
IF COL_LENGTH('dbo.Submissions', 'score') IS NULL
BEGIN
    ALTER TABLE dbo.Submissions ADD score FLOAT NOT NULL CONSTRAINT DF_Submissions_score DEFAULT 0;
END;
GO

IF COL_LENGTH('dbo.Submissions', 'max_score') IS NULL
BEGIN
    ALTER TABLE dbo.Submissions ADD max_score INT NOT NULL CONSTRAINT DF_Submissions_max_score DEFAULT 100;
END;
GO

-- Backfill existing AC submissions to full problem max_score
UPDATE s
SET s.score = p.max_score,
    s.max_score = p.max_score
FROM dbo.Submissions s
INNER JOIN dbo.Problems p ON p.id = s.problem_id
WHERE s.verdict = 'AC' AND s.score = 0;
GO

-- 3. Contests.password_hash
IF COL_LENGTH('dbo.Contests', 'password_hash') IS NULL
BEGIN
    ALTER TABLE dbo.Contests ADD password_hash NVARCHAR(255) NULL;
END;
GO

-- 3b. Users profile fields (avatar, display_name, school, bio)
IF COL_LENGTH('dbo.Users', 'avatar_url') IS NULL
BEGIN
    ALTER TABLE dbo.Users ADD avatar_url NVARCHAR(MAX) NULL;
END;
GO

IF COL_LENGTH('dbo.Users', 'display_name') IS NULL
BEGIN
    ALTER TABLE dbo.Users ADD display_name NVARCHAR(120) NULL;
END;
GO

IF COL_LENGTH('dbo.Users', 'school') IS NULL
BEGIN
    ALTER TABLE dbo.Users ADD school NVARCHAR(160) NULL;
END;
GO

IF COL_LENGTH('dbo.Users', 'bio') IS NULL
BEGIN
    ALTER TABLE dbo.Users ADD bio NVARCHAR(1000) NULL;
END;
GO

-- 4. Announcements (rich Markdown/HTML home feed)
IF OBJECT_ID('dbo.Announcements', 'U') IS NULL
BEGIN
    CREATE TABLE dbo.Announcements (
        id INT IDENTITY(1,1) NOT NULL PRIMARY KEY,
        title NVARCHAR(250) NOT NULL,
        content_md NVARCHAR(MAX) NOT NULL,
        tag NVARCHAR(50) NOT NULL CONSTRAINT DF_Announcements_tag DEFAULT N'Thông báo',
        is_pinned BIT NOT NULL CONSTRAINT DF_Announcements_is_pinned DEFAULT 0,
        author_id INT NULL,
        created_at DATETIME2 NOT NULL CONSTRAINT DF_Announcements_created_at DEFAULT SYSUTCDATETIME(),
        updated_at DATETIME2 NOT NULL CONSTRAINT DF_Announcements_updated_at DEFAULT SYSUTCDATETIME(),
        CONSTRAINT FK_Announcements_author FOREIGN KEY (author_id) REFERENCES dbo.Users(id) ON DELETE SET NULL
    );
    CREATE INDEX IX_Announcements_pinned_created ON dbo.Announcements(is_pinned DESC, created_at DESC);
END;
GO

-- 5. AnnouncementLikes
IF OBJECT_ID('dbo.AnnouncementLikes', 'U') IS NULL
BEGIN
    CREATE TABLE dbo.AnnouncementLikes (
        id INT IDENTITY(1,1) NOT NULL PRIMARY KEY,
        announcement_id INT NOT NULL,
        user_id INT NOT NULL,
        created_at DATETIME2 NOT NULL CONSTRAINT DF_AnnouncementLikes_created_at DEFAULT SYSUTCDATETIME(),
        CONSTRAINT UQ_AnnouncementLikes_ann_user UNIQUE (announcement_id, user_id),
        CONSTRAINT FK_AnnouncementLikes_ann FOREIGN KEY (announcement_id) REFERENCES dbo.Announcements(id) ON DELETE CASCADE,
        CONSTRAINT FK_AnnouncementLikes_user FOREIGN KEY (user_id) REFERENCES dbo.Users(id) ON DELETE CASCADE
    );
END;
GO

-- 6. AnnouncementComments
IF OBJECT_ID('dbo.AnnouncementComments', 'U') IS NULL
BEGIN
    CREATE TABLE dbo.AnnouncementComments (
        id INT IDENTITY(1,1) NOT NULL PRIMARY KEY,
        announcement_id INT NOT NULL,
        user_id INT NOT NULL,
        content NVARCHAR(MAX) NOT NULL,
        created_at DATETIME2 NOT NULL CONSTRAINT DF_AnnouncementComments_created_at DEFAULT SYSUTCDATETIME(),
        CONSTRAINT FK_AnnouncementComments_ann FOREIGN KEY (announcement_id) REFERENCES dbo.Announcements(id) ON DELETE CASCADE,
        CONSTRAINT FK_AnnouncementComments_user FOREIGN KEY (user_id) REFERENCES dbo.Users(id) ON DELETE CASCADE
    );
    CREATE INDEX IX_AnnouncementComments_ann_created ON dbo.AnnouncementComments(announcement_id, created_at ASC);
END;
GO

-- 7. CommunityProposals (PROBLEM / CONTEST / IDEA)
IF OBJECT_ID('dbo.CommunityProposals', 'U') IS NULL
BEGIN
    CREATE TABLE dbo.CommunityProposals (
        id INT IDENTITY(1,1) NOT NULL PRIMARY KEY,
        proposal_type NVARCHAR(20) NOT NULL,
        title NVARCHAR(250) NOT NULL,
        content_md NVARCHAR(MAX) NOT NULL,
        difficulty NVARCHAR(20) NULL,
        sample_input NVARCHAR(MAX) NULL,
        sample_output NVARCHAR(MAX) NULL,
        status NVARCHAR(20) NOT NULL CONSTRAINT DF_CommunityProposals_status DEFAULT 'PENDING',
        review_note NVARCHAR(500) NULL,
        user_id INT NOT NULL,
        reviewed_by INT NULL,
        created_at DATETIME2 NOT NULL CONSTRAINT DF_CommunityProposals_created_at DEFAULT SYSUTCDATETIME(),
        reviewed_at DATETIME2 NULL,
        CONSTRAINT CK_CommunityProposals_type CHECK (proposal_type IN ('PROBLEM', 'CONTEST', 'IDEA')),
        CONSTRAINT CK_CommunityProposals_status CHECK (status IN ('PENDING', 'APPROVED', 'REJECTED')),
        CONSTRAINT FK_CommunityProposals_user FOREIGN KEY (user_id) REFERENCES dbo.Users(id) ON DELETE CASCADE,
        CONSTRAINT FK_CommunityProposals_reviewer FOREIGN KEY (reviewed_by) REFERENCES dbo.Users(id)
    );
    CREATE INDEX IX_CommunityProposals_type_status ON dbo.CommunityProposals(proposal_type, status, created_at DESC);
END;
GO

-- 8. CommunityReports (BUG / CHEATING / OTHER)
IF OBJECT_ID('dbo.CommunityReports', 'U') IS NULL
BEGIN
    CREATE TABLE dbo.CommunityReports (
        id INT IDENTITY(1,1) NOT NULL PRIMARY KEY,
        report_type NVARCHAR(20) NOT NULL,
        title NVARCHAR(250) NOT NULL,
        description NVARCHAR(MAX) NOT NULL,
        target_url NVARCHAR(500) NULL,
        status NVARCHAR(20) NOT NULL CONSTRAINT DF_CommunityReports_status DEFAULT 'OPEN',
        admin_note NVARCHAR(500) NULL,
        user_id INT NOT NULL,
        handled_by INT NULL,
        created_at DATETIME2 NOT NULL CONSTRAINT DF_CommunityReports_created_at DEFAULT SYSUTCDATETIME(),
        resolved_at DATETIME2 NULL,
        CONSTRAINT CK_CommunityReports_type CHECK (report_type IN ('BUG', 'CHEATING', 'OTHER')),
        CONSTRAINT CK_CommunityReports_status CHECK (status IN ('OPEN', 'IN_PROGRESS', 'RESOLVED', 'DISMISSED')),
        CONSTRAINT FK_CommunityReports_user FOREIGN KEY (user_id) REFERENCES dbo.Users(id) ON DELETE CASCADE,
        CONSTRAINT FK_CommunityReports_handler FOREIGN KEY (handled_by) REFERENCES dbo.Users(id)
    );
    CREATE INDEX IX_CommunityReports_type_status ON dbo.CommunityReports(report_type, status, created_at DESC);
END;
GO

-- 9. Seed 2 initial Markdown/HTML announcements if empty
IF NOT EXISTS (SELECT 1 FROM dbo.Announcements)
BEGIN
    DECLARE @seed_author INT = (SELECT TOP 1 id FROM dbo.Users WHERE UPPER(role) IN ('SUPER_ADMIN', 'ADMIN') ORDER BY id ASC);

    INSERT INTO dbo.Announcements (title, content_md, tag, is_pinned, author_id)
    VALUES (
        N'Chào mừng đến với ANTOJ — Nâng cấp chấm điểm từng phần (PA) & hệ thống Rating',
        N'<p>Hệ thống <strong>ANT Online Judge (ANTOJ)</strong> vừa hoàn tất đợt nâng cấp lớn mang phong cách cộng đồng OJ hiện đại:</p>

- **Chấm điểm từng phần (`PA`)**: Máy chấm không còn dừng ngay khi gặp test sai đầu tiên — mọi test case đều được chạy để tính điểm tỷ lệ chính xác theo `max_score` do Setter cấu hình.
- **Kỳ thi có mật khẩu & tính Rating (`Rated / Unrated`)**: Ban tổ chức có thể đặt mật khẩu bảo vệ phòng thi và tùy chọn kỳ thi có tính điểm Elo hay không.
- **Đề xuất & Báo cáo cộng đồng**: Truy cập menu **`•••`** trên thanh điều hướng để **Đề xuất bài tập**, **Đề xuất kỳ thi**, **Đề xuất ý tưởng**, **Báo cáo lỗi** và sử dụng bộ **Công cụ hỗ trợ thi**.

<div class="rounded-lg border border-teal-200 bg-teal-50 p-3 text-teal-900">
  <strong>Mẹo nhỏ:</strong> Tài khoản chưa tham gia kỳ thi Rated nào bắt đầu ở trạng thái <code>Unrated (0)</code> và sẽ được tính điểm Elo ngay sau kỳ thi đầu tiên.
</div>',
        N'Hệ thống',
        1,
        @seed_author
    );

    INSERT INTO dbo.Announcements (title, content_md, tag, is_pinned, author_id)
    VALUES (
        N'Call for Problems: Đóng góp đề bài & tổ chức kỳ thi nội bộ cùng Nhóm học tập',
        N'Bạn có ý tưởng bài toán hay hoặc muốn tổ chức một buổi luyện tập cùng lớp/CLB?

1. **Tạo Nhóm / Lớp học** tại mục [Nhóm](/orgs) để thêm bài tập, khóa học, quiz và kỳ thi nội bộ (không cần quyền Admin hệ thống).
2. **Gửi đề xuất bài tập hoặc kỳ thi** trực tiếp tại mục [Đề xuất bài tập](/proposals?type=PROBLEM) để đội ngũ Setter thẩm định và đưa lên kho bài chung.

Công thức toán học hỗ trợ đầy đủ **LaTeX / KaTeX**, ví dụ: độ phức tạp mục tiêu $O(N \log N)$ với $1 \le N \le 2 \cdot 10^5$.

Chúc các bạn luyện tập hiệu quả và đạt nhiều **AC**!',
        N'Cộng đồng',
        0,
        @seed_author
    );
END;
GO
