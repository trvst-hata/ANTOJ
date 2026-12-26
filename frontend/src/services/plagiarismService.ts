import type {
  PlagiarismCompareResponse,
  PlagiarismScanResponse,
} from '@/types/plagiarism';
import { apiRequest } from './api';

export function scanPlagiarismPairs(
  contestId: number,
  problemId: number,
  threshold = 70,
  signal?: AbortSignal,
): Promise<PlagiarismScanResponse> {
  const params = new URLSearchParams({
    contest_id: String(contestId),
    problem_id: String(problemId),
    threshold: String(threshold),
  });
  return apiRequest<PlagiarismScanResponse>(
    `/api/admin/plagiarism/pairs?${params.toString()}`,
    { method: 'GET', signal },
  );
}

export function compareSubmissionPair(
  submissionAId: number,
  submissionBId: number,
  signal?: AbortSignal,
): Promise<PlagiarismCompareResponse> {
  const params = new URLSearchParams({
    submission_a_id: String(submissionAId),
    submission_b_id: String(submissionBId),
  });
  return apiRequest<PlagiarismCompareResponse>(
    `/api/admin/plagiarism/compare?${params.toString()}`,
    { method: 'GET', signal },
  );
}
