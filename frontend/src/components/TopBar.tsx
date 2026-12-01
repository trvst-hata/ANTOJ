import { LogOut, Terminal } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { getApiBaseUrl } from '../services/api';

export function TopBar() {
  const { status, user, logout } = useAuth();
  const apiTarget = getApiBaseUrl() || 'proxy:/api';

  return (
    <header className="h-12 shrink-0 border-b border-zinc-800 bg-zinc-950 px-4 sm:px-6">
      <div className="mx-auto flex h-full max-w-5xl items-center justify-between gap-4">
        <div className="flex items-center gap-2.5">
          <div className="flex h-6 w-6 items-center justify-center rounded border border-zinc-800 bg-zinc-900 text-zinc-100">
            <Terminal className="h-3.5 w-3.5" aria-hidden="true" />
          </div>
          <span className="text-sm font-semibold tracking-tight text-zinc-100">ANTOJ</span>
          <span className="hidden rounded border border-zinc-800 bg-zinc-900 px-1.5 py-0.5 font-mono text-[11px] tabular-nums text-zinc-400 sm:inline-block">
            AUTH // ANTOJ-41
          </span>
        </div>

        <div className="flex items-center gap-3">
          <div className="hidden items-center gap-1.5 rounded border border-zinc-800 bg-zinc-900/70 px-2 py-1 font-mono text-[11px] tabular-nums text-zinc-400 md:flex">
            <span className="h-1.5 w-1.5 rounded-full bg-zinc-500" aria-hidden="true" />
            <span>API: {apiTarget}</span>
          </div>

          {status === 'authenticated' && user ? (
            <div className="flex items-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded border border-emerald-500/40 bg-emerald-950/30 px-2 py-0.5 font-mono text-[11px] font-medium tabular-nums text-emerald-400">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" aria-hidden="true" />
                {user.username}
              </span>
              <button
                type="button"
                onClick={() => logout()}
                className="inline-flex items-center gap-1.5 rounded border border-zinc-800 bg-zinc-900 px-2.5 py-1 text-xs font-medium text-zinc-200 transition-colors duration-150 hover:border-zinc-700 hover:bg-zinc-800"
              >
                <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Đăng xuất</span>
              </button>
            </div>
          ) : (
            <span className="rounded border border-zinc-800 bg-zinc-900 px-2 py-0.5 font-mono text-[11px] tabular-nums text-zinc-400">
              {status === 'loading' ? 'SYNCING' : 'UNAUTHENTICATED'}
            </span>
          )}
        </div>
      </div>
    </header>
  );
}
