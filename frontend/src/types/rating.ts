import type { ContestSummary } from '@/types/contest';

export type RatingTierName =
  | 'Unrated'
  | 'Newbie'
  | 'Pupil'
  | 'Specialist'
  | 'Expert'
  | 'Candidate Master'
  | 'Master'
  | 'Grandmaster';

export type LeaderboardSortBy = 'rating' | 'score' | 'contribution';

export interface LeaderboardUserItem {
  rank: number;
  user_id: number;
  username: string;
  role: string;
  avatar_url?: string | null;
  display_name?: string | null;
  rating: number;
  max_rating: number;
  tier: RatingTierName;
  contests_rated: number;
  solved_count: number;
  total_score: number;
  contribution: number;
  rating_rank: number;
  score_rank: number;
  contribution_rank: number;
}

export interface LeaderboardResponse {
  items: LeaderboardUserItem[];
  total: number;
  sort_by?: LeaderboardSortBy;
  my_rank: LeaderboardUserItem | NoneOrItem;
}

type NoneOrItem = LeaderboardUserItem | null;

export interface RatingHistoryItem {
  contest_id: number;
  contest_title: string;
  rank: number;
  old_rating: number;
  new_rating: number;
  delta: number;
  recorded_at: string;
}

export interface RecentAcceptedItem {
  problem_id: number;
  problem_code: string;
  problem_title: string;
  difficulty: string;
  accepted_at: string;
}

export interface UserRecentSubmissionItem {
  id: number;
  problem_id: number;
  problem_code: string;
  problem_title: string;
  language: string;
  verdict: string | null;
  score: number;
  max_score: number;
  execution_time_ms: number | null;
  created_at: string;
}

export interface UserProfileUpdatePayload {
  display_name?: string | null;
  school?: string | null;
  bio?: string | null;
  avatar_url?: string | null;
}

export interface UserProfileResponse {
  user_id: number;
  username: string;
  role: string;
  avatar_url?: string | null;
  display_name?: string | null;
  school?: string | null;
  bio?: string | null;
  created_at: string;
  rating: number;
  max_rating: number;
  min_rating: number;
  tier: RatingTierName;
  rank: number;
  contests_rated: number;
  solved_count: number;
  total_score: number;
  score_rank: number;
  contribution: number;
  contribution_rank: number;
  submissions_count: number;
  ac_rate: number;
  submissions_last_year: number;
  submission_heatmap: Record<string, number>;
  rating_history: RatingHistoryItem[];
  recent_accepted: RecentAcceptedItem[];
  recent_submissions: UserRecentSubmissionItem[];
}

export interface HomePlatformStats {
  total_problems: number;
  total_users: number;
  total_submissions: number;
  total_contests: number;
}

export interface HomeSummaryResponse {
  stats: HomePlatformStats;
  top_rated: LeaderboardUserItem[];
  my_rating: LeaderboardUserItem | null;
  my_recent_history: RatingHistoryItem[];
  recent_contests: ContestSummary[];
}

export interface ContestRatingChangeItem {
  user_id: number;
  username: string;
  rank: number;
  old_rating: number;
  new_rating: number;
  delta: number;
}

export interface ContestRatingCalculateResponse {
  contest_id: number;
  contest_title: string;
  updated_count: number;
  calculated_at: string;
  changes: ContestRatingChangeItem[];
}
