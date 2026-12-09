import type {
  SubmissionCreatePayload,
  SubmissionCreateResult,
  SubmissionDetail,
} from '../types/problem';
import { apiRequest } from './api';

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
