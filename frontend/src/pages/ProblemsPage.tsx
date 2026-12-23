import { useCallback, useEffect, useState } from 'react';
import { CheckCircle2, CircleDot, Minus, RotateCw, Search } from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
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
import { useAuth } from '@/context/AuthContext';
import { ApiError } from '@/services/api';
import { fetchProblems } from '@/services/problemService';
import type {
  ProblemDifficulty,
  ProblemSortBy,
  ProblemStatusFilter,
  ProblemSummary,
  SortOrder,
  UserProblemStatus,
} from '@/types/problem';

const PAGE_SIZE = 15;

const DEFAULT_SORT: {
  value: string;
  label: string;
  sortBy: ProblemSortBy;
  sortOrder: SortOrder;
} = { value: 'id:asc', label: 'Mặc định', sortBy: 'id', sortOrder: 'asc' };

const SORT_OPTIONS: Array<{
  value: string;
  label: string;
  sortBy: ProblemSortBy;
  sortOrder: SortOrder;
}> = [
  DEFAULT_SORT,
  { value: 'ac_rate:desc', label: 'Tỉ lệ AC cao nhất', sortBy: 'ac_rate', sortOrder: 'desc' },
  { value: 'accepted_count:desc', label: 'Nhiều người AC nhất', sortBy: 'accepted_count', sortOrder: 'desc' },
  { value: 'difficulty:asc', label: 'Độ khó: Dễ → Khó', sortBy: 'difficulty', sortOrder: 'asc' },
  { value: 'difficulty:desc', label: 'Độ khó: Khó → Dễ', sortBy: 'difficulty', sortOrder: 'desc' },
  { value: 'code:asc', label: 'Mã bài: A → Z', sortBy: 'code', sortOrder: 'asc' },
];

function UserStatusIcon({ status }: { status?: UserProblemStatus | null }) {
  if (status === 'AC') {
    return (
      <span title="Đã giải (AC)" className="inline-flex items-center justify-center text-emerald-600">
        <CheckCircle2 className="h-4 w-4" aria-label="Đã giải AC" />
      </span>
    );
  }
  if (status === 'ATTEMPTED') {
    return (
      <span title="Đã thử nhưng chưa AC" className="inline-flex items-center justify-center text-amber-500">
        <CircleDot className="h-4 w-4" aria-label="Đã thử chưa AC" />
      </span>
    );
  }
  return (
    <span title="Chưa giải" className="inline-flex items-center justify-center text-slate-300">
      <Minus className="h-4 w-4" aria-label="Chưa giải" />
    </span>
  );
}

const DIFFICULTY_META: Record<
  ProblemDifficulty,
  { label: string; variant: 'success' | 'warning' | 'destructive' }
> = {
  EASY: { label: 'Dễ', variant: 'success' },
  MEDIUM: { label: 'Trung bình', variant: 'warning' },
  HARD: { label: 'Khó', variant: 'destructive' },
};

function DifficultyBadge({ difficulty }: { difficulty: ProblemDifficulty }) {
  const meta = DIFFICULTY_META[difficulty] ?? {
    label: difficulty,
    variant: 'secondary' as const,
  };
  return <Badge variant={meta.variant}>{meta.label}</Badge>;
}

