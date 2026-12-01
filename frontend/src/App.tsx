import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthSkeleton } from './components/AuthSkeleton';
import { TopBar } from './components/TopBar';
import { AuthProvider, useAuth } from './context/AuthContext';
import { AuthPage } from './pages/AuthPage';
import { SessionStatusPage } from './pages/SessionStatusPage';

function AppRoutes() {
  const { status } = useAuth();

  if (status === 'loading') {
    return <AuthSkeleton />;
  }

  const isAuthenticated = status === 'authenticated';

  return (
    <Routes>
      <Route
        path="/login"
        element={isAuthenticated ? <Navigate to="/" replace /> : <AuthPage mode="login" />}
      />
      <Route
        path="/register"
        element={isAuthenticated ? <Navigate to="/" replace /> : <AuthPage mode="register" />}
      />
      <Route
        path="/"
        element={isAuthenticated ? <SessionStatusPage /> : <Navigate to="/login" replace />}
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
        <div className="flex min-h-screen flex-col bg-zinc-950 text-zinc-100">
          <TopBar />
          <AppRoutes />
        </div>
      </BrowserRouter>
    </AuthProvider>
  );
}

export default App;
