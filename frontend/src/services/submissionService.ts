import type {
  RunCodePayload,
  RunCodeResult,
  SubmissionCreatePayload,
  SubmissionCreateResult,
  SubmissionDetail,
  SubmissionListResponse,
  SubmissionQueryParams,
} from '../types/problem';
import { tokenStorage } from '../utils/tokenStorage';
import { apiRequest, resolveApiUrl } from './api';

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

export interface SubmissionStreamHandlers {
  onOpen?: () => void;
  onStatus: (detail: SubmissionDetail) => void;
  onDone: (detail: SubmissionDetail) => void;
  onTimeout?: () => void;
  onError: () => void;
}

function parseStreamPayload(raw: string): SubmissionDetail | null {
  try {
    return JSON.parse(raw) as SubmissionDetail;
  } catch {
    return null;
  }
}

export function subscribeSubmissionStream(
  submissionId: number,
  handlers: SubmissionStreamHandlers,
): () => void {
  if (typeof EventSource === 'undefined') {
    handlers.onError();
    return () => {};
  }

  let closed = false;
  const token = tokenStorage.getToken();
  const streamPath = token
    ? `/api/submissions/${submissionId}/stream?token=${encodeURIComponent(token)}`
    : `/api/submissions/${submissionId}/stream`;
  const source = new EventSource(resolveApiUrl(streamPath));

  const closeStream = () => {
    if (closed) return;
    closed = true;
    source.close();
  };

  source.addEventListener('open', () => {
    if (!closed) {
      handlers.onOpen?.();
    }
  });

  source.addEventListener('status', (event) => {
    if (closed || !(event instanceof MessageEvent)) return;
    const detail = parseStreamPayload(String(event.data));
    if (detail) {
      handlers.onStatus(detail);
    }
  });

  source.addEventListener('done', (event) => {
    if (closed || !(event instanceof MessageEvent)) return;
    const detail = parseStreamPayload(String(event.data));
    closeStream();
    if (detail) {
      handlers.onDone(detail);
    }
  });

  source.addEventListener('timeout', () => {
    if (closed) return;
    closeStream();
    handlers.onTimeout?.();
  });

  source.addEventListener('error', () => {
    if (closed) return;
    closeStream();
    handlers.onError();
  });

  return closeStream;
}
