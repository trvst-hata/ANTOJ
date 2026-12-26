import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import ForgotPasswordPage from './pages/ForgotPasswordPage';
import LoginPage from './app/auth/login';
import RegisterPage from './app/auth/register';
import { AuthSkeleton } from './components/AuthSkeleton';
import { TopBar } from './components/TopBar';
import { AuthProvider, useAuth } from './context/AuthContext';
import { AboutPage } from './pages/AboutPage';
import { AdminProblemsPage } from './pages/AdminProblemsPage';
import { AdminUsersPage } from './pages/AdminUsersPage';
import { ContestDetailPage } from './pages/ContestDetailPage';
import { ContestsPage } from './pages/ContestsPage';
import { CoursesPage } from './pages/CoursesPage';
import { GoogleCallbackPage } from './pages/GoogleCallbackPage';
import { HomePage } from './pages/HomePage';
import { LearningPage } from './pages/LearningPage';
import { OrgDetailPage } from './pages/OrgDetailPage';
import { ProblemDetailPage } from './pages/ProblemDetailPage';
import { ProblemsPage } from './pages/ProblemsPage';
import { ProposalsPage } from './pages/ProposalsPage';
import { RatingsPage } from './pages/RatingsPage';
import { ReportsPage } from './pages/ReportsPage';
import ResetPasswordPage from './pages/ResetPasswordPage';
import { SubmissionDetailPage } from './pages/SubmissionDetailPage';
import { SubmissionsPage } from './pages/SubmissionsPage';
import { SystemStatusPage } from './pages/SystemStatusPage';
import { ToolsPage } from './pages/ToolsPage';
import { UserProfilePage } from './pages/UserProfilePage';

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
          isAuthenticated ? <Navigate to="/problems" replace /> : <LoginPage />
        }
      />
      <Route
        path="/register"
        element={
          isAuthenticated ? (
            <Navigate to="/problems" replace />
          ) : (
            <RegisterPage />
          )
        }
      />
      <Route
        path="/forgot-password"
        element={
          isAuthenticated ? (
            <Navigate to="/problems" replace />
          ) : (
            <ForgotPasswordPage />
          )
        }
      />
      <Route
        path="/reset-password"
        element={
          isAuthenticated ? (
            <Navigate to="/problems" replace />
          ) : (
            <ResetPasswordPage />
          )
        }
      />
      <Route path="/auth/login" element={<Navigate to="/login" replace />} />
      <Route path="/auth/register" element={<Navigate to="/register" replace />} />
      <Route
        path="/auth/forgot-password"
        element={<Navigate to="/forgot-password" replace />}
      />
      <Route
        path="/auth/reset-password"
        element={<Navigate to="/reset-password" replace />}
      />
      <Route path="/auth/google/callback" element={<GoogleCallbackPage />} />
      <Route path="/problems" element={<ProblemsPage />} />
      <Route path="/problems/:code" element={<ProblemDetailPage />} />
      <Route path="/status" element={<SystemStatusPage />} />
      <Route path="/about" element={<AboutPage />} />
      <Route path="/proposals" element={<ProposalsPage />} />
      <Route path="/tools" element={<ToolsPage />} />
      <Route path="/reports" element={<ReportsPage />} />
      <Route path="/orgs" element={<CoursesPage />} />
      <Route path="/orgs/:orgId" element={<OrgDetailPage />} />
      <Route path="/ratings" element={<RatingsPage />} />
      <Route path="/courses" element={<LearningPage />} />
      <Route path="/contests" element={<ContestsPage />} />
      <Route path="/contests/:contestId" element={<ContestDetailPage />} />
      <Route path="/home" element={<HomePage />} />
      <Route
        path="/submissions"
        element={
          isAuthenticated ? (
            <SubmissionsPage />
          ) : (
            <Navigate to="/login" replace />
          )
        }
      />
      <Route
        path="/submissions/:id"
        element={
          isAuthenticated ? (
            <SubmissionDetailPage />
          ) : (
            <Navigate to="/login" replace />
          )
        }
      />
      <Route path="/users/:username" element={<UserProfilePage />} />
      <Route
        path="/admin/problems"
        element={
          isAuthenticated ? (
            <AdminProblemsPage />
          ) : (
            <Navigate to="/login" replace />
          )
        }
      />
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
      <Route path="/" element={<Navigate to="/home" replace />} />
      <Route path="*" element={<Navigate to="/home" replace />} />
    </Routes>
  );
}

export function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <div className="flex min-h-svh flex-col bg-[#f5f6f8] text-slate-900">
          <TopBar />
          <AppRoutes />
        </div>
      </BrowserRouter>
    </AuthProvider>
  );
}

export default App;