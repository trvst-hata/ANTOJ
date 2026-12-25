import { useCallback, useEffect, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  CheckCircle2,
  Clock,
  Minus,
  RotateCw,
  Search,
} from 'lucide-react';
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
  MyProblemStatus,
  MyStatusFilter,
  ProblemDifficulty,
  ProblemSortBy,
  ProblemSummary,
  SortDirection,
} from '@/types/problem';

const PAGE_SIZE = 15;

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

function StatusCell({ status }: { status: MyProblemStatus }) {
  if (status === 'AC') {
    return (
      <span
        className="inline-flex items-center gap-1 text-xs font-medium text-emerald-600"
        title="Đã giải (AC)"
      >
        <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
        <span className="hidden sm:inline">AC</span>
      </span>
    );
  }
  if (status === 'ATTEMPTED') {
    return (
      <span
        className="inline-flex items-center gap-1 text-xs font-medium text-amber-600"
        title="Đang thử"
      >
        <Clock className="h-4 w-4 shrink-0" aria-hidden="true" />
        <span className="hidden sm:inline">Đang thử</span>
      </span>
    );
  }
  return (
    <span className="inline-flex items-center text-slate-300" title="Chưa làm">
      <Minus className="h-4 w-4" aria-hidden="true" />
    </span>
  );
}

function SortIcon({
  column,
  activeColumn,
  direction,
}: {
  column: ProblemSortBy;
  activeColumn: ProblemSortBy;
  direction: SortDirection;
}) {
  if (column !== activeColumn) {
    return <ArrowUpDown className="ml-1 inline h-3.5 w-3.5 text-slate-400" />;
  }
  return direction === 'asc' ? (
    <ArrowUp className="ml-1 inline h-3.5 w-3.5 text-[#1fa6a0]" />
  ) : (
    <ArrowDown className="ml-1 inline h-3.5 w-3.5 text-[#1fa6a0]" />
  );
}

