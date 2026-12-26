import { apiRequest } from '@/services/api';
import type { User } from '@/types/auth';
import type {
  ContestRatingCalculateResponse,
  HomeSummaryResponse,
  LeaderboardResponse,
  LeaderboardSortBy,
  UserProfileResponse,
  UserProfileUpdatePayload,
} from '@/types/rating';

export interface LeaderboardParams {
  limit?: number;
  search?: string;
  tier?: string;
  sort_by?: LeaderboardSortBy;
}

export async function fetchLeaderboard(
  params: LeaderboardParams = {},
  signal?: AbortSignal,
): Promise<LeaderboardResponse> {
  const qs = new URLSearchParams();
  if (params.limit) qs.set('limit', String(params.limit));
  if (params.search?.trim()) qs.set('search', params.search.trim());
  if (params.tier?.trim()) qs.set('tier', params.tier.trim());
  if (params.sort_by) qs.set('sort_by', params.sort_by);
  const query = qs.toString();
  return apiRequest<LeaderboardResponse>(
    `/api/ratings/leaderboard${query ? `?${query}` : ''}`,
    { signal },
  );
}

export async function fetchHomeSummary(
  signal?: AbortSignal,
): Promise<HomeSummaryResponse> {
  return apiRequest<HomeSummaryResponse>('/api/ratings/home-summary', { signal });
}

export async function fetchUserProfile(
  username: string,
  signal?: AbortSignal,
): Promise<UserProfileResponse> {
  return apiRequest<UserProfileResponse>(
    `/api/users/${encodeURIComponent(username)}/profile`,
    { signal },
  );
}

export async function updateMyProfile(
  payload: UserProfileUpdatePayload,
): Promise<User> {
  return apiRequest<User, UserProfileUpdatePayload>('/api/users/me/profile', {
    method: 'PUT',
    body: payload,
  });
}

export async function calculateContestRatings(
  contestId: number,
  recalculate = false,
): Promise<ContestRatingCalculateResponse> {
  return apiRequest<ContestRatingCalculateResponse>(
    `/api/ratings/contests/${contestId}/calculate?recalculate=${recalculate ? 'true' : 'false'}`,
    { method: 'POST' },
  );
}
