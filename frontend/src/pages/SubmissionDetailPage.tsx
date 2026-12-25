import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  Check,
  CheckCircle2,
  Copy,
  History,
  Loader2,
  Lock,
  Radio,
  RotateCw,
  Send,
  XCircle,
} from 'lucide-react';
import { Link, useLocation, useParams } from 'react-router-dom';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { VerdictBadge } from '@/components/VerdictBadge';
import { ApiError } from '@/services/api';
import {
  fetchSubmissionDetail,
  subscribeSubmissionStream,
} from '@/services/submissionService';
import type {
  JudgeVerdict,
  SubmissionDetail,
  SubmissionTestResult,
} from '@/types/problem';
import {
  LANGUAGE_LABEL,
  formatDateTimeVi,
  formatMemory,
  formatMemoryTitle,
  formatTimeMs,
} from '@/utils/ojFormat';

type TrackingMode = 'idle' | 'sse' | 'polling';

interface LocationState {
  initialSubmission?: SubmissionDetail;
}

const POLL_INTERVAL_MS = 1500;
const MAX_POLL_ATTEMPTS = 40;

function isTerminal(status: string, verdict: JudgeVerdict | null): boolean {
  if (verdict !== null) return true;
  const normalized = status.trim().toLowerCase();
  return normalized === 'completed' || normalized === 'failed';
}

function getStage(status: string, verdict: JudgeVerdict | null): 1 | 2 | 3 {
  if (isTerminal(status, verdict)) return 3;
  if (status.trim().toLowerCase() === 'judging') return 2;
  return 1;
}

function getTestCaseStatusDisplay(tc: SubmissionTestResult): {
  status: string;
  verdict: string | null;
} {
  const code = tc.status.trim().toUpperCase();
  if (code === 'PASS' || code === 'PASSED' || code === 'AC') {
    return { status: 'Completed', verdict: 'AC' };
  }
  if (code === 'WA' || code === 'TLE' || code === 'MLE' || code === 'RE' || code === 'CE') {
    return { status: 'Completed', verdict: code };
  }
  return { status: tc.passed ? 'Completed' : 'Completed', verdict: tc.passed ? 'AC' : code };
}

