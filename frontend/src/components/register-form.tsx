import { useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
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
  validateConfirmPassword,
  validateEmail,
  validateRegisterPassword,
  validateUsername,
} from '@/utils/authValidation';

interface RegisterTouchedState {
  username: boolean;
  password: boolean;
  confirmPassword: boolean;
  email: boolean;
}

interface RegisterErrorState {
  username?: string;
  password?: string;
  confirmPassword?: string;
  email?: string;
}

const INPUT_BASE_CLASS =
  'bg-slate-100 text-slate-900 border-slate-200 focus-visible:bg-white focus-visible:border-[#1fa6a0] focus-visible:ring-[#1fa6a0]';
const INPUT_ERROR_CLASS =
  'border-rose-500 focus-visible:border-rose-500 focus-visible:ring-rose-500';

export function RegisterForm({
  className,
  ...props
}: React.ComponentProps<'div'>) {
  const { register, login, setNotice } = useAuth();
  const navigate = useNavigate();

  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [email, setEmail] = useState('');
  const [touched, setTouched] = useState<RegisterTouchedState>({
    username: false,
    password: false,
    confirmPassword: false,
    email: false,
  });
  const [errors, setErrors] = useState<RegisterErrorState>({});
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

  function handleUsernameChange(nextValue: string) {
    setUsername(nextValue);
    if (formError) setFormError(null);
    if (touched.username) {
      setErrors((prev) => ({
        ...prev,
        username: validateUsername(nextValue),
      }));
    }
  }

  function handleUsernameBlur() {
    setTouched((prev) => ({ ...prev, username: true }));
    setErrors((prev) => ({ ...prev, username: validateUsername(username) }));
  }

  function handlePasswordChange(nextValue: string) {
    setPassword(nextValue);
    if (formError) setFormError(null);
    setErrors((prev) => ({
      ...prev,
      password: touched.password
        ? validateRegisterPassword(nextValue)
        : prev.password,
      confirmPassword: touched.confirmPassword
        ? validateConfirmPassword(confirmPassword, nextValue)
        : prev.confirmPassword,
    }));
  }

  function handlePasswordBlur() {
    setTouched((prev) => ({ ...prev, password: true }));
    setErrors((prev) => ({
      ...prev,
      password: validateRegisterPassword(password),
      confirmPassword: touched.confirmPassword
        ? validateConfirmPassword(confirmPassword, password)
        : prev.confirmPassword,
    }));
  }

  function handleConfirmPasswordChange(nextValue: string) {
    setConfirmPassword(nextValue);
    if (formError) setFormError(null);
    if (touched.confirmPassword) {
      setErrors((prev) => ({
        ...prev,
        confirmPassword: validateConfirmPassword(nextValue, password),
      }));
    }
  }

  function handleConfirmPasswordBlur() {
    setTouched((prev) => ({ ...prev, confirmPassword: true }));
    setErrors((prev) => ({
      ...prev,
      confirmPassword: validateConfirmPassword(confirmPassword, password),
    }));
  }

  function handleEmailChange(nextValue: string) {
    setEmail(nextValue);
    if (formError) setFormError(null);
    if (touched.email) {
      setErrors((prev) => ({ ...prev, email: validateEmail(nextValue) }));
    }
  }

  function handleEmailBlur() {
    setTouched((prev) => ({ ...prev, email: true }));
    setErrors((prev) => ({ ...prev, email: validateEmail(email) }));
  }

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setTouched({
      username: true,
      password: true,
      confirmPassword: true,
      email: true,
    });
    setFormError(null);

    const nextErrors: RegisterErrorState = {
      username: validateUsername(username),
      password: validateRegisterPassword(password),
      confirmPassword: validateConfirmPassword(confirmPassword, password),
      email: validateEmail(email),
    };
    setErrors(nextErrors);

    if (
      nextErrors.username ||
      nextErrors.password ||
      nextErrors.confirmPassword ||
      nextErrors.email
    ) {
      return;
    }

    const normalizedEmail = email.trim();
    const normalizedUsername = username.trim();

    setSubmitting(true);
    try {
      const result = await register({
        username: normalizedUsername,
        email: normalizedEmail,
        password,
      });

      if (result.kind === 'authenticated') {
        navigate('/', { replace: true });
        return;
      }

      try {
        await login({
          username: normalizedEmail,
          password,
        });
        navigate('/', { replace: true });
      } catch {
        setNotice({
          variant: 'success',
          code: 'REGISTERED',
          title: 'Đăng ký thành công',
          message: 'Tài khoản đã được tạo. Vui lòng đăng nhập để tiếp tục.',
        });
        navigate('/login', { replace: true });
      }
    } catch (error: unknown) {
      setFormError(formatAuthApiError(error, 'register'));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className={cn('flex flex-col gap-6', className)} {...props}>
      <Card>
        <CardHeader>
          <CardTitle className="text-xl font-semibold text-[#1fa6a0]">
            Đăng ký tài khoản
          </CardTitle>
        </CardHeader>
        <CardContent>
          <form noValidate onSubmit={handleSubmit}>
            <FieldGroup>
              {formError && (
                <div
                  role="alert"
                  className="rounded-md border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700"
                >
                  {formError}
                </div>
              )}

              <Field>
                <FieldLabel htmlFor="username">Tên người dùng</FieldLabel>
                <Input
                  id="username"
                  type="text"
                  autoComplete="username"
                  placeholder="vd: nguyen_van.a"
                  value={username}
                  disabled={submitting}
                  aria-invalid={Boolean(errors.username)}
                  onChange={(e) => handleUsernameChange(e.target.value)}
                  onBlur={handleUsernameBlur}
                  className={cn(
                    INPUT_BASE_CLASS,
                    errors.username && INPUT_ERROR_CLASS,
                  )}
                />
                {errors.username && (
                  <p role="alert" className="text-xs text-rose-600">
                    {errors.username}
                  </p>
                )}
              </Field>

              <Field>
                <FieldLabel htmlFor="password">Mật khẩu</FieldLabel>
                <Input
                  id="password"
                  type="password"
                  autoComplete="new-password"
                  placeholder="Ít nhất 8 ký tự, gồm hoa, thường, số, ký tự đặc biệt"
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
                <FieldLabel htmlFor="confirmPassword">
                  Xác nhận mật khẩu
                </FieldLabel>
                <Input
                  id="confirmPassword"
                  type="password"
                  autoComplete="new-password"
                  placeholder="Nhập lại mật khẩu"
                  value={confirmPassword}
                  disabled={submitting}
                  aria-invalid={Boolean(errors.confirmPassword)}
                  onChange={(e) => handleConfirmPasswordChange(e.target.value)}
                  onBlur={handleConfirmPasswordBlur}
                  className={cn(
                    INPUT_BASE_CLASS,
                    errors.confirmPassword && INPUT_ERROR_CLASS,
                  )}
                />
                {errors.confirmPassword && (
                  <p role="alert" className="text-xs text-rose-600">
                    {errors.confirmPassword}
                  </p>
                )}
              </Field>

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
                <Button
                  type="submit"
                  disabled={submitting}
                  className="w-full cursor-pointer bg-[#1fa6a0] text-white hover:bg-[#198f8a] transition-colors duration-150"
                >
                  {submitting ? 'Đang đăng ký...' : 'Đăng ký'}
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
                  Đăng ký với Google
                </Button>
                {googleEnabled === false && (
                  <p className="text-center text-[11px] text-amber-700">
                    Google OAuth chưa cấu hình biến môi trường (.env).
                  </p>
                )}
                <FieldDescription className="text-center">
                  Đã có tài khoản?{' '}
                  <Link
                    to="/login"
                    className="font-medium text-[#1fa6a0] underline-offset-4 hover:underline"
                  >
                    Đăng nhập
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
