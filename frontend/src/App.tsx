import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthSkeleton } from './components/AuthSkeleton';
import { TopBar } from './components/TopBar';
import { AuthProvider, useAuth } from './context/AuthContext';
import { AuthPage } from './pages/AuthPage';
import { ProblemDetailPage } from './pages/ProblemDetailPage';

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
            <Navigate to="/problems/APLUSB" replace />
          ) : (
            <AuthPage mode="login" />
          )
        }
      />
      <Route
        path="/register"
        element={
          isAuthenticated ? (
            <Navigate to="/problems/APLUSB" replace />
          ) : (
            <AuthPage mode="register" />
          )
        }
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
        <div className="flex min-h-screen flex-col bg-white text-slate-900">
          <TopBar />
          <AppRoutes />
        </div>
      </BrowserRouter>
    </AuthProvider>
  );
}

export default App;
