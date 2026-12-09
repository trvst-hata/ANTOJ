import type {
  AdminUser,
  AdminUserListResponse,
  AdminUserQueryParams,
  AssignableRole,
} from '../types/admin';
import { apiRequest } from './api';

export async function fetchAdminUsers(
  params: AdminUserQueryParams,
  signal?: AbortSignal,
): Promise<AdminUserListResponse> {
  const searchParams = new URLSearchParams();
  if (params.search && params.search.trim()) {
    searchParams.set('search', params.search.trim());
  }
  if (params.role && params.role !== 'ALL') {
    searchParams.set('role', params.role);
  }

  const query = searchParams.toString();
  const path = query ? `/api/admin/users?${query}` : '/api/admin/users';
  return apiRequest<AdminUserListResponse>(path, {
    method: 'GET',
    signal,
  });
}

export async function updateAdminUserRole(
  userId: number,
  role: AssignableRole,
): Promise<AdminUser> {
  return apiRequest<AdminUser, { role: AssignableRole }>(
    `/api/admin/users/${userId}/role`,
    {
      method: 'PATCH',
      body: { role },
    },
  );
}
