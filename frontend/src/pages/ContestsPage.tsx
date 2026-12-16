import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Calendar, Clock, Trophy, Users, ArrowRight } from 'lucide-react';
import { TopBar } from '../components/TopBar';

type ContestStatus = 'RUNNING' | 'UPCOMING' | 'ENDED';

interface Contest {
  id: string;
  title: string;
  description: string;
  startTime: string;
  durationMinutes: number;
  problemCount: number;
  participants: number;
  status: ContestStatus;
}

const MOCK_CONTESTS: Contest[] = [
  {
    id: 'antoj-weekly-01',
    title: 'ANTOJ Weekly Contest #1 - Thuật toán cơ bản',
    description: 'Kỳ thi luyện tập cấu trúc dữ liệu và giải thuật dành cho sinh viên.',
    startTime: '16/12/2026 19:30',
    durationMinutes: 120,
    problemCount: 4,
    participants: 48,
    status: 'RUNNING',
  },
  {
    id: 'hue-icpc-warmup',
    title: 'Hue University ICPC Warm-up 2026',
    description: 'Thi thử theo thể thức ICPC tính điểm và thời gian phạt (Penalty).',
    startTime: '20/12/2026 08:00',
    durationMinutes: 180,
    problemCount: 6,
    participants: 92,
    status: 'UPCOMING',
  },
  {
    id: 'intro-cpp-contest',
    title: 'Kỳ thi Nhập môn Lập trình C++/Python',
    description: 'Tổng hợp các bài tập vòng lặp, mảng và xử lý chuỗi.',
    startTime: '10/12/2026 14:00',
    durationMinutes: 90,
    problemCount: 3,
    participants: 115,
    status: 'ENDED',
  },
];

export function ContestsPage() {
  const [filter, setFilter] = useState<'ALL' | ContestStatus>('ALL');
  const [registeredIds, setRegisteredIds] = useState<string[]>(['antoj-weekly-01']);

  const filteredContests = MOCK_CONTESTS.filter(
    (c) => filter === 'ALL' || c.status === filter
  );

  const handleRegister = (id: string) => {
    if (!registeredIds.includes(id)) {
      setRegisteredIds([...registeredIds, id]);
    }
  };

  const getStatusBadge = (status: ContestStatus) => {
    switch (status) {
      case 'RUNNING':
        return (
          <span className="px-2.5 py-1 text-xs font-medium rounded-full bg-emerald-500/15 text-emerald-500 border border-emerald-500/30">
            Đang diễn ra
          </span>
        );
      case 'UPCOMING':
        return (
          <span className="px-2.5 py-1 text-xs font-medium rounded-full bg-amber-500/15 text-amber-500 border border-amber-500/30">
            Sắp diễn ra
          </span>
        );
      case 'ENDED':
        return (
          <span className="px-2.5 py-1 text-xs font-medium rounded-full bg-zinc-500/15 text-zinc-400 border border-zinc-500/30">
            Đã kết thúc
          </span>
        );
    }
  };

  return (
    <div className="min-h-screen bg-background text-foreground">
      <TopBar />
      <main className="max-w-6xl mx-auto px-4 py-8">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-8">
          <div>
            <h1 className="text-2xl font-bold flex items-center gap-2">
              <Trophy className="w-6 h-6 text-amber-500" />
              Kỳ thi lập trình (Contests)
            </h1>
            <p className="text-sm text-muted-foreground mt-1">
              Tham gia tranh tài giải thuật và theo dõi thứ hạng trực tiếp
            </p>
          </div>

          <div className="flex gap-2 bg-muted p-1 rounded-lg">
            {[
              { key: 'ALL', label: 'Tất cả' },
              { key: 'RUNNING', label: 'Đang diễn ra' },
              { key: 'UPCOMING', label: 'Sắp diễn ra' },
              { key: 'ENDED', label: 'Đã kết thúc' },
            ].map((tab) => (
              <button
                key={tab.key}
                onClick={() => setFilter(tab.key as 'ALL' | ContestStatus)}
                className={`px-3 py-1.5 text-sm font-medium rounded-md transition ${
                  filter === tab.key
                    ? 'bg-background shadow text-foreground'
                    : 'text-muted-foreground hover:text-foreground'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        <div className="grid gap-4">
          {filteredContests.map((contest) => {
            const isRegistered = registeredIds.includes(contest.id);
            return (
              <div
                key={contest.id}
                className="p-5 rounded-xl border bg-card flex flex-col md:flex-row md:items-center justify-between gap-4 hover:border-primary/40 transition"
              >
                <div className="space-y-2">
                  <div className="flex items-center gap-3">
                    <Link
                      to={`/contests/${contest.id}`}
                      className="text-lg font-semibold hover:text-primary transition"
                    >
                      {contest.title}
                    </Link>
                    {getStatusBadge(contest.status)}
                  </div>
                  <p className="text-sm text-muted-foreground">{contest.description}</p>
                  <div className="flex flex-wrap items-center gap-4 text-xs text-muted-foreground pt-1">
                    <span className="flex items-center gap-1">
                      <Calendar className="w-3.5 h-3.5" /> Bắt đầu: {contest.startTime}
                    </span>
                    <span className="flex items-center gap-1">
                      <Clock className="w-3.5 h-3.5" /> Thời lượng: {contest.durationMinutes} phút
                    </span>
                    <span className="flex items-center gap-1">
                      <Users className="w-3.5 h-3.5" /> {contest.participants} thí sinh
                    </span>
                    <span>• {contest.problemCount} bài tập</span>
                  </div>
                </div>

                <div className="flex items-center gap-3 shrink-0">
                  {contest.status === 'UPCOMING' && !isRegistered && (
                    <button
                      onClick={() => handleRegister(contest.id)}
                      className="px-4 py-2 rounded-lg bg-primary text-primary-foreground text-sm font-medium hover:opacity-90 transition"
                    >
                      Đăng ký tham gia
                    </button>
                  )}
                  {isRegistered && contest.status !== 'ENDED' && (
                    <span className="text-xs font-medium text-emerald-500">✓ Đã đăng ký</span>
                  )}
                  <Link
                    to={`/contests/${contest.id}`}
                    className="px-4 py-2 rounded-lg border bg-secondary text-secondary-foreground text-sm font-medium flex items-center gap-1.5 hover:bg-secondary/80 transition"
                  >
                    Vào kỳ thi <ArrowRight className="w-4 h-4" />
                  </Link>
                </div>
              </div>
            );
          })}
        </div>
      </main>
    </div>
  );
}