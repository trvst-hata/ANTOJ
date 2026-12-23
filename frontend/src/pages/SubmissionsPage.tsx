import { useCallback, useEffect, useState } from 'react';
import { RotateCw } from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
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
import { fetchMySubmissions } from '@/services/submissionService';
import type {
  JudgeVerdict,
  SubmissionSummary,
  SupportedLanguage,
} from '@/types/problem';

const PAGE_SIZE = 15;

const LANGUAGE_LABEL: Record<SupportedLanguage, string> = {
  c: 'C (GCC)',
  cpp: 'C++ (G++)',
  python: 'Python 3',
  java: 'Java (OpenJDK)',
  javascript: 'JavaScript (Node.js)',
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

export function SubmissionsPage() {
  const navigate = useNavigate();

  const [page, setPage] = useState(1);
  const [refreshNonce, setRefreshNonce] = useState(0);

  const [items, setItems] = useState<SubmissionSummary[]>([]);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [loading, setLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const loadSubmissions = useCallback(
    async (signal: AbortSignal) => {
      setLoading(true);
      setErrorMessage(null);
      try {
        const res = await fetchMySubmissions(
          { page, page_size: PAGE_SIZE },
          signal,
        );
        if (signal.aborted) return;
        setItems(res.items);
        setTotal(res.total);
        setTotalPages(res.total_pages);
      } catch (error: unknown) {
        if (signal.aborted) return;
        if (error instanceof ApiError && error.code === 'ABORTED') return;
        setErrorMessage(
          error instanceof Error
            ? error.message
            : 'Không thể tải lịch sử nộp bài. Vui lòng thử lại.',
        );
      } finally {
        if (!signal.aborted) {
          setLoading(false);
        }
      }
    },
    [page],
  );

  useEffect(() => {
    const controller = new AbortController();
    void loadSubmissions(controller.signal);
    return () => controller.abort();
  }, [loadSubmissions, refreshNonce]);

  return (
    <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-6 sm:px-6">
      <Card>
        <CardHeader className="flex flex-col gap-4 border-b border-slate-200 pb-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <CardTitle className="text-xl font-semibold text-[#1fa6a0]">
              Lịch sử nộp bài
            </CardTitle>
            <p className="mt-1 text-xs text-slate-500">
              Danh sách các lần nộp bài của bạn. Nhấn vào một dòng để xem mã
              nguồn và kết quả từng test case.
            </p>
          </div>
          <div className="flex items-center gap-3">
            <span className="font-mono text-xs tabular-nums text-slate-500">
              Tổng số: <strong className="text-slate-900">{total}</strong> lần
              nộp
            </span>
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={loading}
              onClick={() => setRefreshNonce((n) => n + 1)}
            >
              <RotateCw className="h-3.5 w-3.5" aria-hidden="true" />
              Làm mới
            </Button>
          </div>
        </CardHeader>

        <CardContent className="space-y-4 pt-5">
          {errorMessage && (
            <Alert variant="destructive">
              <AlertTitle>Không thể tải lịch sử nộp bài</AlertTitle>
              <AlertDescription className="mt-1 flex flex-wrap items-center justify-between gap-2">
                <span>{errorMessage}</span>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setRefreshNonce((n) => n + 1)}
                >
                  <RotateCw className="h-3.5 w-3.5" aria-hidden="true" />
                  Thử lại
                </Button>
              </AlertDescription>
            </Alert>
          )}

          <div className="overflow-hidden rounded-md border border-slate-200">
            <Table>
              <TableHeader>
                <TableRow className="hover:bg-slate-50">
                  <TableHead className="w-20">ID</TableHead>
                  <TableHead className="w-40">Thời gian nộp</TableHead>
                  <TableHead>Bài tập</TableHead>
                  <TableHead className="w-28">Ngôn ngữ</TableHead>
                  <TableHead className="w-44">Trạng thái</TableHead>
                  <TableHead className="w-24 text-right">Test đạt</TableHead>
                  <TableHead className="w-24 text-right">Thời gian</TableHead>
                  <TableHead className="w-24 text-right">Bộ nhớ</TableHead>
                </TableRow>
              </TableHeader>

              <TableBody>
                {loading ? (
                  Array.from({ length: 6 }).map((_, idx) => (
                    <TableRow key={idx} className="hover:bg-transparent">
                      {Array.from({ length: 8 }).map((__, colIdx) => (
                        <TableCell key={colIdx}>
                          <div className="h-4 w-full animate-pulse rounded bg-slate-200" />
                        </TableCell>
                      ))}
                    </TableRow>
                  ))
                ) : items.length === 0 ? (
                  <TableRow className="hover:bg-transparent">
                    <TableCell colSpan={8} className="py-10 text-center">
                      <p className="text-sm font-medium text-slate-700">
                        Bạn chưa có lần nộp bài nào.
                      </p>
                      <p className="mt-1 text-xs text-slate-500">
                        Hãy chọn một bài tập để giải và nộp mã nguồn.
                      </p>
                      <Button asChild variant="outline" size="sm" className="mt-3">
                        <Link to="/problems">Xem danh sách bài tập</Link>
                      </Button>
                    </TableCell>
                  </TableRow>
                ) : (
                  items.map((item) => {
                    const statusMeta = getStatusMeta(item.status, item.verdict);
                    return (
                      <TableRow
                        key={item.submission_id}
                        onClick={() =>
                          navigate(`/submissions/${item.submission_id}`)
                        }
                        className="cursor-pointer"
                      >
                        <TableCell className="font-mono text-xs tabular-nums text-[#1fa6a0]">
                          <Link
                            to={`/submissions/${item.submission_id}`}
                            onClick={(e) => e.stopPropagation()}
                            className="font-semibold underline-offset-4 hover:underline"
                          >
                            #{item.submission_id}
                          </Link>
                        </TableCell>
                        <TableCell className="font-mono text-xs tabular-nums text-slate-600">
                          {formatDateTime(item.created_at)}
                        </TableCell>
                        <TableCell>
                          <Link
                            to={`/problems/${item.problem_code}`}
                            onClick={(e) => e.stopPropagation()}
                            className="group inline-flex flex-wrap items-center gap-1.5"
                          >
                            <span className="rounded border border-slate-200 bg-slate-100 px-1.5 py-0.5 font-mono text-[11px] font-semibold text-slate-700 group-hover:border-[#1fa6a0]/40 group-hover:text-[#1fa6a0]">
                              {item.problem_code}
                            </span>
                            <span className="font-medium text-slate-900 group-hover:text-[#1fa6a0] group-hover:underline">
                              {item.problem_title}
                            </span>
                          </Link>
                        </TableCell>
                        <TableCell className="font-mono text-xs text-slate-700">
                          {LANGUAGE_LABEL[item.language] ?? item.language}
                        </TableCell>
                        <TableCell>
                          <Badge variant={statusMeta.variant}>
                            {statusMeta.label}
                          </Badge>
                        </TableCell>
                        <TableCell className="text-right font-mono text-xs tabular-nums text-slate-700">
                          {item.passed_test_cases} / {item.total_test_cases}
                        </TableCell>
                        <TableCell className="text-right font-mono text-xs tabular-nums text-slate-600">
                          {item.execution_time_ms !== null
                            ? `${item.execution_time_ms} ms`
                            : '—'}
                        </TableCell>
                        <TableCell className="text-right font-mono text-xs tabular-nums text-slate-600">
                          {item.memory_kb !== null
                            ? `${item.memory_kb} KB`
                            : '—'}
                        </TableCell>
                      </TableRow>
                    );
                  })
                )}
              </TableBody>
            </Table>
          </div>

          {!loading && totalPages > 1 && (
            <div className="flex items-center justify-between pt-1">
              <span className="font-mono text-xs tabular-nums text-slate-500">
                Trang {page} / {totalPages}
              </span>
              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={page <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                >
                  Trước
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={page >= totalPages}
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                >
                  Sau
                </Button>
              </div>
            </div>
          )}
        </CardContent>
      </Card>
    </main>
  );
}
