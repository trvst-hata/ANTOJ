import { useCallback, useEffect, useRef, useState } from 'react';
import Editor, { type Monaco } from '@monaco-editor/react';
import { Check, CheckCircle2, Copy, Loader2, Play, RotateCcw, RotateCw, XCircle } from 'lucide-react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Separator } from '@/components/ui/separator';
import { useAuth } from '@/context/AuthContext';
import { ApiError } from '@/services/api';
import { fetchProblemDetail } from '@/services/problemService';
import {
  createSubmission,
  fetchSubmissionDetail,
  subscribeSubmissionStream,
} from '@/services/submissionService';
import type {
  JudgeVerdict,
  ProblemDetail,
  ProblemDifficulty,
  SubmissionDetail,
  SupportedLanguage,
} from '@/types/problem';

const STARTER_CODE: Record<SupportedLanguage, string> = {
  cpp: `#include <iostream>
using namespace std;

int main() {
    ios::sync_with_stdio(false);
    cin.tie(nullptr);

    long long a, b;
    if (cin >> a >> b) {
        cout << (a + b) << '\\n';
    }
    return 0;
}
`,
  python: `import sys


def main() -> None:
    data = sys.stdin.read().split()
    if len(data) >= 2:
        a, b = int(data[0]), int(data[1])
        print(a + b)


if __name__ == "__main__":
    main()
`,
};

const LANGUAGE_EDITOR_META: Record<
  SupportedLanguage,
  { monacoLanguage: string; fileName: string }
> = {
  cpp: { monacoLanguage: 'cpp', fileName: 'solution.cpp' },
  python: { monacoLanguage: 'python', fileName: 'solution.py' },
};

const EDITOR_OPTIONS = {
  minimap: { enabled: false },
  fontSize: 13,
  fontFamily: '"JetBrains Mono", monospace',
  fontLigatures: true,
  tabSize: 4,
  scrollBeyondLastLine: false,
  automaticLayout: true,
};

const POLL_INTERVAL_MS = 1500;
const MAX_POLL_ATTEMPTS = 40;

const DIFFICULTY_META: Record<
  ProblemDifficulty,
  { label: string; variant: 'success' | 'warning' | 'destructive' }
> = {
  EASY: { label: 'Dễ', variant: 'success' },
  MEDIUM: { label: 'Trung bình', variant: 'warning' },
  HARD: { label: 'Khó', variant: 'destructive' },
};

function verdictBadgeMeta(
  status: string,
  verdict: JudgeVerdict | null,
): {
  label: string;
  variant: 'success' | 'destructive' | 'warning' | 'violet' | 'secondary' | 'default';
} {
  if (verdict === 'AC') return { label: 'AC · Accepted', variant: 'success' };
  if (verdict === 'WA') return { label: 'WA · Wrong Answer', variant: 'destructive' };
  if (verdict === 'TLE') return { label: 'TLE · Time Limit', variant: 'warning' };
  if (verdict === 'MLE') return { label: 'MLE · Memory Limit', variant: 'warning' };
  if (verdict === 'RE') return { label: 'RE · Runtime Error', variant: 'violet' };
  if (verdict === 'CE') return { label: 'CE · Compile Error', variant: 'violet' };

  const normalized = status.trim().toLowerCase();
  if (normalized === 'judging') return { label: 'RUNNING', variant: 'default' };
  if (normalized === 'failed') return { label: 'FAILED', variant: 'destructive' };
  return { label: 'PENDING', variant: 'secondary' };
}

function isTerminalStatus(status: string, verdict: JudgeVerdict | null): boolean {
  if (verdict !== null) return true;
  const normalized = status.trim().toLowerCase();
  return normalized === 'completed' || normalized === 'failed';
}

type TrackingMode = 'idle' | 'sse' | 'polling';

function getJudgeStage(status: string, verdict: JudgeVerdict | null): 1 | 2 | 3 {
  if (isTerminalStatus(status, verdict)) return 3;
  if (status.trim().toLowerCase() === 'judging') return 2;
  return 1;
}

