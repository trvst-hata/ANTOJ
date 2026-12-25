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
                  Đăng nhập với Google
                </Button>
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
