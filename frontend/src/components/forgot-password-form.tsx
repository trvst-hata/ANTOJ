import { useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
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
import { validateEmail } from '@/utils/authValidation';

export function ForgotPasswordForm({
  className,
  ...props
}: React.ComponentProps<'div'>) {
  const [email, setEmail] = useState('');
  const [touched, setTouched] = useState(false);
  const [error, setError] = useState<string | undefined>();
  const [submittedMessage, setSubmittedMessage] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  function handleChange(nextValue: string) {
    setEmail(nextValue);
    if (submittedMessage) setSubmittedMessage(null);
    if (touched) {
      setError(validateEmail(nextValue));
    }
  }

  function handleBlur() {
    setTouched(true);
    setError(validateEmail(email));
  }

  function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setTouched(true);

    const validationError = validateEmail(email);
    setError(validationError);
    if (validationError) return;

    setSubmitting(true);
    setSubmittedMessage(
      `Yêu cầu khôi phục mật khẩu cho ${email.trim()} đã được ghi nhận. Tính năng gửi email tự động đang được hoàn thiện trên máy chủ; vui lòng liên hệ quản trị viên nếu cần đặt lại mật khẩu ngay.`,
    );
    setSubmitting(false);
  }

  return (
    <div className={cn('flex flex-col gap-6', className)} {...props}>
      <Card>
        <CardHeader>
          <CardTitle className="text-xl font-semibold text-[#1fa6a0]">
            Quên mật khẩu
          </CardTitle>
        </CardHeader>
        <CardContent>
          <form noValidate onSubmit={handleSubmit}>
            <FieldGroup>
              {submittedMessage && (
                <div
                  role="status"
                  className="rounded-md border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-700"
                >
                  {submittedMessage}
                </div>
              )}

              <Field>
                <FieldLabel htmlFor="email">Email</FieldLabel>
                <Input
                  id="email"
                  type="email"
                  autoComplete="email"
                  placeholder="Nhập email đã đăng ký"
                  value={email}
                  disabled={submitting}
                  aria-invalid={Boolean(error)}
                  onChange={(e) => handleChange(e.target.value)}
                  onBlur={handleBlur}
                  className={cn(
                    'bg-slate-100 text-slate-900 border-slate-200 focus-visible:bg-white focus-visible:border-[#1fa6a0] focus-visible:ring-[#1fa6a0]',
                    error &&
                      'border-rose-500 focus-visible:border-rose-500 focus-visible:ring-rose-500',
                  )}
                />
                {error && (
                  <p role="alert" className="text-xs text-rose-600">
                    {error}
                  </p>
                )}
              </Field>

              <Field>
                <Button
                  type="submit"
                  disabled={submitting}
                  className="w-full cursor-pointer bg-[#1fa6a0] text-white hover:bg-[#198f8a] transition-colors duration-150"
                >
                  {submitting ? 'Đang gửi...' : 'Gửi yêu cầu đặt lại mật khẩu'}
                </Button>
                <FieldDescription className="w-full text-center">
                  Nhớ mật khẩu rồi?{' '}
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