export function ProblemDetailPage() {
  const { code = 'APLUSB' } = useParams<{ code: string }>();
  const [searchParams, setSearchParams] = useSearchParams();
  const contestIdParam = searchParams.get('contestId');
  const parsedContestId =
    contestIdParam && /^\d+$/.test(contestIdParam)
      ? Number(contestIdParam)
      : undefined;
  const { status: authStatus } = useAuth();

  const [problem, setProblem] = useState<ProblemDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [notFound, setNotFound] = useState(false);
  const [reloadNonce, setReloadNonce] = useState(0);

  const [language, setLanguage] = useState<SupportedLanguage>('cpp');
  const [codeByLanguage, setCodeByLanguage] = useState<
    Record<SupportedLanguage, string>
  >({ ...STARTER_CODE });

  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [trackingMode, setTrackingMode] = useState<TrackingMode>('idle');
  const [elapsedMs, setElapsedMs] = useState<number>(0);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submission, setSubmission] = useState<SubmissionDetail | null>(null);

  const pollTimerRef = useRef<number | null>(null);
  const pollAbortRef = useRef<AbortController | null>(null);
  const monacoRef = useRef<Monaco | null>(null);
  const languageRef = useRef<SupportedLanguage>(language);
  languageRef.current = language;
  const streamCleanupRef = useRef<(() => void) | null>(null);
  const trackingStartRef = useRef<number | null>(null);

  const polling = trackingMode !== 'idle';

  const handleEditorMount = useCallback((_editor: unknown, monaco: Monaco) => {
    monacoRef.current = monaco;
  }, []);

  const handleEditorChange = useCallback((value: string | undefined) => {
    const activeLanguage = languageRef.current;
    setCodeByLanguage((prev) => ({
      ...prev,
      [activeLanguage]: value ?? '',
    }));
  }, []);

  const handleLanguageChange = useCallback((value: string) => {
    if (value === 'cpp' || value === 'python') {
      setLanguage(value);
    }
  }, []);

  const problemCode = problem?.code ?? null;

  useEffect(() => {
    if (!problemCode) return;
    const problemPrefix = `file:///${encodeURIComponent(problemCode)}/`;
    return () => {
      const monaco = monacoRef.current;
      if (!monaco) return;
      for (const model of monaco.editor.getModels()) {
        if (
          model.uri.toString().startsWith(problemPrefix) &&
          !model.isDisposed()
        ) {
          model.dispose();
        }
      }
    };
  }, [problemCode]);

  const stopPolling = useCallback(() => {
    if (streamCleanupRef.current) {
      streamCleanupRef.current();
      streamCleanupRef.current = null;
    }
    if (pollTimerRef.current !== null) {
      window.clearTimeout(pollTimerRef.current);
      pollTimerRef.current = null;
    }
    if (pollAbortRef.current) {
      pollAbortRef.current.abort();
      pollAbortRef.current = null;
    }
    setTrackingMode('idle');
  }, []);

  useEffect(() => {
    return () => {
      stopPolling();
    };
  }, [stopPolling]);

  useEffect(() => {
    if (trackingMode === 'idle') return;
    if (trackingStartRef.current === null) {
      trackingStartRef.current = Date.now();
    }
    const timer = window.setInterval(() => {
      if (trackingStartRef.current !== null) {
        setElapsedMs(Date.now() - trackingStartRef.current);
      }
    }, 200);
    return () => window.clearInterval(timer);
  }, [trackingMode]);

  useEffect(() => {
    stopPolling();
    setSubmission(null);
    setSubmitError(null);

    const controller = new AbortController();
    setLoading(true);
    setLoadError(null);
    setNotFound(false);

    fetchProblemDetail(code, controller.signal)
      .then((res) => {
        if (controller.signal.aborted) return;
        setProblem(res);
      })
      .catch((err: unknown) => {
        if (controller.signal.aborted) return;
        if (err instanceof ApiError && err.code === 'ABORTED') return;
        if (err instanceof ApiError && err.status === 404) {
          setNotFound(true);
          setProblem(null);
          return;
        }
        setLoadError(
          err instanceof Error
            ? err.message
            : 'Không thể tải chi tiết đề bài. Vui lòng thử lại.',
        );
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      });

    return () => controller.abort();
  }, [code, reloadNonce, stopPolling]);

  async function handleCopy(key: string, text: string) {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      window.setTimeout(() => {
        setCopiedKey((prev) => (prev === key ? null : prev));
      }, 1500);
    } catch {
      setSubmitError('Trình duyệt không cho phép sao chép vào clipboard.');
    }
  }

  const startPollingFallback = useCallback(
    (submissionId: number) => {
      stopPolling();
      setTrackingMode('polling');
      if (trackingStartRef.current === null) {
        trackingStartRef.current = Date.now();
      }
      let attempts = 0;

      const pollOnce = async () => {
        attempts += 1;
        const controller = new AbortController();
        pollAbortRef.current = controller;

        try {
          const detail = await fetchSubmissionDetail(
            submissionId,
            controller.signal,
          );
          if (controller.signal.aborted) return;
          setSubmission(detail);

          if (isTerminalStatus(detail.status, detail.verdict)) {
            if (trackingStartRef.current !== null) {
              setElapsedMs(Date.now() - trackingStartRef.current);
            }
            setTrackingMode('idle');
            return;
          }

          if (attempts >= MAX_POLL_ATTEMPTS) {
            setTrackingMode('idle');
            setSubmitError(
              'Quá thời gian chờ kết quả chấm. Bạn có thể bấm Kiểm tra lại.',
            );
            return;
          }

          pollTimerRef.current = window.setTimeout(() => {
            void pollOnce();
          }, POLL_INTERVAL_MS);
        } catch (err: unknown) {
          if (controller.signal.aborted) return;
          if (err instanceof ApiError && err.code === 'ABORTED') return;
          setTrackingMode('idle');
          setSubmitError(
            err instanceof Error
              ? err.message
              : 'Mất kết nối khi theo dõi trạng thái bài nộp.',
          );
        }
      };

      pollTimerRef.current = window.setTimeout(() => {
        void pollOnce();
      }, POLL_INTERVAL_MS);
    },
    [stopPolling],
  );

  const startRealtimeTracking = useCallback(
    (submissionId: number) => {
      stopPolling();
      trackingStartRef.current = Date.now();
      setElapsedMs(0);
      setTrackingMode('sse');

      let finalized = false;

      const cleanup = subscribeSubmissionStream(submissionId, {
        onStatus: (detail) => {
          setSubmission(detail);
          if (isTerminalStatus(detail.status, detail.verdict)) {
            finalized = true;
            if (trackingStartRef.current !== null) {
              setElapsedMs(Date.now() - trackingStartRef.current);
            }
            stopPolling();
          }
        },
        onDone: (detail) => {
          finalized = true;
          setSubmission(detail);
          if (trackingStartRef.current !== null) {
            setElapsedMs(Date.now() - trackingStartRef.current);
          }
          stopPolling();
        },
        onTimeout: () => {
          finalized = true;
          stopPolling();
          setSubmitError(
            'Quá thời gian chờ kết quả chấm. Bạn có thể bấm Kiểm tra lại.',
          );
        },
        onError: () => {
          if (finalized) return;
          startPollingFallback(submissionId);
        },
      });

      streamCleanupRef.current = cleanup;
    },
    [startPollingFallback, stopPolling],
  );

  const trackedSubmissionIdParam = searchParams.get('submission');

  useEffect(() => {
    if (!problem) return;
    if (!trackedSubmissionIdParam || !/^\d+$/.test(trackedSubmissionIdParam)) {
      return;
    }

    const targetId = Number(trackedSubmissionIdParam);
    if (targetId <= 0 || submission?.submission_id === targetId) {
      return;
    }

    const controller = new AbortController();
    fetchSubmissionDetail(targetId, controller.signal)
      .then((detail) => {
        if (controller.signal.aborted) return;
        if (detail.problem_id !== problem.id) return;
        setSubmission(detail);
        if (!isTerminalStatus(detail.status, detail.verdict)) {
          startRealtimeTracking(detail.submission_id);
        }
      })
      .catch(() => {
        // Ignore stale or missing submission query parameter on reload.
      });

    return () => controller.abort();
  }, [
    problem,
    startRealtimeTracking,
    submission?.submission_id,
    trackedSubmissionIdParam,
  ]);

  async function handleRefreshSubmission() {
    if (!submission || trackingMode !== 'idle') return;
    setSubmitError(null);
    try {
      const detail = await fetchSubmissionDetail(submission.submission_id);
      setSubmission(detail);
      if (!isTerminalStatus(detail.status, detail.verdict)) {
        startRealtimeTracking(detail.submission_id);
      }
    } catch (err: unknown) {
      setSubmitError(
        err instanceof Error
          ? err.message
          : 'Không thể kiểm tra lại trạng thái bài nộp.',
      );
    }
  }

  async function handleSubmitSolution() {
    if (!problem || submitting || polling) return;
    setSubmitError(null);

    if (authStatus !== 'authenticated') {
      setSubmitError('Vui lòng đăng nhập trước khi nộp bài.');
      return;
    }

    const currentSource = codeByLanguage[language];
    if (!currentSource.trim()) {
      setSubmitError('Mã nguồn không được để trống.');
      return;
    }

    setSubmitting(true);
    try {
      const created = await createSubmission({
        problem_id: problem.id,
        contest_id: parsedContestId,
        language,
        source_code: currentSource,
      });

      setSubmission({
        id: created.submission_id,
        submission_id: created.submission_id,
        user_id: created.user_id,
        problem_id: created.problem_id,
        language: created.language,
        source_code: currentSource,
        status: created.status,
        verdict: created.verdict,
        execution_time_ms: null,
        memory_kb: null,
        created_at: created.created_at,
      });

      setSearchParams(
        (prev) => {
          const next = new URLSearchParams(prev);
          next.set('submission', String(created.submission_id));
          return next;
        },
        { replace: true },
      );

      if (!isTerminalStatus(created.status, created.verdict)) {
        startRealtimeTracking(created.submission_id);
      }
    } catch (err: unknown) {
      if (err instanceof ApiError) {
        if (err.status === 401) {
          setSubmitError('Phiên đăng nhập không hợp lệ. Vui lòng đăng nhập lại.');
        } else {
          setSubmitError(err.message);
        }
      } else if (err instanceof Error) {
        setSubmitError(err.message);
      } else {
        setSubmitError('Không thể gửi bài nộp. Vui lòng thử lại.');
      }
    } finally {
      setSubmitting(false);
    }
  }

  if (loading) {
    return (
      <main className="grid flex-1 grid-cols-1 lg:h-[calc(100vh-3rem)] lg:grid-cols-2 lg:overflow-hidden">
        <section className="space-y-4 border-b border-slate-200 bg-white p-6 lg:border-r lg:border-b-0">
          <div className="h-7 w-72 animate-pulse rounded bg-slate-200" />
          <div className="h-4 w-48 animate-pulse rounded bg-slate-100" />
          <div className="space-y-2 pt-4">
            <div className="h-4 w-full animate-pulse rounded bg-slate-100" />
            <div className="h-4 w-5/6 animate-pulse rounded bg-slate-100" />
            <div className="h-4 w-4/6 animate-pulse rounded bg-slate-100" />
          </div>
          <div className="h-28 w-full animate-pulse rounded-lg border border-slate-200 bg-slate-50" />
        </section>
        <section className="flex flex-col bg-white p-4">
          <div className="mb-3 flex items-center justify-between">
            <div className="h-9 w-36 animate-pulse rounded bg-slate-100" />
            <div className="h-9 w-28 animate-pulse rounded bg-slate-200" />
          </div>
          <div className="min-h-[380px] flex-1 animate-pulse rounded-md border border-slate-200 bg-slate-50" />
        </section>
      </main>
    );
  }

  if (notFound) {
    return (
      <main className="mx-auto flex w-full max-w-3xl flex-1 items-start px-4 py-8 sm:px-6">
        <Card className="w-full">
          <CardHeader>
            <CardTitle className="text-lg font-semibold text-[#1fa6a0]">
              404 · Không tìm thấy đề bài
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <p className="text-sm text-slate-600">
              Bài tập <span className="font-mono font-semibold">{code}</span>{' '}
              không tồn tại hoặc chưa được công khai.
            </p>
            <Button asChild variant="outline" size="sm">
              <Link to="/problems/APLUSB">Mở bài mẫu APLUSB</Link>
            </Button>
          </CardContent>
        </Card>
      </main>
    );
  }

  if (loadError || !problem) {
    return (
      <main className="mx-auto flex w-full max-w-3xl flex-1 items-start px-4 py-8 sm:px-6">
        <Alert variant="destructive">
          <AlertTitle>Không thể tải đề bài</AlertTitle>
          <AlertDescription className="mt-2 flex flex-wrap items-center justify-between gap-2">
            <span>{loadError ?? 'Lỗi kết nối máy chủ.'}</span>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setReloadNonce((n) => n + 1)}
            >
              <RotateCw className="h-3.5 w-3.5" aria-hidden="true" />
              Thử lại
            </Button>
          </AlertDescription>
        </Alert>
      </main>
    );
  }

  const diffMeta = DIFFICULTY_META[problem.difficulty] ?? {
    label: problem.difficulty,
    variant: 'secondary' as const,
  };
  const isBusy = submitting || polling;
  const verdictMeta = submission
    ? verdictBadgeMeta(submission.status, submission.verdict)
    : null;

  return (
    <main className="grid flex-1 grid-cols-1 bg-white lg:h-[calc(100vh-3rem)] lg:grid-cols-2 lg:overflow-hidden">
      {/* Cột trái: Đề bài & Test mẫu */}
      <section className="overflow-y-auto border-b border-slate-200 p-6 lg:border-r lg:border-b-0">
        <div className="space-y-5">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded border border-slate-200 bg-slate-100 px-2 py-0.5 font-mono text-xs font-semibold text-slate-700">
                {problem.code}
              </span>
              <Badge variant={diffMeta.variant}>{diffMeta.label}</Badge>
              <span className="font-mono text-xs tabular-nums text-slate-500">
                {problem.time_limit_ms} ms · {problem.memory_limit_mb} MB
              </span>
            </div>
            <h1 className="mt-2 text-xl font-semibold text-[#1fa6a0]">
              {problem.title}
            </h1>
          </div>

          <Separator />

          <div className="space-y-4 text-sm leading-relaxed text-slate-800">
            <div>
              <h2 className="mb-1 text-xs font-semibold uppercase tracking-wide text-slate-500">
                Mô tả đề bài
              </h2>
              <p className="whitespace-pre-wrap">{problem.description}</p>
            </div>

            {problem.input_format && (
              <div>
                <h2 className="mb-1 text-xs font-semibold uppercase tracking-wide text-slate-500">
                  Định dạng Input
                </h2>
                <p className="whitespace-pre-wrap">{problem.input_format}</p>
              </div>
            )}

            {problem.output_format && (
              <div>
                <h2 className="mb-1 text-xs font-semibold uppercase tracking-wide text-slate-500">
                  Định dạng Output
                </h2>
                <p className="whitespace-pre-wrap">{problem.output_format}</p>
              </div>
            )}

            {problem.constraints && (
              <div>
                <h2 className="mb-1 text-xs font-semibold uppercase tracking-wide text-slate-500">
                  Ràng buộc
                </h2>
                <p className="font-mono text-xs whitespace-pre-wrap text-slate-700">
                  {problem.constraints}
                </p>
              </div>
            )}
          </div>

          <Separator />

          <div className="space-y-3">
            <h2 className="text-xs font-semibold uppercase tracking-wide text-slate-500">
              Ví dụ mẫu ({problem.sample_test_cases.length})
            </h2>

            {problem.sample_test_cases.length === 0 ? (
              <p className="rounded-md border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-500">
                Bài tập này chưa có ví dụ mẫu công khai.
              </p>
            ) : (
              problem.sample_test_cases.map((tc, index) => {
                const inputCopyKey = `in-${tc.id}`;
                const outputCopyKey = `out-${tc.id}`;

                return (
                  <Card key={tc.id}>
                    <CardHeader className="border-b border-slate-200 px-4 py-2.5">
                      <CardTitle className="font-mono text-xs font-semibold text-slate-700">
                        Ví dụ #{index + 1}
                      </CardTitle>
                    </CardHeader>
                    <CardContent className="grid grid-cols-1 gap-3 p-4 sm:grid-cols-2">
                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between">
                          <span className="font-mono text-xs font-medium text-slate-600">
                            Input
                          </span>
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            className="h-7 px-2 text-xs"
                            onClick={() =>
                              void handleCopy(inputCopyKey, tc.input_data)
                            }
                          >
                            {copiedKey === inputCopyKey ? (
                              <>
                                <Check
                                  className="h-3 w-3 text-emerald-600"
                                  aria-hidden="true"
                                />
                                <span>Đã sao chép</span>
                              </>
                            ) : (
                              <>
                                <Copy className="h-3 w-3" aria-hidden="true" />
                                <span>Sao chép</span>
                              </>
                            )}
                          </Button>
                        </div>
                        <pre className="min-h-[2.25rem] overflow-x-auto rounded border border-slate-200 bg-slate-100 p-2.5 font-mono text-xs text-slate-900">
                          {tc.input_data}
                        </pre>
                      </div>

                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between">
                          <span className="font-mono text-xs font-medium text-slate-600">
                            Output
                          </span>
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            className="h-7 px-2 text-xs"
                            onClick={() =>
                              void handleCopy(outputCopyKey, tc.expected_output)
                            }
                          >
                            {copiedKey === outputCopyKey ? (
                              <>
                                <Check
                                  className="h-3 w-3 text-emerald-600"
                                  aria-hidden="true"
                                />
                                <span>Đã sao chép</span>
                              </>
                            ) : (
                              <>
                                <Copy className="h-3 w-3" aria-hidden="true" />
                                <span>Sao chép</span>
                              </>
                            )}
                          </Button>
                        </div>
                        <pre className="min-h-[2.25rem] overflow-x-auto rounded border border-slate-200 bg-slate-100 p-2.5 font-mono text-xs text-slate-900">
                          {tc.expected_output}
                        </pre>
                      </div>
                    </CardContent>
                  </Card>
                );
              })
            )}
          </div>
        </div>
      </section>

      {/* Cột phải: Monaco Editor + Nộp bài + Trạng thái chấm */}
      <section className="flex min-h-[480px] flex-col overflow-hidden bg-white">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 px-4 py-2.5">
          <div className="flex items-center gap-2">
            <Select
              value={language}
              disabled={isBusy}
              onValueChange={handleLanguageChange}
            >
              <SelectTrigger
                aria-label="Chọn ngôn ngữ lập trình"
                className="w-40"
              >
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="cpp">C++ (GCC)</SelectItem>
                <SelectItem value="python">Python 3</SelectItem>
              </SelectContent>
            </Select>

            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={isBusy}
              onClick={() =>
                setCodeByLanguage((prev) => ({
                  ...prev,
                  [language]: STARTER_CODE[language],
                }))
              }
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              Đặt lại mẫu
            </Button>
          </div>

          <Button
            type="button"
            disabled={isBusy}
            onClick={() => void handleSubmitSolution()}
          >
            <Play className="h-3.5 w-3.5" aria-hidden="true" />
            {submitting
              ? 'Đang gửi bài...'
              : polling
                ? 'Đang chấm bài...'
                : 'Nộp bài'}
          </Button>
        </div>

        <div className="min-h-[320px] flex-1">
          <Editor
            height="100%"
            path={`file:///${encodeURIComponent(problem.code)}/${LANGUAGE_EDITOR_META[language].fileName}`}
            language={LANGUAGE_EDITOR_META[language].monacoLanguage}
            value={codeByLanguage[language]}
            theme="vs"
            saveViewState
            loading={
              <div className="flex h-full items-center justify-center text-sm text-slate-500">
                Đang tải trình soạn thảo...
              </div>
            }
            onMount={handleEditorMount}
            onChange={handleEditorChange}
            options={EDITOR_OPTIONS}
          />
        </div>

        {(submitError || (submission && verdictMeta)) && (
          <div className="space-y-2 border-t border-slate-200 bg-slate-50 px-4 py-3">
            {submitError && (
              <Alert variant="destructive">
                <AlertDescription>{submitError}</AlertDescription>
              </Alert>
            )}

            {submission && verdictMeta && (() => {
              const stage = getJudgeStage(submission.status, submission.verdict);
              const isTerminal = isTerminalStatus(
                submission.status,
                submission.verdict,
              );
              const isFailed =
                submission.status.trim().toLowerCase() === 'failed' ||
                (submission.verdict !== null && submission.verdict !== 'AC');

              return (
                <div className="space-y-2.5 rounded-md border border-slate-200 bg-white px-3 py-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex flex-wrap items-center gap-2.5">
                      <span className="font-mono text-xs tabular-nums text-slate-500">
                        Submission #{submission.submission_id}
                      </span>
                      <Badge variant={verdictMeta.variant}>
                        {verdictMeta.label}
                      </Badge>
                      {trackingMode !== 'idle' && (
                        <span className="inline-flex items-center gap-1.5 rounded border border-[#1fa6a0]/30 bg-[#1fa6a0]/10 px-2 py-0.5 font-mono text-[11px] font-medium text-[#198f8a]">
                          <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-[#1fa6a0]" />
                          {trackingMode === 'sse'
                            ? 'Trực tiếp (SSE)'
                            : 'Đang cập nhật (Polling)'}
                        </span>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-4 font-mono text-xs tabular-nums text-slate-600">
                      {elapsedMs > 0 && (
                        <span>
                          Chờ:{' '}
                          <strong className="text-slate-900">
                            {(elapsedMs / 1000).toFixed(1)}s
                          </strong>
                        </span>
                      )}
                      <span>
                        Thời gian:{' '}
                        <strong className="text-slate-900">
                          {submission.execution_time_ms !== null
                            ? `${submission.execution_time_ms} ms`
                            : '—'}
                        </strong>
                      </span>
                      <span>
                        Bộ nhớ:{' '}
                        <strong className="text-slate-900">
                          {submission.memory_kb !== null
                            ? `${submission.memory_kb} KB`
                            : '—'}
                        </strong>
                      </span>
                      {!isTerminal && trackingMode === 'idle' && (
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          className="h-7 px-2 text-xs"
                          onClick={() => void handleRefreshSubmission()}
                        >
                          <RotateCw className="h-3 w-3" aria-hidden="true" />
                          Kiểm tra lại
                        </Button>
                      )}
                    </div>
                  </div>

                  {/* Thanh tiến trình 3 bước theo thời gian thực (US-05) */}
                  <div
                    aria-label="Tiến trình chấm bài"
                    className="grid grid-cols-3 gap-2 border-t border-slate-100 pt-2 text-[11px]"
                  >
                    <div className="flex items-center gap-1.5 font-medium text-emerald-700">
                      <CheckCircle2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      <span>1. Đã vào hàng đợi</span>
                    </div>

                    <div
                      className={
                        stage >= 3
                          ? 'flex items-center gap-1.5 font-medium text-emerald-700'
                          : stage === 2
                            ? 'flex items-center gap-1.5 font-medium text-[#198f8a]'
                            : 'flex items-center gap-1.5 text-slate-400'
                      }
                    >
                      {stage === 2 ? (
                        <Loader2
                          className="h-3.5 w-3.5 shrink-0 animate-spin"
                          aria-hidden="true"
                        />
                      ) : stage >= 3 ? (
                        <CheckCircle2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      ) : (
                        <span className="h-3 w-3 shrink-0 rounded-full border border-slate-300" />
                      )}
                      <span>2. Đang chấm Sandbox</span>
                    </div>

                    <div
                      className={
                        stage >= 3
                          ? isFailed
                            ? 'flex items-center gap-1.5 font-medium text-rose-700'
                            : 'flex items-center gap-1.5 font-medium text-emerald-700'
                          : 'flex items-center gap-1.5 text-slate-400'
                      }
                    >
                      {stage >= 3 ? (
                        isFailed ? (
                          <XCircle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                        ) : (
                          <CheckCircle2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                        )
                      ) : (
                        <span className="h-3 w-3 shrink-0 rounded-full border border-slate-300" />
                      )}
                      <span>3. Kết quả chấm</span>
                    </div>
                  </div>
                </div>
              );
            })()}
          </div>
        )}
      </section>
    </main>
  );
}
