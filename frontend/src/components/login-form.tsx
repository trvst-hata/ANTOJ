import { useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import {
  Field,
  FieldDescription,
  FieldGroup,
  FieldLabel,
} from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { useAuth } from '@/context/AuthContext';
import { authService } from '@/services/authService';
import {
  formatAuthApiError,
  validateEmail,
  validateLoginPassword,
} from '@/utils/authValidation';

interface LoginTouchedState {
  email: boolean;
  password: boolean;
}

interface LoginErrorState {
  email?: string;
  password?: string;
}

const INPUT_BASE_CLASS =
  'bg-slate-100 text-slate-900 border-slate-200 focus-visible:bg-white focus-visible:border-[#1fa6a0] focus-visible:ring-[#1fa6a0]';
const INPUT_ERROR_CLASS =
  'border-rose-500 focus-visible:border-rose-500 focus-visible:ring-rose-500';

const GOOGLE_ERROR_MESSAGES: Record<string, string> = {
  not_configured:
    'Đăng nhập Google chưa được cấu hình (thiếu GOOGLE_CLIENT_ID / GOOGLE_CLIENT_SECRET).',
  cancelled: 'Bạn đã hủy đăng nhập với Google.',
  invalid_state: 'Phiên xác thực Google không hợp lệ hoặc đã hết hạn. Vui lòng thử lại.',
  exchange_failed: 'Không thể xác thực tài khoản với Google. Vui lòng thử lại.',
  account_disabled: 'Tài khoản của bạn đã bị vô hiệu hóa.',
};

export function LoginForm({
  className,
  ...props
}: React.ComponentProps<'div'>) {
  const { login, notice, clearNotice } = useAuth();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [touched, setTouched] = useState<LoginTouchedState>({
    email: false,
    password: false,
  });
  const [errors, setErrors] = useState<LoginErrorState>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [googleEnabled, setGoogleEnabled] = useState<boolean | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    authService
      .getGoogleAuthStatus(controller.signal)
      .then((res) => {
        if (!controller.signal.aborted) setGoogleEnabled(res.enabled);
      })
      .catch(() => {
        // Leave null on transient network errors
      });
    return () => controller.abort();
  }, []);

  useEffect(() => {
    const googleError = searchParams.get('google_error');
    if (!googleError) return;
    setFormError(
      GOOGLE_ERROR_MESSAGES[googleError] ??
        'Đăng nhập với Google thất bại. Vui lòng thử lại.',
    );
    const next = new URLSearchParams(searchParams);
    next.delete('google_error');
    setSearchParams(next, { replace: true });
  }, [searchParams, setSearchParams]);

  function handleEmailChange(nextValue: string) {
    setEmail(nextValue);
    if (formError) setFormError(null);
    if (notice) clearNotice();
    if (touched.email) {
      setErrors((prev) => ({ ...prev, email: validateEmail(nextValue) }));
    }
  }

  function handleEmailBlur() {
    setTouched((prev) => ({ ...prev, email: true }));
    setErrors((prev) => ({ ...prev, email: validateEmail(email) }));
  }

  function handlePasswordChange(nextValue: string) {
    setPassword(nextValue);
    if (formError) setFormError(null);
    if (notice) clearNotice();
    if (touched.password) {
      setErrors((prev) => ({
        ...prev,
        password: validateLoginPassword(nextValue),
      }));
    }
  }

  function handlePasswordBlur() {
    setTouched((prev) => ({ ...prev, password: true }));
    setErrors((prev) => ({ ...prev, password: validateLoginPassword(password) }));
  }

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setTouched({ email: true, password: true });
    setFormError(null);

    const emailError = validateEmail(email);
    const passwordError = validateLoginPassword(password);
    setErrors({ email: emailError, password: passwordError });

    if (emailError || passwordError) {
      return;
    }

    setSubmitting(true);
    clearNotice();
    try {
      await login({
        username: email.trim(),
        password,
      });
      navigate('/', { replace: true });
    } catch (error: unknown) {
      setFormError(formatAuthApiError(error, 'login'));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className={cn('flex flex-col gap-6', className)} {...props}>
      <Card>
        <CardHeader>
          <CardTitle className="text-xl font-semibold text-[#1fa6a0]">
            Đăng nhập
          </CardTitle>
        </CardHeader>
        <CardContent>
          <form noValidate onSubmit={handleSubmit}>
            <FieldGroup>
              {notice && (
                <div
                  role="status"
                  className={cn(
                    'rounded-md border px-3 py-2 text-xs',
                    notice.variant === 'success' &&
                      'border-emerald-200 bg-emerald-50 text-emerald-700',
                    notice.variant === 'warning' &&
                      'border-amber-200 bg-amber-50 text-amber-800',
                    notice.variant === 'error' &&
                      'border-rose-200 bg-rose-50 text-rose-700',
                  )}
                >
                  <p className="font-medium">{notice.title}</p>
                  <p>{notice.message}</p>
                </div>
              )}

              {formError && (
                <div
                  role="alert"
                  className="rounded-md border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700"
                >
                  {formError}
                </div>
              )}

              <Field>
                <FieldLabel htmlFor="email">Email</FieldLabel>
                <Input
                  id="email"
                  type="email"
                  autoComplete="email"
                  placeholder="Nhập email"
                  value={email}
                  disabled={submitting}
                  aria-invalid={Boolean(errors.email)}
                  onChange={(e) => handleEmailChange(e.target.value)}
                  onBlur={handleEmailBlur}
                  className={cn(
                    INPUT_BASE_CLASS,
                    errors.email && INPUT_ERROR_CLASS,
                  )}
                />
                {errors.email && (
                  <p role="alert" className="text-xs text-rose-600">
                    {errors.email}
                  </p>
                )}
              </Field>

              <Field>
                <div className="flex items-center">
                  <FieldLabel htmlFor="password">Mật khẩu</FieldLabel>
                  <Link
                    to="/forgot-password"
                    className="ml-auto inline-block text-sm underline-offset-4 hover:underline"
                  >
                    Quên mật khẩu?
                  </Link>
                </div>
                <Input
                  id="password"
                  type="password"
                  autoComplete="current-password"
                  placeholder="Nhập mật khẩu"
                  value={password}
                  disabled={submitting}
                  aria-invalid={Boolean(errors.password)}
                  onChange={(e) => handlePasswordChange(e.target.value)}
                  onBlur={handlePasswordBlur}
                  className={cn(
                    INPUT_BASE_CLASS,
                    errors.password && INPUT_ERROR_CLASS,
                  )}
                />
                {errors.password && (
                  <p role="alert" className="text-xs text-rose-600">
                    {errors.password}
                  </p>
                )}
              </Field>

              <Field>
                <Button
                  type="submit"
                  disabled={submitting}
                  className="w-full cursor-pointer bg-[#1fa6a0] text-white hover:bg-[#198f8a] transition-colors duration-150"
                >
                  {submitting ? 'Đang đăng nhập...' : 'Đăng nhập'}
                </Button>
                <Button
                  variant="outline"
                  type="button"
                  disabled={submitting}
                  onClick={() => window.location.assign(authService.getGoogleLoginUrl())}
                  className="w-full cursor-pointer transition-colors duration-150"
                >
                  <svg className="mr-2 h-4 w-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                    <path
                      fill="#4285F4"
                      d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
                    />
                    <path
                      fill="#34A853"
                      d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                    />
                    <path
                      fill="#FBBC05"
                      d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
                    />
                    <path
                      fill="#EA4335"
                      d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
                    />
                  </svg>
                  Đăng nhập với Google
                </Button>
                {googleEnabled === false && (
                  <p className="text-center text-[11px] text-amber-700">
                    Google OAuth chưa cấu hình biến môi trường (.env).
                  </p>
                )}
                <FieldDescription className="w-full text-center">
                  Chưa có tài khoản?{' '}
                  <Link
                    to="/register"
                    className="font-medium text-[#1fa6a0] underline-offset-4 hover:underline"
                  >
                    Đăng ký
                  </Link>
                </FieldDescription>
              </Field>
            </FieldGroup>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
