import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  Clock,
  ListOrdered,
  Lock,
  Pencil,
  Plus,
  Trash2,
  Trophy,
  XCircle,
} from 'lucide-react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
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
import {
  attachContestProblem,
  fetchContestDetail,
  fetchContestStandings,
  registerContest,
  removeContestProblem,
  updateContest,
} from '@/services/contestService';
import { calculateContestRatings } from '@/services/ratingService';
import type { ContestDetail, ContestStandingsResponse } from '@/types/contest';
import type { ContestRatingCalculateResponse } from '@/types/rating';
import { formatDateShortVi, parseUtcDate } from '@/utils/ojFormat';
import { getRatingTierMeta } from '@/utils/ratingTier';

function toLocalInput(iso: string): string {
  const date = parseUtcDate(iso);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

export function ContestDetailPage() {
  const { contestId } = useParams();
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();
  const { status: authStatus, user } = useAuth();
  const isAuthenticated = authStatus === 'authenticated';

  const [contest, setContest] = useState<ContestDetail | null>(null);
  const canManage = Boolean(
    contest?.can_manage ||
      user?.role === 'SETTER' ||
      user?.role === 'ADMIN' ||
      user?.role === 'SUPER_ADMIN',
  );
  const [standings, setStandings] = useState<ContestStandingsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [feedbackMessage, setFeedbackMessage] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<'PROBLEMS' | 'STANDINGS'>('PROBLEMS');
  const [secondsLeft, setSecondsLeft] = useState(0);
  const [registering, setRegistering] = useState(false);

  const [attachCode, setAttachCode] = useState('');
  const [attachLabel, setAttachLabel] = useState('A');
  const [attachPoints, setAttachPoints] = useState('100');
  const [attaching, setAttaching] = useState(false);
  const [calculatingRatings, setCalculatingRatings] = useState(false);
  const [ratingResult, setRatingResult] =
    useState<ContestRatingCalculateResponse | null>(null);

  const [isEditOpen, setIsEditOpen] = useState(false);
  const [editTitle, setEditTitle] = useState('');
  const [editDescription, setEditDescription] = useState('');
  const [editStartTime, setEditStartTime] = useState('');
  const [editEndTime, setEditEndTime] = useState('');
  const [editIsRated, setEditIsRated] = useState(true);
  const [editPassword, setEditPassword] = useState('');
  const [editClearPassword, setEditClearPassword] = useState(false);
  const [savingEdit, setSavingEdit] = useState(false);

  const populateEditForm = useCallback((c: ContestDetail) => {
    setEditTitle(c.title);
    setEditDescription(c.description ?? '');
    setEditStartTime(toLocalInput(c.start_time));
    setEditEndTime(toLocalInput(c.end_time));
    setEditIsRated(c.is_rated !== false);
    setEditPassword('');
    setEditClearPassword(false);
  }, []);

  const loadData = useCallback(async (signal?: AbortSignal) => {
    if (!contestId) return;
    setLoading(true);
    setErrorMessage(null);
    try {
      const [detailRes, standingsRes] = await Promise.all([
        fetchContestDetail(contestId, signal),
        fetchContestStandings(contestId, signal),
      ]);
      if (signal?.aborted) return;
      setContest(detailRes);
      setStandings(standingsRes);
    } catch (error: unknown) {
      if (signal?.aborted) return;
      if (error instanceof ApiError && error.code === 'ABORTED') return;
      setContest(null);
      setErrorMessage(
        error instanceof Error
          ? error.message
          : 'Không thể tải thông tin kỳ thi.',
      );
    } finally {
      if (!signal?.aborted) {
        setLoading(false);
      }
    }
  }, [contestId]);

  useEffect(() => {
    const controller = new AbortController();
    void loadData(controller.signal);
    return () => controller.abort();
  }, [loadData]);

  useEffect(() => {
    if (contest && canManage && searchParams.get('edit') === '1' && !isEditOpen) {
      populateEditForm(contest);
      setIsEditOpen(true);
    }
  }, [contest, canManage, searchParams, isEditOpen, populateEditForm]);

  useEffect(() => {
    if (!contest) {
      setSecondsLeft(0);
      return;
    }

    const startMs = parseUtcDate(contest.start_time).getTime();
    const endMs = parseUtcDate(contest.end_time).getTime();

    const computeRemaining = () => {
      const now = Date.now();
      if (contest.status === 'UPCOMING') {
        return Math.max(0, Math.floor((startMs - now) / 1000));
      }
      if (contest.status === 'RUNNING') {
        return Math.max(0, Math.floor((endMs - now) / 1000));
      }
      return 0;
    };

    const initial = computeRemaining();
    setSecondsLeft(initial);
    if (contest.status === 'ENDED' || initial <= 0) return;

    const timer = window.setInterval(() => {
      const remaining = computeRemaining();
      setSecondsLeft(remaining);
      if (remaining <= 0) {
        window.clearInterval(timer);
      }
    }, 1000);
    return () => window.clearInterval(timer);
  }, [contest]);

  async function handleCalculateRatings() {
    if (!contest) return;
    setCalculatingRatings(true);
    setErrorMessage(null);
    setFeedbackMessage(null);
    try {
      const res = await calculateContestRatings(
        contest.id,
        Boolean(contest.rating_calculated_at),
      );
      setRatingResult(res);
      setFeedbackMessage(
        `Đã tính Rating cho ${res.updated_count} thí sinh.`,
      );
      await loadData();
    } catch (error: unknown) {
      setErrorMessage(
        error instanceof Error
          ? error.message
          : 'Không thể tính Rating cho kỳ thi này.',
      );
    } finally {
      setCalculatingRatings(false);
    }
  }

  async function handleRegister() {
    if (!contest) return;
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
    setRegistering(true);
    setErrorMessage(null);
    setFeedbackMessage(null);
    try {
      const res = await registerContest(contest.id, pw);
      setFeedbackMessage(res.message);
      await loadData();
    } catch (error: unknown) {
      setErrorMessage(
        error instanceof Error ? error.message : 'Không thể đăng ký kỳ thi.',
      );
    } finally {
      setRegistering(false);
    }
  }

  async function handleSaveEdit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!contest) return;
    setErrorMessage(null);
    setFeedbackMessage(null);

    const cleanedTitle = editTitle.trim();
    if (!cleanedTitle) {
      setErrorMessage('Tên kỳ thi không được để trống.');
      return;
    }
    const startDate = new Date(editStartTime);
    const endDate = new Date(editEndTime);
    if (Number.isNaN(startDate.getTime()) || Number.isNaN(endDate.getTime())) {
      setErrorMessage('Thời gian bắt đầu hoặc kết thúc không hợp lệ.');
      return;
    }
    if (endDate <= startDate) {
      setErrorMessage('Thời gian kết thúc phải sau thời gian bắt đầu.');
      return;
    }

    setSavingEdit(true);
    try {
      await updateContest(contest.id, {
        title: cleanedTitle,
        description: editDescription.trim() || null,
        start_time: startDate.toISOString(),
        end_time: endDate.toISOString(),
        is_rated: editIsRated,
        password: !editClearPassword && editPassword.trim() ? editPassword.trim() : undefined,
        clear_password: editClearPassword,
      });
      setIsEditOpen(false);
      if (searchParams.get('edit') === '1') {
        const nextParams = new URLSearchParams(searchParams);
        nextParams.delete('edit');
        setSearchParams(nextParams, { replace: true });
      }
      setFeedbackMessage('Đã cập nhật thông tin kỳ thi.');
      await loadData();
    } catch (error: unknown) {
      setErrorMessage(
        error instanceof Error ? error.message : 'Không thể cập nhật kỳ thi.',
      );
    } finally {
      setSavingEdit(false);
    }
  }

  async function handleAttachProblem(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!contest) return;
    const code = attachCode.trim();
    const label = attachLabel.trim().toUpperCase();
    const points = Number(attachPoints);
    if (!code || !label || !Number.isInteger(points) || points <= 0) {
      setErrorMessage('Vui lòng nhập mã bài, nhãn (A/B/C...) và điểm số hợp lệ.');
      return;
    }

    setAttaching(true);
    setErrorMessage(null);
    setFeedbackMessage(null);
    try {
      await attachContestProblem(contest.id, {
        problem_code: code,
        label,
        points,
        order_index: contest.problems.length + 1,
      });
      setAttachCode('');
      setFeedbackMessage(`Đã gán bài "${code}" (nhãn ${label}) vào kỳ thi.`);
      await loadData();
    } catch (error: unknown) {
      setErrorMessage(
        error instanceof Error ? error.message : 'Không thể gán bài tập vào kỳ thi.',
      );
    } finally {
      setAttaching(false);
    }
  }

  async function handleRemoveProblem(problemId: number, problemCode: string) {
    if (!contest) return;
    setErrorMessage(null);
    setFeedbackMessage(null);
    try {
      await removeContestProblem(contest.id, problemId);
      setFeedbackMessage(`Đã gỡ bài "${problemCode}" khỏi kỳ thi.`);
      await loadData();
    } catch (error: unknown) {
      setErrorMessage(
        error instanceof Error ? error.message : 'Không thể gỡ bài tập khỏi kỳ thi.',
      );
    }
  }

  if (loading) {
    return (
      <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 sm:px-6">
        <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_280px]">
          <div className="oj-panel h-64 animate-pulse bg-slate-100" />
          <div className="oj-panel h-56 animate-pulse bg-slate-100" />
        </div>
      </main>
    );
  }

  if (!contest) {
    return (
      <main className="mx-auto w-full max-w-3xl flex-1 px-4 py-16 text-center">
        <div className="oj-panel p-8">
          <h1 className="text-xl font-semibold text-slate-900">Không tìm thấy kỳ thi</h1>
          <p className="mt-2 text-sm text-slate-600">
            {errorMessage ?? `Mã kỳ thi ${contestId} không tồn tại hoặc đã bị xóa.`}
          </p>
          <Link
            to="/contests"
            className="oj-link mt-4 inline-flex items-center gap-1.5 text-sm font-medium"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            <span>Quay lại danh sách kỳ thi</span>
          </Link>
        </div>
      </main>
    );
  }

  const isEnded =
    contest.status === 'ENDED' ||
    (contest.status === 'RUNNING' && secondsLeft === 0);
  const isUpcoming = contest.status === 'UPCOMING';

  const hours = String(Math.floor(secondsLeft / 3600)).padStart(2, '0');
  const minutes = String(Math.floor((secondsLeft % 3600) / 60)).padStart(2, '0');
  const seconds = String(secondsLeft % 60).padStart(2, '0');

  return (
    <main className="mx-auto w-full max-w-7xl flex-1 space-y-4 px-4 py-4 sm:px-6">
      <div className="flex flex-wrap items-center gap-2 text-xs text-slate-600">
        {contest.org_id ? (
          <Link
            to={`/orgs/${contest.org_id}`}
            className="oj-link inline-flex items-center gap-1 font-medium"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Quay lại nhóm</span>
          </Link>
        ) : (
          <Link to="/contests" className="oj-link inline-flex items-center gap-1 font-medium">
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Kỳ thi</span>
          </Link>
        )}
        <span className="text-slate-400">/</span>
        <span className="font-mono font-semibold text-slate-900">
          Contest #{contest.id}
        </span>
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

      <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_280px]">
        {/* MAIN COLUMN */}
        <section className="min-w-0 space-y-4">
          <div className="oj-panel px-5 py-4">
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded border border-[#dfe3ea] bg-slate-50 px-2 py-0.5 font-mono text-[11px] font-semibold text-[#0f766e]">
                CONTEST #{contest.id}
              </span>
              {contest.org_id && (
                <Badge
                  variant="outline"
                  className="whitespace-nowrap border-[#1fa6a0]/40 bg-[#1fa6a0]/10 text-[#0f766e]"
                >
                  Kỳ thi nội bộ nhóm
                </Badge>
              )}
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
              {isEnded ? (
                <Badge variant="secondary" className="whitespace-nowrap">
                  Đã kết thúc
                </Badge>
              ) : isUpcoming ? (
                <Badge variant="warning" className="whitespace-nowrap">
                  Sắp diễn ra
                </Badge>
              ) : (
                <Badge variant="success" className="whitespace-nowrap">
                  Đang diễn ra
                </Badge>
              )}
              {contest.has_password && (
                <Badge
                  variant="outline"
                  className="whitespace-nowrap border-amber-300 bg-amber-50 text-amber-800"
                >
                  <Lock className="mr-1 h-3 w-3" aria-hidden="true" />
                  Có mật khẩu
                </Badge>
              )}
              {contest.is_registered && (
                <Badge variant="outline" className="whitespace-nowrap border-[#bbf7d0] bg-[#ecfdf3] text-[#15803d]">
                  Đã đăng ký
                </Badge>
              )}
            </div>
            <div className="mt-2 flex flex-wrap items-start justify-between gap-3">
              <div className="min-w-0">
                <h1 className="text-xl font-semibold tracking-tight text-slate-900">
                  {contest.title}
                </h1>
                {contest.description && (
                  <p className="mt-1 text-sm text-slate-600">{contest.description}</p>
                )}
              </div>
              {canManage && (
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  className="h-8 shrink-0 border-[#dfe3ea] bg-white text-xs"
                  onClick={() => {
                    if (!isEditOpen) {
                      populateEditForm(contest);
                      setIsEditOpen(true);
                    } else {
                      setIsEditOpen(false);
                      if (searchParams.get('edit') === '1') {
                        const nextParams = new URLSearchParams(searchParams);
                        nextParams.delete('edit');
                        setSearchParams(nextParams, { replace: true });
                      }
                    }
                  }}
                >
                  <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{isEditOpen ? 'Đóng' : 'Chỉnh sửa'}</span>
                </Button>
              )}
            </div>
          </div>

          {isEditOpen && canManage && (
            <div className="oj-panel overflow-hidden">
              <div className="oj-sidebox-title">Chỉnh sửa thông tin kỳ thi</div>
              <form className="grid gap-3.5 p-4" onSubmit={handleSaveEdit}>
                <div className="space-y-1">
                  <Label htmlFor="edit-contest-title" className="text-xs">
                    Tên kỳ thi *
                  </Label>
                  <Input
                    id="edit-contest-title"
                    value={editTitle}
                    onChange={(e) => setEditTitle(e.target.value)}
                    className="h-9 text-sm"
                  />
                </div>
                <div className="space-y-1">
                  <Label htmlFor="edit-contest-desc" className="text-xs">
                    Mô tả
                  </Label>
                  <Textarea
                    id="edit-contest-desc"
                    rows={3}
                    value={editDescription}
                    onChange={(e) => setEditDescription(e.target.value)}
                    className="text-sm"
                  />
                </div>
                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="space-y-1">
                    <Label htmlFor="edit-contest-start" className="text-xs">
                      Thời gian bắt đầu *
                    </Label>
                    <Input
                      id="edit-contest-start"
                      type="datetime-local"
                      value={editStartTime}
                      onChange={(e) => setEditStartTime(e.target.value)}
                      className="h-9 font-mono text-xs"
                    />
                  </div>
                  <div className="space-y-1">
                    <Label htmlFor="edit-contest-end" className="text-xs">
                      Thời gian kết thúc *
                    </Label>
                    <Input
                      id="edit-contest-end"
                      type="datetime-local"
                      value={editEndTime}
                      onChange={(e) => setEditEndTime(e.target.value)}
                      className="h-9 font-mono text-xs"
                    />
                  </div>
                </div>
                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="space-y-2 pt-1">
                    <label className="flex cursor-pointer items-center gap-2 text-xs text-slate-700">
                      <input
                        type="checkbox"
                        checked={editIsRated}
                        onChange={(e) => setEditIsRated(e.target.checked)}
                        className="h-3.5 w-3.5 accent-[#0f766e]"
                      />
                      <span>Tính điểm Rating (Rated)</span>
                    </label>
                    {contest.has_password && (
                      <label className="flex cursor-pointer items-center gap-2 text-xs text-rose-700">
                        <input
                          type="checkbox"
                          checked={editClearPassword}
                          onChange={(e) => setEditClearPassword(e.target.checked)}
                          className="h-3.5 w-3.5 accent-rose-600"
                        />
                        <span>Gỡ mật khẩu phòng thi</span>
                      </label>
                    )}
                  </div>
                  <div className="space-y-1">
                    <Label htmlFor="edit-contest-password" className="text-xs">
                      Mật khẩu mới (tuỳ chọn)
                    </Label>
                    <Input
                      id="edit-contest-password"
                      type="password"
                      disabled={editClearPassword}
                      placeholder={
                        contest.has_password
                          ? 'Để trống nếu giữ nguyên mật khẩu'
                          : 'Để trống nếu thi mở'
                      }
                      value={editPassword}
                      onChange={(e) => setEditPassword(e.target.value)}
                      className="h-8 text-xs"
                    />
                  </div>
                </div>
                <div className="flex justify-end gap-2 pt-1">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={savingEdit}
                    onClick={() => {
                      setIsEditOpen(false);
                      if (searchParams.get('edit') === '1') {
                        const nextParams = new URLSearchParams(searchParams);
                        nextParams.delete('edit');
                        setSearchParams(nextParams, { replace: true });
                      }
                    }}
                  >
                    Hủy
                  </Button>
                  <Button type="submit" size="sm" disabled={savingEdit}>
                    {savingEdit ? 'Đang lưu...' : 'Lưu thay đổi'}
                  </Button>
                </div>
              </form>
            </div>
          )}

          <div className="oj-panel overflow-hidden">
            <div className="flex gap-1 border-b border-[#dfe3ea] bg-[#f8fafc] px-2 pt-1.5">
              <button
                type="button"
                onClick={() => setActiveTab('PROBLEMS')}
                className={`inline-flex items-center gap-1.5 border-b-2 px-3 py-2 text-xs font-semibold transition ${
                  activeTab === 'PROBLEMS'
                    ? 'border-[#1fa6a0] bg-white text-[#0f766e]'
                    : 'border-transparent text-slate-600 hover:text-slate-900'
                }`}
              >
                <ListOrdered className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Bài tập ({contest.problems.length})</span>
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('STANDINGS')}
                className={`inline-flex items-center gap-1.5 border-b-2 px-3 py-2 text-xs font-semibold transition ${
                  activeTab === 'STANDINGS'
                    ? 'border-[#1fa6a0] bg-white text-[#0f766e]'
                    : 'border-transparent text-slate-600 hover:text-slate-900'
                }`}
              >
                <Trophy className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Bảng xếp hạng ICPC ({standings?.standings.length ?? 0})</span>
              </button>
            </div>

            {activeTab === 'PROBLEMS' ? (
              <div className="overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow className="bg-slate-50/70 hover:bg-slate-50/70">
                      <TableHead className="w-16 px-3 py-2 text-center text-xs">Bài</TableHead>
                      <TableHead className="px-3 py-2 text-xs">Tên bài tập</TableHead>
                      <TableHead className="w-20 px-3 py-2 text-right text-xs">Điểm</TableHead>
                      <TableHead className="w-20 px-3 py-2 text-right text-xs">Đã giải</TableHead>
                      <TableHead className="w-20 px-3 py-2 text-center text-xs">TT</TableHead>
                      <TableHead className="w-36 px-3 py-2 text-right text-xs">Thao tác</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {contest.problems.length === 0 ? (
                      <TableRow>
                        <TableCell colSpan={6} className="py-10 text-center text-sm text-slate-500">
                          Chưa có bài tập nào được gán vào kỳ thi này.
                        </TableCell>
                      </TableRow>
                    ) : (
                      contest.problems.map((p) => (
                        <TableRow key={p.id} className="even:bg-slate-50/40 hover:bg-sky-50/30">
                          <TableCell className="px-3 py-2.5 text-center font-mono text-sm font-bold text-[#0f766e]">
                            {p.label}
                          </TableCell>
                          <TableCell className="px-3 py-2.5">
                            <Link
                              to={`/problems/${encodeURIComponent(p.problem_code)}?contestId=${contest.id}`}
                              className="oj-link text-sm font-medium"
                            >
                              {p.title}
                            </Link>
                            <div className="font-mono text-[11px] text-slate-500">
                              {p.problem_code}
                            </div>
                          </TableCell>
                          <TableCell className="px-3 py-2.5 text-right font-mono text-xs font-semibold tabular-nums">
                            {p.points}
                          </TableCell>
                          <TableCell className="px-3 py-2.5 text-right font-mono text-xs tabular-nums">
                            {p.solved_count}
                          </TableCell>
                          <TableCell className="px-3 py-2.5 text-center">
                            {p.my_status === 'AC' ? (
                              <CheckCircle2 className="mx-auto h-4 w-4 text-emerald-600" aria-label="AC" />
                            ) : p.my_status === 'WA' ? (
                              <XCircle className="mx-auto h-4 w-4 text-rose-500" aria-label="WA" />
                            ) : (
                              <span className="text-slate-300">—</span>
                            )}
                          </TableCell>
                          <TableCell className="px-3 py-2.5 text-right">
                            <div className="flex items-center justify-end gap-1.5">
                              {isEnded || isUpcoming ? (
                                <Badge variant="secondary" className="whitespace-nowrap">
                                  <Lock className="mr-1 h-3 w-3" aria-hidden="true" />
                                  {isUpcoming ? 'Chưa mở' : 'Đã khóa'}
                                </Badge>
                              ) : (
                                <Button asChild size="sm" variant="outline" className="h-7 border-[#dfe3ea] text-xs">
                                  <Link
                                    to={`/problems/${encodeURIComponent(p.problem_code)}?contestId=${contest.id}`}
                                  >
                                    Làm bài
                                  </Link>
                                </Button>
                              )}
                              {canManage && (
                                <Button
                                  type="button"
                                  size="sm"
                                  variant="destructive"
                                  className="h-7 px-2"
                                  onClick={() => void handleRemoveProblem(p.problem_id, p.problem_code)}
                                >
                                  <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                                </Button>
                              )}
                            </div>
                          </TableCell>
                        </TableRow>
                      ))
                    )}
                  </TableBody>
                </Table>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow className="bg-slate-50/70 hover:bg-slate-50/70">
                      <TableHead className="w-16 px-3 py-2 text-center text-xs">Hạng</TableHead>
                      <TableHead className="px-3 py-2 text-xs">Thí sinh</TableHead>
                      <TableHead className="w-24 px-3 py-2 text-right text-xs">Tổng điểm</TableHead>
                      <TableHead className="w-28 px-3 py-2 text-right text-xs">Penalty (p)</TableHead>
                      {(standings?.problem_labels ?? []).map((label) => (
                        <TableHead key={label} className="w-24 px-3 py-2 text-center font-mono text-xs">
                          {label}
                        </TableHead>
                      ))}
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {!standings || standings.standings.length === 0 ? (
                      <TableRow>
                        <TableCell
                          colSpan={4 + (standings?.problem_labels.length ?? 0)}
                          className="py-10 text-center text-sm text-slate-500"
                        >
                          Chưa có thí sinh hoặc bài nộp nào trong kỳ thi này.
                        </TableCell>
                      </TableRow>
                    ) : (
                      standings.standings.map((row) => (
                        <TableRow key={row.user_id} className="even:bg-slate-50/40">
                          <TableCell className="px-3 py-2.5 text-center font-mono text-xs font-bold tabular-nums">
                            #{row.rank}
                          </TableCell>
                          <TableCell className="px-3 py-2.5 text-sm font-medium text-slate-900">
                            {row.username}
                          </TableCell>
                          <TableCell className="px-3 py-2.5 text-right font-mono text-xs font-bold tabular-nums text-emerald-700">
                            {row.total_score}
                          </TableCell>
                          <TableCell className="px-3 py-2.5 text-right font-mono text-xs tabular-nums text-slate-600">
                            {row.penalty_minutes}
                          </TableCell>
                          {standings.problem_labels.map((label) => {
                            const cell = row.problems[label];
                            if (!cell || cell.status === 'NONE') {
                              return (
                                <TableCell key={label} className="px-3 py-2.5 text-center text-slate-300">
                                  —
                                </TableCell>
                              );
                            }
                            if (cell.status === 'AC') {
                              return (
                                <TableCell
                                  key={label}
                                  className="bg-[#ecfdf3] px-3 py-2 text-center font-mono text-xs tabular-nums text-[#15803d]"
                                >
                                  <div className="font-bold">
                                    +{cell.wrong_attempts > 0 ? cell.wrong_attempts : ''}
                                  </div>
                                  <div className="text-[10px]">{cell.time_minutes ?? 0}p</div>
                                </TableCell>
                              );
                            }
                            return (
                              <TableCell
                                key={label}
                                className="bg-[#fef2f2] px-3 py-2 text-center font-mono text-xs font-semibold tabular-nums text-[#dc2626]"
                              >
                                -{cell.wrong_attempts}
                              </TableCell>
                            );
                          })}
                        </TableRow>
                      ))
                    )}
                  </TableBody>
                </Table>
              </div>
            )}
          </div>
        </section>

        {/* RIGHT SIDEBAR: Countdown, Info, Admin Attach */}
        <aside className="space-y-4 lg:sticky lg:top-16">
          <div className="oj-panel overflow-hidden">
            <div className="oj-sidebox-title flex items-center gap-1.5">
              {isEnded ? (
                <Lock className="h-3.5 w-3.5 text-rose-500" aria-hidden="true" />
              ) : (
                <Clock className="h-3.5 w-3.5 text-emerald-600" aria-hidden="true" />
              )}
              <span>
                {isEnded
                  ? 'Đã khóa nộp bài'
                  : isUpcoming
                    ? 'Bắt đầu sau'
                    : 'Thời gian còn lại'}
              </span>
            </div>
            <div className="p-4 text-center">
              <div
                className={`font-mono text-3xl font-bold tabular-nums tracking-tight ${
                  isEnded
                    ? 'text-rose-600'
                    : isUpcoming
                      ? 'text-amber-600'
                      : 'text-emerald-600'
                }`}
              >
                {hours}:{minutes}:{seconds}
              </div>
              {!isEnded && !contest.is_registered && (
                <Button
                  type="button"
                  size="sm"
                  className="mt-3 h-8 w-full text-xs"
                  disabled={registering}
                  onClick={() => void handleRegister()}
                >
                  {registering ? 'Đang đăng ký...' : 'Đăng ký tham gia'}
                </Button>
              )}
            </div>
          </div>

          <div className="oj-panel overflow-hidden">
            <div className="oj-sidebox-title">Thông tin kỳ thi</div>
            <dl className="divide-y divide-slate-100 text-xs">
              <div className="flex items-center justify-between gap-2 px-3.5 py-2">
                <dt className="text-slate-500">Bắt đầu</dt>
                <dd className="font-mono tabular-nums text-slate-800">
                  {formatDateShortVi(contest.start_time)}
                </dd>
              </div>
              <div className="flex items-center justify-between gap-2 px-3.5 py-2">
                <dt className="text-slate-500">Kết thúc</dt>
                <dd className="font-mono tabular-nums text-slate-800">
                  {formatDateShortVi(contest.end_time)}
                </dd>
              </div>
              <div className="flex items-center justify-between gap-2 px-3.5 py-2">
                <dt className="text-slate-500">Thời lượng</dt>
                <dd className="font-mono tabular-nums text-slate-800">
                  {contest.duration_minutes} phút
                </dd>
              </div>
              <div className="flex items-center justify-between gap-2 px-3.5 py-2">
                <dt className="text-slate-500">Thí sinh</dt>
                <dd className="font-mono font-semibold tabular-nums text-slate-900">
                  {contest.participant_count}
                </dd>
              </div>
            </dl>
          </div>

          {ratingResult && (
            <div className="oj-panel overflow-hidden">
              <div className="oj-sidebox-title">
                Kết quả cập nhật Rating ({ratingResult.updated_count})
              </div>
              <div className="max-h-60 divide-y divide-slate-100 overflow-y-auto text-xs">
                {ratingResult.changes.map((ch) => (
                  <div
                    key={ch.user_id}
                    className="flex items-center justify-between gap-2 px-3.5 py-2"
                  >
                    <div className="min-w-0 truncate">
                      <span className="mr-1 font-mono text-slate-400">#{ch.rank}</span>
                      <Link
                        to={`/users/${ch.username}`}
                        className={`font-semibold hover:underline ${
                          getRatingTierMeta(ch.new_rating).textClass
                        }`}
                      >
                        {ch.username}
                      </Link>
                    </div>
                    <div className="shrink-0 font-mono">
                      <span className="text-slate-500">{ch.old_rating}→</span>
                      <span className={`font-bold ${getRatingTierMeta(ch.new_rating).textClass}`}>
                        {ch.new_rating}
                      </span>
                      <span
                        className={`ml-1 font-bold ${
                          ch.delta >= 0 ? 'text-emerald-600' : 'text-red-600'
                        }`}
                      >
                        ({ch.delta >= 0 ? `+${ch.delta}` : ch.delta})
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {canManage && isEnded && contest.is_rated !== false && (
            <div className="oj-panel overflow-hidden">
              <div className="oj-sidebox-title">Cập nhật Rating (Elo)</div>
              <div className="space-y-2 p-3.5 text-xs">
                {contest.rating_calculated_at && (
                  <p className="text-slate-500">
                    Đã tính lúc {formatDateShortVi(contest.rating_calculated_at)}
                  </p>
                )}
                <Button
                  type="button"
                  size="sm"
                  className="h-8 w-full bg-[#0f766e] text-xs text-white hover:bg-[#0d655e]"
                  disabled={calculatingRatings}
                  onClick={() => void handleCalculateRatings()}
                >
                  <Trophy className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>
                    {calculatingRatings
                      ? 'Đang tính Rating...'
                      : contest.rating_calculated_at
                        ? 'Tính lại Rating'
                        : 'Tính Rating kỳ thi'}
                  </span>
                </Button>
              </div>
            </div>
          )}

          {canManage && (
            <div className="oj-panel overflow-hidden">
              <div className="oj-sidebox-title">Gán bài tập vào kỳ thi</div>
              <form className="space-y-2.5 p-3.5" onSubmit={handleAttachProblem}>
                <div className="grid grid-cols-2 gap-2">
                  <div className="space-y-1">
                    <Label htmlFor="attach-label" className="text-[11px]">
                      Nhãn
                    </Label>
                    <Input
                      id="attach-label"
                      value={attachLabel}
                      onChange={(e) => setAttachLabel(e.target.value)}
                      className="h-8 font-mono text-xs"
                    />
                  </div>
                  <div className="space-y-1">
                    <Label htmlFor="attach-points" className="text-[11px]">
                      Điểm
                    </Label>
                    <Input
                      id="attach-points"
                      type="number"
                      min={1}
                      value={attachPoints}
                      onChange={(e) => setAttachPoints(e.target.value)}
                      className="h-8 font-mono text-xs"
                    />
                  </div>
                </div>
                <div className="space-y-1">
                  <Label htmlFor="attach-code" className="text-[11px]">
                    Mã bài tập
                  </Label>
                  <Input
                    id="attach-code"
                    placeholder="VD: APLUSB"
                    value={attachCode}
                    onChange={(e) => setAttachCode(e.target.value)}
                    className="h-8 font-mono text-xs"
                  />
                </div>
                <Button type="submit" size="sm" className="h-8 w-full text-xs" disabled={attaching}>
                  <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{attaching ? 'Đang gán...' : 'Gán bài'}</span>
                </Button>
              </form>
            </div>
          )}
        </aside>
      </div>
    </main>
  );
}
