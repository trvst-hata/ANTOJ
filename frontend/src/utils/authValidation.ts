import { ApiError } from '../services/api';

export const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
export const USERNAME_REGEX = /^[a-z0-9._]+$/;

export const MIN_USERNAME_LENGTH = 3;
export const MAX_USERNAME_LENGTH = 50;
export const MAX_EMAIL_LENGTH = 100;
export const MIN_PASSWORD_LENGTH = 8;
export const MAX_PASSWORD_BYTES = 72;

export const PASSWORD_REQUIREMENTS_MESSAGE =
  'Mật khẩu phải có ít nhất 8 ký tự và bao gồm đủ chữ in hoa (A-Z), chữ thường (a-z), chữ số (0-9) và ký tự đặc biệt.';

export function validateEmail(value: string): string | undefined {
  const trimmed = value.trim();
  if (!trimmed) {
    return 'Vui lòng nhập email.';
  }
  if (!EMAIL_REGEX.test(trimmed)) {
    return 'Email không đúng định dạng (vd: ten@example.com).';
  }
  if (trimmed.length > MAX_EMAIL_LENGTH) {
    return `Email không được vượt quá ${MAX_EMAIL_LENGTH} ký tự.`;
  }
  return undefined;
}

export function validateLoginPassword(value: string): string | undefined {
  if (!value.trim()) {
    return 'Vui lòng nhập mật khẩu.';
  }
  return undefined;
}

export function validateUsername(value: string): string | undefined {
  const trimmed = value.trim();
  if (!trimmed) {
    return 'Vui lòng nhập tên người dùng.';
  }
  if (trimmed.length < MIN_USERNAME_LENGTH) {
    return `Tên người dùng phải có ít nhất ${MIN_USERNAME_LENGTH} ký tự.`;
  }
  if (trimmed.length > MAX_USERNAME_LENGTH) {
    return `Tên người dùng không được vượt quá ${MAX_USERNAME_LENGTH} ký tự.`;
  }
  if (!USERNAME_REGEX.test(trimmed)) {
    return 'Tên người dùng chỉ được chứa chữ thường (a-z), chữ số (0-9), dấu chấm (.) và dấu gạch dưới (_), không chứa chữ in hoa, dấu tiếng Việt hoặc khoảng trắng.';
  }
  return undefined;
}

export function validateRegisterPassword(value: string): string | undefined {
  const hasMinLength = value.length >= MIN_PASSWORD_LENGTH;
  const hasUpper = /[A-Z]/.test(value);
  const hasLower = /[a-z]/.test(value);
  const hasDigit = /[0-9]/.test(value);
  const hasSpecial = /[^A-Za-z0-9]/.test(value);

  if (!hasMinLength || !hasUpper || !hasLower || !hasDigit || !hasSpecial) {
    return PASSWORD_REQUIREMENTS_MESSAGE;
  }

  if (new TextEncoder().encode(value).length > MAX_PASSWORD_BYTES) {
    return `Mật khẩu không được vượt quá ${MAX_PASSWORD_BYTES} byte.`;
  }

  return undefined;
}

export function validateConfirmPassword(
  confirmPassword: string,
  password: string,
): string | undefined {
  if (!confirmPassword) {
    return 'Vui lòng xác nhận mật khẩu.';
  }
  if (confirmPassword !== password) {
    return 'Mật khẩu xác nhận không khớp.';
  }
  return undefined;
}

export function formatAuthApiError(error: unknown, mode: 'login' | 'register'): string {
  if (error instanceof ApiError) {
    if (error.status === 0) {
      return 'Không thể kết nối đến máy chủ API. Vui lòng kiểm tra backend hoặc biến VITE_API_URL.';
    }

    if (error.status === 401) {
      return mode === 'login'
        ? 'Email hoặc mật khẩu không chính xác.'
        : 'Phiên đăng nhập không hợp lệ hoặc đã hết hạn.';
    }

    const detailLower = (error.detail ?? error.message).toLowerCase();

    if (error.status === 409) {
      const hasUsername = detailLower.includes('username');
      const hasEmail = detailLower.includes('email');
      if (hasUsername && !hasEmail) {
        return 'Tên người dùng đã tồn tại trong hệ thống.';
      }
      if (hasEmail && !hasUsername) {
        return 'Email đã được sử dụng cho tài khoản khác.';
      }
      return 'Tên người dùng hoặc email đã tồn tại trong hệ thống.';
    }

    if (error.status === 400 || error.status === 422) {
      if (detailLower.includes('username')) {
        return 'Tên người dùng không hợp lệ. Chỉ dùng 3–50 ký tự gồm chữ thường (a-z), số (0-9), dấu chấm (.) và gạch dưới (_).';
      }
      if (detailLower.includes('email')) {
        return 'Email không hợp lệ hoặc vượt quá độ dài cho phép.';
      }
      if (detailLower.includes('password')) {
        return PASSWORD_REQUIREMENTS_MESSAGE;
      }
      return 'Dữ liệu đầu vào chưa hợp lệ. Vui lòng kiểm tra lại thông tin.';
    }

    if (error.status >= 500) {
      return 'Máy chủ đang gặp sự cố. Vui lòng thử lại sau.';
    }

    return error.message || 'Yêu cầu thất bại. Vui lòng thử lại.';
  }

  if (error instanceof Error) {
    return error.message || 'Đã xảy ra lỗi không xác định. Vui lòng thử lại.';
  }

  return 'Đã xảy ra lỗi không xác định. Vui lòng thử lại.';
}