export function ProblemsPage() {
  const navigate = useNavigate();
  const { status: authStatus } = useAuth();
  const isAuthenticated = authStatus === 'authenticated';

  const [searchInput, setSearchInput] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [difficulty, setDifficulty] = useState<ProblemDifficulty | 'ALL'>('ALL');
  const [statusFilter, setStatusFilter] = useState<ProblemStatusFilter>('ALL');
  const [sortKey, setSortKey] = useState('id:asc');
  const [page, setPage] = useState(1);
  const [refreshNonce, setRefreshNonce] = useState(0);

  const [items, setItems] = useState<ProblemSummary[]>([]);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [loading, setLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedSearch(searchInput);
      setPage(1);
    }, 250);
    return () => window.clearTimeout(timer);
  }, [searchInput]);

  useEffect(() => {
    if (!isAuthenticated && statusFilter !== 'ALL') {
      setStatusFilter('ALL');
    }
  }, [isAuthenticated, statusFilter]);

  const currentSort =
    SORT_OPTIONS.find((opt) => opt.value === sortKey) ?? DEFAULT_SORT;

  const loadProblems = useCallback(
    async (signal: AbortSignal) => {
      setLoading(true);
      setErrorMessage(null);
      try {
        const res = await fetchProblems(
          {
            search: debouncedSearch,
            difficulty,
            status_filter: isAuthenticated ? statusFilter : undefined,
            sort_by: currentSort.sortBy,
            sort_order: currentSort.sortOrder,
            page,
            page_size: PAGE_SIZE,
          },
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
            : 'Không thể tải danh sách bài tập. Vui lòng thử lại.',
        );
      } finally {
        if (!signal.aborted) {
          setLoading(false);
        }
      }
    },
    [
      debouncedSearch,
      difficulty,
      isAuthenticated,
      statusFilter,
      currentSort.sortBy,
      currentSort.sortOrder,
      page,
    ],
  );

  useEffect(() => {
    const controller = new AbortController();
    void loadProblems(controller.signal);
    return () => controller.abort();
  }, [loadProblems, refreshNonce]);

  function handleResetFilters() {
    setSearchInput('');
    setDebouncedSearch('');
    setDifficulty('ALL');
    setStatusFilter('ALL');
    setSortKey('id:asc');
    setPage(1);
  }

  const hasFilters =
    Boolean(debouncedSearch.trim()) ||
    difficulty !== 'ALL' ||
    (isAuthenticated && statusFilter !== 'ALL') ||
    sortKey !== 'id:asc';

  return (
    <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-6 sm:px-6">
      <Card>
        <CardHeader className="flex flex-col gap-4 border-b border-slate-200 pb-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <CardTitle className="text-xl font-semibold text-[#1fa6a0]">
              Danh sách bài tập
            </CardTitle>
            <p className="mt-1 text-xs text-slate-500">
              Chọn một bài tập công khai để xem đề bài và nộp mã nguồn.
            </p>
          </div>
          <span className="font-mono text-xs tabular-nums text-slate-500">
            Tổng số: <strong className="text-slate-900">{total}</strong> bài
          </span>
        </CardHeader>

        <CardContent className="space-y-4 pt-5">
          <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
            <div className="relative flex-1">
              <Search
                className="pointer-events-none absolute top-2.5 left-3 h-4 w-4 text-slate-400"
                aria-hidden="true"
              />
              <Input
                type="search"
                aria-label="Tìm kiếm bài tập theo mã hoặc tên"
                placeholder="Tìm theo mã bài hoặc tên bài..."
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                className="pl-9"
              />
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="w-40">
                <Select
                  value={difficulty}
                  onValueChange={(value) => {
                    setDifficulty(value as ProblemDifficulty | 'ALL');
                    setPage(1);
                  }}
                >
                  <SelectTrigger aria-label="Lọc theo độ khó">
                    <SelectValue placeholder="Độ khó" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="ALL">Tất cả độ khó</SelectItem>
                    <SelectItem value="EASY">Dễ (EASY)</SelectItem>
                    <SelectItem value="MEDIUM">Trung bình (MEDIUM)</SelectItem>
                    <SelectItem value="HARD">Khó (HARD)</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              {isAuthenticated && (
                <div className="w-40">
                  <Select
                    value={statusFilter}
                    onValueChange={(value) => {
                      setStatusFilter(value as ProblemStatusFilter);
                      setPage(1);
                    }}
                  >
                    <SelectTrigger aria-label="Lọc theo trạng thái giải">
                      <SelectValue placeholder="Trạng thái" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="ALL">Mọi trạng thái</SelectItem>
                      <SelectItem value="SOLVED">Đã giải (AC)</SelectItem>
                      <SelectItem value="ATTEMPTED">Đã thử chưa AC</SelectItem>
                      <SelectItem value="UNSOLVED">Chưa giải xong</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              )}

              <div className="w-48">
                <Select
                  value={sortKey}
                  onValueChange={(value) => {
                    setSortKey(value);
                    setPage(1);
                  }}
                >
                  <SelectTrigger aria-label="Sắp xếp bài tập">
                    <SelectValue placeholder="Sắp xếp" />
                  </SelectTrigger>
                  <SelectContent>
                    {SORT_OPTIONS.map((opt) => (
                      <SelectItem key={opt.value} value={opt.value}>
                        {opt.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              {hasFilters && (
                <Button
                  type="button"
                  variant="outline"
                  onClick={handleResetFilters}
                >
                  Đặt lại
                </Button>
              )}
            </div>
          </div>

          {errorMessage && (
            <Alert variant="destructive">
              <AlertTitle>Không thể tải danh sách bài tập</AlertTitle>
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
                  <TableHead className="w-12 text-center">TT</TableHead>
                  <TableHead className="w-28">Mã bài</TableHead>
                  <TableHead>Tên bài</TableHead>
                  <TableHead className="w-32">Độ khó</TableHead>
                  <TableHead className="w-28 text-right">Số AC</TableHead>
                  <TableHead className="w-24 text-right">Tỉ lệ AC</TableHead>
                  <TableHead className="w-28 text-right">Thời gian</TableHead>
                  <TableHead className="w-24 text-right">Bộ nhớ</TableHead>
                </TableRow>
              </TableHeader>

              <TableBody>
                {loading ? (
                  Array.from({ length: 6 }).map((_, idx) => (
                    <TableRow key={idx} className="hover:bg-transparent">
                      <TableCell className="text-center">
                        <div className="mx-auto h-4 w-4 animate-pulse rounded-full bg-slate-200" />
                      </TableCell>
                      <TableCell>
                        <div className="h-4 w-20 animate-pulse rounded bg-slate-200" />
                      </TableCell>
                      <TableCell>
                        <div className="h-4 w-56 animate-pulse rounded bg-slate-200" />
                      </TableCell>
                      <TableCell>
                        <div className="h-5 w-20 animate-pulse rounded bg-slate-200" />
                      </TableCell>
                      <TableCell className="text-right">
                        <div className="ml-auto h-4 w-10 animate-pulse rounded bg-slate-200" />
                      </TableCell>
                      <TableCell className="text-right">
                        <div className="ml-auto h-4 w-12 animate-pulse rounded bg-slate-200" />
                      </TableCell>
                      <TableCell className="text-right">
                        <div className="ml-auto h-4 w-14 animate-pulse rounded bg-slate-200" />
                      </TableCell>
                      <TableCell className="text-right">
                        <div className="ml-auto h-4 w-12 animate-pulse rounded bg-slate-200" />
                      </TableCell>
                    </TableRow>
                  ))
                ) : items.length === 0 ? (
                  <TableRow className="hover:bg-transparent">
                    <TableCell colSpan={8} className="py-10 text-center">
                      <p className="text-sm font-medium text-slate-700">
                        Không tìm thấy bài tập phù hợp.
                      </p>
                      <p className="mt-1 text-xs text-slate-500">
                        Thử thay đổi từ khóa tìm kiếm hoặc bộ lọc độ khó.
                      </p>
                      {hasFilters && (
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          className="mt-3"
                          onClick={handleResetFilters}
                        >
                          Xóa bộ lọc
                        </Button>
                      )}
                    </TableCell>
                  </TableRow>
                ) : (
                  items.map((problem) => {
                    const acceptedCount = problem.accepted_count ?? 0;
                    const submissionCount = problem.submission_count ?? 0;
                    const acceptanceRate = problem.acceptance_rate ?? 0;
                    return (
                      <TableRow
                        key={problem.id}
                        onClick={() => navigate(`/problems/${problem.code}`)}
                        className="cursor-pointer"
                      >
                        <TableCell className="text-center">
                          <UserStatusIcon status={problem.user_status} />
                        </TableCell>
                        <TableCell className="font-mono text-xs font-semibold text-[#1fa6a0]">
                          <Link
                            to={`/problems/${problem.code}`}
                            onClick={(e) => e.stopPropagation()}
                            className="underline-offset-4 hover:underline"
                          >
                            {problem.code}
                          </Link>
                        </TableCell>
                        <TableCell className="font-medium text-slate-900">
                          {problem.title}
                        </TableCell>
                        <TableCell>
                          <DifficultyBadge difficulty={problem.difficulty} />
                        </TableCell>
                        <TableCell
                          className="text-right font-mono text-xs tabular-nums text-slate-700"
                          title={`${submissionCount} lượt nộp`}
                        >
                          {acceptedCount}
                        </TableCell>
                        <TableCell
                          className="text-right font-mono text-xs tabular-nums text-slate-600"
                          title={`${submissionCount} lượt nộp`}
                        >
                          {acceptanceRate.toFixed(1)}%
                        </TableCell>
                        <TableCell className="text-right font-mono text-xs tabular-nums text-slate-600">
                          {problem.time_limit_ms} ms
                        </TableCell>
                        <TableCell className="text-right font-mono text-xs tabular-nums text-slate-600">
                          {problem.memory_limit_mb} MB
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
