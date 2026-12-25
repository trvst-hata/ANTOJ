import { LogOut } from 'lucide-react';
import { Link, useLocation } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { useAuth } from '@/context/AuthContext';
import { cn } from '@/lib/utils';

export function TopBar() {
  const { status, user, logout } = useAuth();
  const location = useLocation();

  const isProblemsActive = location.pathname.startsWith('/problems');
  const isContestsActive = location.pathname.startsWith('/contests');
  const isSubmissionsActive = location.pathname.startsWith('/submissions');
  const isAdminProblemsActive = location.pathname.startsWith('/admin/problems');
  const isAdminUsersActive = location.pathname.startsWith('/admin/users');
  const canManageProblems =
    user?.role === 'SETTER' ||
    user?.role === 'ADMIN' ||
    user?.role === 'SUPER_ADMIN';

  return (
    <header className="h-12 shrink-0 border-b border-slate-200 bg-white px-4 sm:px-6">
      <div className="mx-auto flex h-full max-w-5xl items-center justify-between gap-4">
        <div className="flex items-center gap-6">
          <Link
            to="/problems"
            className="font-mono text-base font-semibold tracking-tight text-[#1fa6a0]"
          >
            ANTOJ
          </Link>

          <nav aria-label="Điều hướng chính" className="flex items-center gap-1">
            <Link
              to="/problems"
              className={cn(
                'rounded-md px-3 py-1.5 text-sm font-medium transition-colors duration-150',
                isProblemsActive
                  ? 'bg-[#1fa6a0]/10 text-[#1fa6a0]'
                  : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900',
              )}
            >
              Bài tập
            </Link>

            <Link
              to="/contests"
              className={cn(
                'rounded-md px-3 py-1.5 text-sm font-medium transition-colors duration-150',
                isContestsActive
                  ? 'bg-[#1fa6a0]/10 text-[#1fa6a0]'
                  : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900',
              )}
            >
              Kỳ thi
            </Link>

            {status === 'authenticated' && (
              <Link
                to="/submissions"
                className={cn(
                  'rounded-md px-3 py-1.5 text-sm font-medium transition-colors duration-150',
                  isSubmissionsActive
                    ? 'bg-[#1fa6a0]/10 text-[#1fa6a0]'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900',
                )}
              >
                Lịch sử nộp bài
              </Link>
            )}

            {status === 'authenticated' && canManageProblems && (
              <Link
                to="/admin/problems"
                className={cn(
                  'rounded-md px-3 py-1.5 text-sm font-medium transition-colors duration-150',
                  isAdminProblemsActive
                    ? 'bg-[#1fa6a0]/10 text-[#1fa6a0]'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900',
                )}
              >
                Quản lý đề bài
              </Link>
            )}

            {status === 'authenticated' &&
              (user?.role === 'ADMIN' || user?.role === 'SUPER_ADMIN') && (
              <Link
                to="/admin/users"
                className={cn(
                  'rounded-md px-3 py-1.5 text-sm font-medium transition-colors duration-150',
                  isAdminUsersActive
                    ? 'bg-[#1fa6a0]/10 text-[#1fa6a0]'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900',
                )}
              >
                Quản trị
              </Link>
            )}
          </nav>
        </div>

        <div className="flex items-center gap-2">
          {status === 'authenticated' && user ? (
            <>
              <span className="hidden rounded border border-slate-200 bg-slate-100 px-2 py-0.5 font-mono text-xs text-slate-700 sm:inline-block">
                {user.username} ({user.role})
              </span>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => logout()}
              >
                <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Đăng xuất</span>
              </Button>
            </>
          ) : (
            <div className="flex items-center gap-2">
              <Button asChild variant="outline" size="sm">
                <Link to="/login">Đăng nhập</Link>
              </Button>
              <Button asChild size="sm">
                <Link to="/register">Đăng ký</Link>
              </Button>
            </div>
          )}
        </div>
      </div>
    </header>
  );
}
