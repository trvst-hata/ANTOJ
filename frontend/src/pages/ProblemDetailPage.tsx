import MarkdownRenderer from '@/components/MarkdownRenderer';
import { useCallback, useEffect, useRef, useState } from 'react';
import Editor, { type Monaco } from '@monaco-editor/react';
import {
  ArrowLeft,
  Check,
  Copy,
  History,
  Loader2,
  Play,
  RotateCcw,
  RotateCw,
  Terminal,
  Trophy,
} from 'lucide-react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import ProblemCommentsSection from '@/components/ProblemCommentsSection';
import { TagBadge } from '@/components/TagBadge';
import ProblemSubmissionsTabs from '@/components/ProblemSubmissionsTabs';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { useAuth } from '@/context/AuthContext';
import { ApiError } from '@/services/api';
import { fetchProblemDetail } from '@/services/problemService';
import { createSubmission, runCustomCode } from '@/services/submissionService';
import type {
  ProblemDetail,
  ProblemDifficulty,
  RunCodeResult,
  RunCodeStatus,
  SubmissionDetail,
  SupportedLanguage,
} from '@/types/problem';
import { LANGUAGE_LABEL } from '@/utils/ojFormat';

function draftStorageKey(problemCode: string, lang: SupportedLanguage): string {
  return `antoj:draft:${problemCode.trim().toUpperCase()}:${lang}`;
}

function loadDraftOrStarter(problemCode: string, lang: SupportedLanguage): string {
  try {
    const saved = window.localStorage.getItem(draftStorageKey(problemCode, lang));
    if (saved !== null) return saved;
  } catch {
    // Ignore storage errors
  }
  return STARTER_CODE[lang];
}

const RUN_STATUS_META: Record<
  RunCodeStatus,
  { label: string; variant: 'success' | 'destructive' | 'warning' | 'violet' }
> = {
  OK: { label: 'OK · Chạy thành công', variant: 'success' },
  CE: { label: 'CE · Lỗi biên dịch', variant: 'violet' },
  RE: { label: 'RE · Lỗi thực thi', variant: 'violet' },
  TLE: { label: 'TLE · Quá thời gian', variant: 'warning' },
  MLE: { label: 'MLE · Quá bộ nhớ', variant: 'warning' },
  FAILED: { label: 'Lỗi sandbox', variant: 'destructive' },
};

const STARTER_CODE: Record<SupportedLanguage, string> = {
  c: `#include <stdio.h>

int main(void) {
    long long a, b;
    if (scanf("%lld %lld", &a, &b) == 2) {
        printf("%lld\\n", a + b);
    }
    return 0;
}
`,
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
  java: `import java.util.Scanner;

public class Main {
    public static void main(String[] args) {
        Scanner sc = new Scanner(System.in);
        if (sc.hasNextLong()) {
            long a = sc.nextLong();
            long b = sc.nextLong();
            System.out.println(a + b);
        }
    }
}
`,
  javascript: `const fs = require('fs');
const data = fs.readFileSync(0, 'utf8').trim().split(/\\s+/);
if (data.length >= 2) {
  const a = BigInt(data[0]);
  const b = BigInt(data[1]);
  console.log((a + b).toString());
}
`,
};

const LANGUAGE_EDITOR_META: Record<
  SupportedLanguage,
  { monacoLanguage: string; fileName: string }
