import { apiRequest } from './api';

export interface TopSubmissionItem {
  id: number;
  problem_id: number;
  problem_code: string;
  problem_title: string;
  username: string;
  language: string;
  verdict: string;
  execution_time_ms: number | null;
  memory_kb: number | null;
  created_at: string;
  can_view_code: boolean;
}

export interface SubmissionFilterCriteria {
  language?: string;
  verdict?: string;
  search?: string;
}

export function fetchTopSubmissions(
  problemRef: string,
  limit = 20,
  signal?: AbortSignal,
): Promise<TopSubmissionItem[]> {
  const safeRef = encodeURIComponent(problemRef);
  return apiRequest<TopSubmissionItem[]>(
    `/api/problems/${safeRef}/top-submissions?limit=${encodeURIComponent(String(limit))}`,
    {
      method: 'GET',
      skipUnauthorizedRedirect: true,
      signal,
    },
  );
}

export function filterSubmissions<
  T extends { language: string; verdict?: string | null; username?: string },
>(items: T[], criteria: SubmissionFilterCriteria): T[] {
  const lang = criteria.language?.trim().toLowerCase() ?? '';
  const verdict = criteria.verdict?.trim().toUpperCase() ?? '';
  const query = criteria.search?.trim().toLowerCase() ?? '';

  return items.filter((item) => {
    if (lang && lang !== 'all' && item.language.toLowerCase() !== lang) {
      return false;
    }
    if (
      verdict &&
      verdict !== 'ALL' &&
      (item.verdict ?? '').toUpperCase() !== verdict
    ) {
      return false;
    }
    if (query && item.username && !item.username.toLowerCase().includes(query)) {
      return false;
    }
    return true;
  });
}
