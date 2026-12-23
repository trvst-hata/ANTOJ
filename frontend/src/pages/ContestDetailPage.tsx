import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  Clock,
  ListOrdered,
  Lock,
  Plus,
  Trash2,
  Trophy,
  XCircle,
} from 'lucide-react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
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
} from '@/services/contestService';
import type { ContestDetail, ContestStandingsResponse } from '@/types/contest';

export function ContestDetailPage() {
  const { contestId } = useParams();
  const navigate = useNavigate();
  const { status: authStatus, user } = useAuth();
  const isAuthenticated = authStatus === 'authenticated';
  const canManage =
    user?.role === 'SETTER' ||
    user?.role === 'ADMIN' ||
    user?.role === 'SUPER_ADMIN';

  const [contest, setContest] = useState<ContestDetail | null>(null);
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
    if (!contest) {
      setSecondsLeft(0);
      return;
    }

    const computeRemaining = () => {
      const now = Date.now();
      if (contest.status === 'UPCOMING') {
        return Math.max(0, Math.floor((new Date(contest.start_time).getTime() - now) / 1000));
      }
      if (contest.status === 'RUNNING') {
        return Math.max(0, Math.floor((new Date(contest.end_time).getTime() - now) / 1000));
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

  async function handleRegister() {
    if (!contest) return;
    if (!isAuthenticated) {
      navigate('/login');
      return;
    }
    setRegistering(true);
    setErrorMessage(null);
    setFeedbackMessage(null);
    try {
      const res = await registerContest(contest.id);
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
      <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-12 text-center text-sm text-slate-500">
        Đang tải thông tin kỳ thi...
      </main>
    );
  }

  if (!contest) {
    return (
      <main className="mx-auto w-full max-w-5xl flex-1 space-y-4 px-4 py-16 text-center">
        <h1 className="text-2xl font-bold text-slate-900">Không tìm thấy kỳ thi</h1>
        <p className="text-sm text-slate-600">
          {errorMessage ?? `Mã kỳ thi ${contestId} không tồn tại hoặc đã bị xóa.`}
        </p>
        <Link
          to="/contests"
          className="inline-flex items-center gap-1.5 font-medium text-[#1fa6a0] hover:underline"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          Quay lại danh sách kỳ thi
        </Link>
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
    <main className="mx-auto w-full max-w-5xl flex-1 space-y-6 px-4 py-8 sm:px-6">
      <Link
        to="/contests"
        className="inline-flex items-center gap-1.5 text-sm text-slate-600 hover:text-slate-900"
      >
        <ArrowLeft className="h-4 w-4" aria-hidden="true" />
        Quay lại danh sách kỳ thi
      </Link>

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

      <Card>
        <CardContent className="flex flex-col justify-between gap-4 p-6 md:flex-row md:items-center">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-mono text-xs font-semibold uppercase tracking-wider text-[#1fa6a0]">
                Contest #{contest.id}
              </span>
              {contest.is_registered ? (
                <Badge variant="success">Đã đăng ký</Badge>
              ) : (
                !isEnded && (
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={registering}
                    onClick={() => void handleRegister()}
                  >
                    {registering ? 'Đang đăng ký...' : 'Đăng ký tham gia'}
                  </Button>
                )
              )}
            </div>
            <h1 className="text-2xl font-bold text-slate-900">{contest.title}</h1>
            {contest.description && (
              <p className="text-sm text-slate-600">{contest.description}</p>
            )}
          </div>

          <div className="shrink-0 rounded-xl border border-slate-200 bg-slate-50 px-5 py-3 text-center">
            <div className="mb-1 flex items-center justify-center gap-1 text-xs text-slate-500">
              {isEnded ? (
                <Lock className="h-3.5 w-3.5 text-rose-500" aria-hidden="true" />
              ) : (
                <Clock className="h-3.5 w-3.5 text-emerald-600" aria-hidden="true" />
              )}
              {isEnded
                ? 'Đã khóa nộp bài'
                : isUpcoming
                  ? 'Bắt đầu sau'
                  : 'Thời gian còn lại'}
            </div>
            <div
              className={`font-mono text-2xl font-bold tabular-nums ${
                isEnded ? 'text-rose-600' : 'text-emerald-600'
              }`}
            >
              {hours}:{minutes}:{seconds}
            </div>
          </div>
        </CardContent>
      </Card>

      <div className="flex gap-2 border-b border-slate-200">
        <button
          type="button"
          onClick={() => setActiveTab('PROBLEMS')}
          className={`flex items-center gap-2 border-b-2 px-4 py-2.5 text-sm font-medium transition ${
            activeTab === 'PROBLEMS'
              ? 'border-[#1fa6a0] text-[#1fa6a0]'
              : 'border-transparent text-slate-600 hover:text-slate-900'
          }`}
        >
          <ListOrdered className="h-4 w-4" aria-hidden="true" />
          Danh sách bài tập ({contest.problems.length})
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('STANDINGS')}
          className={`flex items-center gap-2 border-b-2 px-4 py-2.5 text-sm font-medium transition ${
            activeTab === 'STANDINGS'
              ? 'border-[#1fa6a0] text-[#1fa6a0]'
              : 'border-transparent text-slate-600 hover:text-slate-900'
          }`}
        >
          <Trophy className="h-4 w-4" aria-hidden="true" />
          Bảng xếp hạng ({standings?.standings.length ?? 0})
        </button>
      </div>

      {activeTab === 'PROBLEMS' ? (
        <div className="space-y-4">
          {canManage && (
            <Card>
              <CardHeader className="pb-3">
                <CardTitle className="text-base">Gán bài tập vào kỳ thi</CardTitle>
              </CardHeader>
              <CardContent>
                <form
                  className="grid gap-3 sm:grid-cols-4 sm:items-end"
                  onSubmit={handleAttachProblem}
                >
                  <div className="space-y-1">
                    <Label htmlFor="attach-label">Nhãn (A, B, C...)</Label>
                    <Input
                      id="attach-label"
                      value={attachLabel}
                      onChange={(e) => setAttachLabel(e.target.value)}
                    />
                  </div>
                  <div className="space-y-1">
                    <Label htmlFor="attach-code">Mã bài tập</Label>
                    <Input
                      id="attach-code"
                      placeholder="VD: APLUSB"
                      value={attachCode}
                      onChange={(e) => setAttachCode(e.target.value)}
                    />
                  </div>
                  <div className="space-y-1">
                    <Label htmlFor="attach-points">Điểm</Label>
                    <Input
                      id="attach-points"
                      type="number"
                      min={1}
                      value={attachPoints}
                      onChange={(e) => setAttachPoints(e.target.value)}
                    />
                  </div>
                  <Button type="submit" disabled={attaching}>
                    <Plus className="h-4 w-4" aria-hidden="true" />
                    <span>{attaching ? 'Đang gán...' : 'Gán bài'}</span>
                  </Button>
                </form>
              </CardContent>
            </Card>
          )}

          <Card>
            <CardContent className="p-0">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="w-20">Nhãn</TableHead>
                    <TableHead>Bài tập</TableHead>
                    <TableHead className="w-24 text-right">Điểm</TableHead>
                    <TableHead className="w-28 text-right">Đã giải</TableHead>
                    <TableHead className="w-28 text-center">Trạng thái</TableHead>
                    <TableHead className="w-40 text-right">Thao tác</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {contest.problems.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={6} className="py-8 text-center text-sm text-slate-500">
                        Chưa có bài tập nào được gán vào kỳ thi này.
                      </TableCell>
                    </TableRow>
                  ) : (
                    contest.problems.map((p) => (
                      <TableRow key={p.id}>
                        <TableCell className="font-mono font-bold text-[#1fa6a0]">
                          {p.label}
                        </TableCell>
                        <TableCell>
                          <div className="font-medium text-slate-900">{p.title}</div>
                          <div className="font-mono text-xs text-slate-500">{p.problem_code}</div>
                        </TableCell>
                        <TableCell className="text-right font-mono">{p.points}</TableCell>
                        <TableCell className="text-right font-mono">{p.solved_count}</TableCell>
                        <TableCell className="text-center">
                          {p.my_status === 'AC' ? (
                            <CheckCircle2 className="mx-auto h-4 w-4 text-emerald-600" aria-label="AC" />
                          ) : p.my_status === 'WA' ? (
                            <XCircle className="mx-auto h-4 w-4 text-rose-500" aria-label="WA" />
                          ) : (
                            <span className="text-slate-300">—</span>
                          )}
                        </TableCell>
                        <TableCell className="text-right">
                          <div className="flex items-center justify-end gap-1.5">
                            {isEnded || isUpcoming ? (
                              <Badge variant="secondary">
                                <Lock className="mr-1 h-3 w-3" aria-hidden="true" />
                                {isUpcoming ? 'Chưa mở' : 'Đã khóa'}
                              </Badge>
                            ) : (
                              <Button asChild size="sm" variant="outline">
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
            </CardContent>
          </Card>
        </div>
      ) : (
        <Card>
          <CardContent className="overflow-x-auto p-0">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="w-16 text-center">Hạng</TableHead>
                  <TableHead>Thí sinh</TableHead>
                  <TableHead className="w-24 text-right">Tổng điểm</TableHead>
                  <TableHead className="w-28 text-right">Penalty (p)</TableHead>
                  {(standings?.problem_labels ?? []).map((label) => (
                    <TableHead key={label} className="w-24 text-center font-mono">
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
                      className="py-8 text-center text-sm text-slate-500"
                    >
                      Chưa có thí sinh hoặc bài nộp nào trong kỳ thi này.
                    </TableCell>
                  </TableRow>
                ) : (
                  standings.standings.map((row) => (
                    <TableRow key={row.user_id}>
                      <TableCell className="text-center font-mono font-bold">
                        #{row.rank}
                      </TableCell>
                      <TableCell className="font-medium text-slate-900">
                        {row.username}
                      </TableCell>
                      <TableCell className="text-right font-mono font-semibold text-emerald-700">
                        {row.total_score}
                      </TableCell>
                      <TableCell className="text-right font-mono text-slate-600">
                        {row.penalty_minutes}
                      </TableCell>
                      {standings.problem_labels.map((label) => {
                        const cell = row.problems[label];
                        if (!cell || cell.status === 'NONE') {
                          return (
                            <TableCell key={label} className="text-center text-slate-300">
                              —
                            </TableCell>
                          );
                        }
                        if (cell.status === 'AC') {
                          return (
                            <TableCell key={label} className="text-center font-mono text-xs text-emerald-700">
                              <div className="font-bold">
                                +{cell.wrong_attempts > 0 ? cell.wrong_attempts : ''}
                              </div>
                              <div>{cell.time_minutes ?? 0}p</div>
                            </TableCell>
                          );
                        }
                        return (
                          <TableCell key={label} className="text-center font-mono text-xs font-semibold text-rose-600">
                            -{cell.wrong_attempts}
                          </TableCell>
                        );
                      })}
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      )}
    </main>
  );
}
