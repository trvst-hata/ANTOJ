import { useState, type FormEvent } from 'react';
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
                  Đăng ký với Google
                </Button>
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
