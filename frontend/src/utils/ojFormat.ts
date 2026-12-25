import type { SupportedLanguage } from '@/types/problem';

export const LANGUAGE_LABEL: Record<SupportedLanguage, string> = {
  c: 'C (GCC)',
  cpp: 'C++ (G++)',
  python: 'Python 3',
  java: 'Java (OpenJDK)',
  javascript: 'JavaScript (Node.js)',
};

const TZ_OFFSET_PATTERN = /(?:Z|[+-]\d{2}:\d{2})$/i;

/**
 * Parse ISO timestamps from FastAPI/SQL Server safely as UTC when no timezone
 * suffix is present, preventing the classic 7-hour drift on VN local time.
 */
export function parseUtcDate(iso: string | null | undefined): Date {
  if (!iso) return new Date(NaN);
  const trimmed = iso.trim();
  if (!trimmed) return new Date(NaN);
  const hasTimezone = TZ_OFFSET_PATTERN.test(trimmed);
  const normalized = trimmed.includes('T')
    ? trimmed
    : trimmed.replace(' ', 'T');
  return new Date(hasTimezone ? normalized : `${normalized}Z`);
}

export function formatDateTimeVi(iso: string | null | undefined): string {
  const date = parseUtcDate(iso);
  if (Number.isNaN(date.getTime())) return iso ?? '—';
  return date.toLocaleString('vi-VN', {
    hour12: false,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
}

export function formatDateShortVi(iso: string | null | undefined): string {
  const date = parseUtcDate(iso);
  if (Number.isNaN(date.getTime())) return iso ?? '—';
  return date.toLocaleString('vi-VN', {
    hour12: false,
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function formatTimeMs(ms: number | null | undefined): string {
  if (ms === null || ms === undefined || Number.isNaN(ms)) return '—';
  return `${ms} ms`;
}

export function formatMemory(kb: number | null | undefined): string {
  if (kb === null || kb === undefined || Number.isNaN(kb)) return '—';
  if (kb < 1024) return `${kb} KB`;
  return `${(kb / 1024).toFixed(2)} MB`;
}

export function formatMemoryTitle(kb: number | null | undefined): string | undefined {
  if (kb === null || kb === undefined || Number.isNaN(kb)) return undefined;
  return `${kb.toLocaleString('vi-VN')} KB`;
}