export function ProblemsPage() {
  const navigate = useNavigate();
  const { user } = useAuth();
  const isLoggedIn = Boolean(user);

  const [searchInput, setSearchInput] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [difficulty, setDifficulty] = useState<ProblemDifficulty | 'ALL'>('ALL');
  const [myStatusFilter, setMyStatusFilter] = useState<MyStatusFilter>('all');
  const [sortBy, setSortBy] = useState<ProblemSortBy>('code');
  const [sortDir, setSortDir] = useState<SortDirection>('asc');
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
    if (!isLoggedIn && myStatusFilter !== 'all') {
      setMyStatusFilter('all');
    }
  }, [isLoggedIn, myStatusFilter]);

  const loadProblems = useCallback(
    async (signal: AbortSignal) => {
      setLoading(true);
      setErrorMessage(null);
      try {
        const res = await fetchProblems(
          {
            search: debouncedSearch,
            difficulty,
            my_status: isLoggedIn ? myStatusFilter : 'all',
            sort_by: sortBy,
            sort_dir: sortDir,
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
    [debouncedSearch, difficulty, isLoggedIn, myStatusFilter, page, sortBy, sortDir],
  );

  useEffect(() => {
    const controller = new AbortController();
    void loadProblems(controller.signal);
    return () => controller.abort();
  }, [loadProblems, refreshNonce]);

  function handleSort(column: ProblemSortBy) {
    if (sortBy === column) {
      setSortDir((prev) => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortBy(column);
      setSortDir(column === 'solved_count' || column === 'ac_rate' ? 'desc' : 'asc');
    }
    setPage(1);
  }

  function handleResetFilters() {
    setSearchInput('');
    setDebouncedSearch('');
    setDifficulty('ALL');
    setMyStatusFilter('all');
    setSortBy('code');
    setSortDir('asc');
    setPage(1);
  }

  const hasFilters =
    Boolean(debouncedSearch.trim()) ||
    difficulty !== 'ALL' ||
    (isLoggedIn && myStatusFilter !== 'all') ||
    sortBy !== 'code' ||
    sortDir !== 'asc';

  return (
    <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 sm:px-6">
      <Card>
        <CardHeader className="flex flex-col gap-4 border-b border-slate-200 pb-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <CardTitle className="text-xl font-semibold text-[#1fa6a0]">
              Danh sách bài tập
            </CardTitle>
            <p className="mt-1 text-xs text-slate-500">
              Theo dõi trạng thái làm bài, số người AC và tỉ lệ AC% để chọn bài phù hợp.
            </p>
          </div>
          <span className="font-mono text-xs tabular-nums text-slate-500">
            Tổng số: <strong className="text-slate-900">{total}</strong> bài
          </span>
        </CardHeader>

        <CardContent className="space-y-4 pt-5">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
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

            <div className="w-full sm:w-44">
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

            {isLoggedIn && (
              <div className="w-full sm:w-44">
                <Select
                  value={myStatusFilter}
                  onValueChange={(value) => {
                    setMyStatusFilter(value as MyStatusFilter);
                    setPage(1);
                  }}
                >
                  <SelectTrigger aria-label="Lọc theo trạng thái cá nhân">
                    <SelectValue placeholder="Trạng thái" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">Tất cả trạng thái</SelectItem>
                    <SelectItem value="AC">Đã giải (AC)</SelectItem>
                    <SelectItem value="ATTEMPTED">Đang thử</SelectItem>
                    <SelectItem value="NONE">Chưa giải</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            )}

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
                  <TableHead className="w-24">Trạng thái</TableHead>
                  <TableHead className="w-28">
                    <button
                      type="button"
                      onClick={() => handleSort('code')}
                      className="inline-flex items-center font-medium hover:text-[#1fa6a0]"
                    >
                      Mã bài
                      <SortIcon column="code" activeColumn={sortBy} direction={sortDir} />
                    </button>
                  </TableHead>
                  <TableHead>Tên bài</TableHead>
                  <TableHead className="w-32">
                    <button
                      type="button"
                      onClick={() => handleSort('difficulty')}
                      className="inline-flex items-center font-medium hover:text-[#1fa6a0]"
                    >
                      Độ khó
                      <SortIcon
                        column="difficulty"
                        activeColumn={sortBy}
                        direction={sortDir}
                      />
                    </button>
                  </TableHead>
                  <TableHead className="w-28 text-right">
                    <button
                      type="button"
                      onClick={() => handleSort('solved_count')}
                      className="inline-flex items-center justify-end font-medium hover:text-[#1fa6a0]"
                    >
                      Số AC
                      <SortIcon
                        column="solved_count"
                        activeColumn={sortBy}
                        direction={sortDir}
                      />
                    </button>
                  </TableHead>
                  <TableHead className="w-28 text-right">
                    <button
                      type="button"
                      onClick={() => handleSort('ac_rate')}
                      className="inline-flex items-center justify-end font-medium hover:text-[#1fa6a0]"
                    >
                      Tỉ lệ AC%
                      <SortIcon
                        column="ac_rate"
                        activeColumn={sortBy}
                        direction={sortDir}
                      />
                    </button>
                  </TableHead>
                </TableRow>
              </TableHeader>

              <TableBody>
                {loading ? (
                  Array.from({ length: 6 }).map((_, idx) => (
                    <TableRow key={idx} className="hover:bg-transparent">
                      <TableCell>
                        <div className="h-4 w-12 animate-pulse rounded bg-slate-200" />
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
                        <div className="ml-auto h-4 w-14 animate-pulse rounded bg-slate-200" />
                      </TableCell>
                    </TableRow>
                  ))
                ) : items.length === 0 ? (
                  <TableRow className="hover:bg-transparent">
                    <TableCell colSpan={6} className="py-10 text-center">
                      <p className="text-sm font-medium text-slate-700">
                        Không tìm thấy bài tập phù hợp.
                      </p>
                      <p className="mt-1 text-xs text-slate-500">
                        Thử thay đổi từ khóa tìm kiếm hoặc bộ lọc.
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
                  items.map((problem) => (
                    <TableRow
                      key={problem.id}
                      onClick={() => navigate(`/problems/${problem.code}`)}
                      className="cursor-pointer"
                    >
                      <TableCell>
                        <StatusCell status={problem.my_status} />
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
                      <TableCell className="text-right font-mono text-xs tabular-nums text-slate-700">
                        {problem.solved_count}
                      </TableCell>
                      <TableCell className="text-right font-mono text-xs tabular-nums text-slate-700">
                        {problem.ac_rate.toFixed(1)}%
                      </TableCell>
                    </TableRow>
                  ))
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