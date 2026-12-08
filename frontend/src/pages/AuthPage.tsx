import { useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useAuth } from '@/context/AuthContext';
import { ApiError } from '@/services/api';

export type AuthMode = 'login' | 'register';

interface AuthPageProps {
  mode: AuthMode;
}

export function AuthPage({ mode }: AuthPageProps) {
  const navigate = useNavigate();
  const { login, register, notice, clearNotice, setNotice } = useAuth();

  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    setErrorMessage(null);
    setConfirmPassword('');
  }, [mode]);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMessage(null);

    if (!username.trim() || !password) {
      setErrorMessage('Vui lòng nhập đầy đủ thông tin.');
      return;
    }

    if (mode === 'register') {
      if (!email.trim()) {
        setErrorMessage('Vui lòng nhập email.');
        return;
      }
      if (password !== confirmPassword) {
        setErrorMessage('Mật khẩu xác nhận không khớp.');
        return;
      }
    }

    setIsSubmitting(true);
    clearNotice();
    try {
      if (mode === 'login') {
        await login({ username: username.trim(), password });
        navigate('/problems/APLUSB', { replace: true });
      } else {
        const res = await register({
          username: username.trim(),
          email: email.trim(),
          password,
        });
        if (res.kind === 'authenticated') {
          navigate('/problems/APLUSB', { replace: true });
        } else {
          setNotice({
            variant: 'success',
            title: 'Đăng ký thành công',
            message: 'Tài khoản đã được tạo. Vui lòng đăng nhập.',
          });
          navigate('/login', { replace: true });
        }
      }
    } catch (error: unknown) {
      if (error instanceof ApiError) {
        setErrorMessage(error.message);
      } else if (error instanceof Error) {
        setErrorMessage(error.message);
      } else {
        setErrorMessage('Đã xảy ra lỗi khi xác thực.');
      }
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <main className="flex flex-1 items-center justify-center p-6">
      <div className="w-full max-w-sm">
        <Card>
          <CardHeader>
            <CardTitle className="text-xl font-semibold text-[#1fa6a0]">
              {mode === 'login' ? 'Đăng nhập' : 'Đăng ký tài khoản'}
            </CardTitle>
          </CardHeader>
          <CardContent>
            <form noValidate onSubmit={handleSubmit} className="space-y-4">
              {notice && (
                <Alert
                  variant={
                    notice.variant === 'error'
                      ? 'destructive'
                      : notice.variant === 'warning'
                        ? 'warning'
                        : 'success'
                  }
                >
                  <AlertTitle>{notice.title}</AlertTitle>
                  <AlertDescription>{notice.message}</AlertDescription>
                </Alert>
              )}

              {errorMessage && (
                <Alert variant="destructive">
                  <AlertDescription>{errorMessage}</AlertDescription>
                </Alert>
              )}

              <div className="space-y-1.5">
                <Label htmlFor="auth-username">
                  {mode === 'login' ? 'Tên đăng nhập hoặc Email' : 'Tên người dùng'}
                </Label>
                <Input
                  id="auth-username"
                  type="text"
                  autoComplete="username"
                  placeholder={mode === 'login' ? 'Nhập username hoặc email' : 'vd: nguyen_van.a'}
                  value={username}
                  disabled={isSubmitting}
                  onChange={(e) => setUsername(e.target.value)}
                />
              </div>

              {mode === 'register' && (
                <div className="space-y-1.5">
                  <Label htmlFor="auth-email">Email</Label>
                  <Input
                    id="auth-email"
                    type="email"
                    autoComplete="email"
                    placeholder="Nhập email"
                    value={email}
                    disabled={isSubmitting}
                    onChange={(e) => setEmail(e.target.value)}
                  />
                </div>
              )}

              <div className="space-y-1.5">
                <Label htmlFor="auth-password">Mật khẩu</Label>
                <Input
                  id="auth-password"
                  type="password"
                  autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                  placeholder="Nhập mật khẩu"
                  value={password}
                  disabled={isSubmitting}
                  onChange={(e) => setPassword(e.target.value)}
                />
              </div>

              {mode === 'register' && (
                <div className="space-y-1.5">
                  <Label htmlFor="auth-confirm-password">Xác nhận mật khẩu</Label>
                  <Input
                    id="auth-confirm-password"
                    type="password"
                    autoComplete="new-password"
                    placeholder="Nhập lại mật khẩu"
                    value={confirmPassword}
                    disabled={isSubmitting}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                  />
                </div>
              )}

              <Button type="submit" disabled={isSubmitting} className="w-full">
                {isSubmitting
                  ? 'Đang xử lý...'
                  : mode === 'login'
                    ? 'Đăng nhập'
                    : 'Đăng ký'}
              </Button>

              <p className="text-center text-sm text-slate-500">
                {mode === 'login' ? 'Chưa có tài khoản? ' : 'Đã có tài khoản? '}
                <Link
                  to={mode === 'login' ? '/register' : '/login'}
                  className="font-medium text-[#1fa6a0] underline-offset-4 hover:underline"
                >
                  {mode === 'login' ? 'Đăng ký' : 'Đăng nhập'}
                </Link>
              </p>
            </form>
          </CardContent>
        </Card>
      </div>
    </main>
  );
}
