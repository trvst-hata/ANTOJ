import { Loader2 } from 'lucide-react';
import type { JudgeVerdict } from '@/types/problem';
import { cn } from '@/lib/utils';

export interface VerdictMeta {
  shortLabel: string;
  verboseLabel: string;
  className: string;
  isSpinning?: boolean;
}

export function getVerdictMeta(
  status: string,
  verdict: JudgeVerdict | string | null | undefined,
): VerdictMeta {
  const code = (verdict ?? '').trim().toUpperCase();
  if (code === 'AC' || code === 'PASS' || code === 'PASSED') {
    return {
      shortLabel: 'AC',
      verboseLabel: 'Accepted (AC)',
      className: 'border-[#bbf7d0] bg-[#ecfdf3] text-[#15803d]',
    };
  }
  if (code === 'PA') {
    return {
      shortLabel: 'PA',
      verboseLabel: 'Partial Accepted (PA)',
      className: 'border-amber-300 bg-amber-50 text-amber-800',
    };
  }
  if (code === 'WA') {
    return {
      shortLabel: 'WA',
      verboseLabel: 'Wrong Answer (WA)',
      className: 'border-[#fecaca] bg-[#fef2f2] text-[#dc2626]',
    };
  }
  if (code === 'TLE') {
    return {
      shortLabel: 'TLE',
      verboseLabel: 'Time Limit Exceeded (TLE)',
      className: 'border-[#cbd5e1] bg-[#f1f5f9] text-[#334155]',
    };
  }
  if (code === 'MLE') {
    return {
      shortLabel: 'MLE',
      verboseLabel: 'Memory Limit Exceeded (MLE)',
      className: 'border-[#fde68a] bg-[#fffbeb] text-[#b45309]',
    };
  }
  if (code === 'RE' || code === 'RTE' || code === 'IR') {
    return {
      shortLabel: 'RE',
      verboseLabel: 'Runtime Error (RE)',
      className: 'border-[#fde68a] bg-[#fffbeb] text-[#b45309]',
    };
  }
  if (code === 'CE') {
    return {
      shortLabel: 'CE',
      verboseLabel: 'Compile Error (CE)',
      className: 'border-[#ddd6fe] bg-[#f5f3ff] text-[#6d28d9]',
    };
  }

  const normalized = status.trim().toUpperCase();
  if (normalized === 'JUDGING') {
    return {
      shortLabel: 'Judging',
      verboseLabel: 'Đang chấm...',
      className: 'border-[#bfdbfe] bg-[#eff6ff] text-[#1d4ed8]',
      isSpinning: true,
    };
  }
  if (normalized === 'FAILED') {
    return {
      shortLabel: 'Failed',
      verboseLabel: 'Lỗi hệ thống',
      className: 'border-[#fecaca] bg-[#fef2f2] text-[#b91c1c]',
    };
  }
  if (normalized === 'AC' || normalized === 'PASS' || normalized === 'PASSED') {
    return {
      shortLabel: 'AC',
      verboseLabel: 'Accepted (AC)',
      className: 'border-[#bbf7d0] bg-[#ecfdf3] text-[#15803d]',
    };
  }
  if (normalized === 'PA') {
    return {
      shortLabel: 'PA',
      verboseLabel: 'Partial Accepted (PA)',
      className: 'border-amber-300 bg-amber-50 text-amber-800',
    };
  }
  if (normalized === 'WA') {
    return {
      shortLabel: 'WA',
      verboseLabel: 'Wrong Answer (WA)',
      className: 'border-[#fecaca] bg-[#fef2f2] text-[#dc2626]',
    };
  }
  if (normalized === 'TLE') {
    return {
      shortLabel: 'TLE',
      verboseLabel: 'Time Limit Exceeded (TLE)',
      className: 'border-[#cbd5e1] bg-[#f1f5f9] text-[#334155]',
    };
  }
  if (normalized === 'MLE') {
    return {
      shortLabel: 'MLE',
      verboseLabel: 'Memory Limit Exceeded (MLE)',
      className: 'border-[#fde68a] bg-[#fffbeb] text-[#b45309]',
    };
  }
  if (normalized === 'RE' || normalized === 'RTE') {
    return {
      shortLabel: 'RE',
      verboseLabel: 'Runtime Error (RE)',
      className: 'border-[#fde68a] bg-[#fffbeb] text-[#b45309]',
    };
  }
  if (normalized === 'CE') {
    return {
      shortLabel: 'CE',
      verboseLabel: 'Compile Error (CE)',
      className: 'border-[#ddd6fe] bg-[#f5f3ff] text-[#6d28d9]',
    };
  }

  return {
    shortLabel: 'Pending',
    verboseLabel: 'Đang chờ chấm',
    className: 'border-[#cbd5e1] bg-[#f8fafc] text-[#475569]',
  };
}

interface VerdictBadgeProps {
  status: string;
  verdict?: JudgeVerdict | string | null;
  verbose?: boolean;
  className?: string;
}

export function VerdictBadge({
  status,
  verdict = null,
  verbose = false,
  className,
}: VerdictBadgeProps) {
  const meta = getVerdictMeta(status, verdict);
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1 whitespace-nowrap rounded border px-2 py-0.5 font-mono text-xs font-semibold tabular-nums',
        meta.className,
        className,
      )}
    >
      {meta.isSpinning && (
        <Loader2 className="h-3 w-3 animate-spin" aria-hidden="true" />
      )}
      <span>{verbose ? meta.verboseLabel : meta.shortLabel}</span>
    </span>
  );
}
