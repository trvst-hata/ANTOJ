import type {
  ProblemDetail,
  ProblemListResponse,
  ProblemQueryParams,
} from '../types/problem';
import { apiRequest } from './api';

export async function fetchProblems(
  params: ProblemQueryParams,
  signal?: AbortSignal,
): Promise<ProblemListResponse> {
  const searchParams = new URLSearchParams();
  if (params.search && params.search.trim()) {
    searchParams.set('search', params.search.trim());
  }
  if (params.difficulty && params.difficulty !== 'ALL') {
    searchParams.set('difficulty', params.difficulty);
  }
  if (params.page && params.page > 0) {
    searchParams.set('page', String(params.page));
  }
  if (params.page_size && params.page_size > 0) {
    searchParams.set('page_size', String(params.page_size));
  }

  const query = searchParams.toString();
  const path = query ? `/api/problems?${query}` : '/api/problems';
  return apiRequest<ProblemListResponse>(path, {
    method: 'GET',
    skipAuthHeader: true,
    skipUnauthorizedRedirect: true,
    signal,
  });
}

export async function fetchProblemDetail(
  codeOrId: string,
  signal?: AbortSignal,
): Promise<ProblemDetail> {
  return apiRequest<ProblemDetail>(
    `/api/problems/${encodeURIComponent(codeOrId)}`,
    {
      method: 'GET',
      signal,
    },
  );
}
