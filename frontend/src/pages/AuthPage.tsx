import { useEffect, useState, type FormEvent } from 'react';
import { Eye, EyeOff, KeyRound, Lock, Mail, UserPlus, User as UserIcon } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { StatusBanner } from '../components/StatusBanner';
import { useAuth } from '../context/AuthContext';
import { ApiError } from '../services/api';
import type { AuthNotice } from '../types/auth';

export type AuthMode = 'login' | 'register';

interface AuthPageProps {
  mode: AuthMode;
}

interface FieldErrors {
  username?: string;
  email?: string;
  password?: string;
  confirmPassword?: string;
}

const USERNAME_PATTERN = /^[a-zA-Z0-9_.-]{3,50}$/;
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const PROTOCOL_SPECS = [
  { label: 'Login Endpoint', value: 'POST /api/auth/login' },
  { label: 'Register Endpoint', value: 'POST /api/auth/register' },
  { label: 'Token Storage', value: 'localStorage (JWT Bearer)' },
  { label: '401 Policy', value: 'Purge token & redirect /login' },
  { label: 'Username Constraint', value: '3–50 chars [a-zA-Z0-9_.-]' },
  { label: 'Password Constraint', value: '>= 6 chars' },
] as const;

export function AuthPage({ mode }: AuthPageProps) {
  const navigate = useNavigate();
  const { login, register, notice, clearNotice, setNotice } = useAuth();

  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [formNotice, setFormNotice] = useState<AuthNotice | null>(null);
  const [canRetryLastSubmit, setCanRetryLastSubmit] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    setFieldErrors({});
    setFormNotice(null);
    setCanRetryLastSubmit(false);
    setConfirmPassword('');
  }, [mode]);

  const activeNotice = formNotice ?? notice;

  function switchMode(nextMode: AuthMode) {
    if (nextMode === mode || isSubmitting) return;
    clearNotice();
    navigate(nextMode === 'login' ? '/login' : '/register');
  }

  function validateForm(): FieldErrors {
    const errors: FieldErrors = {};
    const trimmedUsername = username.trim();
    const trimmedEmail = email.trim();

    if (!trimmedUsername) {
      errors.username = 'Vui lòng nhập tên đăng nhập.';
    } else if (!USERNAME_PATTERN.test(trimmedUsername)) {
      errors.username = 'Tên đăng nhập dài 3–50 ký tự (chữ, số, _, ., -).';
    }

    if (mode === 'register') {
      if (!trimmedEmail) {
        errors.email = 'Vui lòng nhập địa chỉ email.';
      } else if (!EMAIL_PATTERN.test(trimmedEmail)) {
        errors.email = 'Định dạng email không hợp lệ.';
      }
    }

    if (!password) {
      errors.password = 'Vui lòng nhập mật khẩu.';
    } else if (password.length < 6) {
      errors.password = 'Mật khẩu phải có ít nhất 6 ký tự.';
    }

    if (mode === 'register') {
      if (!confirmPassword) {
        errors.confirmPassword = 'Vui lòng xác nhận mật khẩu.';
      } else if (confirmPassword !== password) {
        errors.confirmPassword = 'Mật khẩu xác nhận không khớp.';
      }
    }

    return errors;
  }

  async function executeAuthSubmit() {
    const errors = validateForm();
    if (Object.keys(errors).length > 0) {
      setFieldErrors(errors);
      setFormNotice({
        variant: 'error',
        code: 'VALIDATION',
        title: 'Dữ liệu chưa hợp lệ',
        message: 'Kiểm tra lại các trường được đánh dấu trước khi gửi yêu cầu.',
      });
      setCanRetryLastSubmit(false);
      return;
    }

    setFieldErrors({});
    setFormNotice(null);
    clearNotice();
    setCanRetryLastSubmit(false);
    setIsSubmitting(true);

    try {
      if (mode === 'login') {
        await login({
          username: username.trim(),
          password,
        });
        navigate('/', { replace: true });
      } else {
        const result = await register({
          username: username.trim(),
          email: email.trim(),
          password,
        });

        if (result.kind === 'authenticated') {
          navigate('/', { replace: true });
        } else {
          setNotice({
            variant: 'success',
            code: 'AC',
            title: 'Đăng ký thành công',
            message: `Tài khoản ${result.user.username} đã được tạo. Vui lòng đăng nhập để lấy JWT token.`,
          });
          setPassword('');
          setConfirmPassword('');
          navigate('/login', { replace: true });
        }
      }
    } catch (error) {
      if (error instanceof ApiError) {
        const isConflict = error.status === 409;
        const isUnauthorized = error.status === 401;
        const isRetryable = error.status === 0 || error.status >= 500;

        setFormNotice({
          variant: 'error',
          code: error.status > 0 ? `HTTP ${error.status}` : error.code,
          title: isUnauthorized
            ? 'Sai thông tin đăng nhập'
            : isConflict
              ? 'Tài khoản đã tồn tại'
              : 'Xác thực thất bại',
          message: error.message,
        });
        setCanRetryLastSubmit(isRetryable);
      } else {
        setFormNotice({
          variant: 'error',
          code: 'UNKNOWN_ERROR',
          title: 'Lỗi không xác định',
          message: 'Đã xảy ra lỗi ngoài ý muốn khi gửi yêu cầu.',
        });
        setCanRetryLastSubmit(true);
      }
    } finally {
      setIsSubmitting(false);
    }
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void executeAuthSubmit();
  }

  function handleResetForm() {
    setUsername('');
    setEmail('');
    setPassword('');
    setConfirmPassword('');
    setFieldErrors({});
    setFormNotice(null);
    setCanRetryLastSubmit(false);
    clearNotice();
  }

  const hasDirtyInput =
    username.length > 0 || email.length > 0 || password.length > 0 || confirmPassword.length > 0;

  return (
    <main className="mx-auto flex w-full max-w-4xl flex-1 items-center px-4 py-8 sm:px-6">
      <div className="grid w-full overflow-hidden rounded-lg border border-zinc-800 bg-zinc-900/40 lg:grid-cols-[1.05fr_1fr]">
        <section className="flex flex-col justify-between border-b border-zinc-800 bg-zinc-950/60 p-6 lg:border-r lg:border-b-0">
          <div>
            <div className="mb-3 flex items-center justify-between gap-2">
              <span className="font-mono text-[11px] font-medium tracking-wider text-zinc-400 uppercase">
                Auth Protocol Spec
              </span>
              <span className="rounded border border-zinc-800 bg-zinc-900 px-1.5 py-0.5 font-mono text-[11px] tabular-nums text-zinc-300">
                JWT / HS256
              </span>
            </div>

            <h1 className="text-lg font-semibold tracking-tight text-zinc-100">
              {mode === 'login' ? 'Xác thực phiên ANTOJ' : 'Khởi tạo tài khoản ANTOJ'}
            </h1>
            <p className="mt-1.5 text-xs leading-relaxed text-zinc-400">
              {mode === 'login'
                ? 'Đăng nhập để nhận Bearer JWT token và duy trì phiên chấm bài qua các lần tải lại trang.'
                : 'Đăng ký tài khoản mới với username và email duy nhất để truy cập hệ thống chấm bài tự động.'}
            </p>

            <div className="mt-5 overflow-hidden rounded-md border border-zinc-800 bg-zinc-950">
              <table className="w-full border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-zinc-800 bg-zinc-900/70 text-zinc-400">
                    <th className="px-3 py-2 font-medium">Tham số</th>
                    <th className="px-3 py-2 font-medium">Quy chuẩn</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-800/80">
                  {PROTOCOL_SPECS.map((spec) => (
                    <tr key={spec.label} className="transition-colors duration-150 hover:bg-zinc-900/40">
                      <td className="px-3 py-2 text-zinc-400">{spec.label}</td>
                      <td className="px-3 py-2 font-mono text-[11px] tabular-nums text-zinc-200">
                        {spec.value}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <p className="mt-6 border-t border-zinc-800/80 pt-3 font-mono text-[11px] leading-relaxed text-zinc-500">
            Mọi phản hồi HTTP <span className="tabular-nums text-zinc-300">401</span> sẽ tự động xóa
            token lưu trữ và đưa về <span className="text-zinc-300">/login</span>.
          </p>
        </section>

        <section className="p-6" aria-busy={isSubmitting}>
          <div
            role="tablist"
            aria-label="Chế độ xác thực"
            className="mb-5 grid grid-cols-2 gap-1 rounded-md border border-zinc-800 bg-zinc-950 p-1"
          >
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'login'}
              disabled={isSubmitting}
              onClick={() => switchMode('login')}
              className={`rounded px-3 py-1.5 text-xs font-medium transition-colors duration-150 ${
                mode === 'login'
                  ? 'bg-zinc-800 text-zinc-100'
                  : 'text-zinc-400 hover:text-zinc-200'
              }`}
            >
              Đăng nhập
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'register'}
              disabled={isSubmitting}
              onClick={() => switchMode('register')}
              className={`rounded px-3 py-1.5 text-xs font-medium transition-colors duration-150 ${
                mode === 'register'
                  ? 'bg-zinc-800 text-zinc-100'
                  : 'text-zinc-400 hover:text-zinc-200'
              }`}
            >
              Đăng ký
            </button>
          </div>

          {activeNotice ? (
            <div className="mb-4">
              <StatusBanner
                notice={activeNotice}
                onDismiss={() => {
                  setFormNotice(null);
                  setCanRetryLastSubmit(false);
                  clearNotice();
                }}
                onRetry={canRetryLastSubmit ? () => void executeAuthSubmit() : undefined}
              />
            </div>
          ) : null}

          <form onSubmit={handleSubmit} noValidate className="space-y-4">
            <div>
              <div className="mb-1.5 flex items-center justify-between">
                <label htmlFor="auth-username" className="text-xs font-medium text-zinc-300">
                  Tên đăng nhập
                </label>
                <span className="font-mono text-[11px] tabular-nums text-zinc-500">
                  {username.trim().length}/50
                </span>
              </div>
              <div className="relative">
                <UserIcon
                  className="pointer-events-none absolute top-2.5 left-3 h-4 w-4 text-zinc-500"
                  aria-hidden="true"
                />
                <input
                  id="auth-username"
                  name="username"
                  type="text"
                  autoComplete="username"
                  disabled={isSubmitting}
                  value={username}
                  onChange={(event) => {
                    setUsername(event.target.value);
                    if (fieldErrors.username) {
                      setFieldErrors((prev) => ({ ...prev, username: undefined }));
                    }
                  }}
                  placeholder="vd: coder_01"
                  aria-invalid={Boolean(fieldErrors.username)}
                  className={`w-full rounded border bg-zinc-950 py-2 pr-3 pl-9 font-mono text-xs text-zinc-100 placeholder:text-zinc-600 focus:outline-none focus-visible:ring-1 disabled:cursor-not-allowed disabled:opacity-60 ${
                    fieldErrors.username
                      ? 'border-rose-500/60 focus-visible:ring-rose-500'
                      : 'border-zinc-800 focus:border-blue-500 focus-visible:ring-blue-500'
                  }`}
                />
              </div>
              {fieldErrors.username ? (
                <p className="mt-1 text-[11px] text-rose-400">{fieldErrors.username}</p>
              ) : null}
            </div>

            {mode === 'register' ? (
              <div>
                <label htmlFor="auth-email" className="mb-1.5 block text-xs font-medium text-zinc-300">
                  Email
                </label>
                <div className="relative">
                  <Mail
                    className="pointer-events-none absolute top-2.5 left-3 h-4 w-4 text-zinc-500"
                    aria-hidden="true"
                  />
                  <input
                    id="auth-email"
                    name="email"
                    type="email"
                    autoComplete="email"
                    disabled={isSubmitting}
                    value={email}
                    onChange={(event) => {
                      setEmail(event.target.value);
                      if (fieldErrors.email) {
                        setFieldErrors((prev) => ({ ...prev, email: undefined }));
                      }
                    }}
                    placeholder="coder@antoj.local"
                    aria-invalid={Boolean(fieldErrors.email)}
                    className={`w-full rounded border bg-zinc-950 py-2 pr-3 pl-9 font-mono text-xs text-zinc-100 placeholder:text-zinc-600 focus:outline-none focus-visible:ring-1 disabled:cursor-not-allowed disabled:opacity-60 ${
                      fieldErrors.email
                        ? 'border-rose-500/60 focus-visible:ring-rose-500'
                        : 'border-zinc-800 focus:border-blue-500 focus-visible:ring-blue-500'
                    }`}
                  />
                </div>
                {fieldErrors.email ? (
                  <p className="mt-1 text-[11px] text-rose-400">{fieldErrors.email}</p>
                ) : null}
              </div>
            ) : null}

            <div>
              <div className="mb-1.5 flex items-center justify-between">
                <label htmlFor="auth-password" className="text-xs font-medium text-zinc-300">
                  Mật khẩu
                </label>
                <span className="font-mono text-[11px] tabular-nums text-zinc-500">min 6 chars</span>
              </div>
              <div className="relative">
                <Lock
                  className="pointer-events-none absolute top-2.5 left-3 h-4 w-4 text-zinc-500"
                  aria-hidden="true"
                />
                <input
                  id="auth-password"
                  name="password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                  disabled={isSubmitting}
                  value={password}
                  onChange={(event) => {
                    setPassword(event.target.value);
                    if (fieldErrors.password) {
                      setFieldErrors((prev) => ({ ...prev, password: undefined }));
                    }
                  }}
                  placeholder="••••••••"
                  aria-invalid={Boolean(fieldErrors.password)}
                  className={`w-full rounded border bg-zinc-950 py-2 pr-9 pl-9 font-mono text-xs text-zinc-100 placeholder:text-zinc-600 focus:outline-none focus-visible:ring-1 disabled:cursor-not-allowed disabled:opacity-60 ${
                    fieldErrors.password
                      ? 'border-rose-500/60 focus-visible:ring-rose-500'
                      : 'border-zinc-800 focus:border-blue-500 focus-visible:ring-blue-500'
                  }`}
                />
                <button
                  type="button"
                  disabled={isSubmitting}
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
                  className="absolute top-2 right-2.5 rounded p-0.5 text-zinc-500 transition-colors duration-150 hover:text-zinc-200"
                >
                  {showPassword ? (
                    <EyeOff className="h-4 w-4" aria-hidden="true" />
                  ) : (
                    <Eye className="h-4 w-4" aria-hidden="true" />
                  )}
                </button>
              </div>
              {fieldErrors.password ? (
                <p className="mt-1 text-[11px] text-rose-400">{fieldErrors.password}</p>
              ) : null}
            </div>

            {mode === 'register' ? (
              <div>
                <label
                  htmlFor="auth-confirm-password"
                  className="mb-1.5 block text-xs font-medium text-zinc-300"
                >
                  Xác nhận mật khẩu
                </label>
                <div className="relative">
                  <Lock
                    className="pointer-events-none absolute top-2.5 left-3 h-4 w-4 text-zinc-500"
                    aria-hidden="true"
                  />
                  <input
                    id="auth-confirm-password"
                    name="confirmPassword"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="new-password"
                    disabled={isSubmitting}
                    value={confirmPassword}
                    onChange={(event) => {
                      setConfirmPassword(event.target.value);
                      if (fieldErrors.confirmPassword) {
                        setFieldErrors((prev) => ({ ...prev, confirmPassword: undefined }));
                      }
                    }}
                    placeholder="••••••••"
                    aria-invalid={Boolean(fieldErrors.confirmPassword)}
                    className={`w-full rounded border bg-zinc-950 py-2 pr-3 pl-9 font-mono text-xs text-zinc-100 placeholder:text-zinc-600 focus:outline-none focus-visible:ring-1 disabled:cursor-not-allowed disabled:opacity-60 ${
                      fieldErrors.confirmPassword
                        ? 'border-rose-500/60 focus-visible:ring-rose-500'
                        : 'border-zinc-800 focus:border-blue-500 focus-visible:ring-blue-500'
                    }`}
                  />
                </div>
                {fieldErrors.confirmPassword ? (
                  <p className="mt-1 text-[11px] text-rose-400">{fieldErrors.confirmPassword}</p>
                ) : null}
              </div>
            ) : null}

            <div className="space-y-2 pt-1">
              <button
                type="submit"
                disabled={isSubmitting}
                className="flex w-full items-center justify-center gap-2 rounded bg-blue-600 px-3 py-2 text-xs font-medium text-white transition-colors duration-150 hover:bg-blue-500 focus:outline-none focus-visible:ring-1 focus-visible:ring-blue-400 disabled:cursor-not-allowed disabled:bg-blue-600/50"
              >
                {mode === 'login' ? (
                  <KeyRound className="h-3.5 w-3.5" aria-hidden="true" />
                ) : (
                  <UserPlus className="h-3.5 w-3.5" aria-hidden="true" />
                )}
                <span>
                  {isSubmitting
                    ? mode === 'login'
                      ? 'Đang xác thực...'
                      : 'Đang đăng ký tài khoản...'
                    : mode === 'login'
                      ? 'Đăng nhập'
                      : 'Tạo tài khoản'}
                </span>
              </button>

              {isSubmitting ? (
                <div
                  role="progressbar"
                  aria-label="Đang gửi yêu cầu xác thực"
                  className="space-y-1.5 rounded border border-zinc-800 bg-zinc-950 px-3 py-2"
                >
                  <div className="flex items-center justify-between font-mono text-[11px] text-zinc-400">
                    <span>{mode === 'login' ? 'POST /api/auth/login' : 'POST /api/auth/register'}</span>
                    <span className="tabular-nums">PENDING</span>
                  </div>
                  <div className="h-1 w-full overflow-hidden rounded bg-zinc-800">
                    <div className="h-full w-1/2 animate-pulse rounded bg-blue-500" />
                  </div>
                </div>
              ) : null}

              <div className="flex items-center justify-between pt-1 text-[11px] text-zinc-500">
                <span>
                  {mode === 'login' ? 'Chưa có tài khoản?' : 'Đã có tài khoản?'}
                </span>
                <div className="flex items-center gap-3">
                  {hasDirtyInput ? (
                    <button
                      type="button"
                      disabled={isSubmitting}
                      onClick={handleResetForm}
                      className="font-mono text-zinc-400 transition-colors duration-150 hover:text-zinc-200"
                    >
                      Đặt lại
                    </button>
                  ) : null}
                  <button
                    type="button"
                    disabled={isSubmitting}
                    onClick={() => switchMode(mode === 'login' ? 'register' : 'login')}
                    className="font-medium text-blue-400 transition-colors duration-150 hover:text-blue-300"
                  >
                    {mode === 'login' ? 'Chuyển sang Đăng ký' : 'Chuyển sang Đăng nhập'}
                  </button>
                </div>
              </div>
            </div>
          </form>
        </section>
      </div>
    </main>
  );
}
