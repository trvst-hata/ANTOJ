import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { TopBar } from './components/TopBar';
import { AuthProvider, useAuth } from './context/AuthContext';
import ForgotPasswordPage from './app/auth/forgot-password';
import LoginPage from './app/auth/login';
import RegisterPage from './app/auth/register';
import { ProblemDetailPage } from './pages/ProblemDetailPage';

function AppRoutes() {
  const { status } = useAuth();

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
        element={
          isAuthenticated ? (
            <Navigate to="/problems/APLUSB" replace />
          ) : (
            <LoginPage />
          )
        }
      />
      <Route
        path="/register"
        element={
          isAuthenticated ? (
            <Navigate to="/problems/APLUSB" replace />
          ) : (
            <RegisterPage />
          )
        }
      />
      <Route
        path="/forgot-password"
        element={
          isAuthenticated ? (
            <Navigate to="/problems/APLUSB" replace />
          ) : (
            <ForgotPasswordPage />
          )
        }
      />
      <Route path="/auth/login" element={<Navigate to="/login" replace />} />
      <Route
        path="/auth/register"
        element={<Navigate to="/register" replace />}
      />
      <Route
        path="/auth/forgot-password"
        element={<Navigate to="/forgot-password" replace />}
      />
      <Route path="/problems/:code" element={<ProblemDetailPage />} />
      <Route path="/" element={<Navigate to="/problems/APLUSB" replace />} />
      <Route path="*" element={<Navigate to="/problems/APLUSB" replace />} />
    </Routes>
  );
}

export function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <div className="flex min-h-svh flex-col bg-white text-slate-900">
          <TopBar />
          <AppRoutes />
        </div>
      </BrowserRouter>
    </AuthProvider>
  );
}

export default App;