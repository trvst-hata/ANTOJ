import { useEffect, useState } from 'react';
import {
  ArrowLeft,
  Check,
  CheckCircle2,
  Copy,
  Lock,
  RotateCw,
  XCircle,
} from 'lucide-react';
import { Link, useParams } from 'react-router-dom';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { ApiError } from '@/services/api';
import { fetchSubmissionDetail } from '@/services/submissionService';
import type {
  JudgeVerdict,
  SubmissionDetail,
  SupportedLanguage,
} from '@/types/problem';

const LANGUAGE_LABEL: Record<SupportedLanguage, string> = {
  cpp: 'C++ (GCC)',
  python: 'Python 3',
};

function getStatusMeta(
  status: string,
  verdict: JudgeVerdict | null,
): {
  label: string;
  variant:
    | 'success'
    | 'destructive'
    | 'warning'
    | 'violet'
    | 'secondary'
    | 'default';
} {
  if (verdict === 'AC') return { label: 'Accepted', variant: 'success' };
  if (verdict === 'WA') return { label: 'Wrong Answer', variant: 'destructive' };
  if (verdict === 'TLE')
    return { label: 'Time Limit Exceeded', variant: 'warning' };
  if (verdict === 'MLE')
    return { label: 'Memory Limit Exceeded', variant: 'warning' };
  if (verdict === 'RE') return { label: 'Runtime Error', variant: 'violet' };
  if (verdict === 'CE') return { label: 'Compile Error', variant: 'violet' };

  const normalized = status.trim().toLowerCase();
  if (normalized === 'judging') return { label: 'Đang chấm', variant: 'default' };
  if (normalized === 'failed')
    return { label: 'Lỗi hệ thống', variant: 'destructive' };
  return { label: 'Đang chờ', variant: 'secondary' };
}

function getTestCaseStatusVariant(
  status: string,
): 'success' | 'destructive' | 'warning' | 'violet' | 'secondary' {
  const code = status.trim().toUpperCase();
  if (code === 'AC' || code === 'PASS' || code === 'PASSED') return 'success';
  if (code === 'WA') return 'destructive';
  if (code === 'TLE' || code === 'MLE') return 'warning';
  if (code === 'RE' || code === 'CE') return 'violet';
  return 'destructive';
}

function formatDateTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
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

