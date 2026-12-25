import type { SystemStatusResponse } from '../types/problem';
import { apiRequest } from './api';

export async function fetchSystemStatus(
  signal?: AbortSignal,
): Promise<SystemStatusResponse> {
  return apiRequest<SystemStatusResponse>('/api/system/status', {
    method: 'GET',
    skipAuthHeader: true,
    skipUnauthorizedRedirect: true,
    signal,
  });
}
