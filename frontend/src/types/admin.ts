import type { UserRole } from './auth';

export type AssignableRole = 'ADMIN' | 'SETTER' | 'STUDENT';

export interface AdminUser {
  id: number;
  username: string;
  email: string;
  role: UserRole;
  is_active: boolean;
  created_at: string;
}

export interface AdminUserListResponse {
  items: AdminUser[];
  total: number;
}

export interface AdminUserQueryParams {
  search?: string;
  role?: AssignableRole | 'ALL';
}
