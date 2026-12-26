export type ContestStatus = 'UPCOMING' | 'RUNNING' | 'ENDED';
export type ContestFilterStatus = 'ALL' | ContestStatus;

export interface ContestProblemItem {
  id: number;
  problem_id: number;
  problem_code: string;
  title: string;
  label: string;
  points: number;
  order_index: number;
  solved_count: number;
  my_status?: 'AC' | 'WA' | null;
}

export interface ContestSummary {
  id: number;
  title: string;
  description?: string | null;
  start_time: string;
  end_time: string;
  duration_minutes: number;
  status: ContestStatus;
  participant_count: number;
  problem_count: number;
  is_registered: boolean;
  org_id?: number | null;
  org_name?: string | null;
  org_code?: string | null;
  can_manage?: boolean;
  is_rated?: boolean;
  rating_calculated_at?: string | null;
  has_password?: boolean;
  created_by?: number | null;
  created_at: string;
}

export interface ContestListResponse {
  items: ContestSummary[];
  total: number;
}

export interface ContestDetail extends ContestSummary {
  problems: ContestProblemItem[];
}

export interface ContestCreatePayload {
  title: string;
  description?: string | null;
  start_time: string;
  end_time: string;
  is_rated?: boolean;
  password?: string | null;
}

export interface ContestUpdatePayload {
  title?: string;
  description?: string | null;
  start_time?: string;
  end_time?: string;
  is_rated?: boolean;
  password?: string | null;
  clear_password?: boolean;
}

export interface ContestProblemAttachPayload {
  problem_code: string;
  label: string;
  points: number;
  order_index: number;
}

export interface ContestRegistrationResponse {
  contest_id: number;
  user_id: number;
  registered_at: string;
  message: string;
}

export interface StandingProblemCell {
  status: 'AC' | 'WA' | 'NONE';
  wrong_attempts: number;
  time_minutes?: number | null;
}

export interface StandingRow {
  rank: number;
  user_id: number;
  username: string;
  total_score: number;
  solved_count: number;
  penalty_minutes: number;
  problems: Record<string, StandingProblemCell>;
}

export interface ContestStandingsResponse {
  contest_id: number;
  title: string;
  status: ContestStatus;
  problem_labels: string[];
  standings: StandingRow[];
}
