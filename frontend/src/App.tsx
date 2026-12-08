import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthSkeleton } from './components/AuthSkeleton';
import { TopBar } from './components/TopBar';
import { AuthProvider, useAuth } from './context/AuthContext';
import { AdminUsersPage } from './pages/AdminUsersPage';
import { AuthPage } from './pages/AuthPage';
import { ProblemPreviewPage } from './pages/ProblemPreviewPage';
import { ProblemsPage } from './pages/ProblemsPage';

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
        element={
          isAuthenticated ? (
            <Navigate to="/problems" replace />
          ) : (
            <AuthPage mode="login" />
          )
        }
      />
      <Route
        path="/register"
        element={
          isAuthenticated ? (
            <Navigate to="/problems" replace />
          ) : (
            <AuthPage mode="register" />
          )
        }
      />
      <Route path="/problems" element={<ProblemsPage />} />
      <Route path="/problems/:code" element={<ProblemPreviewPage />} />
      <Route
        path="/admin/users"
        element={
          isAuthenticated ? (
            <AdminUsersPage />
          ) : (
            <Navigate to="/login" replace />
          )
        }
      />
      <Route path="/" element={<Navigate to="/problems" replace />} />
      <Route path="*" element={<Navigate to="/problems" replace />} />
    </Routes>
  );
}

export function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <div className="flex min-h-screen flex-col bg-white text-slate-900">
          <TopBar />
          <AppRoutes />
        </div>
      </BrowserRouter>
    </AuthProvider>
  );
}

export default App;
