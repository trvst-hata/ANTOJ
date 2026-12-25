import { useCallback, useEffect, useState } from 'react';
import { RotateCw } from 'lucide-react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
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
import { fetchProblems } from '@/services/problemService';
import { fetchMySubmissions } from '@/services/submissionService';
import type { ProblemSummary, SubmissionSummary } from '@/types/problem';
import {
  LANGUAGE_LABEL,
  formatDateTimeVi,
  formatMemory,
  formatMemoryTitle,
  formatTimeMs,
} from '@/utils/ojFormat';

const PAGE_SIZE = 20;

const VERDICT_LEGEND: Array<{ status: string; verdict: string | null; desc: string }> = [
  { status: 'Completed', verdict: 'AC', desc: 'Chính xác hoàn toàn' },
  { status: 'Completed', verdict: 'PA', desc: 'Đúng một phần (tính điểm tỷ lệ)' },
  { status: 'Completed', verdict: 'WA', desc: 'Sai kết quả đầu ra' },
  { status: 'Completed', verdict: 'TLE', desc: 'Vượt giới hạn thời gian' },
  { status: 'Completed', verdict: 'MLE', desc: 'Vượt giới hạn bộ nhớ' },
  { status: 'Completed', verdict: 'RE', desc: 'Lỗi khi thực thi' },
  { status: 'Completed', verdict: 'CE', desc: 'Lỗi biên dịch mã nguồn' },
  { status: 'Judging', verdict: null, desc: 'Máy chấm đang xử lý' },
  { status: 'Pending', verdict: null, desc: 'Đang chờ trong hàng đợi' },
];

