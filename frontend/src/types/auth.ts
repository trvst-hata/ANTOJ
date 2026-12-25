export type UserRole = 'USER' | 'STUDENT' | 'SETTER' | 'ADMIN' | 'SUPER_ADMIN';

export type Verdict = 'PENDING' | 'AC' | 'WA' | 'TLE' | 'MLE' | 'RE' | 'CE';

export interface User {
  id: number;
  username: string;
  email: string;
  role: UserRole;
  is_active?: boolean;
  rating?: number;
  max_rating?: number;
  contests_rated?: number;
  avatar_url?: string | null;
  display_name?: string | null;
  school?: string | null;
  bio?: string | null;
  created_at?: string;
}

export interface Problem {
  id: number;
  code: string;
  title: string;
  description: string;
  difficulty: 'EASY' | 'MEDIUM' | 'HARD';
  time_limit_ms: number;
  memory_limit_mb: number;
  contest_id?: number | null;
}

export interface Submission {
  id: number;
  user_id: number;
  problem_id: number;
  language: 'cpp' | 'python';
  status: Verdict;
  execution_time_ms: number | null;
  memory_used_kb: number | null;
  submitted_at: string;
}

export interface LoginRequest {
  username: string;
  password: string;
}

export interface RegisterRequest {
  username: string;
  email: string;
  password: string;
}

export interface AuthTokenResponse {
  access_token: string;
  token_type: string;
  user?: User;
}

export type RegisterResponse = AuthTokenResponse | User;

export interface JwtClaims {
  sub?: string;
  user_id?: number;
  id?: number;
  username?: string;
  email?: string;
  role?: UserRole;
  exp?: number;
  iat?: number;
}

export interface AuthenticatedSession {
  token: string;
  tokenType: string;
  user: User;
  claims: JwtClaims | null;
}

export type RegisterResult =
  | {
      kind: 'authenticated';
      session: AuthenticatedSession;
    }
  | {
      kind: 'registered_only';
      user: User;
    };

export interface ApiValidationErrorItem {
  loc: Array<string | number>;
  msg: string;
  type: string;
}

export interface ApiErrorPayload {
  detail?: string | ApiValidationErrorItem[];
  message?: string;
}

export type AuthStatus = 'loading' | 'authenticated' | 'unauthenticated';

export interface AuthNotice {
  variant: 'error' | 'success' | 'warning';
  code?: string;
  title: string;
  message: string;
}
