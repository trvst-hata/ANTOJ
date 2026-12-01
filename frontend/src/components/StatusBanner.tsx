import { AlertTriangle, CheckCircle2, RotateCw, ShieldAlert, X } from 'lucide-react';
import type { AuthNotice } from '../types/auth';

interface StatusBannerProps {
  notice: AuthNotice;
  onDismiss?: () => void;
  onRetry?: () => void;
}

const VARIANT_CLASSES: Record<AuthNotice['variant'], string> = {
  error: 'border-rose-500/40 bg-rose-950/30 text-rose-200',
  success: 'border-emerald-500/40 bg-emerald-950/30 text-emerald-200',
  warning: 'border-amber-500/40 bg-amber-950/30 text-amber-200',
};

const CODE_BADGE_CLASSES: Record<AuthNotice['variant'], string> = {
  error: 'border-rose-500/40 bg-rose-950/70 text-rose-300',
  success: 'border-emerald-500/40 bg-emerald-950/70 text-emerald-300',
  warning: 'border-amber-500/40 bg-amber-950/70 text-amber-300',
};

export function StatusBanner({ notice, onDismiss, onRetry }: StatusBannerProps) {
  const Icon =
    notice.variant === 'error'
      ? ShieldAlert
      : notice.variant === 'success'
        ? CheckCircle2
        : AlertTriangle;

  return (
    <div
      role={notice.variant === 'error' ? 'alert' : 'status'}
      className={`rounded-md border px-3 py-2.5 text-xs ${VARIANT_CLASSES[notice.variant]}`}
    >
      <div className="flex items-start gap-2.5">
        <Icon className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
        <div className="min-w-0 flex-1 space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-medium">{notice.title}</span>
            {notice.code ? (
              <span
                className={`rounded border px-1.5 py-0.5 font-mono text-[10px] tabular-nums uppercase ${CODE_BADGE_CLASSES[notice.variant]}`}
              >
                {notice.code}
              </span>
            ) : null}
          </div>
          <p className="leading-relaxed opacity-90">{notice.message}</p>
          {onRetry ? (
            <div className="pt-1">
              <button
                type="button"
                onClick={onRetry}
                className="inline-flex items-center gap-1.5 rounded border border-current/30 bg-zinc-950/40 px-2 py-1 font-mono text-[11px] font-medium transition-colors duration-150 hover:bg-zinc-950/70"
              >
                <RotateCw className="h-3 w-3" aria-hidden="true" />
                Thử lại
              </button>
            </div>
          ) : null}
        </div>
        {onDismiss ? (
          <button
            type="button"
            onClick={onDismiss}
            aria-label="Đóng thông báo"
            className="rounded p-0.5 opacity-70 transition-colors duration-150 hover:bg-zinc-950/40 hover:opacity-100"
          >
            <X className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        ) : null}
      </div>
    </div>
  );
}
