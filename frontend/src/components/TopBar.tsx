import { LogOut } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { useAuth } from '@/context/AuthContext';

export function TopBar() {
  const { status, user, logout } = useAuth();

  return (
    <header className="h-12 shrink-0 border-b border-slate-200 bg-white px-4 sm:px-6">
      <div className="flex h-full items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <Link
            to="/problems/APLUSB"
            className="font-mono text-base font-semibold tracking-tight text-[#1fa6a0]"
          >
            ANTOJ
          </Link>
          <span className="hidden rounded border border-slate-200 bg-slate-100 px-2 py-0.5 font-mono text-xs text-slate-600 sm:inline-block">
            Online Judge Workspace
          </span>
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
