import type { ProblemDetail } from '../types/problem';
import { apiRequest } from './api';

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
