import type { Tag, TagPayload } from '../types/tag';
import { apiRequest } from './api';

export async function fetchTags(signal?: AbortSignal): Promise<Tag[]> {
  return apiRequest<Tag[]>('/api/tags', {
    method: 'GET',
    skipUnauthorizedRedirect: true,
    signal,
  });
}

export async function createTag(payload: TagPayload): Promise<Tag> {
  return apiRequest<Tag, TagPayload>('/api/tags', {
    method: 'POST',
    body: payload,
  });
}

export async function updateTag(
  tagId: number,
  payload: TagPayload,
): Promise<Tag> {
  return apiRequest<Tag, TagPayload>(`/api/tags/${tagId}`, {
    method: 'PUT',
    body: payload,
  });
}

export async function deleteTag(tagId: number): Promise<{ message: string }> {
  return apiRequest<{ message: string }>(`/api/tags/${tagId}`, {
    method: 'DELETE',
  });
}