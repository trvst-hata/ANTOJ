import type { ApiErrorPayload, ApiValidationErrorItem } from '../types/auth';
import { tokenStorage } from '../utils/tokenStorage';

export class ApiError extends Error {
  readonly status: number;
  readonly code: string;
  readonly detail?: string;

  constructor(status: number, message: string, code = 'API_ERROR', detail?: string) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.detail = detail;
  }
}

type UnauthorizedHandler = (reason: string) => void;

let unauthorizedHandler: UnauthorizedHandler | null = null;

export function registerUnauthorizedHandler(handler: UnauthorizedHandler): () => void {
  unauthorizedHandler = handler;
  return () => {
    if (unauthorizedHandler === handler) {
      unauthorizedHandler = null;
    }
  };
}

export function getApiBaseUrl(): string {
  const configured = import.meta.env.VITE_API_URL;
  if (typeof configured !== 'string') return '';
  return configured.trim().replace(/\/+$/, '');
}

export function resolveApiUrl(path: string): string {
  const normalizedPath = path.startsWith('/') ? path : `/${path}`;
  const baseUrl = getApiBaseUrl();
  if (!baseUrl) return normalizedPath;

  // Avoid duplicate `/api` prefix when VITE_API_URL already includes `/api`.
  if (baseUrl.endsWith('/api') && normalizedPath.startsWith('/api/')) {
    return `${baseUrl}${normalizedPath.slice(4)}`;
  }

  return `${baseUrl}${normalizedPath}`;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function isValidationErrorItem(value: unknown): value is ApiValidationErrorItem {
  return (
    isRecord(value) &&
    Array.isArray(value.loc) &&
    typeof value.msg === 'string' &&
    typeof value.type === 'string'
  );
}

function formatErrorMessage(payload: ApiErrorPayload | null, status: number): string {
  if (payload?.detail) {
    if (typeof payload.detail === 'string') {
      return payload.detail;
    }
    if (Array.isArray(payload.detail)) {
      const messages = payload.detail
        .filter(isValidationErrorItem)
        .map((item) => {
          const field = item.loc.slice(1).join('.') || String(item.loc[0] ?? 'field');
          return `${field}: ${item.msg}`;
        });
      if (messages.length > 0) {
        return messages.join(' · ');
      }
    }
  }

  if (typeof payload?.message === 'string' && payload.message.trim().length > 0) {
    return payload.message;
  }

  if (status === 401) return 'Phiên đăng nhập không hợp lệ hoặc đã hết hạn.';
  if (status === 409) return 'Tên đăng nhập hoặc email đã tồn tại trong hệ thống.';
  if (status === 422) return 'Dữ liệu đầu vào chưa đúng định dạng yêu cầu.';
  if (status >= 500) return 'Máy chủ đang gặp sự cố. Vui lòng thử lại sau.';
  return `Yêu cầu thất bại với mã lỗi HTTP ${status}.`;
}

async function parseJsonSafe(response: Response): Promise<unknown> {
  const contentType = response.headers.get('content-type') ?? '';
  if (!contentType.includes('application/json')) {
    return null;
  }

  try {
    return (await response.json()) as unknown;
  } catch {
    return null;
  }
}

export interface RequestOptions<TBody = undefined> {
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  body?: TBody;
  headers?: Record<string, string>;
  skipAuthHeader?: boolean;
  skipUnauthorizedRedirect?: boolean;
  signal?: AbortSignal;
}

export async function apiRequest<TResponse, TBody = undefined>(
  path: string,
  options: RequestOptions<TBody> = {},
): Promise<TResponse> {
  const {
    method = 'GET',
    body,
    headers = {},
    skipAuthHeader = false,
    skipUnauthorizedRedirect = false,
    signal,
  } = options;

  const requestHeaders: Record<string, string> = {
    Accept: 'application/json',
    ...headers,
  };

  const isFormData = typeof FormData !== 'undefined' && body instanceof FormData;

  if (body !== undefined && !isFormData) {
    requestHeaders['Content-Type'] = 'application/json';
  }

  if (!skipAuthHeader) {
    const token = tokenStorage.getToken();
    if (token) {
      requestHeaders.Authorization = `Bearer ${token}`;
    }
  }

  let response: Response;
  try {
    response = await fetch(resolveApiUrl(path), {
      method,
      headers: requestHeaders,
      body:
        body === undefined
          ? undefined
          : isFormData
            ? body
            : JSON.stringify(body),
      signal,
    });
  } catch (error) {
    if (error instanceof DOMException && error.name === 'AbortError') {
      throw new ApiError(0, 'Yêu cầu đã bị hủy.', 'ABORTED');
    }
    throw new ApiError(
      0,
      'Không thể kết nối đến máy chủ API. Kiểm tra lại dịch vụ backend hoặc biến VITE_API_URL.',
      'NETWORK_ERROR',
    );
  }

  const parsed = await parseJsonSafe(response);

  if (!response.ok) {
    const errorPayload = isRecord(parsed) ? (parsed as ApiErrorPayload) : null;
    const message = formatErrorMessage(errorPayload, response.status);

    if (response.status === 401 && !skipUnauthorizedRedirect) {
      tokenStorage.clearSession();
      unauthorizedHandler?.(message);
    }

    throw new ApiError(response.status, message, `HTTP_${response.status}`, message);
  }

  return parsed as TResponse;
}
