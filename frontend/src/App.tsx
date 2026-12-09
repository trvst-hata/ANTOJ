import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext';
import LoginPage from './app/auth/login';
import RegisterPage from './app/auth/register';
import ForgotPasswordPage from './app/auth/forgot-password';

function AppRoutes() {
  const { status, user, logout } = useAuth();

  if (status === 'loading') {
    return (
      <div className="flex min-h-svh items-center justify-center p-6">
        <div className="w-full max-w-sm rounded-lg border border-slate-200 bg-white p-6">
          <div className="h-5 w-32 animate-pulse rounded bg-slate-200" />
          <div className="mt-4 space-y-3">
            <div className="h-9 w-full animate-pulse rounded bg-slate-100" />
            <div className="h-9 w-full animate-pulse rounded bg-slate-100" />
          </div>
        </div>
      </div>
    );
  }

  const isAuthenticated = status === 'authenticated';

  return (
    <Routes>
      <Route
        path="/login"
        element={isAuthenticated ? <Navigate to="/" replace /> : <LoginPage />}
      />
      <Route
        path="/register"
        element={isAuthenticated ? <Navigate to="/" replace /> : <RegisterPage />}
      />
      <Route
        path="/forgot-password"
        element={
          isAuthenticated ? <Navigate to="/" replace /> : <ForgotPasswordPage />
        }
      />
      <Route path="/auth/login" element={<Navigate to="/login" replace />} />
      <Route path="/auth/register" element={<Navigate to="/register" replace />} />
      <Route
        path="/auth/forgot-password"
        element={<Navigate to="/forgot-password" replace />}
      />
      <Route
        path="/"
        element={
          isAuthenticated ? (
            <div className="mx-auto flex w-full max-w-4xl items-center justify-between border-b border-slate-200 p-6">
              <div>
                <p className="text-sm text-slate-500">Xin chào,</p>
                <p className="font-mono text-lg font-semibold text-slate-900">
                  {user?.username}{' '}
                  <span className="rounded border border-slate-200 bg-slate-100 px-1.5 py-0.5 text-xs font-medium text-slate-700">
                    {user?.role}
                  </span>
                </p>
              </div>
              <button
                type="button"
                onClick={() => logout()}
                className="cursor-pointer rounded-md border border-slate-200 px-3 py-1.5 text-sm transition-colors duration-150 hover:bg-slate-100"
              >
                Đăng xuất
              </button>
            </div>
          ) : (
            <Navigate to="/login" replace />
          )
        }
      />
      <Route
        path="*"
        element={<Navigate to={isAuthenticated ? '/' : '/login'} replace />}
      />
    </Routes>
  );
}

export function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <div className="min-h-svh bg-white text-slate-900">
          <AppRoutes />
        </div>
      </BrowserRouter>
    </AuthProvider>
  );
}

export default App;
