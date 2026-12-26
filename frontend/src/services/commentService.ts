import type {
  CommentCreatePayload,
  CommentItem,
  CommentListResponse,
  CommentUpdatePayload,
} from '../types/comment';
import { apiRequest } from './api';

function buildCommentsPath(ref: string | number): string {
  return `/api/problems/${encodeURIComponent(String(ref))}/comments`;
}

export async function fetchComments(
  ref: string | number,
  signal?: AbortSignal,
): Promise<CommentListResponse> {
  return apiRequest<CommentListResponse>(buildCommentsPath(ref), {
    method: 'GET',
    skipUnauthorizedRedirect: true,
    signal,
  });
}

export async function createComment(
  ref: string | number,
  payload: CommentCreatePayload,
): Promise<CommentItem> {
  return apiRequest<CommentItem, CommentCreatePayload>(buildCommentsPath(ref), {
    method: 'POST',
    body: payload,
  });
}

export async function updateComment(
  ref: string | number,
  commentId: number,
  payload: CommentUpdatePayload,
): Promise<CommentItem> {
  return apiRequest<CommentItem, CommentUpdatePayload>(
    `${buildCommentsPath(ref)}/${commentId}`,
    {
      method: 'PUT',
      body: payload,
    },
  );
}

export async function deleteComment(
  ref: string | number,
  commentId: number,
): Promise<{ message: string }> {
  return apiRequest<{ message: string }>(
    `${buildCommentsPath(ref)}/${commentId}`,
    {
      method: 'DELETE',
    },
  );
}