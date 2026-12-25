import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { ApiError, registerUnauthorizedHandler } from '../services/api';
import { authService } from '../services/authService';
import type {
  AuthNotice,
  AuthStatus,
  JwtClaims,
  LoginRequest,
  RegisterRequest,
  RegisterResult,
  User,
} from '../types/auth';
import { decodeJwtClaims, isTokenExpired, tokenStorage } from '../utils/tokenStorage';

interface AuthContextValue {
  status: AuthStatus;
  user: User | null;
  token: string | null;
  tokenType: string;
  claims: JwtClaims | null;
  notice: AuthNotice | null;
  login: (payload: LoginRequest) => Promise<void>;
  loginWithToken: (token: string) => Promise<void>;
  register: (payload: RegisterRequest) => Promise<RegisterResult>;
  logout: (customNotice?: AuthNotice) => void;
  clearNotice: () => void;
  setNotice: (notice: AuthNotice | null) => void;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

interface InitialAuthState {
  status: AuthStatus;
  user: User | null;
  token: string | null;
  tokenType: string;
  claims: JwtClaims | null;
  notice: AuthNotice | null;
}

function resolveInitialAuthState(): InitialAuthState {
  const persisted = tokenStorage.getSession();
  if (!persisted) {
    return {
      status: 'unauthenticated',
      user: null,
      token: null,
      tokenType: 'Bearer',
      claims: null,
      notice: null,
    };
  }

  if (isTokenExpired(persisted.token)) {
    tokenStorage.clearSession();
    return {
      status: 'unauthenticated',
      user: null,
      token: null,
      tokenType: 'Bearer',
      claims: null,
      notice: {
        variant: 'warning',
        code: 'HTTP_401',
        title: 'Phiên đăng nhập đã hết hạn',
        message: 'JWT token đã quá thời hạn hiệu lực. Vui lòng đăng nhập lại.',
      },
    };
  }

  if (!persisted.user) {
    tokenStorage.clearSession();
    return {
      status: 'unauthenticated',
      user: null,
      token: null,
      tokenType: 'Bearer',
      claims: null,
      notice: null,
    };
  }

  return {
    status: 'authenticated',
    user: persisted.user,
    token: persisted.token,
    tokenType: persisted.tokenType,
    claims: decodeJwtClaims(persisted.token),
    notice: null,
  };
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<AuthStatus>('loading');
  const [user, setUser] = useState<User | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [tokenType, setTokenType] = useState<string>('Bearer');
  const [claims, setClaims] = useState<JwtClaims | null>(null);
  const [notice, setNotice] = useState<AuthNotice | null>(null);

  const applyUnauthenticated = useCallback((nextNotice: AuthNotice | null) => {
    setStatus('unauthenticated');
    setUser(null);
    setToken(null);
    setTokenType('Bearer');
    setClaims(null);
    setNotice(nextNotice);
  }, []);

  useEffect(() => {
    const initial = resolveInitialAuthState();
    setStatus(initial.status);
    setUser(initial.user);
    setToken(initial.token);
    setTokenType(initial.tokenType);
    setClaims(initial.claims);
    setNotice(initial.notice);

    if (initial.status !== 'authenticated' || !initial.token) {
      return;
    }

    const activeToken = initial.token;
    const activeTokenType = initial.tokenType;
    const controller = new AbortController();

    authService
      .getMe(controller.signal)
      .then((freshUser) => {
        if (controller.signal.aborted) return;
        setUser(freshUser);
        tokenStorage.saveSession(activeToken, activeTokenType, freshUser);
      })
      .catch((error: unknown) => {
        if (controller.signal.aborted) return;
        if (error instanceof ApiError && (error.status === 0 || error.code === 'ABORTED')) {
          return;
        }
      });

    return () => {
      controller.abort();
    };
  }, []);

  useEffect(() => {
    const unregister = registerUnauthorizedHandler((reason) => {
      applyUnauthenticated({
        variant: 'error',
        code: '401',
        title: '401 Unauthorized',
        message: reason || 'Phiên làm việc không hợp lệ hoặc đã hết hạn. Đã tự động đăng xuất.',
      });
    });

    const handleStorageSync = (event: StorageEvent) => {
      if (event.key === null || event.key.startsWith('antoj_')) {
        const synced = resolveInitialAuthState();
        setStatus(synced.status);
        setUser(synced.user);
        setToken(synced.token);
        setTokenType(synced.tokenType);
        setClaims(synced.claims);
        if (synced.status === 'unauthenticated') {
          setNotice(synced.notice);
        }
      }
    };

    window.addEventListener('storage', handleStorageSync);
    return () => {
      unregister();
      window.removeEventListener('storage', handleStorageSync);
    };
  }, [applyUnauthenticated]);

  const login = useCallback(async (payload: LoginRequest) => {
    const session = await authService.login(payload);
    setUser(session.user);
    setToken(session.token);
    setTokenType(session.tokenType);
    setClaims(session.claims);
    setStatus('authenticated');
    setNotice(null);
  }, []);

  const loginWithToken = useCallback(async (nextToken: string) => {
    const session = await authService.loginWithToken(nextToken);
    setUser(session.user);
    setToken(session.token);
    setTokenType(session.tokenType);
    setClaims(session.claims);
    setStatus('authenticated');
    setNotice(null);
  }, []);

  const register = useCallback(async (payload: RegisterRequest): Promise<RegisterResult> => {
    const result = await authService.register(payload);
    if (result.kind === 'authenticated') {
      setUser(result.session.user);
      setToken(result.session.token);
      setTokenType(result.session.tokenType);
      setClaims(result.session.claims);
      setStatus('authenticated');
      setNotice(null);
    }
    return result;
  }, []);

  const logout = useCallback(
    (customNotice?: AuthNotice) => {
      authService.logout();
      applyUnauthenticated(
        customNotice ?? {
          variant: 'success',
          code: 'SIGNED_OUT',
          title: 'Đã đăng xuất',
          message: 'Token đã được xóa sạch khỏi trình duyệt.',
        },
      );
    },
    [applyUnauthenticated],
  );

  const clearNotice = useCallback(() => {
    setNotice(null);
  }, []);

  const value = useMemo<AuthContextValue>(
    () => ({
      status,
      user,
      token,
      tokenType,
      claims,
      notice,
      login,
      loginWithToken,
      register,
      logout,
      clearNotice,
      setNotice,
    }),
    [status, user, token, tokenType, claims, notice, login, loginWithToken, register, logout, clearNotice],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used inside AuthProvider');
  }
  return context;
}
