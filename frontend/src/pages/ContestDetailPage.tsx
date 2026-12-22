import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, CheckCircle2, Clock, ListOrdered, Lock, Trophy, XCircle } from 'lucide-react';
import { MOCK_CONTESTS } from '../mocks/contestData';

export function ContestDetailPage() {
  const { contestId } = useParams();
  const contest = MOCK_CONTESTS.find((c) => c.id === contestId);

  const [activeTab, setActiveTab] = useState<'PROBLEMS' | 'STANDINGS'>('PROBLEMS');

  const getSecondsLeft = () => {
    if (!contest) return 0;
    const now = Date.now();
    if (contest.status === 'UPCOMING') {
      return Math.max(0, Math.floor((new Date(contest.startTime).getTime() - now) / 1000));
    }
    if (contest.status === 'RUNNING') {
      return Math.max(0, Math.floor((new Date(contest.endTime).getTime() - now) / 1000));
    }
    return 0;
  };

  const [secondsLeft, setSecondsLeft] = useState<number>(getSecondsLeft);

  useEffect(() => {
    const initial = getSecondsLeft();
    setSecondsLeft(initial);

    if (!contest || contest.status === 'ENDED' || initial <= 0) {
      return;
    }

    const timer = setInterval(() => {
      const remaining = getSecondsLeft();
      setSecondsLeft(remaining);
      if (remaining <= 0) {
        clearInterval(timer);
      }
    }, 1000);

    return () => clearInterval(timer);
  }, [contestId]);

  if (!contest) {
    return (
      <main className="max-w-5xl mx-auto px-4 py-16 text-center space-y-4">
        <h1 className="text-2xl font-bold">404 - Không tìm thấy kỳ thi</h1>
        <p className="text-sm text-muted-foreground">
          Mã kỳ thi <code>{contestId}</code> không tồn tại hoặc đã bị xóa.
        </p>
        <Link
          to="/contests"
          className="inline-flex items-center gap-1.5 text-primary hover:underline font-medium"
        >
          <ArrowLeft className="w-4 h-4" /> Quay lại danh sách kỳ thi
        </Link>
      </main>
    );
  }

  const isEnded = contest.status === 'ENDED' || (contest.status === 'RUNNING' && secondsLeft === 0);
  const isUpcoming = contest.status === 'UPCOMING';

  const hours = String(Math.floor(secondsLeft / 3600)).padStart(2, '0');
  const minutes = String(Math.floor((secondsLeft % 3600) / 60)).padStart(2, '0');
  const seconds = String(secondsLeft % 60).padStart(2, '0');

  return (
    <main className="max-w-5xl mx-auto px-4 py-8">
      <Link
        to="/contests"
        className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground mb-4"
      >
        <ArrowLeft className="w-4 h-4" /> Quay lại danh sách kỳ thi
      </Link>

      <div className="p-6 rounded-xl border bg-card flex flex-col md:flex-row md:items-center justify-between gap-4 mb-6">
        <div>
          <span className="text-xs uppercase tracking-wider text-primary font-semibold">
            Mã kỳ thi: {contest.id}
          </span>
          <h1 className="text-2xl font-bold mt-1">{contest.title}</h1>
          <p className="text-sm text-muted-foreground mt-1">{contest.description}</p>
        </div>

        <div className="px-5 py-3 rounded-xl border bg-muted/50 text-center shrink-0">
          <div className="text-xs text-muted-foreground flex items-center justify-center gap-1 mb-1">
            {isEnded ? (
              <Lock className="w-3.5 h-3.5 text-destructive" />
            ) : (
              <Clock className="w-3.5 h-3.5 text-emerald-500" />
            )}
            {isEnded
              ? 'Đã hết thời gian làm bài'
              : isUpcoming
              ? 'Bắt đầu sau'
              : 'Thời gian còn lại'}
          </div>
          <div
            className={`text-2xl font-mono font-bold ${
              isEnded ? 'text-destructive' : 'text-emerald-500'
            }`}
          >
            {hours}:{minutes}:{seconds}
          </div>
        </div>
      </div>

      <div className="flex gap-2 border-b mb-6">
        <button
          type="button"
          onClick={() => setActiveTab('PROBLEMS')}
          className={`px-4 py-2.5 text-sm font-medium border-b-2 transition flex items-center gap-2 ${
            activeTab === 'PROBLEMS'
              ? 'border-primary text-primary'
              : 'border-transparent text-muted-foreground hover:text-foreground'
          }`}
        >
          <ListOrdered className="w-4 h-4" /> Danh sách bài tập
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('STANDINGS')}
          className={`px-4 py-2.5 text-sm font-medium border-b-2 transition flex items-center gap-2 ${
            activeTab === 'STANDINGS'
              ? 'border-primary text-primary'
              : 'border-transparent text-muted-foreground hover:text-foreground'
          }`}
        >
          <Trophy className="w-4 h-4" /> Bảng xếp hạng (Leaderboard)
        </button>
      </div>

      {activeTab === 'PROBLEMS' && (
        <div className="rounded-xl border bg-card overflow-hidden">
          {contest.problems.length === 0 ? (
            <div className="p-8 text-center text-sm text-muted-foreground">
              {isUpcoming
                ? 'Danh sách bài tập sẽ được mở khi kỳ thi bắt đầu.'
                : 'Chưa có bài tập nào trong kỳ thi này.'}
            </div>
          ) : (
            <table className="w-full text-sm text-left">
              <thead className="bg-muted/60 text-muted-foreground border-b">
                <tr>
                  <th className="py-3 px-4 w-20">Mã</th>
                  <th className="py-3 px-4">Tên bài tập</th>
                  <th className="py-3 px-4 w-28">Điểm</th>
                  <th className="py-3 px-4 w-32">Đã giải</th>
                  <th className="py-3 px-4 w-32">Trạng thái</th>
                  <th className="py-3 px-4 w-32 text-right">Thao tác</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {contest.problems.map((prob) => (
                  <tr key={prob.code} className="hover:bg-muted/30">
                    <td className="py-3.5 px-4 font-bold">{prob.code}</td>
                    <td className="py-3.5 px-4 font-medium">{prob.title}</td>
                    <td className="py-3.5 px-4">{prob.points} đ</td>
                    <td className="py-3.5 px-4 text-muted-foreground">{prob.solvedCount}</td>
                    <td className="py-3.5 px-4">
                      {prob.myStatus === 'AC' && (
                        <span className="inline-flex items-center gap-1 text-emerald-500 font-medium">
                          <CheckCircle2 className="w-4 h-4" /> AC
                        </span>
                      )}
                      {prob.myStatus === 'WA' && (
                        <span className="inline-flex items-center gap-1 text-destructive font-medium">
                          <XCircle className="w-4 h-4" /> WA
                        </span>
                      )}
                      {!prob.myStatus && <span className="text-muted-foreground">—</span>}
                    </td>
                    <td className="py-3.5 px-4 text-right">
                      {isEnded || isUpcoming ? (
                        <span className="text-xs text-muted-foreground inline-flex items-center gap-1">
                          <Lock className="w-3.5 h-3.5" /> {isUpcoming ? 'Chưa mở' : 'Đã khóa'}
                        </span>
                      ) : (
                        <Link
                          to={`/problems/${prob.id}?contestId=${contest.id}`}
                          className="text-primary hover:underline font-medium"
                        >
                          Làm bài
                        </Link>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      )}

      {activeTab === 'STANDINGS' && (
        <div className="rounded-xl border bg-card overflow-x-auto">
          {contest.standings.length === 0 ? (
            <div className="p-8 text-center text-sm text-muted-foreground">
              Chưa có dữ liệu bảng xếp hạng cho kỳ thi này.
            </div>
          ) : (
            <table className="w-full text-sm text-center">
              <thead className="bg-muted/60 text-muted-foreground border-b">
                <tr>
                  <th className="py-3 px-4 w-16">Hạng</th>
                  <th className="py-3 px-4 text-left">Thí sinh</th>
                  <th className="py-3 px-4 w-28">Tổng điểm</th>
                  <th className="py-3 px-4 w-28">Penalty</th>
                  {contest.problems.map((p) => (
                    <th key={p.code} className="py-3 px-4 w-24">
                      Bài {p.code}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y">
                {contest.standings.map((row) => (
                  <tr key={row.username} className="hover:bg-muted/30">
                    <td className="py-3.5 px-4 font-bold">#{row.rank}</td>
                    <td className="py-3.5 px-4 text-left">
                      <div className="font-semibold">{row.fullName}</div>
                      <div className="text-xs text-muted-foreground">@{row.username}</div>
                    </td>
                    <td className="py-3.5 px-4 font-bold text-primary">{row.totalScore}</td>
                    <td className="py-3.5 px-4 text-muted-foreground">{row.penaltyMinutes}p</td>
                    {contest.problems.map((p) => {
                      const cell = row.problems[p.code];
                      if (!cell || cell.status === 'NONE') {
                        return (
                          <td key={p.code} className="py-3.5 px-4 text-muted-foreground">
                            -
                          </td>
                        );
                      }
                      if (cell.status === 'AC') {
                        return (
                          <td
                            key={p.code}
                            className="py-3.5 px-4 bg-emerald-500/10 text-emerald-500 font-medium"
                          >
                            +{cell.wrongAttempts > 0 ? cell.wrongAttempts : ''} ({cell.timeMinutes}p)
                          </td>
                        );
                      }
                      return (
                        <td
                          key={p.code}
                          className="py-3.5 px-4 bg-destructive/10 text-destructive font-medium"
                        >
                          -{cell.wrongAttempts}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      )}
    </main>
  );
}
