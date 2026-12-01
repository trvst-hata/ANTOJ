import { useEffect, useState } from 'react';
import { Check, Copy, Eye, EyeOff, LogOut, ShieldCheck } from 'lucide-react';
import { StatusBanner } from '../components/StatusBanner';
import { useAuth } from '../context/AuthContext';
import type { AuthNotice } from '../types/auth';

function formatUnixTimestamp(unixSeconds?: number): string {
  if (!unixSeconds) return 'Không giới hạn / Không rõ';
  return new Date(unixSeconds * 1000).toLocaleString('vi-VN');
}

function maskToken(token: string): string {
  if (token.length <= 24) return '•'.repeat(token.length);
  return `${token.slice(0, 14)}••••••••••••••••${token.slice(-10)}`;
}

export function SessionStatusPage() {
  const { user, token, tokenType, claims, logout } = useAuth();
  const [revealToken, setRevealToken] = useState(false);
  const [copied, setCopied] = useState(false);
  const [copyError, setCopyError] = useState<AuthNotice | null>(null);
  const [nowSeconds, setNowSeconds] = useState(() => Math.floor(Date.now() / 1000));

  useEffect(() => {
    if (!claims?.exp) return;
    const intervalId = window.setInterval(() => {
      const current = Math.floor(Date.now() / 1000);
      setNowSeconds(current);
      if (claims.exp && current >= claims.exp) {
        logout({
          variant: 'warning',
          code: 'HTTP_401',
          title: 'Phiên đăng nhập đã hết hạn',
          message: 'JWT token vừa hết hiệu lực. Vui lòng đăng nhập lại.',
        });
      }
    }, 1000);

    return () => window.clearInterval(intervalId);
  }, [claims?.exp, logout]);

  if (!user || !token) {
    return null;
  }

  const remainingSeconds = claims?.exp ? Math.max(0, claims.exp - nowSeconds) : null;
  const claimEntries: Array<[string, string]> = claims
    ? Object.entries(claims)
        .filter(([, value]) => value !== undefined)
        .map(([key, value]) => [key, String(value)])
    : [];

  async function handleCopyToken() {
    if (!token) return;
    setCopyError(null);
    try {
      await navigator.clipboard.writeText(token);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopyError({
        variant: 'error',
        code: 'CLIPBOARD_DENIED',
        title: 'Không thể sao chép token',
        message: 'Trình duyệt từ chối quyền ghi clipboard. Hãy bật hiển thị token để sao chép thủ công.',
      });
    }
  }

  return (
    <main className="mx-auto flex w-full max-w-4xl flex-1 items-start px-4 py-8 sm:px-6">
      <div className="w-full space-y-5">
        <section className="overflow-hidden rounded-lg border border-zinc-800 bg-zinc-900/40">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-zinc-800 bg-zinc-950/60 px-5 py-4">
            <div className="flex items-center gap-3">
              <span className="inline-flex items-center gap-1.5 rounded border border-emerald-500/40 bg-emerald-950/30 px-2 py-0.5 font-mono text-[11px] font-medium text-emerald-400">
                <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                AC · ACTIVE SESSION
              </span>
              <h1 className="text-sm font-semibold text-zinc-100">
                Trạng thái xác thực người dùng
              </h1>
            </div>

            <button
              type="button"
              onClick={() => logout()}
              className="inline-flex items-center gap-1.5 rounded border border-zinc-800 bg-zinc-900 px-3 py-1.5 text-xs font-medium text-zinc-200 transition-colors duration-150 hover:border-rose-500/40 hover:bg-rose-950/30 hover:text-rose-200"
            >
              <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Đăng xuất & Xóa Token</span>
            </button>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-zinc-800 bg-zinc-950/40 text-zinc-400">
                  <th className="px-4 py-2.5 font-medium">Thuộc tính</th>
                  <th className="px-4 py-2.5 font-medium">Giá trị phiên hiện tại</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-800/80">
                <tr>
                  <td className="px-4 py-2.5 text-zinc-400">User ID</td>
                  <td className="px-4 py-2.5 font-mono tabular-nums text-zinc-100">#{user.id}</td>
                </tr>
                <tr>
                  <td className="px-4 py-2.5 text-zinc-400">Username</td>
                  <td className="px-4 py-2.5 font-mono text-zinc-100">{user.username}</td>
                </tr>
                <tr>
                  <td className="px-4 py-2.5 text-zinc-400">Email</td>
                  <td className="px-4 py-2.5 font-mono text-zinc-200">{user.email}</td>
                </tr>
                <tr>
                  <td className="px-4 py-2.5 text-zinc-400">Role</td>
                  <td className="px-4 py-2.5">
                    <span className="rounded border border-zinc-700 bg-zinc-900 px-1.5 py-0.5 font-mono text-[11px] text-zinc-200">
                      {user.role}
                    </span>
                  </td>
                </tr>
                <tr>
                  <td className="px-4 py-2.5 text-zinc-400">Auth Scheme</td>
                  <td className="px-4 py-2.5 font-mono text-zinc-200">{tokenType}</td>
                </tr>
                <tr>
                  <td className="px-4 py-2.5 text-zinc-400">Token Expiry</td>
                  <td className="px-4 py-2.5 font-mono tabular-nums text-zinc-200">
                    {formatUnixTimestamp(claims?.exp)}
                    {remainingSeconds !== null ? (
                      <span className="ml-2 text-zinc-400">({remainingSeconds}s còn lại)</span>
                    ) : null}
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </section>

        <section className="overflow-hidden rounded-lg border border-zinc-800 bg-zinc-900/40 p-5">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-xs font-semibold tracking-wide text-zinc-200 uppercase">
                JWT Persistence Inspector
              </h2>
              <p className="mt-0.5 text-xs text-zinc-400">
                Token được lưu trong <code className="font-mono text-zinc-300">localStorage</code>{' '}
                và tự động đính kèm qua <code className="font-mono text-zinc-300">Authorization</code>.
              </p>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setRevealToken((prev) => !prev)}
                className="inline-flex items-center gap-1.5 rounded border border-zinc-800 bg-zinc-950 px-2.5 py-1 font-mono text-[11px] text-zinc-300 transition-colors duration-150 hover:border-zinc-700 hover:text-zinc-100"
              >
                {revealToken ? (
                  <>
                    <EyeOff className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Ẩn token</span>
                  </>
                ) : (
                  <>
                    <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Hiện token</span>
                  </>
                )}
              </button>
              <button
                type="button"
                onClick={() => void handleCopyToken()}
                className="inline-flex items-center gap-1.5 rounded border border-zinc-800 bg-zinc-950 px-2.5 py-1 font-mono text-[11px] text-zinc-300 transition-colors duration-150 hover:border-zinc-700 hover:text-zinc-100"
              >
                {copied ? (
                  <>
                    <Check className="h-3.5 w-3.5 text-emerald-400" aria-hidden="true" />
                    <span className="text-emerald-400">Đã sao chép</span>
                  </>
                ) : (
                  <>
                    <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Sao chép</span>
                  </>
                )}
              </button>
            </div>
          </div>

          {copyError ? (
            <div className="mb-3">
              <StatusBanner notice={copyError} onDismiss={() => setCopyError(null)} />
            </div>
          ) : null}

          <div className="rounded border border-zinc-800 bg-zinc-950 p-3 font-mono text-[11px] break-all text-zinc-300">
            {revealToken ? token : maskToken(token)}
          </div>

          <div className="mt-4">
            <h3 className="mb-2 font-mono text-[11px] font-medium text-zinc-400 uppercase">
              Decoded JWT Claims
            </h3>
            {claimEntries.length > 0 ? (
              <div className="overflow-hidden rounded-md border border-zinc-800 bg-zinc-950">
                <table className="w-full border-collapse text-left text-xs">
                  <tbody className="divide-y divide-zinc-800/80">
                    {claimEntries.map(([key, value]) => (
                      <tr key={key}>
                        <td className="w-36 px-3 py-2 font-mono text-[11px] text-zinc-400">
                          {key}
                        </td>
                        <td className="px-3 py-2 font-mono text-[11px] tabular-nums text-zinc-200">
                          {value}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-zinc-800 bg-zinc-950 px-3 py-3 text-xs text-zinc-400">
                <span>Không giải mã được JWT claims bổ sung từ token hiện tại.</span>
                <button
                  type="button"
                  onClick={() => logout()}
                  className="rounded border border-zinc-800 bg-zinc-900 px-2.5 py-1 font-mono text-[11px] text-zinc-200 transition-colors duration-150 hover:border-zinc-700 hover:bg-zinc-800"
                >
                  Đặt lại phiên
                </button>
              </div>
            )}
          </div>
        </section>
      </div>
    </main>
  );
}
