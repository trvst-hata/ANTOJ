import { LogOut } from 'lucide-react';
import { Link, useLocation } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { useAuth } from '@/context/AuthContext';
import { cn } from '@/lib/utils';
import { getRatingTierMeta } from '@/utils/ratingTier';

export function TopBar() {
  const { status, user, logout } = useAuth();
  const location = useLocation();

  const isProblemsActive = location.pathname.startsWith('/problems');
  const isContestsActive = location.pathname.startsWith('/contests');
  const isCoursesActive = location.pathname.startsWith('/courses');
  const isOrgsActive = location.pathname.startsWith('/orgs');
  const isRatingsActive = location.pathname.startsWith('/ratings');
  const isStatusActive = location.pathname.startsWith('/status');
  const isSubmissionsActive = location.pathname.startsWith('/submissions');
  const isAdminProblemsActive = location.pathname.startsWith('/admin/problems');
  const isAdminUsersActive = location.pathname.startsWith('/admin/users');
  const canManageProblems =
    user?.role === 'SETTER' ||
    user?.role === 'ADMIN' ||
    user?.role === 'SUPER_ADMIN';
  const canManageUsers =
    user?.role === 'ADMIN' || user?.role === 'SUPER_ADMIN';

  const navLinkClass = (active: boolean) =>
    cn(
      'relative flex h-12 shrink-0 items-center whitespace-nowrap px-2.5 text-[13px] font-medium transition-colors',
      active
        ? 'text-[#0f766e] after:absolute after:inset-x-0 after:bottom-0 after:h-0.5 after:bg-[#1fa6a0]'
        : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900',
    );

  return (
    <header className="sticky top-0 z-30 h-12 shrink-0 border-b border-[#dfe3ea] bg-white">
      <div className="mx-auto flex h-full max-w-7xl items-center justify-between gap-3 px-4 sm:px-6">
        <div className="flex min-w-0 items-center gap-3">
          <Link
            to="/home"
            title="Trang chủ"
            className="flex shrink-0 items-center gap-1.5 font-mono text-base font-semibold tracking-tight text-[#0f766e]"
          >
            <img
              src="/ant-logo.png"
              alt="ANTOJ"
              className="h-7 w-7 shrink-0 object-contain"
            />
            <span>ANTOJ</span>
          </Link>

          <nav
            aria-label="Điều hướng chính"
            className="flex min-w-0 items-center gap-0.5 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
          >
            <Link to="/problems" className={navLinkClass(isProblemsActive)}>
              Bài tập
            </Link>

            <Link to="/contests" className={navLinkClass(isContestsActive)}>
              Kỳ thi
            </Link>

            <Link to="/courses" className={navLinkClass(isCoursesActive)}>
              Khóa học
            </Link>

            <Link to="/orgs" className={navLinkClass(isOrgsActive)}>
              Nhóm
            </Link>

            <Link to="/ratings" className={navLinkClass(isRatingsActive)}>
              Xếp hạng
            </Link>

            <Link to="/status" className={navLinkClass(isStatusActive)}>
              Trạng thái
            </Link>

            {status === 'authenticated' && (
              <Link
                to="/submissions"
                className={navLinkClass(isSubmissionsActive)}
              >
                Bài nộp
              </Link>
            )}

            {status === 'authenticated' && canManageProblems && (
              <Link
                to="/admin/problems"
                className={navLinkClass(isAdminProblemsActive)}
              >
                QL đề bài
              </Link>
            )}

            {status === 'authenticated' && canManageUsers && (
              <Link
                to="/admin/users"
                title="Quản lý tài khoản & phân quyền"
                className={navLinkClass(isAdminUsersActive)}
              >
                Quản trị
              </Link>
            )}
          </nav>
        </div>

        <div className="flex shrink-0 items-center gap-2">
          {status === 'authenticated' && user ? (
            <>
              <Link
                to={`/users/${user.username}`}
                className="hidden items-center gap-1.5 whitespace-nowrap rounded border border-[#dfe3ea] bg-slate-50 px-2.5 py-0.5 font-mono text-xs text-slate-700 hover:border-[#1fa6a0] sm:inline-flex"
              >
                <span
                  className={cn(
                    'font-semibold',
                    getRatingTierMeta(user.rating ?? 0).textClass,
                  )}
                >
                  {user.username}
                </span>
                <span className="text-slate-300">·</span>
                <span
                  className={cn(
                    'font-bold tabular-nums',
                    getRatingTierMeta(user.rating ?? 0).textClass,
                  )}
                >
                  {user.rating ?? 0}
                </span>
                <span className="hidden text-slate-300 xl:inline">·</span>
                <span className="hidden text-[11px] uppercase text-[#0f766e] xl:inline">
                  {user.role}
                </span>
              </Link>
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="h-8 whitespace-nowrap border-[#dfe3ea] px-2.5 text-xs"
                onClick={() => logout()}
              >
                <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Đăng xuất</span>
              </Button>
            </>
          ) : (
            <div className="flex items-center gap-1.5">
              <Button
                asChild
                variant="outline"
                size="sm"
                className="h-8 whitespace-nowrap border-[#dfe3ea] px-3 text-xs"
              >
                <Link to="/login">Đăng nhập</Link>
              </Button>
              <Button
                asChild
                size="sm"
                className="h-8 whitespace-nowrap px-3 text-xs"
              >
                <Link to="/register">Đăng ký</Link>
              </Button>
            </div>
          )}
        </div>
      </div>
    </header>
  );
}