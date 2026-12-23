import type {
  RunCodePayload,
  RunCodeResult,
  SubmissionCreatePayload,
  SubmissionCreateResult,
  SubmissionDetail,
  SubmissionListResponse,
  SubmissionQueryParams,
} from '../types/problem';
import { apiRequest } from './api';

export async function runCustomCode(
  payload: RunCodePayload,
): Promise<RunCodeResult> {
  return apiRequest<RunCodeResult, RunCodePayload>('/api/submissions/run', {
    method: 'POST',
    body: payload,
  });
}

export async function createSubmission(
  payload: SubmissionCreatePayload,
): Promise<SubmissionCreateResult> {
  return apiRequest<SubmissionCreateResult, SubmissionCreatePayload>(
    '/api/submissions',
    {
      method: 'POST',
      body: payload,
    },
  );
}

export async function fetchMySubmissions(
  params: SubmissionQueryParams = {},
  signal?: AbortSignal,
): Promise<SubmissionListResponse> {
  const searchParams = new URLSearchParams();
  if (params.problem_id && params.problem_id > 0) {
    searchParams.set('problem_id', String(params.problem_id));
  }
  if (params.page && params.page > 0) {
    searchParams.set('page', String(params.page));
  }
  if (params.page_size && params.page_size > 0) {
    searchParams.set('page_size', String(params.page_size));
  }

  const query = searchParams.toString();
  const path = query ? `/api/submissions?${query}` : '/api/submissions';
  return apiRequest<SubmissionListResponse>(path, {
    method: 'GET',
    signal,
  });
}

export async function fetchSubmissionDetail(
  submissionId: number,
  signal?: AbortSignal,
): Promise<SubmissionDetail> {
  return apiRequest<SubmissionDetail>(`/api/submissions/${submissionId}`, {
    method: 'GET',
    skipUnauthorizedRedirect: true,
    signal,
  });
}