export function SubmissionDetailPage() {
  const { id = '' } = useParams<{ id: string }>();
  const location = useLocation();
  const submissionId = Number(id);
  const isValidId = Number.isInteger(submissionId) && submissionId > 0;

  const navState = location.state as LocationState | null;
  const initialFromNav =
    navState?.initialSubmission &&
    navState.initialSubmission.submission_id === submissionId
      ? navState.initialSubmission
      : null;

  const [submission, setSubmission] = useState<SubmissionDetail | null>(initialFromNav);
  const [loading, setLoading] = useState(initialFromNav === null);
  const [errorStatus, setErrorStatus] = useState<number | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [reloadNonce, setReloadNonce] = useState(0);
  const [trackingMode, setTrackingMode] = useState<TrackingMode>('idle');

  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [copyError, setCopyError] = useState<string | null>(null);
  const copyTimerRef = useRef<number | null>(null);
  const stopTrackingRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
      stopTrackingRef.current?.();
      stopTrackingRef.current = null;
    };
  }, []);

  const stopTracking = useCallback(() => {
    stopTrackingRef.current?.();
    stopTrackingRef.current = null;
    setTrackingMode('idle');
  }, []);

  const loadFullDetail = useCallback(
    async (signal?: AbortSignal, silent = false) => {
      if (!isValidId) {
        setLoading(false);
        setErrorStatus(404);
        setErrorMessage('Mã bài nộp không hợp lệ.');
        setSubmission(null);
        return null;
      }

      if (!silent) {
        setLoading(true);
      }
      setErrorStatus(null);
      setErrorMessage(null);
      try {
        const res = await fetchSubmissionDetail(submissionId, signal);
        if (signal?.aborted) return null;
        setSubmission(res);
        return res;
      } catch (error: unknown) {
        if (signal?.aborted) return null;
        if (error instanceof ApiError && error.code === 'ABORTED') return null;
        if (!silent) {
          setSubmission(null);
          if (error instanceof ApiError) {
            setErrorStatus(error.status);
          }
          setErrorMessage(
            error instanceof Error
              ? error.message
              : 'Không thể tải chi tiết bài nộp.',
          );
        }
        return null;
      } finally {
        if (!signal?.aborted && !silent) {
          setLoading(false);
        }
      }
    },
    [isValidId, submissionId],
  );

  useEffect(() => {
    const controller = new AbortController();
    void loadFullDetail(controller.signal, initialFromNav !== null);
    return () => controller.abort();
  }, [loadFullDetail, reloadNonce, initialFromNav]);

  const submissionIsTerminal = submission
    ? isTerminal(submission.status, submission.verdict)
    : true;

  // Realtime SSE + Polling fallback while submission is Pending/Judging
  useEffect(() => {
    if (!isValidId || !submission || submissionIsTerminal) {
      stopTracking();
      return;
    }

    let cancelled = false;
    let pollTimer: number | null = null;
    let pollAttempts = 0;

    const clearPoll = () => {
      if (pollTimer !== null) {
        window.clearInterval(pollTimer);
        pollTimer = null;
      }
    };

    const startPolling = () => {
      if (cancelled || pollTimer !== null) return;
      setTrackingMode('polling');
      pollTimer = window.setInterval(async () => {
        pollAttempts += 1;
        if (pollAttempts > MAX_POLL_ATTEMPTS) {
          clearPoll();
          setTrackingMode('idle');
          return;
        }
        const refreshed = await loadFullDetail(undefined, true);
        if (refreshed && isTerminal(refreshed.status, refreshed.verdict)) {
          clearPoll();
          setTrackingMode('idle');
        }
      }, POLL_INTERVAL_MS);
    };

    const closeSse = subscribeSubmissionStream(submissionId, {
      onOpen: () => {
        if (!cancelled) {
          clearPoll();
          setTrackingMode('sse');
        }
      },
      onStatus: (snapshot) => {
        if (cancelled) return;
        setSubmission((prev) => ({
          ...(prev ?? snapshot),
          status: snapshot.status,
          verdict: snapshot.verdict,
          execution_time_ms: snapshot.execution_time_ms ?? prev?.execution_time_ms ?? null,
          memory_kb: snapshot.memory_kb ?? prev?.memory_kb ?? null,
          passed_test_cases: snapshot.passed_test_cases ?? prev?.passed_test_cases,
          total_test_cases: snapshot.total_test_cases ?? prev?.total_test_cases,
        }));
      },
      onDone: (finalSnapshot) => {
        if (cancelled) return;
        clearPoll();
        setTrackingMode('idle');
        setSubmission((prev) => ({
          ...(prev ?? finalSnapshot),
          status: finalSnapshot.status,
          verdict: finalSnapshot.verdict,
          execution_time_ms: finalSnapshot.execution_time_ms ?? prev?.execution_time_ms ?? null,
          memory_kb: finalSnapshot.memory_kb ?? prev?.memory_kb ?? null,
        }));
        // Nạp lại full detail để đảm bảo nhận đủ mảng test_results từng test case
        void loadFullDetail(undefined, true);
      },
      onTimeout: () => {
        if (!cancelled) {
          startPolling();
        }
      },
      onError: () => {
        if (!cancelled) {
          startPolling();
        }
      },
    });

    stopTrackingRef.current = () => {
      cancelled = true;
      closeSse();
      clearPoll();
    };

    return () => {
      cancelled = true;
      closeSse();
      clearPoll();
    };
  }, [isValidId, submission?.submission_id, submissionIsTerminal, submissionId, loadFullDetail, stopTracking]);

  async function handleCopy(key: string, value: string) {
    setCopyError(null);
    try {
      await navigator.clipboard.writeText(value);
      setCopiedKey(key);
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
      copyTimerRef.current = window.setTimeout(() => setCopiedKey(null), 1800);
    } catch {
      setCopyError('Trình duyệt không cho phép sao chép tự động.');
    }
  }

  if (loading) {
    return (
      <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 sm:px-6">
        <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_300px]">
          <div className="space-y-4">
            <div className="oj-panel h-28 animate-pulse bg-slate-100" />
            <div className="oj-panel h-52 animate-pulse bg-slate-100" />
            <div className="oj-panel h-64 animate-pulse bg-slate-100" />
          </div>
          <div className="oj-panel h-64 animate-pulse bg-slate-100" />
        </div>
      </main>
    );
  }

  if (errorMessage || !submission) {
    return (
      <main className="mx-auto w-full max-w-3xl flex-1 space-y-4 px-4 py-10 sm:px-6">
        <Button asChild variant="outline" size="sm" className="border-[#dfe3ea] bg-white">
          <Link to="/submissions">
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            <span>Quay lại Lịch sử nộp bài</span>
          </Link>
        </Button>

        <Alert variant="destructive">
          <AlertTitle>
            {errorStatus === 403
              ? 'Không có quyền truy cập bài nộp này'
              : errorStatus === 404
                ? 'Không tìm thấy bài nộp'
                : 'Không thể tải chi tiết bài nộp'}
          </AlertTitle>
          <AlertDescription className="mt-2 flex flex-wrap items-center justify-between gap-2">
            <span>{errorMessage ?? 'Đã xảy ra lỗi không xác định.'}</span>
            {errorStatus !== 403 && errorStatus !== 404 && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setReloadNonce((n) => n + 1)}
              >
                <RotateCw className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Thử lại</span>
              </Button>
            )}
          </AlertDescription>
        </Alert>
      </main>
    );
  }

  const testResults = submission.test_results ?? [];
  const totalTests = submission.total_test_cases ?? testResults.length;
  const passedTests =
    submission.passed_test_cases ??
    testResults.filter((tc) => tc.passed).length;
  const passPercent =
    totalTests > 0 ? Math.round((passedTests / totalTests) * 100) : 0;
  const stage = getStage(submission.status, submission.verdict);
  const sampleResults = testResults.filter((tc) => tc.is_sample);
  const sourceLines = submission.source_code.replace(/\r\n/g, '\n').split('\n');

  return (
    <main className="mx-auto w-full max-w-7xl flex-1 space-y-4 px-4 py-4 sm:px-6">
      {/* Top breadcrumb */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600">
        <div className="flex items-center gap-2">
          <Link to="/submissions" className="oj-link inline-flex items-center gap-1 font-medium">
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Lịch sử nộp bài</span>
          </Link>
          <span className="text-slate-400">/</span>
          <span className="font-mono font-semibold text-slate-900">
            Submission #{submission.submission_id}
          </span>
        </div>

        <Button
          type="button"
          variant="outline"
          size="sm"
          className="h-7 border-[#dfe3ea] bg-white px-2.5 text-xs"
          onClick={() => void loadFullDetail(undefined, false)}
        >
          <RotateCw className="h-3 w-3" aria-hidden="true" />
          <span>Làm mới</span>
        </Button>
      </div>

      <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_300px]">
        {/* Cột chính: Tổng kết kết quả -> Chi tiết test case -> Mã nguồn */}
        <div className="min-w-0 space-y-4">
          {/* 1. Verdict Summary Banner */}
          <section className="oj-panel overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#dfe3ea] bg-[#f8fafc] px-4 py-3">
              <div className="flex flex-wrap items-center gap-2.5">
                <h1 className="font-mono text-base font-semibold text-slate-900">
                  #{submission.submission_id}
                </h1>
                <VerdictBadge
                  status={submission.status}
                  verdict={submission.verdict}
                  verbose
                  className="px-2.5 py-1 text-xs"
                />
                <span className="rounded border border-[#dfe3ea] bg-white px-2 py-0.5 font-mono text-xs text-slate-700">
                  {LANGUAGE_LABEL[submission.language] ?? submission.language}
                </span>
              </div>

              <div className="flex items-center gap-2">
                {!submissionIsTerminal && trackingMode !== 'idle' && (
                  <span className="inline-flex items-center gap-1 rounded border border-sky-200 bg-sky-50 px-2 py-0.5 font-mono text-[11px] font-medium text-sky-700">
                    <Radio className="h-3 w-3 animate-pulse" aria-hidden="true" />
                    <span>{trackingMode === 'sse' ? 'Realtime SSE' : 'Polling'}</span>
                  </span>
                )}
                <span className="font-mono text-xs tabular-nums text-slate-500">
                  {formatDateTimeVi(submission.created_at)}
                </span>
              </div>
            </div>

            {/* 3-stage realtime judge progress when judging */}
            {!submissionIsTerminal && (
              <div className="border-b border-[#dfe3ea] bg-sky-50/40 px-4 py-3">
                <div className="grid grid-cols-3 gap-2 text-xs">
                  {(
                    [
                      { step: 1, label: '1. Hàng đợi (Pending)' },
                      { step: 2, label: '2. Đang chấm (Judging)' },
                      { step: 3, label: '3. Kết quả (Verdict)' },
                    ] as const
                  ).map((item) => {
                    const active = stage === item.step;
                    const done = stage > item.step;
                    return (
                      <div
                        key={item.step}
                        className={`flex items-center gap-1.5 rounded border px-2.5 py-1.5 font-medium ${
                          done
                            ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                            : active
                              ? 'border-sky-300 bg-white text-sky-700'
                              : 'border-[#dfe3ea] bg-slate-50 text-slate-400'
                        }`}
                      >
                        {done ? (
                          <CheckCircle2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                        ) : active ? (
                          <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin" aria-hidden="true" />
                        ) : null}
                        <span className="truncate">{item.label}</span>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Metrics row */}
            <div className="grid grid-cols-2 divide-x divide-[#dfe3ea] sm:grid-cols-4">
              <div className="px-4 py-3">
                <div className="text-[11px] uppercase tracking-wide text-slate-500">
                  Test case đạt
                </div>
                <div className="mt-1 font-mono text-sm font-semibold tabular-nums text-slate-900">
                  {totalTests > 0 ? `${passedTests} / ${totalTests}` : '—'}
                </div>
              </div>
              <div className="px-4 py-3">
                <div className="text-[11px] uppercase tracking-wide text-slate-500">
                  Thời gian chạy
                </div>
                <div className="mt-1 font-mono text-sm font-semibold tabular-nums text-slate-900">
                  {formatTimeMs(submission.execution_time_ms)}
                </div>
              </div>
              <div
                className="px-4 py-3"
                title={formatMemoryTitle(submission.memory_kb)}
              >
                <div className="text-[11px] uppercase tracking-wide text-slate-500">
                  Bộ nhớ tiêu thụ
                </div>
                <div className="mt-1 font-mono text-sm font-semibold tabular-nums text-slate-900">
                  {formatMemory(submission.memory_kb)}
                </div>
              </div>
              <div className="px-4 py-3">
                <div className="text-[11px] uppercase tracking-wide text-slate-500">
                  Tỉ lệ vượt test
                </div>
                <div className="mt-1.5 flex items-center gap-2">
                  <div className="h-2 flex-1 overflow-hidden rounded bg-slate-200">
                    <div
                      className={`h-full transition-all duration-300 ${
                        submission.verdict === 'AC'
                          ? 'bg-emerald-600'
                          : passedTests > 0
                            ? 'bg-amber-500'
                            : 'bg-rose-500'
                      }`}
                      style={{ width: `${totalTests > 0 ? passPercent : 0}%` }}
                    />
                  </div>
                  <span className="font-mono text-xs font-semibold tabular-nums text-slate-700">
                    {totalTests > 0 ? `${passPercent}%` : '—'}
                  </span>
                </div>
              </div>
            </div>
          </section>

          {/* 2. Bảng chi tiết kết quả từng test case */}
          <section className="oj-panel overflow-hidden">
            <div className="flex items-center justify-between border-b border-[#dfe3ea] bg-[#f8fafc] px-4 py-2.5">
              <h2 className="text-sm font-semibold text-slate-800">
                Chi tiết kết quả từng test case ({testResults.length})
              </h2>
              {totalTests > 0 && (
                <span className="font-mono text-xs tabular-nums text-slate-600">
                  Đạt <strong className="text-emerald-700">{passedTests}</strong> / {totalTests}
                </span>
              )}
            </div>

            {testResults.length === 0 ? (
              <div className="px-4 py-8 text-center text-sm text-slate-500">
                {!submissionIsTerminal
                  ? 'Hệ thống đang chấm bài, kết quả từng test case sẽ tự động hiển thị ngay khi hoàn tất...'
                  : 'Chưa có dữ liệu chi tiết từng test case cho bài nộp này.'}
              </div>
            ) : (
              <div className="overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow className="bg-slate-50/70 hover:bg-slate-50/70">
                      <TableHead className="w-24 px-3 py-2 text-xs">Test #</TableHead>
                      <TableHead className="w-24 px-3 py-2 text-xs">Loại</TableHead>
                      <TableHead className="w-36 px-3 py-2 text-xs">Kết quả</TableHead>
                      <TableHead className="w-28 px-3 py-2 text-right text-xs">Thời gian</TableHead>
                      <TableHead className="w-28 px-3 py-2 text-right text-xs">Bộ nhớ</TableHead>
                      <TableHead className="px-3 py-2 text-xs">Ghi chú</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {testResults.map((tc) => {
                      const badge = getTestCaseStatusDisplay(tc);
                      return (
                        <TableRow
                          key={tc.id}
                          className="even:bg-slate-50/40 hover:bg-slate-50"
                        >
                          <TableCell className="px-3 py-2 font-mono text-xs font-semibold tabular-nums text-slate-800">
                            Test #{tc.order_index}
                          </TableCell>
                          <TableCell className="px-3 py-2">
                            {tc.is_sample ? (
                              <Badge variant="outline" className="whitespace-nowrap border-[#bbf7d0] bg-[#ecfdf3] text-[11px] text-[#15803d]">
                                Mẫu
                              </Badge>
                            ) : (
                              <Badge variant="secondary" className="whitespace-nowrap text-[11px] text-slate-600">
                                <Lock className="mr-1 h-2.5 w-2.5" aria-hidden="true" />
                                Ẩn
                              </Badge>
                            )}
                          </TableCell>
                          <TableCell className="px-3 py-2">
                            <span className="inline-flex items-center gap-1.5">
                              {tc.passed ? (
                                <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-600" aria-hidden="true" />
                              ) : (
                                <XCircle className="h-3.5 w-3.5 shrink-0 text-rose-600" aria-hidden="true" />
                              )}
                              <VerdictBadge
                                status={badge.status}
                                verdict={badge.verdict}
                              />
                            </span>
                          </TableCell>
                          <TableCell className="px-3 py-2 text-right font-mono text-xs tabular-nums text-slate-700">
                            {formatTimeMs(tc.execution_time_ms)}
                          </TableCell>
                          <TableCell
                            className="px-3 py-2 text-right font-mono text-xs tabular-nums text-slate-700"
                            title={formatMemoryTitle(tc.memory_kb)}
                          >
                            {formatMemory(tc.memory_kb)}
                          </TableCell>
                          <TableCell className="px-3 py-2 text-xs text-slate-500">
                            {tc.is_sample
                              ? 'Xem Input / Output ở khung bên dưới'
                              : 'Dữ liệu test ẩn được bảo mật'}
                          </TableCell>
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
              </div>
            )}

            {/* Sample I/O comparison panels */}
            {sampleResults.length > 0 && (
              <div className="space-y-3 border-t border-[#dfe3ea] bg-[#f8fafc] p-4">
                {copyError && (
                  <Alert variant="destructive">
                    <AlertDescription className="text-xs">{copyError}</AlertDescription>
                  </Alert>
                )}
                {sampleResults.map((tc) => (
                  <div
                    key={`io-${tc.id}`}
                    className="overflow-hidden rounded border border-[#dfe3ea] bg-white"
                  >
                    <div className="flex items-center justify-between border-b border-[#dfe3ea] bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-700">
                      <span className="font-mono">Test mẫu #{tc.order_index}</span>
                      <span className="font-mono text-[11px] font-normal text-slate-500">
                        {formatTimeMs(tc.execution_time_ms)} · {formatMemory(tc.memory_kb)}
                      </span>
                    </div>
                    <div className="grid divide-y divide-[#dfe3ea] md:grid-cols-3 md:divide-x md:divide-y-0">
                      {(
                        [
                          { label: 'Input', key: `s-in-${tc.id}`, val: tc.input_data ?? '' },
                          { label: 'Expected Output', key: `s-exp-${tc.id}`, val: tc.expected_output ?? '' },
                          { label: 'Actual Output', key: `s-act-${tc.id}`, val: tc.actual_output ?? '' },
                        ] as const
                      ).map((box) => (
                        <div key={box.key} className="min-w-0">
                          <div className="flex items-center justify-between border-b border-slate-100 px-3 py-1">
                            <span className="text-[11px] font-semibold uppercase text-slate-500">
                              {box.label}
                            </span>
                            <button
                              type="button"
                              onClick={() => void handleCopy(box.key, box.val)}
                              className="inline-flex items-center gap-1 rounded border border-[#dfe3ea] bg-white px-1.5 py-0.5 text-[10px] font-medium text-slate-600 hover:bg-slate-50"
                            >
                              {copiedKey === box.key ? (
                                <>
                                  <Check className="h-2.5 w-2.5 text-emerald-600" aria-hidden="true" />
                                  <span className="text-emerald-700">Đã chép</span>
                                </>
                              ) : (
                                <>
                                  <Copy className="h-2.5 w-2.5" aria-hidden="true" />
                                  <span>Chép</span>
                                </>
                              )}
                            </button>
                          </div>
                          <pre className="max-h-40 overflow-auto bg-slate-50/60 px-3 py-2 font-mono text-xs text-slate-800">
                            {box.val || '(trống)'}
                          </pre>
                        </div>
                      ))}
                    </div>
                  </div>
                </CardContent>
              </Card>

              {/* Chi tiết lỗi biên dịch / thực thi (CE / RE) */}
              {submission.compile_error && (
                <Card className="border-violet-200 bg-violet-50/40">
                  <CardHeader className="flex flex-row items-center justify-between gap-3 border-b border-violet-200 py-3">
                    <CardTitle className="text-base font-semibold text-violet-900">
                      Chi tiết lỗi biên dịch / thực thi ({submission.verdict ?? submission.status})
                    </CardTitle>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => {
                        navigator.clipboard
                          .writeText(submission.compile_error ?? '')
                          .catch(() => setCopyError('Không thể sao chép nội dung lỗi.'));
                      }}
                    >
                      <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Sao chép lỗi</span>
                    </Button>
                  </CardHeader>
                  <CardContent className="p-4">
                    <pre className="max-h-72 overflow-auto rounded-md border border-violet-200 bg-white p-3 font-mono text-xs leading-relaxed text-violet-950 whitespace-pre-wrap">
                      <code>{submission.compile_error}</code>
                    </pre>
                  </CardContent>
                </Card>
              )}

              {/* Mã nguồn đã nộp */}
              <Card>
                <CardHeader className="flex flex-row items-center justify-between gap-3 border-b border-slate-200 py-3">
                  <CardTitle className="text-base font-semibold text-slate-900">
                    Mã nguồn đã nộp
                  </CardTitle>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => void handleCopySource()}
                  >
                    {copiedCode ? (
                      <>
                        <Check
                          className="h-3.5 w-3.5 text-emerald-600"
                          aria-hidden="true"
                        />
                        <span>Đã sao chép</span>
                      </>
                    ) : (
                      <>
                        <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Sao chép mã nguồn</span>
                      </>
                    )}
                  </Button>
                </CardHeader>
                <CardContent className="space-y-3 p-4">
                  {copyError && (
                    <Alert variant="destructive">
                      <AlertDescription>{copyError}</AlertDescription>
                    </Alert>
                  )}
                  <pre className="max-h-[480px] overflow-auto rounded-md border border-slate-200 bg-slate-50 p-4 font-mono text-xs leading-relaxed text-slate-900">
                    <code>{submission.source_code}</code>
                  </pre>
                </CardContent>
              </Card>

              {/* Chi tiết từng test case */}
              <Card>
                <CardHeader className="border-b border-slate-200 py-3">
                  <CardTitle className="text-base font-semibold text-slate-900">
                    Chi tiết kết quả từng test case ({testResults.length})
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-4 pt-4">
                  {testResults.length === 0 ? (
                    <p className="rounded-md border border-slate-200 bg-slate-50 px-3 py-4 text-center text-xs text-slate-500">
                      Chưa có kết quả chi tiết từng test case cho bài nộp này.
                    </p>
                  ) : (
                    <>
                      <div className="overflow-hidden rounded-md border border-slate-200">
                        <Table>
                          <TableHeader>
                            <TableRow className="hover:bg-slate-50">
                              <TableHead className="w-24">Test case</TableHead>
                              <TableHead className="w-24">Loại</TableHead>
                              <TableHead className="w-40">Kết quả</TableHead>
                              <TableHead className="w-32 text-right">
                                Thời gian
                              </TableHead>
                              <TableHead className="w-32 text-right">
                                Bộ nhớ
                              </TableHead>
                              <TableHead>Dữ liệu đầu vào / đầu ra</TableHead>
                            </TableRow>
                          </TableHeader>
                          <TableBody>
                            {testResults.map((tc) => (
                              <TableRow key={tc.id}>
                                <TableCell className="font-mono text-xs font-semibold tabular-nums text-slate-700">
                                  #{tc.order_index}
                                </TableCell>
                                <TableCell>
                                  {tc.is_sample ? (
                                    <Badge variant="default">Mẫu</Badge>
                                  ) : (
                                    <Badge variant="secondary">Ẩn</Badge>
                                  )}
                                </TableCell>
                                <TableCell>
                                  <Badge
                                    variant={getTestCaseStatusVariant(tc.status)}
                                    className="gap-1"
                                  >
                                    {tc.passed ? (
                                      <CheckCircle2
                                        className="h-3 w-3"
                                        aria-hidden="true"
                                      />
                                    ) : (
                                      <XCircle
                                        className="h-3 w-3"
                                        aria-hidden="true"
                                      />
                                    )}
                                    {tc.passed ? 'Pass' : 'Fail'} · {tc.status}
                                  </Badge>
                                </TableCell>
                                <TableCell className="text-right font-mono text-xs tabular-nums text-slate-600">
                                  {tc.execution_time_ms !== null
                                    ? `${tc.execution_time_ms} ms`
                                    : '—'}
                                </TableCell>
                                <TableCell className="text-right font-mono text-xs tabular-nums text-slate-600">
                                  {tc.memory_kb !== null
                                    ? tc.memory_kb >= 1024
                                      ? `${(tc.memory_kb / 1024).toFixed(2)} MB`
                                      : `${tc.memory_kb} KB`
                                    : '—'}
                                </TableCell>
                                <TableCell className="text-xs text-slate-600">
                                  {tc.is_sample ? (
                                    <span className="text-slate-700">
                                      Xem chi tiết bên dưới
                                    </span>
                                  ) : (
                                    <span className="inline-flex items-center gap-1.5 text-slate-500">
                                      <Lock
                                        className="h-3.5 w-3.5"
                                        aria-hidden="true"
                                      />
                                      Đã ẩn với test case ẩn
                                    </span>
                                  )}
                                </TableCell>
                              </TableRow>
                            ))}
                          </TableBody>
                        </Table>
                      </div>
                ))}
              </div>
            )}
          </section>

          {/* 3. Submitted Source Code */}
          <section className="oj-panel overflow-hidden">
            <div className="flex items-center justify-between border-b border-[#dfe3ea] bg-[#f8fafc] px-4 py-2.5">
              <h2 className="text-sm font-semibold text-slate-800">
                Mã nguồn đã nộp ({sourceLines.length} dòng)
              </h2>
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="h-7 border-[#dfe3ea] bg-white px-2.5 text-xs"
                onClick={() => void handleCopy('source', submission.source_code)}
              >
                {copiedKey === 'source' ? (
                  <>
                    <Check className="h-3.5 w-3.5 text-emerald-600" aria-hidden="true" />
                    <span className="text-emerald-700">Đã sao chép</span>
                  </>
                ) : (
                  <>
                    <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Sao chép mã nguồn</span>
                  </>
                )}
              </Button>
            </div>
            <div className="overflow-x-auto bg-white">
              <pre className="flex font-mono text-xs leading-6 text-slate-800">
                <code
                  aria-hidden="true"
                  className="select-none border-r border-[#dfe3ea] bg-slate-50 px-3 py-3 text-right text-slate-400"
                >
                  {sourceLines.map((_, idx) => `${idx + 1}`).join('\n')}
                </code>
                <code className="flex-1 px-4 py-3 whitespace-pre">
                  {submission.source_code}
                </code>
              </pre>
            </div>
          </section>
        </div>

        {/* Cột phụ phải: Thông tin bài nộp và thao tác nhanh */}
        <aside className="space-y-4 lg:sticky lg:top-16">
          <div className="oj-panel overflow-hidden">
            <div className="oj-sidebox-title">Thông tin bài nộp</div>
            <dl className="divide-y divide-slate-100 text-xs">
              <div className="px-3.5 py-2.5">
                <dt className="text-slate-500">Bài tập</dt>
                <dd className="mt-0.5 font-medium">
                  {submission.problem_code ? (
                    <Link
                      to={`/problems/${encodeURIComponent(submission.problem_code)}`}
                      className="oj-link font-medium"
                    >
                      <span className="font-mono font-semibold">{submission.problem_code}</span>
                      {submission.problem_title ? ` — ${submission.problem_title}` : ''}
                    </Link>
                  ) : (
                    <span className="font-mono">Problem #{submission.problem_id}</span>
                  )}
                </dd>
              </div>
              <div className="flex items-center justify-between px-3.5 py-2.5">
                <dt className="text-slate-500">Trạng thái</dt>
                <dd>
                  <VerdictBadge status={submission.status} verdict={submission.verdict} />
                </dd>
              </div>
              <div className="flex items-center justify-between px-3.5 py-2.5">
                <dt className="text-slate-500">Ngôn ngữ</dt>
                <dd className="font-mono font-medium text-slate-800">
                  {LANGUAGE_LABEL[submission.language] ?? submission.language}
                </dd>
              </div>
              <div className="flex items-center justify-between px-3.5 py-2.5">
                <dt className="text-slate-500">Test đạt</dt>
                <dd className="font-mono font-semibold tabular-nums text-slate-900">
                  {totalTests > 0 ? `${passedTests} / ${totalTests}` : '—'}
                </dd>
              </div>
              <div className="flex items-center justify-between px-3.5 py-2.5">
                <dt className="text-slate-500">Thời gian</dt>
                <dd className="font-mono font-medium tabular-nums text-slate-800">
                  {formatTimeMs(submission.execution_time_ms)}
                </dd>
              </div>
              <div className="flex items-center justify-between px-3.5 py-2.5">
                <dt className="text-slate-500">Bộ nhớ</dt>
                <dd
                  className="font-mono font-medium tabular-nums text-slate-800"
                  title={formatMemoryTitle(submission.memory_kb)}
                >
                  {formatMemory(submission.memory_kb)}
                </dd>
              </div>
              <div className="px-3.5 py-2.5">
                <dt className="text-slate-500">Nộp lúc</dt>
                <dd className="mt-0.5 font-mono tabular-nums text-slate-800">
                  {formatDateTimeVi(submission.created_at)}
                </dd>
              </div>
            </dl>
          </div>

          <div className="oj-panel overflow-hidden">
            <div className="oj-sidebox-title">Thao tác nhanh</div>
            <div className="space-y-2 p-3">
              {submission.problem_code && (
                <Button asChild size="sm" className="w-full justify-start text-xs">
                  <Link to={`/problems/${encodeURIComponent(submission.problem_code)}`}>
                    <Send className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Nộp lại bài {submission.problem_code}</span>
                  </Link>
                </Button>
              )}
              <Button
                asChild
                variant="outline"
                size="sm"
                className="w-full justify-start border-[#dfe3ea] text-xs"
              >
                <Link to={`/submissions?problem_id=${submission.problem_id}`}>
                  <History className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Bài nộp của bài này</span>
                </Link>
              </Button>
              <Button
                asChild
                variant="outline"
                size="sm"
                className="w-full justify-start border-[#dfe3ea] text-xs"
              >
                <Link to="/submissions">
                  <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Tất cả lịch sử nộp</span>
                </Link>
              </Button>
            </div>
          </div>
        </aside>
      </div>
    </main>
  );
}
