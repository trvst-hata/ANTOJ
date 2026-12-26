import { useEffect, useState } from 'react';
import {
  ArrowRight,
  Award,
  Bell,
  BookOpen,
  Calendar,
  Code2,
  TrendingUp,
  Trophy,
  Users,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { MOCK_ANNOUNCEMENTS } from '@/mocks/homeData';
import { fetchHomeSummary } from '@/services/ratingService';
import type { HomeSummaryResponse } from '@/types/rating';
import { formatDateShortVi } from '@/utils/ojFormat';
import { getRatingTierMeta, RATING_TIERS } from '@/utils/ratingTier';

export function HomePage() {
  const [summary, setSummary] = useState<HomeSummaryResponse | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    fetchHomeSummary(controller.signal)
      .then((data) => {
        if (!controller.signal.aborted) {
          setSummary(data);
        }
      })
      .catch(() => {
        // Silently degrade to banner/announcements if summary fails
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      });
    return () => controller.abort();
  }, []);

  const myRating = summary?.my_rating ?? null;
  const myTier = myRating ? getRatingTierMeta(myRating.rating) : null;
  const latestHistory = summary?.my_recent_history[0] ?? null;

  return (
    <main className="mx-auto w-full max-w-7xl flex-1 space-y-5 px-4 py-6 sm:px-6">
      {/* Banner chào mừng */}
      <section className="rounded-xl border border-[#dfe3ea] bg-white p-6 sm:p-7">
        <div className="max-w-2xl space-y-3">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-[#1fa6a0]/30 bg-[#1fa6a0]/10 px-3 py-1 text-xs font-semibold text-[#0f766e]">
            <img
              src="/ant-logo.png"
              alt="ANTOJ"
              className="h-5 w-5 object-contain"
            />
            ANT Online Judge
          </span>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
            Luyện tập thuật toán &amp; chinh phục bảng xếp hạng Rating
          </h1>
          <p className="text-sm text-slate-600">
            Nền tảng chấm bài tự động trực tuyến dành cho sinh viên rèn luyện cấu trúc dữ liệu,
            giải thuật, tham gia kỳ thi ICPC/Rated và học theo nhóm.
          </p>
          <div className="flex flex-wrap gap-2.5 pt-1">
            <Link
              to="/problems"
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#0f766e] px-4 py-2 text-sm font-medium text-white hover:bg-[#0d655e]"
            >
              <Code2 className="h-4 w-4" /> Làm bài tập
            </Link>
            <Link
              to="/contests"
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#dfe3ea] bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              <Trophy className="h-4 w-4 text-amber-500" /> Kỳ thi
            </Link>
            <Link
              to="/courses"
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#dfe3ea] bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              <BookOpen className="h-4 w-4 text-[#0f766e]" /> Khóa học &amp; Quiz
            </Link>
            <Link
              to="/orgs"
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#dfe3ea] bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              <Users className="h-4 w-4 text-[#0f766e]" /> Nhóm
            </Link>
            <Link
              to="/ratings"
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#dfe3ea] bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              <TrendingUp className="h-4 w-4 text-[#0f766e]" /> Bảng xếp hạng
            </Link>
          </div>
        </div>
      </section>

      {/* Main 2-column dashboard */}
      <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-[minmax(0,1fr)_320px]">
        {/* LEFT COLUMN */}
        <div className="min-w-0 space-y-5">
          {/* 4 Real Platform Stats */}
          <section className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {[
              { label: 'Bài tập công khai', value: summary?.stats.total_problems ?? '—' },
              { label: 'Thành viên', value: summary?.stats.total_users ?? '—' },
              { label: 'Lượt nộp bài', value: summary?.stats.total_submissions ?? '—' },
              { label: 'Kỳ thi chung', value: summary?.stats.total_contests ?? '—' },
            ].map((stat) => (
              <div
                key={stat.label}
                className="rounded-lg border border-[#dfe3ea] bg-white p-4 text-center"
              >
                <div className="font-mono text-2xl font-bold text-[#0f766e]">
                  {stat.value}
                </div>
                <div className="mt-0.5 text-xs text-slate-500">{stat.label}</div>
              </div>
            ))}
          </section>

          {/* My Rating Card (when logged in) */}
          {myRating && myTier && (
            <section className="rounded-xl border border-[#1fa6a0]/40 bg-white p-5">
              <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                <div className="space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="inline-flex items-center gap-1 text-xs font-semibold uppercase tracking-wide text-[#0f766e]">
                      <Award className="h-4 w-4" /> Rating của bạn
                    </span>
                    <span
                      className={`rounded border px-2 py-0.5 text-[11px] font-semibold ${myTier.badgeClass}`}
                    >
                      {myTier.name}
                    </span>
                  </div>
                  <div className="flex flex-wrap items-baseline gap-3">
                    <span
                      className={`font-mono text-3xl font-bold ${myTier.textClass}`}
                    >
                      {myRating.rating}
                    </span>
                    {latestHistory && (
                      <span
                        className={`font-mono text-sm font-semibold ${
                          latestHistory.delta >= 0
                            ? 'text-emerald-600'
                            : 'text-red-600'
                        }`}
                      >
                        {latestHistory.delta >= 0
                          ? `+${latestHistory.delta}`
                          : latestHistory.delta}{' '}
                        <span className="font-sans text-xs font-normal text-slate-500">
                          gần nhất
                        </span>
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-slate-600">
                    Hạng <strong className="font-mono text-slate-900">#{myRating.rank}</strong>
                    {' · '}Cao nhất:{' '}
                    <strong className="font-mono text-slate-900">{myRating.max_rating}</strong>
                    {' · '}Đã giải:{' '}
                    <strong className="font-mono text-slate-900">{myRating.solved_count} bài</strong>
                    {' · '}Kỳ thi Rated:{' '}
                    <strong className="font-mono text-slate-900">{myRating.contests_rated}</strong>
                  </p>
                </div>

                <Link
                  to={`/users/${myRating.username}`}
                  className="inline-flex shrink-0 items-center gap-1.5 rounded-md bg-[#0f766e] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#0d655e]"
                >
                  Hồ sơ &amp; Biểu đồ <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </div>
            </section>
          )}

          {/* Recent Contests */}
          <section className="oj-panel overflow-hidden">
            <div className="flex items-center justify-between border-b border-[#dfe3ea] bg-[#f8fafc] px-4 py-2.5">
              <h2 className="flex items-center gap-1.5 text-sm font-semibold text-slate-900">
                <Trophy className="h-4 w-4 text-amber-500" /> Kỳ thi gần đây
              </h2>
              <Link
                to="/contests"
                className="text-xs font-medium text-[#0f766e] hover:underline"
              >
                Xem tất cả →
              </Link>
            </div>
            {loading && !summary ? (
              <div className="h-28 animate-pulse bg-slate-50" />
            ) : !summary || summary.recent_contests.length === 0 ? (
              <p className="px-4 py-6 text-center text-xs text-slate-500">
                Chưa có kỳ thi nào.
              </p>
            ) : (
              <div className="divide-y divide-slate-100">
                {summary.recent_contests.map((c) => (
                  <div
                    key={c.id}
                    className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 hover:bg-slate-50/70"
                  >
                    <div className="min-w-0 space-y-0.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <Link
                          to={`/contests/${c.id}`}
                          className="truncate text-sm font-semibold text-slate-900 hover:text-[#0f766e]"
                        >
                          {c.title}
                        </Link>
                        {c.is_rated !== false && (
                          <span className="rounded border border-[#1fa6a0]/40 bg-[#1fa6a0]/10 px-1.5 py-0.5 text-[10px] font-semibold text-[#0f766e]">
                            Rated
                          </span>
                        )}
                      </div>
                      <p className="flex flex-wrap items-center gap-3 font-mono text-[11px] text-slate-500">
                        <span className="inline-flex items-center gap-1">
                          <Calendar className="h-3 w-3" />
                          {formatDateShortVi(c.start_time)}
                        </span>
                        <span>{c.problem_count} bài</span>
                        <span>{c.participant_count} thí sinh</span>
                      </p>
                    </div>
                    <Link
                      to={`/contests/${c.id}`}
                      className="text-xs font-medium text-[#0f766e] hover:underline"
                    >
                      Chi tiết →
                    </Link>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* Bảng tin & Thông báo */}
          <section className="space-y-3">
            <h2 className="flex items-center gap-2 text-base font-bold text-slate-900">
              <Bell className="h-4 w-4 text-amber-500" /> Bảng tin &amp; Thông báo
            </h2>
            <div className="grid gap-3">
              {MOCK_ANNOUNCEMENTS.map((item) => (
                <article
                  key={item.id}
                  className="flex flex-col justify-between gap-3 rounded-lg border border-[#dfe3ea] bg-white p-4 hover:border-[#1fa6a0]/60 sm:flex-row sm:items-center"
                >
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <span className="rounded bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-600">
                        {item.tag}
                      </span>
                      <span className="text-xs text-slate-500">{item.createdAt}</span>
                    </div>
                    <h3 className="text-sm font-semibold text-slate-900">
                      {item.title}
                    </h3>
                    <p className="text-xs text-slate-600">{item.content}</p>
                  </div>
                  <Link
                    to="/contests"
                    className="inline-flex shrink-0 items-center gap-1 text-xs font-medium text-[#0f766e] hover:underline"
                  >
                    Chi tiết <ArrowRight className="h-3.5 w-3.5" />
                  </Link>
                </article>
              ))}
            </div>
          </section>
        </div>

        {/* RIGHT STICKY SIDEBAR: TOP RATING + TIER LEGEND */}
        <aside className="space-y-4 lg:sticky lg:top-16">
          <div className="oj-panel overflow-hidden">
            <div className="oj-sidebox-title flex items-center justify-between">
              <span className="inline-flex items-center gap-1.5">
                <Trophy className="h-4 w-4 text-amber-500" />
                <span>Top Rating</span>
              </span>
              <span className="text-[11px] font-normal text-slate-500">Top 10</span>
            </div>

            {loading && !summary ? (
              <div className="h-48 animate-pulse bg-slate-50" />
            ) : !summary || summary.top_rated.length === 0 ? (
              <p className="px-4 py-6 text-center text-xs text-slate-500">
                Chưa có dữ liệu xếp hạng.
              </p>
            ) : (
              <div className="divide-y divide-slate-100">
                {summary.top_rated.map((u) => {
                  const tier = getRatingTierMeta(u.rating);
                  return (
                    <div
                      key={u.user_id}
                      className="flex items-center justify-between gap-2 px-3.5 py-2.5 text-xs hover:bg-slate-50"
                    >
                      <div className="flex min-w-0 items-center gap-2">
                        <span
                          className={`w-6 shrink-0 font-mono font-bold ${
                            u.rank === 1
                              ? 'text-amber-500'
                              : u.rank === 2
                                ? 'text-slate-400'
                                : u.rank === 3
                                  ? 'text-amber-700'
                                  : 'text-slate-500'
                          }`}
                        >
                          #{u.rank}
                        </span>
                        <div className="min-w-0">
                          <Link
                            to={`/users/${u.username}`}
                            className={`block truncate font-semibold hover:underline ${tier.textClass}`}
                          >
                            {u.username}
                          </Link>
                          <span className="text-[10px] text-slate-400">
                            {u.solved_count} AC · {u.contests_rated} thi
                          </span>
                        </div>
                      </div>
                      <span
                        className={`shrink-0 font-mono text-sm font-bold tabular-nums ${tier.textClass}`}
                      >
                        {u.rating}
                      </span>
                    </div>
                  );
                })}
              </div>
            )}

            <div className="border-t border-slate-100 bg-slate-50/60 px-3.5 py-2 text-center">
              <Link
                to="/ratings"
                className="text-xs font-medium text-[#0f766e] hover:underline"
              >
                Xem bảng xếp hạng đầy đủ →
              </Link>
            </div>
          </div>

          <div className="oj-panel overflow-hidden">
            <div className="oj-sidebox-title">Thang điểm Rating</div>
            <div className="divide-y divide-slate-100 text-xs">
              {RATING_TIERS.map((t) => (
                <div
                  key={t.name}
                  className="flex items-center justify-between px-3.5 py-2"
                >
                  <span className={`font-semibold ${t.textClass}`}>{t.name}</span>
                  <span className="font-mono text-[11px] text-slate-500">
                    {t.range}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </aside>
      </div>
    </main>
  );
}
