import { Link, useParams } from 'react-router-dom';
import { Award, CheckCircle2, Code2, Trophy, User } from 'lucide-react';
import { MOCK_USERS } from '../mocks/userProfileData';

export function UserProfilePage() {
  const { username } = useParams();
  const user = MOCK_USERS.find((u) => u.username === username);

  if (!user) {
    return (
      <main className="max-w-5xl mx-auto px-4 py-16 text-center space-y-3">
        <h1 className="text-2xl font-bold">Không tìm thấy người dùng</h1>
        <p className="text-sm text-muted-foreground">
          Tài khoản <code>@{username}</code> không tồn tại.
        </p>
        <Link to="/" className="text-primary hover:underline text-sm font-medium">
          Quay về trang chủ
        </Link>
      </main>
    );
  }

  return (
    <main className="max-w-5xl mx-auto px-4 py-8 space-y-6">
      {/* Header hồ sơ */}
      <div className="p-6 rounded-2xl border bg-card flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <div className="w-16 h-16 rounded-full bg-primary/15 text-primary flex items-center justify-center">
            <User className="w-8 h-8" />
          </div>
          <div>
            <h1 className="text-2xl font-bold">{user.fullName}</h1>
            <p className="text-sm text-muted-foreground">
              @{user.username} • {user.role} • Tham gia {user.joinedAt}
            </p>
          </div>
        </div>
        <div className="px-4 py-2 rounded-xl bg-amber-500/15 text-amber-600 text-center">
          <div className="text-xs font-medium">Rating</div>
          <div className="text-xl font-bold">{user.rating}</div>
        </div>
      </div>

      {/* Thống kê */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="p-5 rounded-xl border bg-card flex items-center gap-3">
          <Trophy className="w-6 h-6 text-amber-500" />
          <div>
            <div className="text-xs text-muted-foreground">Thứ hạng</div>
            <div className="text-lg font-bold">#{user.rank}</div>
          </div>
        </div>
        <div className="p-5 rounded-xl border bg-card flex items-center gap-3">
          <CheckCircle2 className="w-6 h-6 text-emerald-500" />
          <div>
            <div className="text-xs text-muted-foreground">Bài đã giải (AC)</div>
            <div className="text-lg font-bold">{user.solvedCount}</div>
          </div>
        </div>
        <div className="p-5 rounded-xl border bg-card flex items-center gap-3">
          <Code2 className="w-6 h-6 text-primary" />
          <div>
            <div className="text-xs text-muted-foreground">Tổng lượt nộp</div>
            <div className="text-lg font-bold">{user.submissionsCount}</div>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {/* Bài vừa giải */}
        <section className="p-5 rounded-xl border bg-card space-y-3">
          <h2 className="font-bold flex items-center gap-2">
            <Award className="w-5 h-5 text-emerald-500" /> Bài tập đã giải gần đây
          </h2>
          <div className="divide-y">
            {user.recentAccepted.map((prob) => (
              <div key={prob.id} className="py-2.5 flex items-center justify-between text-sm">
                <Link to={`/problems/${prob.id}`} className="font-medium hover:text-primary">
                  {prob.title}
                </Link>
                <span className="text-xs text-muted-foreground">{prob.date}</span>
              </div>
            ))}
          </div>
        </section>

        {/* Bảng xếp hạng tổng */}
        <section className="p-5 rounded-xl border bg-card space-y-3">
          <h2 className="font-bold flex items-center gap-2">
            <Trophy className="w-5 h-5 text-amber-500" /> Bảng xếp hạng top
          </h2>
          <div className="divide-y">
            {[...MOCK_USERS].sort((a, b) => a.rank - b.rank).map((u) => (
              <div key={u.username} className="py-2.5 flex items-center justify-between text-sm">
                <div className="flex items-center gap-2">
                  <span className="font-bold w-6">#{u.rank}</span>
                  <Link to={`/users/${u.username}`} className="font-medium hover:text-primary">
                    {u.fullName}
                  </Link>
                </div>
                <span className="font-semibold text-primary">{u.rating}</span>
              </div>
            ))}
          </div>
        </section>
      </div>
    </main>
  );
}
