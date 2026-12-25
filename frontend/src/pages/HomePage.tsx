import { Link } from 'react-router-dom';
import { ArrowRight, Bell, BookOpen, Code2, Trophy, Users } from 'lucide-react';
import { MOCK_ANNOUNCEMENTS, MOCK_STATS } from '../mocks/homeData';

export function HomePage() {
  return (
    <main className="max-w-5xl mx-auto px-4 py-8 space-y-8">
      {/* Banner chào mừng */}
      <section className="rounded-2xl border bg-card p-8 flex flex-col md:flex-row md:items-center justify-between gap-6">
        <div className="space-y-3 max-w-xl">
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-primary/10 text-primary">
            <img
              src="/ant-logo.png"
              alt="ANTOJ"
              className="h-5 w-5 object-contain"
            />
            ANT Online Judge
          </span>
          <h1 className="text-3xl font-bold tracking-tight">
            Luyện tập thuật toán & chinh phục các kỳ thi lập trình
          </h1>
          <p className="text-sm text-muted-foreground">
            Nền tảng chấm bài tự động trực tuyến dành cho sinh viên rèn luyện cấu trúc dữ liệu,
            giải thuật và tham gia thi đấu theo chuẩn ICPC.
          </p>
          <div className="flex flex-wrap gap-3 pt-2">
            <Link
              to="/problems"
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-primary text-primary-foreground text-sm font-medium hover:opacity-90"
            >
              <Code2 className="w-4 h-4" /> Làm bài tập ngay
            </Link>
            <Link
              to="/contests"
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border bg-secondary text-secondary-foreground text-sm font-medium hover:bg-secondary/80"
            >
              <Trophy className="w-4 h-4" /> Xem kỳ thi
            </Link>
            <Link
              to="/courses"
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-[#dfe3ea] bg-white text-slate-700 text-sm font-medium hover:bg-slate-50"
            >
              <BookOpen className="w-4 h-4 text-[#0f766e]" /> Khóa học & Quiz
            </Link>
            <Link
              to="/orgs"
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-[#dfe3ea] bg-white text-slate-700 text-sm font-medium hover:bg-slate-50"
            >
              <Users className="w-4 h-4 text-[#0f766e]" /> Nhóm
            </Link>
          </div>
        </div>
      </section>

      {/* Thống kê nhanh */}
      <section className="grid grid-cols-2 md:grid-cols-4 gap-4">
        {MOCK_STATS.map((stat) => (
          <div key={stat.label} className="p-5 rounded-xl border bg-card text-center">
            <div className="text-2xl font-bold text-primary">{stat.value}</div>
            <div className="text-xs text-muted-foreground mt-1">{stat.label}</div>
          </div>
        ))}
      </section>

      {/* Bảng tin thông báo */}
      <section className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-xl font-bold flex items-center gap-2">
            <Bell className="w-5 h-5 text-amber-500" /> Bảng tin & Thông báo
          </h2>
        </div>

        <div className="grid gap-3">
          {MOCK_ANNOUNCEMENTS.map((item) => (
            <article
              key={item.id}
              className="p-5 rounded-xl border bg-card flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:border-primary/40 transition"
            >
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <span className="text-[11px] font-semibold px-2 py-0.5 rounded bg-muted text-muted-foreground">
                    {item.tag}
                  </span>
                  <span className="text-xs text-muted-foreground">{item.createdAt}</span>
                </div>
                <h3 className="font-semibold">{item.title}</h3>
                <p className="text-sm text-muted-foreground">{item.content}</p>
              </div>
              <Link
                to="/contests"
                className="inline-flex items-center gap-1 text-sm font-medium text-primary hover:underline shrink-0"
              >
                Chi tiết <ArrowRight className="w-4 h-4" />
              </Link>
            </article>
          ))}
        </div>
      </section>
    </main>
  );
}
