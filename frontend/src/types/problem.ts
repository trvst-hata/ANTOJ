export type ProblemDifficulty = 'EASY' | 'MEDIUM' | 'HARD';

export interface ProblemSummary {
  id: number;
  code: string;
  title: string;
  difficulty: ProblemDifficulty;
  time_limit_ms: number;
  memory_limit_mb: number;
  is_public: boolean;
  contest_id?: number | null;
  created_at: string;
}

export interface ProblemListResponse {
  items: ProblemSummary[];
  total: number;
  page: number;
  page_size: number;
  total_pages: number;
}

export interface ProblemQueryParams {
  search?: string;
  difficulty?: ProblemDifficulty | 'ALL';
  page?: number;
  page_size?: number;
}
