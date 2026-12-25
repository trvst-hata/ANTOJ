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

export interface LeaderboardUserItem {
  rank: number;
  user_id: number;
  username: string;
  role: string;
  rating: number;
  max_rating: number;
  tier: RatingTierName;
  contests_rated: number;
  solved_count: number;
}

export interface LeaderboardResponse {
  items: LeaderboardUserItem[];
  total: number;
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

export interface UserProfileResponse {
  user_id: number;
  username: string;
  role: string;
  created_at: string;
  rating: number;
  max_rating: number;
  tier: RatingTierName;
  rank: number;
  contests_rated: number;
  solved_count: number;
  submissions_count: number;
  ac_rate: number;
  rating_history: RatingHistoryItem[];
  recent_accepted: RecentAcceptedItem[];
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
