import type { JwtClaims, User, UserRole } from '../types/auth';

const ACCESS_TOKEN_KEY = 'antoj_access_token';
const TOKEN_TYPE_KEY = 'antoj_token_type';
const USER_STORAGE_KEY = 'antoj_auth_user';

export interface PersistedSession {
  token: string;
  tokenType: string;
  user: User | null;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function isUserRole(value: unknown): value is UserRole {
  return (
    value === 'USER' ||
    value === 'STUDENT' ||
    value === 'SETTER' ||
    value === 'ADMIN' ||
    value === 'SUPER_ADMIN'
  );
}

export function isValidUser(value: unknown): value is User {
  if (!isRecord(value)) return false;
  return (
    typeof value.id === 'number' &&
    typeof value.username === 'string' &&
    typeof value.email === 'string' &&
    isUserRole(value.role)
  );
}

function decodeBase64Url(segment: string): string | null {
  try {
    const normalized = segment.replace(/-/g, '+').replace(/_/g, '/');
    const padLength = (4 - (normalized.length % 4)) % 4;
    const padded = normalized + '='.repeat(padLength);
    const binary = atob(padded);
    const bytes = Uint8Array.from(binary, (char) => char.charCodeAt(0));
    return new TextDecoder().decode(bytes);
  } catch {
    return null;
  }
}

/**
 * Decodes JWT payload claims safely without external dependencies or `any`.
 */
export function decodeJwtClaims(token: string): JwtClaims | null {
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  const payloadSegment = parts[1];
  if (!payloadSegment) return null;

  const decoded = decodeBase64Url(payloadSegment);
  if (!decoded) return null;

  try {
    const parsed: unknown = JSON.parse(decoded);
    if (!isRecord(parsed)) return null;

    const claims: JwtClaims = {};
    if (typeof parsed.sub === 'string') claims.sub = parsed.sub;
    if (typeof parsed.user_id === 'number') claims.user_id = parsed.user_id;
    if (typeof parsed.id === 'number') claims.id = parsed.id;
    if (typeof parsed.username === 'string') claims.username = parsed.username;
    if (typeof parsed.email === 'string') claims.email = parsed.email;
    if (isUserRole(parsed.role)) claims.role = parsed.role;
    if (typeof parsed.exp === 'number') claims.exp = parsed.exp;
    if (typeof parsed.iat === 'number') claims.iat = parsed.iat;

    return claims;
  } catch {
    return null;
  }
}

export function isTokenExpired(token: string, skewSeconds = 10): boolean {
  const claims = decodeJwtClaims(token);
  if (!claims?.exp) return false;
  const nowSeconds = Math.floor(Date.now() / 1000);
  return claims.exp <= nowSeconds + skewSeconds;
}

export function deriveUserFromToken(token: string, fallbackUsername = ''): User | null {
  const claims = decodeJwtClaims(token);
  if (!claims) return null;

  const rawId = claims.user_id ?? claims.id ?? (claims.sub && /^\d+$/.test(claims.sub) ? Number(claims.sub) : 0);
  const username =
    claims.username ??
    (claims.sub && !/^\d+$/.test(claims.sub) ? claims.sub : fallbackUsername);

  if (!username) return null;

  return {
    id: rawId,
    username,
    email: claims.email ?? '—',
    role: claims.role ?? 'USER',
  };
}

export const tokenStorage = {
  saveSession(token: string, tokenType: string, user: User): void {
    localStorage.setItem(ACCESS_TOKEN_KEY, token);
    localStorage.setItem(TOKEN_TYPE_KEY, tokenType);
    localStorage.setItem(USER_STORAGE_KEY, JSON.stringify(user));
  },

  getToken(): string | null {
    return localStorage.getItem(ACCESS_TOKEN_KEY);
  },

  getSession(): PersistedSession | null {
    const token = localStorage.getItem(ACCESS_TOKEN_KEY);
    if (!token) return null;

    const tokenType = localStorage.getItem(TOKEN_TYPE_KEY) ?? 'Bearer';
    const rawUser = localStorage.getItem(USER_STORAGE_KEY);
    let user: User | null = null;

    if (rawUser) {
      try {
        const parsed: unknown = JSON.parse(rawUser);
        if (isValidUser(parsed)) {
          user = parsed;
        }
      } catch {
        user = null;
      }
    }

    return {
      token,
      tokenType,
      user: user ?? deriveUserFromToken(token),
    };
  },

  clearSession(): void {
    localStorage.removeItem(ACCESS_TOKEN_KEY);
    localStorage.removeItem(TOKEN_TYPE_KEY);
    localStorage.removeItem(USER_STORAGE_KEY);
  },
};
