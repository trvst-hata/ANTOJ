import { useCallback, useEffect, useState } from 'react';
import { CheckCircle2, CircleDot, Minus, RotateCw, Search } from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import { TagBadge } from '@/components/TagBadge';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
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
import { fetchTags } from '@/services/tagService';
import type {
  ProblemDifficulty,
  ProblemSortBy,
  ProblemStatusFilter,
  ProblemSummary,
  SortOrder,
  UserProblemStatus,
} from '@/types/problem';
import type { Tag } from '@/types/tag';

const PAGE_SIZE = 20;

const DIFFICULTY_META: Record<
  ProblemDifficulty,
  { label: string; variant: 'success' | 'warning' | 'destructive' }
> = {
  EASY: { label: 'Dễ', variant: 'success' },
  MEDIUM: { label: 'Trung bình', variant: 'warning' },
  HARD: { label: 'Khó', variant: 'destructive' },
};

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

function DifficultyBadge({ difficulty }: { difficulty: ProblemDifficulty }) {
  const meta = DIFFICULTY_META[difficulty] ?? {
    label: difficulty,
    variant: 'secondary' as const,
  };
  return (
    <Badge variant={meta.variant} className="whitespace-nowrap">
      {meta.label}
    </Badge>
  );
}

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

export function ProblemsPage() {
  const navigate = useNavigate();
  const { status: authStatus } = useAuth();
  const isAuthenticated = authStatus === 'authenticated';

  const [searchInput, setSearchInput] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [difficulty, setDifficulty] = useState<ProblemDifficulty | 'ALL'>('ALL');
  const [statusFilter, setStatusFilter] = useState<ProblemStatusFilter>('ALL');
  const [allTags, setAllTags] = useState<Tag[]>([]);
  const [selectedTagSlugs, setSelectedTagSlugs] = useState<string[]>([]);
  const [sortKey, setSortKey] = useState(DEFAULT_SORT.value);
  const [page, setPage] = useState(1);
  const [refreshNonce, setRefreshNonce] = useState(0);

  const [items, setItems] = useState<ProblemSummary[]>([]);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [loading, setLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    fetchTags(controller.signal)
      .then((tags) => {
        if (!controller.signal.aborted) {
          setAllTags(tags);
        }
      })
      .catch(() => {
        // Bỏ qua lỗi tải tag phụ để không chặn danh sách bài tập chính
      });
    return () => controller.abort();
  }, []);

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

  const toggleTag = useCallback((slug: string) => {
    setSelectedTagSlugs((prev) =>
      prev.includes(slug) ? prev.filter((s) => s !== slug) : [...prev, slug],
    );
    setPage(1);
  }, []);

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
            tags: selectedTagSlugs.length > 0 ? selectedTagSlugs : undefined,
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
      selectedTagSlugs,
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
    setSelectedTagSlugs([]);
    setSortKey(DEFAULT_SORT.value);
    setPage(1);
  }

  const hasFilters =
    Boolean(debouncedSearch.trim()) ||
    difficulty !== 'ALL' ||
    selectedTagSlugs.length > 0 ||
    (isAuthenticated && statusFilter !== 'ALL') ||
    sortKey !== DEFAULT_SORT.value;

  const solvedOnPage = items.filter((p) => p.user_status === 'AC').length;
  const attemptedOnPage = items.filter((p) => p.user_status === 'ATTEMPTED').length;

  return (
    <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-5 sm:px-6">
      <div className="mb-4 flex flex-wrap items-end justify-between gap-2">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-slate-900">
            Kho bài tập
          </h1>
          <p className="mt-0.5 text-xs text-slate-500">
            Chọn bài tập để đọc đề, xem ví dụ mẫu và nộp mã nguồn C++ / Python.
          </p>
        </div>
        <span className="font-mono text-xs tabular-nums text-slate-500">
          Hiển thị <strong className="text-slate-900">{items.length}</strong> / {total} bài
        </span>
      </div>

      <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_280px]">
        {/* Cột chính: Bảng danh sách bài tập */}
        <section className="min-w-0 space-y-3">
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
                    <TableHead className="w-12 px-2 py-2.5 text-center text-xs">TT</TableHead>
                    <TableHead className="w-28 px-3 py-2.5 text-xs">Mã bài</TableHead>
                    <TableHead className="px-3 py-2.5 text-xs">Bài tập</TableHead>
                    <TableHead className="w-28 px-3 py-2.5 text-xs">Độ khó</TableHead>
                    <TableHead className="w-20 px-3 py-2.5 text-right text-xs">AC %</TableHead>
                    <TableHead className="w-20 px-3 py-2.5 text-right text-xs">Số AC</TableHead>
                    <TableHead className="w-36 px-3 py-2.5 text-right text-xs">Giới hạn</TableHead>
                  </TableRow>
                </TableHeader>

                <TableBody>
                  {loading ? (
                    Array.from({ length: 6 }).map((_, idx) => (
                      <TableRow key={idx} className="hover:bg-transparent">
                        <TableCell className="px-2 py-2.5 text-center">
                          <div className="mx-auto h-4 w-4 animate-pulse rounded-full bg-slate-200" />
                        </TableCell>
                        <TableCell className="px-3 py-2.5">
                          <div className="h-4 w-16 animate-pulse rounded bg-slate-200" />
                        </TableCell>
                        <TableCell className="px-3 py-2.5">
                          <div className="h-4 w-48 animate-pulse rounded bg-slate-200" />
                        </TableCell>
                        <TableCell className="px-3 py-2.5">
                          <div className="h-5 w-16 animate-pulse rounded bg-slate-200" />
                        </TableCell>
                        <TableCell className="px-3 py-2.5 text-right">
                          <div className="ml-auto h-4 w-10 animate-pulse rounded bg-slate-200" />
                        </TableCell>
                        <TableCell className="px-3 py-2.5 text-right">
                          <div className="ml-auto h-4 w-8 animate-pulse rounded bg-slate-200" />
                        </TableCell>
                        <TableCell className="px-3 py-2.5 text-right">
                          <div className="ml-auto h-4 w-24 animate-pulse rounded bg-slate-200" />
                        </TableCell>
                      </TableRow>
                    ))
                  ) : items.length === 0 ? (
                    <TableRow className="hover:bg-transparent">
                      <TableCell colSpan={7} className="py-10 text-center">
                        <p className="text-sm font-medium text-slate-700">
                          Không tìm thấy bài tập phù hợp.
                        </p>
                        <p className="mt-1 text-xs text-slate-500">
                          Thử thay đổi từ khóa tìm kiếm hoặc bộ lọc bên phải.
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
                          className="cursor-pointer even:bg-slate-50/40 hover:bg-sky-50/40"
                        >
                          <TableCell className="px-2 py-2.5 text-center">
                            <UserStatusIcon status={problem.user_status} />
                          </TableCell>
                          <TableCell className="px-3 py-2.5 font-mono text-xs font-medium text-slate-600">
                            {problem.code}
                          </TableCell>
                          <TableCell className="px-3 py-2.5 text-sm font-medium">
                            <div>
                              <Link
                                to={`/problems/${problem.code}`}
                                onClick={(e) => e.stopPropagation()}
                                className="oj-link"
                              >
                                {problem.title}
                              </Link>
                              {problem.tags && problem.tags.length > 0 && (
                                <div
                                  className="mt-1 flex flex-wrap gap-1"
                                  onClick={(e) => e.stopPropagation()}
                                >
                                  {problem.tags.map((tag) => (
                                    <TagBadge
                                      key={tag.id}
                                      tag={tag}
                                      active={selectedTagSlugs.includes(tag.slug)}
                                      onClick={() => toggleTag(tag.slug)}
                                    />
                                  ))}
                                </div>
                              )}
                            </div>
                          </TableCell>
                          <TableCell className="px-3 py-2.5">
                            <DifficultyBadge difficulty={problem.difficulty} />
                          </TableCell>
                          <TableCell
                            className="px-3 py-2.5 text-right font-mono text-xs tabular-nums text-slate-700"
                            title={`${submissionCount} lượt nộp`}
                          >
                            {acceptanceRate.toFixed(1)}%
                          </TableCell>
                          <TableCell
                            className="px-3 py-2.5 text-right font-mono text-xs font-semibold tabular-nums text-slate-800"
                            title={`${submissionCount} lượt nộp`}
                          >
                            {acceptedCount}
                          </TableCell>
                          <TableCell className="whitespace-nowrap px-3 py-2.5 text-right font-mono text-xs tabular-nums text-slate-500">
                            {problem.max_score ?? 100}đ · {problem.time_limit_ms} ms · {problem.memory_limit_mb} MB
                          </TableCell>
                        </TableRow>
                      );
                    })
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

        {/* Cột phụ phải: Bộ lọc và thống kê nhanh */}
        <aside className="space-y-4 lg:sticky lg:top-16">
          <div className="oj-panel overflow-hidden">
            <div className="oj-sidebox-title">Bộ lọc bài tập</div>
            <div className="space-y-3 p-3.5">
              <div className="space-y-1">
                <label
                  htmlFor="problems-search"
                  className="text-xs font-medium text-slate-600"
                >
                  Từ khóa (mã hoặc tên bài)
                </label>
                <div className="relative">
                  <Search
                    className="pointer-events-none absolute top-2.5 left-2.5 h-3.5 w-3.5 text-slate-400"
                    aria-hidden="true"
                  />
                  <Input
                    id="problems-search"
                    type="search"
                    aria-label="Tìm kiếm bài tập theo mã hoặc tên"
                    placeholder="VD: APLUSB, tổng..."
                    value={searchInput}
                    onChange={(e) => setSearchInput(e.target.value)}
                    className="h-8 pl-8 text-xs"
                  />
                </div>
              </div>

              <div className="space-y-1">
                <label className="text-xs font-medium text-slate-600">Độ khó</label>
                <Select
                  value={difficulty}
                  onValueChange={(value) => {
                    setDifficulty(value as ProblemDifficulty | 'ALL');
                    setPage(1);
                  }}
                >
                  <SelectTrigger aria-label="Lọc theo độ khó" className="h-8 text-xs">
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

              {allTags.length > 0 && (
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <label className="text-xs font-medium text-slate-600">
                      Chủ đề / Tag
                    </label>
                    {selectedTagSlugs.length > 0 && (
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedTagSlugs([]);
                          setPage(1);
                        }}
                        className="text-[11px] font-medium text-blue-600 hover:underline"
                      >
                        Xóa ({selectedTagSlugs.length})
                      </button>
                    )}
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {allTags.map((tag) => (
                      <TagBadge
                        key={tag.id}
                        tag={tag}
                        active={selectedTagSlugs.includes(tag.slug)}
                        onClick={() => toggleTag(tag.slug)}
                      />
                    ))}
                  </div>
                </div>
              )}

              {isAuthenticated && (
                <div className="space-y-1">
                  <label className="text-xs font-medium text-slate-600">
                    Trạng thái giải
                  </label>
                  <Select
                    value={statusFilter}
                    onValueChange={(value) => {
                      setStatusFilter(value as ProblemStatusFilter);
                      setPage(1);
                    }}
                  >
                    <SelectTrigger aria-label="Lọc theo trạng thái giải" className="h-8 text-xs">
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

              <div className="space-y-1">
                <label className="text-xs font-medium text-slate-600">
                  Sắp xếp theo
                </label>
                <Select
                  value={sortKey}
                  onValueChange={(value) => {
                    setSortKey(value);
                    setPage(1);
                  }}
                >
                  <SelectTrigger aria-label="Sắp xếp bài tập" className="h-8 text-xs">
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

              <div className="flex gap-2 pt-1">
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
                {hasFilters && (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="h-8 border-[#dfe3ea] text-xs"
                    onClick={handleResetFilters}
                  >
                    Đặt lại
                  </Button>
                )}
              </div>
            </div>
          </div>

          <div className="oj-panel overflow-hidden">
            <div className="oj-sidebox-title">Thống kê trang hiện tại</div>
            <dl className="divide-y divide-slate-100 text-xs">
              <div className="flex items-center justify-between px-3.5 py-2">
                <dt className="text-slate-500">Tổng bài tập khớp lọc</dt>
                <dd className="font-mono font-semibold tabular-nums text-slate-900">
                  {total}
                </dd>
              </div>
              {isAuthenticated && (
                <>
                  <div className="flex items-center justify-between px-3.5 py-2">
                    <dt className="text-slate-500">Đã giải (AC)</dt>
                    <dd className="font-mono font-semibold tabular-nums text-emerald-700">
                      {solvedOnPage}
                    </dd>
                  </div>
                  <div className="flex items-center justify-between px-3.5 py-2">
                    <dt className="text-slate-500">Đã thử chưa AC</dt>
                    <dd className="font-mono font-semibold tabular-nums text-amber-600">
                      {attemptedOnPage}
                    </dd>
                  </div>
                </>
              )}
            </dl>
          </div>
        </aside>
      </div>
    </main>
  );
}