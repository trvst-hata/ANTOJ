import type {
  AuthenticatedSession,
  AuthTokenResponse,
  LoginRequest,
  RegisterRequest,
  RegisterResponse,
  RegisterResult,
  User,
} from '../types/auth';
import {
  decodeJwtClaims,
  deriveUserFromToken,
  isValidUser,
  tokenStorage,
} from '../utils/tokenStorage';
import { apiRequest, ApiError } from './api';

function isTokenResponse(payload: unknown): payload is AuthTokenResponse {
  return (
    typeof payload === 'object' &&
    payload !== null &&
    'access_token' in payload &&
    typeof (payload as { access_token: unknown }).access_token === 'string'
  );
}

function buildAuthenticatedSession(
  response: AuthTokenResponse,
  fallbackUsername: string,
): AuthenticatedSession {
  const tokenType = response.token_type || 'Bearer';
  const user =
    response.user && isValidUser(response.user)
      ? response.user
      : deriveUserFromToken(response.access_token, fallbackUsername);

  if (!user) {
    throw new ApiError(
      500,
      'Phản hồi xác thực không chứa thông tin người dùng hợp lệ.',
      'INVALID_AUTH_PAYLOAD',
    );
  }

  tokenStorage.saveSession(response.access_token, tokenType, user);

  return {
    token: response.access_token,
    tokenType,
    user,
    claims: decodeJwtClaims(response.access_token),
  };
}

export const authService = {
  async login(payload: LoginRequest): Promise<AuthenticatedSession> {
    const response = await apiRequest<AuthTokenResponse, LoginRequest>('/api/auth/login', {
      method: 'POST',
      body: payload,
      skipAuthHeader: true,
      skipUnauthorizedRedirect: true,
    });

    if (!isTokenResponse(response)) {
      throw new ApiError(500, 'Máy chủ không trả về access_token hợp lệ.', 'MISSING_TOKEN');
    }

    return buildAuthenticatedSession(response, payload.username);
  },

  async register(payload: RegisterRequest): Promise<RegisterResult> {
    const response = await apiRequest<RegisterResponse, RegisterRequest>('/api/auth/register', {
      method: 'POST',
      body: payload,
      skipAuthHeader: true,
      skipUnauthorizedRedirect: true,
    });

    if (isTokenResponse(response)) {
      return {
        kind: 'authenticated',
        session: buildAuthenticatedSession(response, payload.username),
      };
    }

    if (isValidUser(response)) {
      return {
        kind: 'registered_only',
        user: response,
      };
    }

    const fallbackUser: User = {
      id: 0,
      username: payload.username,
      email: payload.email,
      role: 'USER',
    };

    return {
      kind: 'registered_only',
      user: fallbackUser,
    };
  },

  async getMe(signal?: AbortSignal): Promise<User> {
    const response = await apiRequest<User>('/api/auth/me', {
      method: 'GET',
      signal,
    });

    if (!isValidUser(response)) {
      throw new ApiError(
        500,
        'Phản hồi hồ sơ người dùng không hợp lệ.',
        'INVALID_USER_PAYLOAD',
      );
    }

    return response;
  },

  logout(): void {
    tokenStorage.clearSession();
  },
};
