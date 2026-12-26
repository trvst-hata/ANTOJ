export interface CommentAuthor {
  id: number;
  username: string;
  role: string;
}

export interface CommentItem {
  id: number;
  problem_id: number;
  parent_id: number | null;
  content: string;
  is_pinned: boolean;
  created_at: string;
  updated_at: string;
  author: CommentAuthor;
  can_edit: boolean;
  can_delete: boolean;
  can_pin: boolean;
  replies: CommentItem[];
}

export interface CommentListResponse {
  is_locked: boolean;
  lock_reason: string | null;
  comments: CommentItem[];
}

export interface CommentCreatePayload {
  content: string;
  parent_id?: number | null;
}

export interface CommentUpdatePayload {
  content?: string;
  is_pinned?: boolean;
}