export function SubmissionDetailPage() {
  const { id = '' } = useParams<{ id: string }>();
  const submissionId = Number(id);
  const isValidId = Number.isInteger(submissionId) && submissionId > 0;

  const [submission, setSubmission] = useState<SubmissionDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [errorStatus, setErrorStatus] = useState<number | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [reloadNonce, setReloadNonce] = useState(0);

  const [copiedCode, setCopiedCode] = useState(false);
  const [copyError, setCopyError] = useState<string | null>(null);

  useEffect(() => {
    if (!isValidId) {
      setLoading(false);
      setErrorStatus(404);
      setErrorMessage('Mã bài nộp không hợp lệ.');
      setSubmission(null);
      return;
    }

    const controller = new AbortController();
    setLoading(true);
    setErrorStatus(null);
    setErrorMessage(null);

    fetchSubmissionDetail(submissionId, controller.signal)
      .then((res) => {
        if (controller.signal.aborted) return;
        setSubmission(res);
      })
      .catch((err: unknown) => {
        if (controller.signal.aborted) return;
        if (err instanceof ApiError && err.code === 'ABORTED') return;
        if (err instanceof ApiError) {
          setErrorStatus(err.status);
          if (err.status === 403) {
            setErrorMessage(
              'Bạn không có quyền xem lịch sử nộp bài hoặc mã nguồn của thí sinh khác.',
            );
          } else if (err.status === 404) {
            setErrorMessage(`Không tìm thấy bài nộp #${submissionId}.`);
          } else if (err.status === 401) {
            setErrorMessage(
              'Phiên đăng nhập không hợp lệ hoặc đã hết hạn. Vui lòng đăng nhập lại.',
            );
          } else {
            setErrorMessage(err.message);
          }
          return;
        }
        setErrorMessage(
          err instanceof Error
            ? err.message
            : 'Không thể tải chi tiết bài nộp. Vui lòng thử lại.',
        );
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      });

    return () => controller.abort();
  }, [isValidId, submissionId, reloadNonce]);

  async function handleCopySource() {
    if (!submission) return;
    setCopyError(null);
    try {
      await navigator.clipboard.writeText(submission.source_code);
      setCopiedCode(true);
      window.setTimeout(() => setCopiedCode(false), 1500);
    } catch {
      setCopyError('Trình duyệt không cho phép sao chép vào clipboard.');
    }
  }

  return (
    <main className="mx-auto w-full max-w-5xl flex-1 space-y-5 px-4 py-6 sm:px-6">
      <div>
        <Button asChild variant="outline" size="sm">
          <Link to="/submissions">
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            Quay lại Lịch sử nộp bài
          </Link>
        </Button>
      </div>

      {loading ? (
        <div className="space-y-4">
          <Card>
            <CardHeader>
              <div className="h-6 w-64 animate-pulse rounded bg-slate-200" />
            </CardHeader>
            <CardContent className="grid grid-cols-2 gap-4 sm:grid-cols-4">
              {Array.from({ length: 4 }).map((_, i) => (
                <div
                  key={i}
                  className="h-12 animate-pulse rounded bg-slate-100"
                />
              ))}
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-6">
              <div className="h-48 animate-pulse rounded bg-slate-100" />
            </CardContent>
          </Card>
        </div>
      ) : errorStatus === 403 ? (
        <Alert variant="destructive">
          <AlertTitle>403 · Không có quyền truy cập</AlertTitle>
          <AlertDescription>{errorMessage}</AlertDescription>
        </Alert>
      ) : errorStatus === 404 ? (
        <Card>
          <CardHeader>
            <CardTitle className="text-lg font-semibold text-[#1fa6a0]">
              404 · Không tìm thấy bài nộp
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-sm text-slate-600">{errorMessage}</p>
          </CardContent>
        </Card>
      ) : errorMessage || !submission ? (
        <Alert variant="destructive">
          <AlertTitle>Không thể tải chi tiết bài nộp</AlertTitle>
          <AlertDescription className="mt-2 flex flex-wrap items-center justify-between gap-2">
            <span>{errorMessage ?? 'Lỗi kết nối máy chủ.'}</span>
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
      ) : (
        (() => {
          const statusMeta = getStatusMeta(
            submission.status,
            submission.verdict,
          );
          const testResults = submission.test_results ?? [];
          const passedCount = submission.passed_test_cases ?? 0;
          const totalCount = submission.total_test_cases ?? testResults.length;
          const sampleResults = testResults.filter((tc) => tc.is_sample);

          return (
            <>
              {/* Tổng quan bài nộp */}
              <Card>
                <CardHeader className="border-b border-slate-200 pb-4">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <CardTitle className="font-mono text-xl font-semibold text-[#1fa6a0]">
                          Submission #{submission.submission_id}
                        </CardTitle>
                        <Badge variant={statusMeta.variant}>
                          {statusMeta.label}
                        </Badge>
                      </div>
                      {submission.problem_code ? (
                        <p className="text-sm text-slate-600">
                          Bài tập:{' '}
                          <Link
                            to={`/problems/${submission.problem_code}`}
                            className="font-medium text-slate-900 underline-offset-4 hover:text-[#1fa6a0] hover:underline"
                          >
                            <span className="mr-1 font-mono text-xs font-semibold text-[#1fa6a0]">
                              {submission.problem_code}
                            </span>
                            {submission.problem_title}
                          </Link>
                        </p>
                      ) : null}
                    </div>

                    <span className="font-mono text-xs tabular-nums text-slate-500">
                      Nộp lúc: {formatDateTime(submission.created_at)}
                    </span>
                  </div>
                </CardHeader>

                <CardContent className="grid grid-cols-2 gap-4 pt-5 sm:grid-cols-4">
                  <div className="rounded-md border border-slate-200 bg-slate-50 px-3 py-2.5">
                    <div className="text-xs text-slate-500">Ngôn ngữ</div>
                    <div className="mt-0.5 font-mono text-sm font-semibold text-slate-900">
                      {LANGUAGE_LABEL[submission.language] ??
                        submission.language}
                    </div>
                  </div>
                  <div className="rounded-md border border-slate-200 bg-slate-50 px-3 py-2.5">
                    <div className="text-xs text-slate-500">Test case đạt</div>
                    <div className="mt-0.5 font-mono text-sm font-semibold tabular-nums text-slate-900">
                      {passedCount} / {totalCount}
                    </div>
                  </div>
                  <div className="rounded-md border border-slate-200 bg-slate-50 px-3 py-2.5">
                    <div className="text-xs text-slate-500">Thời gian chạy</div>
                    <div className="mt-0.5 font-mono text-sm font-semibold tabular-nums text-slate-900">
                      {submission.execution_time_ms !== null
                        ? `${submission.execution_time_ms} ms`
                        : '—'}
                    </div>
                  </div>
                  <div className="rounded-md border border-slate-200 bg-slate-50 px-3 py-2.5">
                    <div className="text-xs text-slate-500">Bộ nhớ tiêu thụ</div>
                    <div className="mt-0.5 font-mono text-sm font-semibold tabular-nums text-slate-900">
                      {submission.memory_kb !== null
                        ? `${submission.memory_kb} KB`
                        : '—'}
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

                      {sampleResults.length > 0 && (
                        <div className="space-y-3">
                          <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                            Chi tiết test case mẫu
                          </h3>
                          {sampleResults.map((tc) => (
                            <div
                              key={`sample-${tc.id}`}
                              className="rounded-md border border-slate-200 bg-slate-50 p-3"
                            >
                              <div className="mb-2 flex items-center gap-2">
                                <span className="font-mono text-xs font-semibold text-slate-700">
                                  Test mẫu #{tc.order_index}
                                </span>
                                <Badge
                                  variant={getTestCaseStatusVariant(tc.status)}
                                >
                                  {tc.passed ? 'Pass' : 'Fail'} · {tc.status}
                                </Badge>
                              </div>
                              <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
                                <div>
                                  <div className="mb-1 font-mono text-[11px] font-medium text-slate-600">
                                    Input
                                  </div>
                                  <pre className="min-h-[2.25rem] overflow-x-auto rounded border border-slate-200 bg-white p-2 font-mono text-xs text-slate-900">
                                    {tc.input_data ?? ''}
                                  </pre>
                                </div>
                                <div>
                                  <div className="mb-1 font-mono text-[11px] font-medium text-slate-600">
                                    Output mong đợi
                                  </div>
                                  <pre className="min-h-[2.25rem] overflow-x-auto rounded border border-slate-200 bg-white p-2 font-mono text-xs text-slate-900">
                                    {tc.expected_output ?? ''}
                                  </pre>
                                </div>
                                <div>
                                  <div className="mb-1 font-mono text-[11px] font-medium text-slate-600">
                                    Output thực tế
                                  </div>
                                  <pre className="min-h-[2.25rem] overflow-x-auto rounded border border-slate-200 bg-white p-2 font-mono text-xs text-slate-900">
                                    {tc.actual_output ?? '—'}
                                  </pre>
                                </div>
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </>
                  )}
                </CardContent>
              </Card>
            </>
          );
        })()
      )}
    </main>
  );
}
