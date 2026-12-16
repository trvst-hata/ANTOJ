import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, CheckCircle2, Clock, ListOrdered, Lock, Trophy, XCircle } from 'lucide-react';
import { TopBar } from '../components/TopBar';

interface ContestProblem {
  code: string;
  id: string;
  title: string;
  points: number;
  solvedCount: number;
  myStatus?: 'AC' | 'WA' | null;
}

interface StandingRow {
  rank: number;
  username: string;
  fullName: string;
  totalScore: number;
  penaltyMinutes: number;
  problems: Record<string, { status: 'AC' | 'WA' | 'NONE'; wrongAttempts: number; timeMinutes?: number }>;
}

const CONTEST_PROBLEMS: ContestProblem[] = [
  { code: 'A', id: '1', title: 'Tổng hai số nguyên lớn', points: 100, solvedCount: 45, myStatus: 'AC' },
  { code: 'B', id: '2', title: 'Dãy con tăng dài nhất', points: 200, solvedCount: 28, myStatus: 'AC' },
  { code: 'C', id: '3', title: 'Đường đi ngắn nhất trên lưới', points: 300, solvedCount: 12, myStatus: 'WA' },
  { code: 'D', id: '4', title: 'Truy vấn cây phân đoạn', points: 400, solvedCount: 3, myStatus: null },
];

const STANDINGS: StandingRow[] = [
  {
    rank: 1,
    username: 'trvst_hata',
    fullName: 'Bùi Anh Tài',
    totalScore: 600,
    penaltyMinutes: 84,
    problems: {
      A: { status: 'AC', wrongAttempts: 0, timeMinutes: 8 },
      B: { status: 'AC', wrongAttempts: 1, timeMinutes: 25 },
      C: { status: 'AC', wrongAttempts: 0, timeMinutes: 51 },
      D: { status: 'NONE', wrongAttempts: 0 },
    },
  },
  {
    rank: 2,
    username: 'maianh_ngo',
    fullName: 'Ngô Mai Anh',
    totalScore: 300,
    penaltyMinutes: 42,
    problems: {
      A: { status: 'AC', wrongAttempts: 0, timeMinutes: 12 },
      B: { status: 'AC', wrongAttempts: 0, timeMinutes: 30 },
      C: { status: 'WA', wrongAttempts: 2 },
      D: { status: 'NONE', wrongAttempts: 0 },
    },
  },
  {
    rank: 3,
    username: 'nl_coder',
    fullName: 'Nguyễn Linh',
    totalScore: 300,
    penaltyMinutes: 65,
    problems: {
      A: { status: 'AC', wrongAttempts: 1, timeMinutes: 15 },
      B: { status: 'AC', wrongAttempts: 0, timeMinutes: 50 },
      C: { status: 'NONE', wrongAttempts: 0 },
      D: { status: 'NONE', wrongAttempts: 0 },
    },
  },
];

export function ContestDetailPage() {
  const { contestId } = useParams();
  const [activeTab, setActiveTab] = useState<'PROBLEMS' | 'STANDINGS'>('PROBLEMS');
  const [secondsLeft, setSecondsLeft] = useState(5420);

  useEffect(() => {
    const timer = setInterval(() => {
      setSecondsLeft((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  const isEnded = secondsLeft === 0;
  const hours = String(Math.floor(secondsLeft / 3600)).padStart(2, '0');
  const minutes = String(Math.floor((secondsLeft % 3600) / 60)).padStart(2, '0');
  const seconds = String(secondsLeft % 60).padStart(2, '0');

  return (
    <div className="min-h-screen bg-background text-foreground">
      <TopBar />
      <main className="max-w-6xl mx-auto px-4 py-8">
        <Link
          to="/contests"
          className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground mb-4"
        >
          <ArrowLeft className="w-4 h-4" /> Quay lại danh sách kỳ thi
        </Link>

        <div className="p-6 rounded-xl border bg-card flex flex-col md:flex-row md:items-center justify-between gap-4 mb-6">
          <div>
            <span className="text-xs uppercase tracking-wider text-primary font-semibold">
              Mã kỳ thi: {contestId}
            </span>
            <h1 className="text-2xl font-bold mt-1">
              ANTOJ Weekly Contest #1 - Thuật toán cơ bản
            </h1>
            <p className="text-sm text-muted-foreground mt-1">
              Hệ thống tự động khóa chức năng nộp bài khi đồng hồ về 00:00:00.
            </p>
          </div>

          <div className="px-5 py-3 rounded-xl border bg-muted/50 text-center shrink-0">
            <div className="text-xs text-muted-foreground flex items-center justify-center gap-1 mb-1">
              {isEnded ? (
                <Lock className="w-3.5 h-3.5 text-destructive" />
              ) : (
                <Clock className="w-3.5 h-3.5 text-emerald-500" />
              )}
              {isEnded ? 'Đã hết thời gian làm bài' : 'Thời gian còn lại'}
            </div>
            <div className={`text-2xl font-mono font-bold ${isEnded ? 'text-destructive' : 'text-emerald-500'}`}>
              {hours}:{minutes}:{seconds}
            </div>
          </div>
        </div>

        <div className="flex gap-2 border-b mb-6">
          <button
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
                {CONTEST_PROBLEMS.map((prob) => (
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
                      {isEnded ? (
                        <span className="text-xs text-muted-foreground inline-flex items-center gap-1">
                          <Lock className="w-3.5 h-3.5" /> Đã khóa
                        </span>
                      ) : (
                        <Link
                          to={`/problems/${prob.id}`}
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
          </div>
        )}

        {activeTab === 'STANDINGS' && (
          <div className="rounded-xl border bg-card overflow-x-auto">
            <table className="w-full text-sm text-center">
              <thead className="bg-muted/60 text-muted-foreground border-b">
                <tr>
                  <th className="py-3 px-4 w-16">Hạng</th>
                  <th className="py-3 px-4 text-left">Thí sinh</th>
                  <th className="py-3 px-4 w-28">Tổng điểm</th>
                  <th className="py-3 px-4 w-28">Penalty</th>
                  {CONTEST_PROBLEMS.map((p) => (
                    <th key={p.code} className="py-3 px-4 w-24">
                      Bài {p.code}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y">
                {STANDINGS.map((row) => (
                  <tr key={row.username} className="hover:bg-muted/30">
                    <td className="py-3.5 px-4 font-bold">#{row.rank}</td>
                    <td className="py-3.5 px-4 text-left">
                      <div className="font-semibold">{row.fullName}</div>
                      <div className="text-xs text-muted-foreground">@{row.username}</div>
                    </td>
                    <td className="py-3.5 px-4 font-bold text-primary">{row.totalScore}</td>
                    <td className="py-3.5 px-4 text-muted-foreground">{row.penaltyMinutes}p</td>
                    {CONTEST_PROBLEMS.map((p) => {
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
                          <td key={p.code} className="py-3.5 px-4 bg-emerald-500/10 text-emerald-500 font-medium">
                            +{cell.wrongAttempts > 0 ? cell.wrongAttempts : ''} ({cell.timeMinutes}p)
                          </td>
                        );
                      }
                      return (
                        <td key={p.code} className="py-3.5 px-4 bg-destructive/10 text-destructive font-medium">
                          -{cell.wrongAttempts}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </main>
    </div>
  );
}