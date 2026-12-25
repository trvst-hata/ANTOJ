export type ProposalType = 'PROBLEM' | 'CONTEST' | 'IDEA';
export type ProposalStatus = 'PENDING' | 'APPROVED' | 'REJECTED';
export type ReportType = 'BUG' | 'CHEATING' | 'OTHER';
export type ReportStatus = 'OPEN' | 'IN_PROGRESS' | 'RESOLVED' | 'DISMISSED';

export interface AnnouncementItem {
  id: number;
  title: string;
  content_md: string;
  tag: string;
  is_pinned: boolean;
  author_id: number | null;
  author_username: string | null;
  author_avatar_url: string | null;
  likes_count: number;
  comments_count: number;
  liked_by_me: boolean;
  created_at: string;
  updated_at: string;
}

export interface AnnouncementListResponse {
  items: AnnouncementItem[];
  total: number;
  can_manage: boolean;
}

export interface AnnouncementCreatePayload {
  title: string;
  content_md: string;
  tag: string;
  is_pinned?: boolean;
}

export interface AnnouncementCommentItem {
  id: number;
  announcement_id: number;
  user_id: number;
  username: string;
  avatar_url: string | null;
  content: string;
  created_at: string;
}

export interface AnnouncementLikeToggleResponse {
  announcement_id: number;
  likes_count: number;
  liked_by_me: boolean;
}

export interface ProposalItem {
  id: number;
  proposal_type: ProposalType;
  title: string;
  content_md: string;
  difficulty: string | null;
  sample_input: string | null;
  sample_output: string | null;
  status: ProposalStatus;
  review_note: string | null;
  user_id: number;
  username: string;
  reviewed_by: number | null;
  reviewer_username: string | null;
  created_at: string;
  reviewed_at: string | null;
}

export interface ProposalListResponse {
  items: ProposalItem[];
  total: number;
  can_review: boolean;
}

export interface ProposalCreatePayload {
  proposal_type: ProposalType;
  title: string;
  content_md: string;
  difficulty?: string | null;
  sample_input?: string | null;
  sample_output?: string | null;
}

export interface ReportItem {
  id: number;
  report_type: ReportType;
  title: string;
  description: string;
  target_url: string | null;
  status: ReportStatus;
  admin_note: string | null;
  user_id: number;
  username: string;
  handled_by: number | null;
  handler_username: string | null;
  created_at: string;
  resolved_at: string | null;
}

export interface ReportListResponse {
  items: ReportItem[];
  total: number;
  can_manage: boolean;
}

export interface ReportCreatePayload {
  report_type: ReportType;
  title: string;
  description: string;
  target_url?: string | null;
}
