import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { ArrowRight, Calendar, Clock, Pencil, Plus, RotateCw, Trophy, Users } from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { useAuth } from '@/context/AuthContext';
import { ApiError } from '@/services/api';
import {
  createContest,
  fetchContests,
  registerContest,
} from '@/services/contestService';
import type {
  ContestFilterStatus,
  ContestStatus,
  ContestSummary,
} from '@/types/contest';
import { formatDateShortVi } from '@/utils/ojFormat';

function toLocalDateTimeInput(offsetMinutes: number): string {
  const date = new Date(Date.now() + offsetMinutes * 60 * 1000);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

export function ContestsPage() {
  const navigate = useNavigate();
  const { status: authStatus, user } = useAuth();
  const isAuthenticated = authStatus === 'authenticated';
  const canManage =
    user?.role === 'SETTER' ||
    user?.role === 'ADMIN' ||
    user?.role === 'SUPER_ADMIN';

  const [filter, setFilter] = useState<ContestFilterStatus>('ALL');
  const [searchKeyword, setSearchKeyword] = useState('');
  const [hideOrgContests, setHideOrgContests] = useState(false);
  const [onlyRated, setOnlyRated] = useState(false);
  const [contests, setContests] = useState<ContestSummary[]>([]);
  const [allContests, setAllContests] = useState<ContestSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [feedbackMessage, setFeedbackMessage] = useState<string | null>(null);
  const [registeringId, setRegisteringId] = useState<number | null>(null);
  const [refreshNonce, setRefreshNonce] = useState(0);

  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [startTime, setStartTime] = useState(() => toLocalDateTimeInput(30));
  const [endTime, setEndTime] = useState(() => toLocalDateTimeInput(150));
  const [isRated, setIsRated] = useState(true);
  const [contestPassword, setContestPassword] = useState('');
  const [creating, setCreating] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const loadContests = useCallback(
    async (signal: AbortSignal) => {
      setLoading(true);
      setErrorMessage(null);
      try {
        const res = await fetchContests('ALL', signal);
        if (signal.aborted) return;
        setAllContests(res.items);
      } catch (error: unknown) {
        if (signal.aborted) return;
        if (error instanceof ApiError && error.code === 'ABORTED') return;
        setErrorMessage(
          error instanceof Error
            ? error.message
            : 'Không thể tải danh sách kỳ thi từ máy chủ.',
        );
      } finally {
        if (!signal.aborted) {
          setLoading(false);
        }
      }
    },
    [],
  );

  useEffect(() => {
    const kw = searchKeyword.trim().toLowerCase();
    const visible = allContests.filter((c) => {
      if (hideOrgContests && c.org_id != null) return false;
      if (onlyRated && c.is_rated === false) return false;
      if (kw) {
        const hay = `${c.title} ${c.description ?? ''} ${c.org_name ?? ''} ${c.org_code ?? ''}`.toLowerCase();
        if (!hay.includes(kw)) return false;
      }
      return true;
    });
    setContests(
      filter === 'ALL' ? visible : visible.filter((c) => c.status === filter),
    );
  }, [allContests, filter, hideOrgContests, onlyRated, searchKeyword]);

  useEffect(() => {
    const controller = new AbortController();
    void loadContests(controller.signal);
    return () => controller.abort();
  }, [loadContests, refreshNonce]);

  async function handleRegister(contest: ContestSummary) {
    if (!isAuthenticated) {
      navigate('/login');
      return;
    }
    let pw: string | undefined;
    if (contest.has_password && !canManage) {
      const entered = window.prompt(`Kỳ thi "${contest.title}" yêu cầu mật khẩu tham gia:`);
      if (entered === null) return;
      pw = entered;
    }
    setRegisteringId(contest.id);
    setErrorMessage(null);
    setFeedbackMessage(null);
    try {
      const res = await registerContest(contest.id, pw);
      setFeedbackMessage(res.message);
      setRefreshNonce((n) => n + 1);
    } catch (error: unknown) {
      setErrorMessage(
        error instanceof Error
          ? error.message
          : 'Không thể đăng ký tham gia kỳ thi.',
      );
    } finally {
      setRegisteringId(null);
    }
  }

  async function handleCreateContest(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFormError(null);
    setFeedbackMessage(null);

    if (!title.trim()) {
      setFormError('Vui lòng nhập tên kỳ thi.');
      return;
    }
    const startDate = new Date(startTime);
    const endDate = new Date(endTime);
    if (Number.isNaN(startDate.getTime()) || Number.isNaN(endDate.getTime())) {
      setFormError('Thời gian bắt đầu hoặc kết thúc không hợp lệ.');
      return;
    }
    if (endDate <= startDate) {
      setFormError('Thời gian kết thúc phải sau thời gian bắt đầu.');
      return;
    }

    setCreating(true);
    try {
      const created = await createContest({
        title: title.trim(),
        description: description.trim() || null,
        start_time: startDate.toISOString(),
        end_time: endDate.toISOString(),
        is_rated: isRated,
        password: contestPassword.trim() || null,
      });
      setTitle('');
      setDescription('');
      setIsRated(true);
      setContestPassword('');
      setIsCreateOpen(false);
      setFeedbackMessage(`Đã tạo kỳ thi "${created.title}".`);
      setRefreshNonce((n) => n + 1);
    } catch (error: unknown) {
      setFormError(
        error instanceof Error ? error.message : 'Không thể tạo kỳ thi mới.',
      );
    } finally {
      setCreating(false);
    }
  }

  const getStatusBadge = (status: ContestStatus) => {
    switch (status) {
      case 'RUNNING':
        return (
          <Badge variant="success" className="whitespace-nowrap">
            Đang diễn ra
          </Badge>
        );
      case 'UPCOMING':
        return (
          <Badge variant="warning" className="whitespace-nowrap">
            Sắp diễn ra
          </Badge>
        );
      case 'ENDED':
        return (
          <Badge variant="secondary" className="whitespace-nowrap">
            Đã kết thúc
          </Badge>
        );
    }
  };

  const baseVisibleContests = allContests.filter((c) => {
    if (hideOrgContests && c.org_id != null) return false;
    if (onlyRated && c.is_rated === false) return false;
    const kw = searchKeyword.trim().toLowerCase();
    if (kw) {
      const hay = `${c.title} ${c.description ?? ''} ${c.org_name ?? ''} ${c.org_code ?? ''}`.toLowerCase();
      if (!hay.includes(kw)) return false;
    }
    return true;
  });

  const countByStatus = {
    ALL: baseVisibleContests.length,
    RUNNING: baseVisibleContests.filter((c) => c.status === 'RUNNING').length,
    UPCOMING: baseVisibleContests.filter((c) => c.status === 'UPCOMING').length,
    ENDED: baseVisibleContests.filter((c) => c.status === 'ENDED').length,
  };

  return (
    <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-5 sm:px-6">
      <div className="mb-4 flex flex-wrap items-end justify-between gap-2">
        <div>
          <h1 className="flex items-center gap-2 text-xl font-semibold tracking-tight text-slate-900">
            <Trophy className="h-5 w-5 text-amber-500" aria-hidden="true" />
            <span>Kỳ thi lập trình</span>
          </h1>
          <p className="mt-0.5 text-xs text-slate-500">
            Tham gia tranh tài giải thuật và theo dõi bảng xếp hạng ICPC theo thời gian thực.
          </p>
        </div>
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="h-8 border-[#dfe3ea] bg-white text-xs"
          onClick={() => setRefreshNonce((n) => n + 1)}
          disabled={loading}
        >
          <RotateCw className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Làm mới</span>
        </Button>
      </div>

      <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_280px]">
        {/* MAIN COLUMN */}
        <section className="min-w-0 space-y-3">
          {/* Status tabs on single crisp row */}
          <div className="oj-panel flex items-center gap-1 overflow-x-auto p-1.5">
            {(
              [
                { key: 'ALL', label: 'Tất cả' },
                { key: 'RUNNING', label: 'Đang diễn ra' },
                { key: 'UPCOMING', label: 'Sắp diễn ra' },
                { key: 'ENDED', label: 'Đã kết thúc' },
              ] as const
            ).map((tab) => {
              const active = filter === tab.key;
              return (
                <button
                  key={tab.key}
                  type="button"
                  onClick={() => setFilter(tab.key)}
                  className={`inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded px-3 py-1.5 text-xs font-medium transition ${
                    active
                      ? 'bg-[#1fa6a0]/10 text-[#0f766e]'
                      : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                  }`}
                >
                  <span>{tab.label}</span>
                  <span
                    className={`rounded-full px-1.5 py-0.5 font-mono text-[10px] font-semibold tabular-nums ${
                      active
                        ? 'bg-[#1fa6a0] text-white'
                        : 'bg-slate-100 text-slate-600'
                    }`}
                  >
                    {countByStatus[tab.key]}
                  </span>
                </button>
              );
            })}
          </div>

          {errorMessage && (
            <Alert variant="destructive">
              <AlertTitle>Đã xảy ra lỗi</AlertTitle>
              <AlertDescription>{errorMessage}</AlertDescription>
            </Alert>
          )}
          {feedbackMessage && (
            <Alert variant="success">
              <AlertTitle>Thành công</AlertTitle>
              <AlertDescription>{feedbackMessage}</AlertDescription>
            </Alert>
          )}

          {isCreateOpen && canManage && (
            <div className="oj-panel overflow-hidden">
              <div className="oj-sidebox-title">Tạo kỳ thi lập trình mới</div>
              <form className="grid gap-3.5 p-4" onSubmit={handleCreateContest}>
                {formError && (
                  <Alert variant="destructive">
                    <AlertDescription className="text-xs">{formError}</AlertDescription>
                  </Alert>
                )}
                <div className="space-y-1">
                  <Label htmlFor="contest-title" className="text-xs">
                    Tên kỳ thi *
                  </Label>
                  <Input
                    id="contest-title"
                    placeholder="VD: ANTOJ Weekly Contest #1"
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    className="h-9 text-sm"
                  />
                </div>
                <div className="space-y-1">
                  <Label htmlFor="contest-desc" className="text-xs">
                    Mô tả
                  </Label>
                  <Textarea
                    id="contest-desc"
                    rows={3}
                    placeholder="Thể lệ, đối tượng tham gia..."
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    className="text-sm"
                  />
                </div>
                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="space-y-1">
                    <Label htmlFor="contest-start" className="text-xs">
                      Thời gian bắt đầu *
                    </Label>
                    <Input
                      id="contest-start"
                      type="datetime-local"
                      value={startTime}
                      onChange={(e) => setStartTime(e.target.value)}
                      className="h-9 font-mono text-xs"
                    />
                  </div>
                  <div className="space-y-1">
                    <Label htmlFor="contest-end" className="text-xs">
                      Thời gian kết thúc *
                    </Label>
                    <Input
                      id="contest-end"
                      type="datetime-local"
                      value={endTime}
                      onChange={(e) => setEndTime(e.target.value)}
                      className="h-9 font-mono text-xs"
                    />
                  </div>
                </div>
                <div className="grid gap-3 sm:grid-cols-2">
                  <label className="flex cursor-pointer items-center gap-2 text-xs text-slate-700">
                    <input
                      type="checkbox"
                      checked={isRated}
                      onChange={(e) => setIsRated(e.target.checked)}
                      className="h-3.5 w-3.5 accent-[#0f766e]"
                    />
                    <span>Tính điểm Rating (Rated)</span>
                  </label>
                  <div className="space-y-1">
                    <Label htmlFor="contest-password" className="text-xs">
                      Mật khẩu phòng thi (tuỳ chọn)
                    </Label>
                    <Input
                      id="contest-password"
                      type="password"
                      placeholder="Để trống nếu thi mở"
                      value={contestPassword}
                      onChange={(e) => setContestPassword(e.target.value)}
                      className="h-8 text-xs"
                    />
                  </div>
                </div>
                <div className="flex justify-end gap-2 pt-1">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => setIsCreateOpen(false)}
                    disabled={creating}
                  >
                    Hủy
                  </Button>
                  <Button type="submit" size="sm" disabled={creating}>
                    {creating ? 'Đang tạo...' : 'Lưu kỳ thi'}
                  </Button>
                </div>
              </form>
            </div>
          )}

          {loading ? (
            <div className="space-y-2.5">
              {Array.from({ length: 2 }).map((_, idx) => (
                <div key={idx} className="oj-panel h-24 animate-pulse bg-slate-100" />
              ))}
            </div>
          ) : contests.length === 0 ? (
            <div className="oj-panel px-4 py-12 text-center text-sm text-slate-500">
              Không có kỳ thi nào trong mục này.
            </div>
          ) : (
            <div className="oj-panel divide-y divide-[#dfe3ea] overflow-hidden">
              {contests.map((contest) => (
                <article
                  key={contest.id}
                  className="flex flex-col justify-between gap-3 px-4 py-3.5 transition hover:bg-sky-50/30 md:flex-row md:items-center"
                >
                  <div className="min-w-0 space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <Link
                        to={`/contests/${contest.id}`}
                        className="oj-link text-[15px] font-semibold"
                      >
                        {contest.title}
                      </Link>
                      {contest.org_id ? (
                        <Link
                          to={`/orgs/${contest.org_id}`}
                          className="rounded bg-slate-700 px-2 py-0.5 text-[10px] font-semibold text-white hover:bg-[#0f766e]"
                        >
                          {contest.org_name || contest.org_code || `Nhóm #${contest.org_id}`}
                        </Link>
                      ) : (
                        <span className="rounded border border-sky-200 bg-sky-50 px-1.5 py-0.5 text-[10px] font-semibold text-sky-700">
                          ✓ Chính thức
                        </span>
                      )}
                      {getStatusBadge(contest.status)}
                      {contest.is_rated !== false ? (
                        <Badge
                          variant="outline"
                          className="whitespace-nowrap border-blue-200 bg-blue-50 text-blue-700"
                        >
                          Rated
                        </Badge>
                      ) : (
                        <Badge
                          variant="outline"
                          className="whitespace-nowrap border-slate-200 bg-slate-50 text-slate-500"
                        >
                          Unrated
                        </Badge>
                      )}
                      {contest.has_password && (
                        <Badge
                          variant="outline"
                          className="whitespace-nowrap border-amber-300 bg-amber-50 text-amber-800"
                        >
                          🔒 Có mật khẩu
                        </Badge>
                      )}
                      {contest.is_registered && (
                        <Badge variant="outline" className="whitespace-nowrap border-[#bbf7d0] bg-[#ecfdf3] text-[#15803d]">
                          Đã đăng ký
                        </Badge>
                      )}
                    </div>
                    {contest.description && (
                      <p className="text-xs leading-relaxed text-slate-600">
                        {contest.description}
                      </p>
                    )}
                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 font-mono text-[11px] tabular-nums text-slate-500">
                      <span className="inline-flex items-center gap-1">
                        <Calendar className="h-3 w-3" aria-hidden="true" />
                        {formatDateShortVi(contest.start_time)}
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <Clock className="h-3 w-3" aria-hidden="true" />
                        {contest.duration_minutes} phút
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <Users className="h-3 w-3" aria-hidden="true" />
                        {contest.participant_count} thí sinh
                      </span>
                      <span>{contest.problem_count} bài tập</span>
                    </div>
                  </div>

                  <div className="flex shrink-0 items-center gap-2">
                    {(canManage || contest.can_manage) && (
                      <Button
                        asChild
                        variant="outline"
                        size="sm"
                        className="h-8 whitespace-nowrap border-[#dfe3ea] bg-white text-xs"
                      >
                        <Link to={`/contests/${contest.id}?edit=1`}>
                          <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Sửa</span>
                        </Link>
                      </Button>
                    )}
                    {contest.status !== 'ENDED' && !contest.is_registered && (
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        className="h-8 whitespace-nowrap border-[#dfe3ea] bg-white text-xs"
                        disabled={registeringId === contest.id}
                        onClick={() => void handleRegister(contest)}
                      >
                        {registeringId === contest.id ? 'Đang đăng ký...' : 'Đăng ký'}
                      </Button>
                    )}
                    <Button asChild size="sm" className="h-8 whitespace-nowrap text-xs">
                      <Link to={`/contests/${contest.id}`}>
                        <span>Vào kỳ thi</span>
                        <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                      </Link>
                    </Button>
                  </div>
                </article>
              ))}
            </div>
          )}
        </section>

        {/* RIGHT SIDEBAR */}
        <aside className="space-y-4 lg:sticky lg:top-16">
          <div className="oj-panel overflow-hidden">
            <div className="oj-sidebox-title">Tìm kiếm & Bộ lọc</div>
            <div className="space-y-3 p-3.5 text-xs">
              <Input
                placeholder="Tìm kiếm kỳ thi, tên nhóm..."
                value={searchKeyword}
                onChange={(e) => setSearchKeyword(e.target.value)}
                className="h-8 text-xs"
              />
              <label className="flex cursor-pointer items-center gap-2 text-slate-700">
                <input
                  type="checkbox"
                  checked={hideOrgContests}
                  onChange={(e) => setHideOrgContests(e.target.checked)}
                  className="h-3.5 w-3.5 accent-[#0f766e]"
                />
                <span>Ẩn các kỳ thi của nhóm</span>
              </label>
              <label className="flex cursor-pointer items-center gap-2 text-slate-700">
                <input
                  type="checkbox"
                  checked={onlyRated}
                  onChange={(e) => setOnlyRated(e.target.checked)}
                  className="h-3.5 w-3.5 accent-[#0f766e]"
                />
                <span>Chỉ kỳ thi tính rating</span>
              </label>
            </div>
          </div>

          <div className="oj-panel overflow-hidden">
            <div className="oj-sidebox-title">Tổng quan kỳ thi</div>
            <dl className="divide-y divide-slate-100 text-xs">
              <div className="flex items-center justify-between px-3.5 py-2">
                <dt className="text-slate-500">Tổng số kỳ thi</dt>
                <dd className="font-mono font-semibold tabular-nums text-slate-900">
                  {countByStatus.ALL}
                </dd>
              </div>
              <div className="flex items-center justify-between px-3.5 py-2">
                <dt className="text-slate-500">Đang diễn ra</dt>
                <dd className="font-mono font-semibold tabular-nums text-emerald-700">
                  {countByStatus.RUNNING}
                </dd>
              </div>
              <div className="flex items-center justify-between px-3.5 py-2">
                <dt className="text-slate-500">Sắp diễn ra</dt>
                <dd className="font-mono font-semibold tabular-nums text-amber-600">
                  {countByStatus.UPCOMING}
                </dd>
              </div>
              <div className="flex items-center justify-between px-3.5 py-2">
                <dt className="text-slate-500">Đã kết thúc</dt>
                <dd className="font-mono font-semibold tabular-nums text-slate-600">
                  {countByStatus.ENDED}
                </dd>
              </div>
            </dl>
          </div>

          {canManage && (
            <div className="oj-panel overflow-hidden">
              <div className="oj-sidebox-title">Quản lý kỳ thi</div>
              <div className="p-3">
                <Button
                  type="button"
                  size="sm"
                  className="h-8 w-full whitespace-nowrap text-xs"
                  onClick={() => setIsCreateOpen((v) => !v)}
                >
                  <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{isCreateOpen ? 'Đóng form tạo kỳ thi' : 'Tạo kỳ thi mới'}</span>
                </Button>
              </div>
            </div>
          )}
        </aside>
      </div>
    </main>
  );
}
