import type {
  ProblemCreatePayload,
  ProblemDetail,
  ProblemListResponse,
  ProblemManageListResponse,
  ProblemManageQueryParams,
  ProblemManageResponse,
  ProblemQueryParams,
  ProblemUpdatePayload,
  TestCaseManageItem,
  TestCaseUploadResponse,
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
  if (params.tags && params.tags.length > 0) {
    searchParams.set('tags', params.tags.join(','));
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

export async function fetchManageProblems(
  params: ProblemManageQueryParams,
  signal?: AbortSignal,
): Promise<ProblemManageListResponse> {
  const searchParams = new URLSearchParams();
  if (params.search && params.search.trim()) {
    searchParams.set('search', params.search.trim());
  }
  if (params.difficulty && params.difficulty !== 'ALL') {
    searchParams.set('difficulty', params.difficulty);
  }
  if (params.visibility) {
    searchParams.set('visibility', params.visibility);
  }
  if (params.page && params.page > 0) {
    searchParams.set('page', String(params.page));
  }
  if (params.page_size && params.page_size > 0) {
    searchParams.set('page_size', String(params.page_size));
  }

  const query = searchParams.toString();
  const path = query ? `/api/problems/manage?${query}` : '/api/problems/manage';
  return apiRequest<ProblemManageListResponse>(path, {
    method: 'GET',
    signal,
  });
}

export async function createProblem(
  payload: ProblemCreatePayload,
): Promise<ProblemManageResponse> {
  return apiRequest<ProblemManageResponse, ProblemCreatePayload>('/api/problems', {
    method: 'POST',
    body: payload,
  });
}

export async function updateProblem(
  problemId: number,
  payload: ProblemUpdatePayload,
): Promise<ProblemManageResponse> {
  return apiRequest<ProblemManageResponse, ProblemUpdatePayload>(
    `/api/problems/${problemId}`,
    {
      method: 'PUT',
      body: payload,
    },
  );
}

export async function deleteProblem(
  problemId: number,
): Promise<{ message: string }> {
  return apiRequest<{ message: string }>(`/api/problems/${problemId}`, {
    method: 'DELETE',
  });
}

export async function fetchProblemTestCases(
  problemId: number,
  signal?: AbortSignal,
): Promise<TestCaseManageItem[]> {
  return apiRequest<TestCaseManageItem[]>(
    `/api/problems/${problemId}/testcases`,
    {
      method: 'GET',
      signal,
    },
  );
}

export async function uploadProblemTestCases(
  problemId: number,
  files: File[],
  isSample = false,
): Promise<TestCaseUploadResponse> {
  const formData = new FormData();
  for (const file of files) {
    formData.append('files', file);
  }
  const query = isSample ? '?is_sample=true' : '';
  return apiRequest<TestCaseUploadResponse, FormData>(
    `/api/problems/${problemId}/testcases${query}`,
    {
      method: 'POST',
      body: formData,
    },
  );
}

export async function toggleTestCaseSample(
  problemId: number,
  testCaseId: number,
  isSample?: boolean,
): Promise<TestCaseManageItem> {
  const query =
    isSample === undefined ? '' : `?is_sample=${isSample ? 'true' : 'false'}`;
  return apiRequest<TestCaseManageItem>(
    `/api/problems/${problemId}/testcases/${testCaseId}/sample${query}`,
    {
      method: 'PATCH',
    },
  );
}

export async function deleteProblemTestCase(
  problemId: number,
  testCaseId: number,
): Promise<{ message: string }> {
  return apiRequest<{ message: string }>(
    `/api/problems/${problemId}/testcases/${testCaseId}`,
    {
      method: 'DELETE',
    },
  );
}