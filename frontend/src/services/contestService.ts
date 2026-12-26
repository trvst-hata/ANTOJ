import type {
  ContestCreatePayload,
  ContestDetail,
  ContestFilterStatus,
  ContestListResponse,
  ContestProblemAttachPayload,
  ContestProblemItem,
  ContestRegistrationResponse,
  ContestStandingsResponse,
  ContestSummary,
  ContestUpdatePayload,
} from '../types/contest';
import { apiRequest } from './api';

export async function fetchContests(
  status: ContestFilterStatus = 'ALL',
  signal?: AbortSignal,
): Promise<ContestListResponse> {
  const query = status !== 'ALL' ? `?status=${encodeURIComponent(status)}` : '';
  return apiRequest<ContestListResponse>(`/api/contests${query}`, {
    method: 'GET',
    skipUnauthorizedRedirect: true,
    signal,
  });
}

export async function fetchContestDetail(
  contestId: number | string,
  signal?: AbortSignal,
): Promise<ContestDetail> {
  return apiRequest<ContestDetail>(`/api/contests/${encodeURIComponent(String(contestId))}`, {
    method: 'GET',
    skipUnauthorizedRedirect: true,
    signal,
  });
}

export async function fetchContestStandings(
  contestId: number | string,
  signal?: AbortSignal,
): Promise<ContestStandingsResponse> {
  return apiRequest<ContestStandingsResponse>(
    `/api/contests/${encodeURIComponent(String(contestId))}/standings`,
    {
      method: 'GET',
      skipUnauthorizedRedirect: true,
      signal,
    },
  );
}

export async function registerContest(
  contestId: number,
  password?: string,
): Promise<ContestRegistrationResponse> {
  return apiRequest<ContestRegistrationResponse, { password?: string }>(
    `/api/contests/${contestId}/register`,
    {
      method: 'POST',
      body: password !== undefined ? { password } : undefined,
    },
  );
}

export async function createContest(
  payload: ContestCreatePayload,
): Promise<ContestSummary> {
  return apiRequest<ContestSummary, ContestCreatePayload>('/api/contests', {
    method: 'POST',
    body: payload,
  });
}

export async function updateContest(
  contestId: number,
  payload: ContestUpdatePayload,
): Promise<ContestSummary> {
  return apiRequest<ContestSummary, ContestUpdatePayload>(
    `/api/contests/${contestId}`,
    {
      method: 'PUT',
      body: payload,
    },
  );
}

export async function attachContestProblem(
  contestId: number,
  payload: ContestProblemAttachPayload,
): Promise<ContestProblemItem> {
  return apiRequest<ContestProblemItem, ContestProblemAttachPayload>(
    `/api/contests/${contestId}/problems`,
    {
      method: 'POST',
      body: payload,
    },
  );
}

export async function removeContestProblem(
  contestId: number,
  problemId: number,
): Promise<{ message: string }> {
  return apiRequest<{ message: string }>(
    `/api/contests/${contestId}/problems/${problemId}`,
    {
      method: 'DELETE',
    },
  );
}