> = {
  c: { monacoLanguage: 'c', fileName: 'main.c' },
  cpp: { monacoLanguage: 'cpp', fileName: 'solution.cpp' },
  python: { monacoLanguage: 'python', fileName: 'solution.py' },
  java: { monacoLanguage: 'java', fileName: 'Main.java' },
  javascript: { monacoLanguage: 'javascript', fileName: 'solution.js' },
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

const DIFFICULTY_META: Record<
  ProblemDifficulty,
  { label: string; variant: 'success' | 'warning' | 'destructive' }
> = {
  EASY: { label: 'Dễ', variant: 'success' },
  MEDIUM: { label: 'Trung bình', variant: 'warning' },
  HARD: { label: 'Khó', variant: 'destructive' },
};

function loadAllDrafts(problemCode: string): Record<SupportedLanguage, string> {
  return {
    c: loadDraftOrStarter(problemCode, 'c'),
    cpp: loadDraftOrStarter(problemCode, 'cpp'),
    python: loadDraftOrStarter(problemCode, 'python'),
    java: loadDraftOrStarter(problemCode, 'java'),
    javascript: loadDraftOrStarter(problemCode, 'javascript'),
  };
}

export function ProblemDetailPage() {
  const { code = 'APLUSB' } = useParams<{ code: string }>();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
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
  >(() => loadAllDrafts(code));
  const [draftSavedAt, setDraftSavedAt] = useState<string | null>(null);
  const [editorReady, setEditorReady] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [copyError, setCopyError] = useState<string | null>(null);

  const [customInput, setCustomInput] = useState('');
  const [runningCode, setRunningCode] = useState(false);
  const [runError, setRunError] = useState<string | null>(null);
  const [runResult, setRunResult] = useState<RunCodeResult | null>(null);
  const draftTimerRef = useRef<number | null>(null);

  const editorContainerRef = useRef<HTMLDivElement | null>(null);
  const copyTimerRef = useRef<number | null>(null);

  // Reload drafts when navigating to a different problem
  useEffect(() => {
    setCodeByLanguage(loadAllDrafts(code));
    setDraftSavedAt(null);
    setRunResult(null);
    setRunError(null);
  }, [code]);

  // Debounced auto-save draft to localStorage per problem & language
  useEffect(() => {
    if (draftTimerRef.current !== null) {
      window.clearTimeout(draftTimerRef.current);
    }
    const source = codeByLanguage[language];
    draftTimerRef.current = window.setTimeout(() => {
      try {
        window.localStorage.setItem(draftStorageKey(code, language), source);
        setDraftSavedAt(
          new Date().toLocaleTimeString('vi-VN', {
            hour12: false,
            hour: '2-digit',
            minute: '2-digit',
            second: '2-digit',
          }),
        );
      } catch {
        // Ignore quota/storage errors
      }
    }, 350);
    return () => {
      if (draftTimerRef.current !== null) {
        window.clearTimeout(draftTimerRef.current);
      }
    };
  }, [code, language, codeByLanguage]);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
    };
  }, []);

  const loadProblem = useCallback(
    async (signal: AbortSignal) => {
      setLoading(true);
      setLoadError(null);
      setNotFound(false);
      try {
        const detail = await fetchProblemDetail(code, signal);
        if (signal.aborted) return;
        setProblem(detail);
      } catch (error: unknown) {
        if (signal.aborted) return;
        if (error instanceof ApiError && error.code === 'ABORTED') return;
        if (error instanceof ApiError && error.status === 404) {
          setNotFound(true);
          setProblem(null);
          return;
        }
        setLoadError(
          error instanceof Error
            ? error.message
            : 'Không thể tải nội dung đề bài. Vui lòng thử lại.',
        );
      } finally {
        if (!signal.aborted) {
          setLoading(false);
        }
      }
    },
    [code],
  );

  useEffect(() => {
    const controller = new AbortController();
    void loadProblem(controller.signal);
    return () => controller.abort();
  }, [loadProblem, reloadNonce]);

  function handleEditorBeforeMount(monaco: Monaco) {
    monaco.editor.defineTheme('antoj-light', {
      base: 'vs',
      inherit: true,
      rules: [],
      colors: {
        'editor.background': '#ffffff',
        'editor.lineHighlightBackground': '#f8fafc',
        'editorLineNumber.foreground': '#94a3b8',
        'editorLineNumber.activeForeground': '#0f172a',
        'editorGutter.background': '#f8fafc',
      },
    });
  }

  function handleLanguageChange(nextLang: SupportedLanguage) {
    setLanguage(nextLang);
    setSubmitError(null);
  }

  function handleCodeChange(value: string | undefined) {
    const nextValue = value ?? '';
    setCodeByLanguage((prev) => ({
      ...prev,
      [language]: nextValue,
    }));
  }

  function handleResetStarter() {
    try {
      window.localStorage.removeItem(draftStorageKey(code, language));
    } catch {
      // Ignore storage errors
    }
    setDraftSavedAt(null);
    setCodeByLanguage((prev) => ({
      ...prev,
      [language]: STARTER_CODE[language],
    }));
    setSubmitError(null);
  }

  async function handleCopySample(key: string, text: string) {
    setCopyError(null);
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
      copyTimerRef.current = window.setTimeout(() => {
        setCopiedKey(null);
      }, 1800);
    } catch {
      setCopyError('Trình duyệt không cho phép sao chép tự động. Vui lòng chọn và Ctrl+C.');
    }
  }

  const handleRunCustomCode = useCallback(async () => {
    setRunError(null);
    setRunResult(null);
    if (authStatus !== 'authenticated') {
      setRunError('Vui lòng đăng nhập để chạy thử mã nguồn.');
      return;
    }
    const source = codeByLanguage[language];
    if (!source.trim()) {
      setRunError('Mã nguồn không được để trống.');
      return;
    }
    setRunningCode(true);
    try {
      const res = await runCustomCode({
        language,
        source_code: source,
        custom_input: customInput,
        time_limit_ms: problem?.time_limit_ms
          ? Math.min(5000, Math.max(100, problem.time_limit_ms))
          : 2000,
        memory_limit_mb: problem?.memory_limit_mb
          ? Math.min(512, Math.max(64, problem.memory_limit_mb))
          : 256,
      });
      setRunResult(res);
    } catch (error: unknown) {
      setRunError(
        error instanceof Error
          ? error.message
          : 'Không thể chạy thử mã nguồn. Vui lòng thử lại.',
      );
    } finally {
      setRunningCode(false);
    }
  }, [authStatus, codeByLanguage, language, customInput, problem]);

  async function handleSubmit() {
    if (!problem) return;
    setSubmitError(null);

    if (authStatus !== 'authenticated') {
      navigate('/login');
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

      const initialSubmission: SubmissionDetail = {
        id: created.submission_id,
        submission_id: created.submission_id,
        user_id: created.user_id,
        problem_id: created.problem_id,
        problem_code: problem.code,
        problem_title: problem.title,
        language: created.language,
        source_code: currentSource,
        status: created.status,
        verdict: created.verdict,
        execution_time_ms: null,
        memory_kb: null,
        passed_test_cases: 0,
        total_test_cases: 0,
        test_results: [],
        created_at: created.created_at,
      };

      navigate(`/submissions/${created.submission_id}`, {
        state: { initialSubmission },
      });
    } catch (error: unknown) {
      setSubmitError(
        error instanceof Error
          ? error.message
          : 'Không thể gửi bài nộp. Vui lòng thử lại.',
      );
    } finally {
      setSubmitting(false);
    }
  }

  if (loading) {
    return (
      <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 sm:px-6">
        <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.05fr)]">
          <div className="oj-panel space-y-4 p-5">
            <div className="h-6 w-48 animate-pulse rounded bg-slate-200" />
            <div className="h-4 w-full animate-pulse rounded bg-slate-200" />
            <div className="h-4 w-5/6 animate-pulse rounded bg-slate-200" />
            <div className="h-28 w-full animate-pulse rounded bg-slate-200" />
          </div>
          <div className="oj-panel h-[520px] animate-pulse bg-slate-100" />
        </div>
      </main>
    );
  }

  if (notFound) {
    return (
      <main className="mx-auto w-full max-w-3xl flex-1 px-4 py-12 sm:px-6">
        <div className="oj-panel p-8 text-center">
          <h1 className="text-lg font-semibold text-slate-900">
            Không tìm thấy bài tập <span className="font-mono">{code}</span>
          </h1>
          <p className="mt-2 text-sm text-slate-600">
            Bài tập có thể đã bị xóa hoặc đang ở trạng thái bản nháp riêng tư.
          </p>
          <Button asChild size="sm" className="mt-5">
            <Link to="/problems">
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              <span>Quay lại kho bài tập</span>
            </Link>
          </Button>
        </div>
      </main>
    );
  }

  if (loadError || !problem) {
    return (
      <main className="mx-auto w-full max-w-3xl flex-1 px-4 py-10 sm:px-6">
        <Alert variant="destructive">
          <AlertTitle>Không thể tải đề bài</AlertTitle>
          <AlertDescription className="mt-2 flex flex-wrap items-center justify-between gap-2">
            <span>{loadError ?? 'Đã xảy ra lỗi không xác định.'}</span>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setReloadNonce((n) => n + 1)}
            >
              <RotateCw className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Thử lại</span>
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
  const editorMeta = LANGUAGE_EDITOR_META[language];

  return (
    <main className="mx-auto w-full max-w-7xl flex-1 space-y-4 px-4 py-4 sm:px-6">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600">
        <div className="flex flex-wrap items-center gap-2">
          <Link to="/problems" className="oj-link inline-flex items-center gap-1 font-medium">
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Bài tập</span>
          </Link>
          {parsedContestId !== undefined && (
            <>
              <span className="text-slate-400">/</span>
              <Link
                to={`/contests/${parsedContestId}`}
                className="inline-flex items-center gap-1 rounded border border-amber-200 bg-amber-50 px-2 py-0.5 font-medium text-amber-800 hover:bg-amber-100"
              >
                <Trophy className="h-3 w-3" aria-hidden="true" />
                <span>Contest #{parsedContestId}</span>
              </Link>
            </>
          )}
          <span className="text-slate-400">/</span>
          <span className="font-mono font-semibold text-slate-900">{problem.code}</span>
        </div>

        {authStatus === 'authenticated' && (
          <Link
            to={`/submissions?problem_id=${problem.id}`}
            className="oj-link inline-flex items-center gap-1 font-medium"
          >
            <History className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Bài nộp của tôi</span>
          </Link>
        )}
      </div>

      <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.08fr)]">
        <section className="oj-panel min-w-0 overflow-hidden">
          <div className="border-b border-[#dfe3ea] bg-white px-5 py-4">
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded border border-[#dfe3ea] bg-slate-50 px-2 py-0.5 font-mono text-xs font-semibold text-slate-700">
                {problem.code}
              </span>
              <Badge variant={diffMeta.variant} className="whitespace-nowrap">
                {diffMeta.label}
              </Badge>
              {!problem.is_public && (
                <Badge variant="secondary" className="whitespace-nowrap">
                  Bản nháp
                </Badge>
              )}
            </div>
            <h1 className="mt-2 text-xl font-semibold tracking-tight text-slate-900">
              {problem.title}
            </h1>
            {problem.tags && problem.tags.length > 0 && (
              <div className="mt-2 flex flex-wrap gap-1.5">
                {problem.tags.map((tag) => (
                  <TagBadge key={tag.id} tag={tag} />
                ))}
              </div>
            )}
          </div>

          <dl className="grid grid-cols-2 divide-x divide-y divide-[#dfe3ea] border-b border-[#dfe3ea] bg-[#f8fafc] text-xs sm:grid-cols-5 sm:divide-y-0">
            <div className="px-3.5 py-2.5">
              <dt className="text-[11px] uppercase tracking-wide text-slate-500">
                Điểm tối đa
              </dt>
              <dd className="mt-0.5 font-mono font-semibold tabular-nums text-[#0f766e]">
                {problem.max_score ?? 100} điểm
              </dd>
            </div>
            <div className="px-3.5 py-2.5">
              <dt className="text-[11px] uppercase tracking-wide text-slate-500">
                Thời gian
              </dt>
              <dd className="mt-0.5 font-mono font-semibold tabular-nums text-slate-900">
                {problem.time_limit_ms} ms
              </dd>
            </div>
            <div className="px-3.5 py-2.5">
              <dt className="text-[11px] uppercase tracking-wide text-slate-500">
                Bộ nhớ
              </dt>
              <dd className="mt-0.5 font-mono font-semibold tabular-nums text-slate-900">
                {problem.memory_limit_mb} MB
              </dd>
            </div>
            <div className="px-3.5 py-2.5">
              <dt className="text-[11px] uppercase tracking-wide text-slate-500">
                Số AC
              </dt>
              <dd className="mt-0.5 font-mono font-semibold tabular-nums text-slate-900">
                {problem.accepted_count ?? 0}
              </dd>
            </div>
            <div className="px-3.5 py-2.5">
              <dt className="text-[11px] uppercase tracking-wide text-slate-500">
                Tỉ lệ AC
              </dt>
              <dd className="mt-0.5 font-mono font-semibold tabular-nums text-slate-900">
                {(problem.acceptance_rate ?? 0).toFixed(1)}%
              </dd>
            </div>
          </dl>

          <div className="space-y-5 px-5 py-5 text-sm leading-relaxed text-slate-800">
            <section>
              <h2 className="mb-2 border-b border-slate-100 pb-1 text-xs font-semibold uppercase tracking-wider text-slate-500">
                Mô tả đề bài
              </h2>
              <MarkdownRenderer content={problem.description} />
            </section>

            {problem.input_format && (
              <section>
                <h2 className="mb-2 border-b border-slate-100 pb-1 text-xs font-semibold uppercase tracking-wider text-slate-500">
                  Định dạng Input
                </h2>
                <p className="whitespace-pre-wrap">{problem.input_format}</p>
              </section>
            )}

            {problem.output_format && (
              <section>
                <h2 className="mb-2 border-b border-slate-100 pb-1 text-xs font-semibold uppercase tracking-wider text-slate-500">
                  Định dạng Output
                </h2>
                <p className="whitespace-pre-wrap">{problem.output_format}</p>
              </section>
            )}

            {problem.constraints && (
              <section>
                <h2 className="mb-2 border-b border-slate-100 pb-1 text-xs font-semibold uppercase tracking-wider text-slate-500">
                  Ràng buộc
                </h2>
                <pre className="whitespace-pre-wrap rounded border border-[#dfe3ea] bg-slate-50 px-3 py-2 font-mono text-xs text-slate-800">
                  {problem.constraints}
                </pre>
              </section>
            )}

            <section className="space-y-3">
              <div className="flex items-center justify-between border-b border-slate-100 pb-1">
                <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                  Ví dụ mẫu ({problem.sample_test_cases.length})
                </h2>
                <span className="font-mono text-[11px] text-slate-500">
                  C · C++ · Python · Java · JS
                </span>
              </div>

              {copyError && (
                <Alert variant="destructive">
                  <AlertDescription className="text-xs">{copyError}</AlertDescription>
                </Alert>
              )}

              {problem.sample_test_cases.length === 0 ? (
                <p className="rounded border border-dashed border-[#dfe3ea] bg-slate-50 px-3 py-4 text-center text-xs text-slate-500">
                  Bài tập này chưa có test mẫu công khai.
                </p>
              ) : (
                problem.sample_test_cases.map((tc, index) => {
                  const inKey = `in-${tc.id}`;
                  const outKey = `out-${tc.id}`;
                  return (
                    <div
                      key={tc.id}
                      className="overflow-hidden rounded border border-[#dfe3ea]"
                    >
                      <div className="border-b border-[#dfe3ea] bg-[#f8fafc] px-3 py-1.5 text-xs font-semibold text-slate-700">
                        Ví dụ #{index + 1}
                      </div>
                      <div className="grid divide-y divide-[#dfe3ea] sm:grid-cols-2 sm:divide-x sm:divide-y-0">
                        <div className="min-w-0">
                          <div className="flex items-center justify-between border-b border-slate-100 px-3 py-1.5">
                            <span className="text-[11px] font-semibold uppercase text-slate-500">
                              Input
                            </span>
                            <button
                              type="button"
                              onClick={() => void handleCopySample(inKey, tc.input_data)}
                              className="inline-flex items-center gap-1 rounded border border-[#dfe3ea] bg-white px-2 py-0.5 text-[11px] font-medium text-slate-700 transition hover:bg-slate-50"
                            >
                              {copiedKey === inKey ? (
                                <>
                                  <Check className="h-3 w-3 text-emerald-600" aria-hidden="true" />
                                  <span className="text-emerald-700">Đã chép</span>
                                </>
                              ) : (
                                <>
                                  <Copy className="h-3 w-3" aria-hidden="true" />
                                  <span>Sao chép</span>
                                </>
                              )}
                            </button>
                          </div>
                          <pre className="overflow-x-auto bg-slate-50/70 px-3 py-2 font-mono text-xs text-slate-900">
                            {tc.input_data || '(trống)'}
                          </pre>
                        </div>

                        <div className="min-w-0">
                          <div className="flex items-center justify-between border-b border-slate-100 px-3 py-1.5">
                            <span className="text-[11px] font-semibold uppercase text-slate-500">
                              Output
                            </span>
                            <button
                              type="button"
                              onClick={() => void handleCopySample(outKey, tc.expected_output)}
                              className="inline-flex items-center gap-1 rounded border border-[#dfe3ea] bg-white px-2 py-0.5 text-[11px] font-medium text-slate-700 transition hover:bg-slate-50"
                            >
                              {copiedKey === outKey ? (
                                <>
                                  <Check className="h-3 w-3 text-emerald-600" aria-hidden="true" />
                                  <span className="text-emerald-700">Đã chép</span>
                                </>
                              ) : (
                                <>
                                  <Copy className="h-3 w-3" aria-hidden="true" />
                                  <span>Sao chép</span>
                                </>
                              )}
                            </button>
                          </div>
                          <pre className="overflow-x-auto bg-slate-50/70 px-3 py-2 font-mono text-xs text-slate-900">
                            {tc.expected_output || '(trống)'}
                          </pre>
                        </div>
                      </div>
                    </div>
                  );
                })
              )}
            </section>
          </div>
        </section>

        <section className="oj-panel flex min-w-0 flex-col overflow-hidden lg:sticky lg:top-16">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#dfe3ea] bg-[#f8fafc] px-3 py-2">
            <div className="flex items-center gap-2">
              <div className="w-40">
                <Select
                  value={language}
                  onValueChange={(value) =>
                    handleLanguageChange(value as SupportedLanguage)
                  }
                >
                  <SelectTrigger
                    aria-label="Chọn ngôn ngữ lập trình"
                    className="h-8 bg-white text-xs"
                  >
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="c">{LANGUAGE_LABEL.c ?? 'C (GCC)'}</SelectItem>
                    <SelectItem value="cpp">{LANGUAGE_LABEL.cpp ?? 'C++ (G++)'}</SelectItem>
                    <SelectItem value="python">{LANGUAGE_LABEL.python ?? 'Python 3'}</SelectItem>
                    <SelectItem value="java">{LANGUAGE_LABEL.java ?? 'Java (OpenJDK)'}</SelectItem>
                    <SelectItem value="javascript">
                      {LANGUAGE_LABEL.javascript ?? 'JavaScript (Node.js)'}
                    </SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="h-8 border-[#dfe3ea] bg-white px-2.5 text-xs"
                onClick={handleResetStarter}
                disabled={submitting || runningCode}
              >
                <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Đặt lại mẫu</span>
              </Button>
              {draftSavedAt && (
                <span className="hidden font-mono text-[11px] text-slate-500 xl:inline">
                  Đã lưu nháp {draftSavedAt}
                </span>
              )}
            </div>

            <div className="flex items-center gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="h-8 border-[#dfe3ea] bg-white px-2.5 text-xs"
                disabled={submitting || runningCode}
                onClick={() => void handleRunCustomCode()}
              >
                {runningCode ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                ) : (
                  <Terminal className="h-3.5 w-3.5" aria-hidden="true" />
                )}
                <span>{runningCode ? 'Đang chạy...' : 'Chạy thử'}</span>
              </Button>

              <Button
                type="button"
                size="sm"
                className="h-8 px-3.5 text-xs font-semibold"
                onClick={() => void handleSubmit()}
                disabled={submitting || runningCode}
              >
                {submitting ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                ) : (
                  <Play className="h-3.5 w-3.5" aria-hidden="true" />
                )}
                <span>{submitting ? 'Đang gửi...' : 'Nộp bài'}</span>
              </Button>
            </div>
          </div>

          {parsedContestId !== undefined && (
            <div className="border-b border-amber-200 bg-amber-50 px-3 py-1.5 text-xs text-amber-800">
              Bài nộp này sẽ được tính điểm vào{' '}
              <Link
                to={`/contests/${parsedContestId}`}
                className="font-semibold underline"
              >
                Kỳ thi #{parsedContestId}
              </Link>
              .
            </div>
          )}

          {submitError && (
            <div className="border-b border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
              {submitError}
            </div>
          )}

          <div
            ref={editorContainerRef}
            className="relative h-[560px] w-full bg-white"
          >
            {!editorReady && (
              <div className="absolute inset-0 z-10 flex items-center justify-center bg-white text-xs text-slate-500">
                Đang khởi tạo trình soạn thảo...
              </div>
            )}
            <Editor
              height="100%"
              path={`file:///${encodeURIComponent(problem.code)}/${editorMeta.fileName}`}
              language={editorMeta.monacoLanguage}
              theme="antoj-light"
              value={codeByLanguage[language]}
              onChange={handleCodeChange}
              beforeMount={handleEditorBeforeMount}
              onMount={() => setEditorReady(true)}
              options={EDITOR_OPTIONS}
            />
          </div>

          {/* Khung Chạy thử với Custom Input (không lưu vào lịch sử nộp bài) */}
          <div className="space-y-3 border-t border-[#dfe3ea] bg-slate-50 px-4 py-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-semibold uppercase tracking-wide text-slate-600">
                Chạy thử với Custom Input
              </span>
              {problem.sample_test_cases.length > 0 && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="h-7 px-2 text-xs"
                  onClick={() =>
                    setCustomInput(problem.sample_test_cases[0]?.input_data ?? '')
                  }
                >
                  Điền Ví dụ #1
                </Button>
              )}
            </div>

            <Textarea
              rows={3}
              value={customInput}
              onChange={(e) => setCustomInput(e.target.value)}
              placeholder="Nhập dữ liệu đầu vào để chạy thử (không lưu lịch sử nộp bài)..."
              className="bg-white font-mono text-xs"
            />

            {runError && (
              <Alert variant="destructive">
                <AlertDescription className="text-xs">{runError}</AlertDescription>
              </Alert>
            )}

            {runResult && (
              <div className="space-y-2 rounded-md border border-slate-200 bg-white p-3 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <Badge variant={RUN_STATUS_META[runResult.status].variant}>
                    {RUN_STATUS_META[runResult.status].label}
                  </Badge>
                  <div className="flex items-center gap-3 font-mono tabular-nums text-slate-600">
                    <span>{runResult.execution_time_ms} ms</span>
                    <span>
                      {runResult.memory_kb >= 1024
                        ? `${(runResult.memory_kb / 1024).toFixed(2)} MB`
                        : `${runResult.memory_kb} KB`}
                    </span>
                  </div>
                </div>

                {runResult.compile_error && (
                  <div>
                    <div className="mb-1 font-mono text-[11px] font-semibold text-violet-700">
                      Lỗi biên dịch
                    </div>
                    <pre className="max-h-32 overflow-auto rounded border border-violet-200 bg-violet-50/50 p-2 font-mono text-xs text-violet-950 whitespace-pre-wrap">
                      {runResult.compile_error}
                    </pre>
                  </div>
                )}

                <div>
                  <div className="mb-1 font-mono text-[11px] font-semibold text-slate-500">
                    stdout
                  </div>
                  <pre className="max-h-32 overflow-auto rounded border border-slate-200 bg-slate-50 p-2 font-mono text-xs text-slate-900 whitespace-pre-wrap">
                    {runResult.stdout || '(trống)'}
                  </pre>
                </div>

                {runResult.stderr && (
                  <div>
                    <div className="mb-1 font-mono text-[11px] font-semibold text-rose-700">
                      stderr
                    </div>
                    <pre className="max-h-32 overflow-auto rounded border border-rose-200 bg-rose-50/50 p-2 font-mono text-xs text-rose-900 whitespace-pre-wrap">
                      {runResult.stderr}
                    </pre>
                  </div>
                )}
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#dfe3ea] bg-[#f8fafc] px-3 py-2 text-[11px] text-slate-500">
            <span>
              Sau khi nộp bài, hệ thống tự chuyển sang trang theo dõi kết quả chấm realtime từng test case.
            </span>
            {authStatus !== 'authenticated' && (
              <Link to="/login" className="oj-link font-medium">
                Đăng nhập để nộp bài
              </Link>
            )}
          </div>
          <ProblemSubmissionsTabs problemId={problem.id} problemRef={problem.code} />
        </section>
      </div>

      <div className="oj-panel mt-4 p-5">
        <ProblemCommentsSection
          problemRef={problem.code}
          isAuthenticated={authStatus === 'authenticated'}
        />
      </div>
    </main>
  );
}