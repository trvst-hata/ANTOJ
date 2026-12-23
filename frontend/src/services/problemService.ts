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
  if (params.status_filter && params.status_filter !== 'ALL') {
    searchParams.set('status_filter', params.status_filter);
  }
  if (params.sort_by) {
    searchParams.set('sort_by', params.sort_by);
  }
  if (params.sort_order) {
    searchParams.set('sort_order', params.sort_order);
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
