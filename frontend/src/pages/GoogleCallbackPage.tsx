import { useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { AuthSkeleton } from '@/components/AuthSkeleton';
import { useAuth } from '@/context/AuthContext';

export function GoogleCallbackPage() {
  const { loginWithToken, setNotice } = useAuth();
  const navigate = useNavigate();

  useEffect(() => {
    const rawHash = window.location.hash.replace(/^#/, '');
    const params = new URLSearchParams(rawHash);
    const token = params.get('token')?.trim();

    if (window.location.hash) {
      window.history.replaceState(null, '', window.location.pathname);
    }

    if (!token) {
      setNotice({
        variant: 'error',
        code: 'GOOGLE_AUTH_FAILED',
        title: 'Đăng nhập Google thất bại',
        message: 'Không nhận được mã xác thực từ Google. Vui lòng thử lại.',
      });
      navigate('/login', { replace: true });
      return;
    }

    let cancelled = false;
    loginWithToken(token)
      .then(() => {
        if (!cancelled) {
          navigate('/problems', { replace: true });
        }
      })
      .catch(() => {
        if (!cancelled) {
          setNotice({
            variant: 'error',
            code: 'GOOGLE_AUTH_FAILED',
            title: 'Đăng nhập Google thất bại',
            message: 'Phiên xác thực Google không hợp lệ hoặc đã hết hạn.',
          });
          navigate('/login', { replace: true });
        }
      });

    return () => {
      cancelled = true;
    };
  }, [loginWithToken, navigate, setNotice]);

  return <AuthSkeleton />;
}

export default GoogleCallbackPage;