export function SubmissionsPage() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const initialProblemId = searchParams.get('problem_id') ?? 'ALL';

  const [selectedProblemId, setSelectedProblemId] = useState<string>(
    /^\d+$/.test(initialProblemId) ? initialProblemId : 'ALL',
  );
  const [problemOptions, setProblemOptions] = useState<ProblemSummary[]>([]);
  const [page, setPage] = useState(1);
  const [refreshNonce, setRefreshNonce] = useState(0);

  const [items, setItems] = useState<SubmissionSummary[]>([]);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [loading, setLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    const param = searchParams.get('problem_id');
    const normalized = param && /^\d+$/.test(param) ? param : 'ALL';
    if (normalized !== selectedProblemId) {
      setSelectedProblemId(normalized);
      setPage(1);
    }
  }, [searchParams, selectedProblemId]);

  useEffect(() => {
    const controller = new AbortController();
    fetchProblems({ page: 1, page_size: 100 }, controller.signal)
      .then((res) => {
        if (!controller.signal.aborted) {
          setProblemOptions(res.items);
        }
      })
      .catch(() => {
        // Non-fatal: table still works even if filter dropdown cannot populate
      });
    return () => controller.abort();
  }, []);

  const loadSubmissions = useCallback(
    async (signal: AbortSignal) => {
      setLoading(true);
      setErrorMessage(null);
      try {
        const problemIdNum =
          selectedProblemId !== 'ALL' ? Number(selectedProblemId) : undefined;
        const res = await fetchMySubmissions(
          { problem_id: problemIdNum, page, page_size: PAGE_SIZE },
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
    [selectedProblemId, page],
  );

  useEffect(() => {
    const controller = new AbortController();
    void loadSubmissions(controller.signal);
    return () => controller.abort();
  }, [loadSubmissions, refreshNonce]);

  function handleProblemFilterChange(value: string) {
    setSelectedProblemId(value);
    setPage(1);
    if (value === 'ALL') {
      searchParams.delete('problem_id');
    } else {
      searchParams.set('problem_id', value);
    }
    setSearchParams(searchParams, { replace: true });
  }

  return (
    <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-5 sm:px-6">
      <div className="mb-4 flex flex-wrap items-end justify-between gap-2">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-slate-900">
            Lịch sử nộp bài
          </h1>
          <p className="mt-0.5 text-xs text-slate-500">
            Nhấn vào một dòng để xem kết quả chi tiết từng test case và mã nguồn đã nộp.
          </p>
        </div>
        <span className="font-mono text-xs tabular-nums text-slate-500">
          Tổng số: <strong className="text-slate-900">{total}</strong> lần nộp
        </span>
      </div>

      <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_280px]">
        {/* MAIN COLUMN */}
        <section className="min-w-0 space-y-3">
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
                  <span>Thử lại</span>
                </Button>
              </AlertDescription>
            </Alert>
          )}

          <div className="oj-panel overflow-hidden">
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow className="bg-[#f8fafc] hover:bg-[#f8fafc]">
                    <TableHead className="w-20 px-3 py-2.5 text-xs">ID</TableHead>
                    <TableHead className="w-40 px-3 py-2.5 text-xs">Thời gian nộp</TableHead>
                    <TableHead className="px-3 py-2.5 text-xs">Bài tập</TableHead>
                    <TableHead className="w-28 px-3 py-2.5 text-xs">Ngôn ngữ</TableHead>
                    <TableHead className="w-28 px-3 py-2.5 text-xs">Trạng thái</TableHead>
                    <TableHead className="w-20 px-3 py-2.5 text-right text-xs">Test đạt</TableHead>
                    <TableHead className="w-24 px-3 py-2.5 text-right text-xs">Thời gian</TableHead>
                    <TableHead className="w-24 px-3 py-2.5 text-right text-xs">Bộ nhớ</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {loading ? (
                    Array.from({ length: 6 }).map((_, idx) => (
                      <TableRow key={idx} className="hover:bg-transparent">
                        {Array.from({ length: 8 }).map((__, colIdx) => (
                          <TableCell key={colIdx} className="px-3 py-2.5">
                            <div className="h-4 w-full animate-pulse rounded bg-slate-200" />
                          </TableCell>
                        ))}
                      </TableRow>
                    ))
                  ) : items.length === 0 ? (
                    <TableRow className="hover:bg-transparent">
                      <TableCell colSpan={8} className="py-12 text-center">
                        <p className="text-sm font-medium text-slate-700">
                          {selectedProblemId !== 'ALL'
                            ? 'Chưa có bài nộp nào cho bài tập này.'
                            : 'Bạn chưa có lần nộp bài nào.'}
                        </p>
                        <p className="mt-1 text-xs text-slate-500">
                          Hãy chọn một bài tập trong kho để giải và nộp mã nguồn.
                        </p>
                        <div className="mt-4 flex items-center justify-center gap-2">
                          {selectedProblemId !== 'ALL' && (
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              onClick={() => handleProblemFilterChange('ALL')}
                            >
                              Xóa lọc bài tập
                            </Button>
                          )}
                          <Button asChild size="sm">
                            <Link to="/problems">Xem danh sách bài tập</Link>
                          </Button>
                        </div>
                      </TableCell>
                    </TableRow>
                  ) : (
                    items.map((sub) => (
                      <TableRow
                        key={sub.submission_id}
                        onClick={() => navigate(`/submissions/${sub.submission_id}`)}
                        className="cursor-pointer even:bg-slate-50/40 hover:bg-sky-50/40"
                      >
                        <TableCell className="px-3 py-2.5 font-mono text-xs font-semibold tabular-nums">
                          <Link
                            to={`/submissions/${sub.submission_id}`}
                            onClick={(e) => e.stopPropagation()}
                            className="oj-link"
                          >
                            #{sub.submission_id}
                          </Link>
                        </TableCell>
                        <TableCell className="whitespace-nowrap px-3 py-2.5 font-mono text-xs tabular-nums text-slate-600">
                          {formatDateTimeVi(sub.created_at)}
                        </TableCell>
                        <TableCell className="px-3 py-2.5 text-sm">
                          <Link
                            to={`/problems/${encodeURIComponent(sub.problem_code)}`}
                            onClick={(e) => e.stopPropagation()}
                            className="oj-link font-medium"
                          >
                            <span className="font-mono text-xs font-semibold">
                              {sub.problem_code}
                            </span>
                            <span className="text-slate-400"> — </span>
                            <span>{sub.problem_title}</span>
                          </Link>
                        </TableCell>
                        <TableCell className="px-3 py-2.5">
                          <span className="inline-block whitespace-nowrap rounded border border-[#dfe3ea] bg-slate-50 px-2 py-0.5 font-mono text-[11px] text-slate-700">
                            {LANGUAGE_LABEL[sub.language] ?? sub.language}
                          </span>
                        </TableCell>
                        <TableCell className="px-3 py-2.5">
                          <VerdictBadge
                            status={sub.status}
                            verdict={sub.verdict}
                          />
                        </TableCell>
                        <TableCell className="px-3 py-2.5 text-right font-mono text-xs tabular-nums text-slate-700">
                          {sub.total_test_cases > 0
                            ? `${sub.passed_test_cases}/${sub.total_test_cases}`
                            : '—'}
                          <div className="text-[10px] font-semibold text-[#0f766e]">
                            {sub.score ?? 0}/{sub.max_score ?? 100}đ
                          </div>
                        </TableCell>
                        <TableCell className="whitespace-nowrap px-3 py-2.5 text-right font-mono text-xs tabular-nums text-slate-700">
                          {formatTimeMs(sub.execution_time_ms)}
                        </TableCell>
                        <TableCell
                          className="whitespace-nowrap px-3 py-2.5 text-right font-mono text-xs tabular-nums text-slate-700"
                          title={formatMemoryTitle(sub.memory_kb)}
                        >
                          {formatMemory(sub.memory_kb)}
                        </TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </div>
          </div>

          {!loading && totalPages > 1 && (
            <div className="flex items-center justify-between pt-1">
              <span className="font-mono text-xs tabular-nums text-slate-500">
                Trang {page} / {totalPages}
              </span>
              <div className="flex items-center gap-1.5">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="h-8 border-[#dfe3ea] bg-white text-xs"
                  disabled={page <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                >
                  Trước
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="h-8 border-[#dfe3ea] bg-white text-xs"
                  disabled={page >= totalPages}
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                >
                  Sau
                </Button>
              </div>
            </div>
          )}
        </section>

        {/* Cột phụ phải: Bộ lọc và chú thích trạng thái chấm */}
        <aside className="space-y-4 lg:sticky lg:top-16">
          <div className="oj-panel overflow-hidden">
            <div className="oj-sidebox-title">Lọc bài nộp</div>
            <div className="space-y-3 p-3.5">
              <div className="space-y-1">
                <label className="text-xs font-medium text-slate-600">
                  Theo bài tập
                </label>
                <Select
                  value={selectedProblemId}
                  onValueChange={handleProblemFilterChange}
                >
                  <SelectTrigger aria-label="Lọc bài nộp theo bài tập" className="h-8 text-xs">
                    <SelectValue placeholder="Tất cả bài tập" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="ALL">Tất cả bài tập</SelectItem>
                    {problemOptions.map((prob) => (
                      <SelectItem key={prob.id} value={String(prob.id)}>
                        {prob.code} — {prob.title}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="flex gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="h-8 flex-1 border-[#dfe3ea] text-xs"
                  onClick={() => setRefreshNonce((n) => n + 1)}
                  disabled={loading}
                >
                  <RotateCw className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Làm mới</span>
                </Button>
                {selectedProblemId !== 'ALL' && (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="h-8 border-[#dfe3ea] text-xs"
                    onClick={() => handleProblemFilterChange('ALL')}
                  >
                    Xóa lọc
                  </Button>
                )}
              </div>
            </div>
          </div>

          <div className="oj-panel overflow-hidden">
            <div className="oj-sidebox-title">Chú thích trạng thái</div>
            <ul className="divide-y divide-slate-100 text-xs">
              {VERDICT_LEGEND.map((item) => (
                <li
                  key={`${item.status}-${item.verdict ?? 'none'}`}
                  className="flex items-center justify-between gap-2 px-3.5 py-2"
                >
                  <VerdictBadge status={item.status} verdict={item.verdict} />
                  <span className="text-right text-slate-600">{item.desc}</span>
                </li>
              ))}
            </ul>
          </div>
        </aside>
      </div>
    </main>
  );
}