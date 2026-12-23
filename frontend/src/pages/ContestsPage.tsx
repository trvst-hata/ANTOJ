import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { ArrowRight, Calendar, Clock, Plus, RotateCw, Trophy, Users } from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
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
  const [contests, setContests] = useState<ContestSummary[]>([]);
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
  const [creating, setCreating] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const loadContests = useCallback(
    async (signal: AbortSignal) => {
      setLoading(true);
      setErrorMessage(null);
      try {
        const res = await fetchContests(filter, signal);
        if (signal.aborted) return;
        setContests(res.items);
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
    [filter],
  );

  useEffect(() => {
    const controller = new AbortController();
    void loadContests(controller.signal);
    return () => controller.abort();
  }, [loadContests, refreshNonce]);

  async function handleRegister(contestId: number) {
    if (!isAuthenticated) {
      navigate('/login');
      return;
    }
    setRegisteringId(contestId);
    setErrorMessage(null);
    setFeedbackMessage(null);
    try {
      const res = await registerContest(contestId);
      setFeedbackMessage(res.message);
      setContests((prev) =>
        prev.map((c) =>
          c.id === contestId
            ? { ...c, is_registered: true, participant_count: c.participant_count + 1 }
            : c,
        ),
      );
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
      });
      setTitle('');
      setDescription('');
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
        return <Badge variant="success">Đang diễn ra</Badge>;
      case 'UPCOMING':
        return <Badge variant="warning">Sắp diễn ra</Badge>;
      case 'ENDED':
        return <Badge variant="secondary">Đã kết thúc</Badge>;
    }
  };

  const formatDate = (iso: string) =>
    new Date(iso).toLocaleString('vi-VN', {
      hour: '2-digit',
      minute: '2-digit',
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
    });

  return (
    <main className="mx-auto w-full max-w-5xl flex-1 space-y-6 px-4 py-8 sm:px-6">
      <div className="flex flex-col justify-between gap-4 md:flex-row md:items-center">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-bold text-slate-900">
            <Trophy className="h-6 w-6 text-amber-500" aria-hidden="true" />
            Kỳ thi lập trình (Contests)
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Tham gia tranh tài giải thuật và theo dõi bảng xếp hạng ICPC trực tiếp
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex gap-1 rounded-lg bg-slate-100 p-1">
            {(
              [
                { key: 'ALL', label: 'Tất cả' },
                { key: 'RUNNING', label: 'Đang diễn ra' },
                { key: 'UPCOMING', label: 'Sắp diễn ra' },
                { key: 'ENDED', label: 'Đã kết thúc' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.key}
                type="button"
                onClick={() => setFilter(tab.key)}
                className={`rounded-md px-3 py-1.5 text-sm font-medium transition ${
                  filter === tab.key
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => setRefreshNonce((n) => n + 1)}
            disabled={loading}
          >
            <RotateCw className="h-3.5 w-3.5" aria-hidden="true" />
          </Button>
          {canManage && (
            <Button
              type="button"
              size="sm"
              onClick={() => setIsCreateOpen((v) => !v)}
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              <span>Tạo kỳ thi</span>
            </Button>
          )}
        </div>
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
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-lg">Tạo kỳ thi lập trình mới</CardTitle>
          </CardHeader>
          <CardContent>
            <form className="grid gap-4" onSubmit={handleCreateContest}>
              {formError && (
                <Alert variant="destructive">
                  <AlertDescription>{formError}</AlertDescription>
                </Alert>
              )}
              <div className="space-y-1.5">
                <Label htmlFor="contest-title">Tên kỳ thi *</Label>
                <Input
                  id="contest-title"
                  placeholder="VD: ANTOJ Weekly Contest #1"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="contest-desc">Mô tả</Label>
                <Textarea
                  id="contest-desc"
                  rows={3}
                  placeholder="Thể lệ, đối tượng tham gia..."
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                />
              </div>
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="contest-start">Thời gian bắt đầu *</Label>
                  <Input
                    id="contest-start"
                    type="datetime-local"
                    value={startTime}
                    onChange={(e) => setStartTime(e.target.value)}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="contest-end">Thời gian kết thúc *</Label>
                  <Input
                    id="contest-end"
                    type="datetime-local"
                    value={endTime}
                    onChange={(e) => setEndTime(e.target.value)}
                  />
                </div>
              </div>
              <div className="flex justify-end gap-2">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setIsCreateOpen(false)}
                  disabled={creating}
                >
                  Hủy
                </Button>
                <Button type="submit" disabled={creating}>
                  {creating ? 'Đang tạo...' : 'Lưu kỳ thi'}
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>
      )}

      {loading ? (
        <Card>
          <CardContent className="py-10 text-center text-sm text-slate-500">
            Đang tải danh sách kỳ thi...
          </CardContent>
        </Card>
      ) : contests.length === 0 ? (
        <Card>
          <CardContent className="py-10 text-center text-sm text-slate-500">
            Không có kỳ thi nào trong mục này.
          </CardContent>
        </Card>
      ) : (
        <div className="grid gap-4">
          {contests.map((contest) => (
            <Card key={contest.id} className="transition hover:border-[#1fa6a0]/40">
              <CardContent className="flex flex-col justify-between gap-4 p-5 md:flex-row md:items-center">
                <div className="space-y-2">
                  <div className="flex flex-wrap items-center gap-2.5">
                    <Link
                      to={`/contests/${contest.id}`}
                      className="text-lg font-semibold text-slate-900 transition hover:text-[#1fa6a0]"
                    >
                      {contest.title}
                    </Link>
                    {getStatusBadge(contest.status)}
                  </div>
                  {contest.description && (
                    <p className="text-sm text-slate-600">{contest.description}</p>
                  )}
                  <div className="flex flex-wrap items-center gap-4 pt-1 text-xs text-slate-500">
                    <span className="flex items-center gap-1">
                      <Calendar className="h-3.5 w-3.5" aria-hidden="true" />
                      Bắt đầu: {formatDate(contest.start_time)}
                    </span>
                    <span className="flex items-center gap-1">
                      <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                      Thời lượng: {contest.duration_minutes} phút
                    </span>
                    <span className="flex items-center gap-1">
                      <Users className="h-3.5 w-3.5" aria-hidden="true" />
                      {contest.participant_count} thí sinh
                    </span>
                    <span>{contest.problem_count} bài tập</span>
                  </div>
                </div>

                <div className="flex shrink-0 items-center gap-2">
                  {contest.status !== 'ENDED' &&
                    (contest.is_registered ? (
                      <Badge variant="success">Đã đăng ký</Badge>
                    ) : (
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        disabled={registeringId === contest.id}
                        onClick={() => void handleRegister(contest.id)}
                      >
                        {registeringId === contest.id ? 'Đang đăng ký...' : 'Đăng ký'}
                      </Button>
                    ))}
                  <Button asChild size="sm">
                    <Link to={`/contests/${contest.id}`}>
                      <span>Vào kỳ thi</span>
                      <ArrowRight className="ml-1 h-3.5 w-3.5" aria-hidden="true" />
                    </Link>
                  </Button>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </main>
  );
}
