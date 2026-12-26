import { useEffect, useState } from 'react';
import { Award, CheckCircle2, Code2, TrendingUp, Trophy, User } from 'lucide-react';
import { Link, useParams } from 'react-router-dom';
import { RatingChart } from '@/components/RatingChart';
import { fetchUserProfile } from '@/services/ratingService';
import type { UserProfileResponse } from '@/types/rating';
import { getRatingTierMeta } from '@/utils/ratingTier';

export function UserProfilePage() {
  const { username } = useParams<{ username: string }>();
  const [profile, setProfile] = useState<UserProfileResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!username) return;
    const controller = new AbortController();
    setLoading(true);
    setError(null);
    fetchUserProfile(username, controller.signal)
      .then((data) => {
        if (!controller.signal.aborted) setProfile(data);
      })
      .catch((err) => {
        if ((err as { code?: string }).code === 'ABORTED') return;
        setProfile(null);
        setError(
          err instanceof Error ? err.message : 'Không tìm thấy người dùng.',
        );
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [username]);

  if (loading) {
    return (
      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-8 sm:px-6">
        <div className="h-44 animate-pulse rounded-xl border border-[#dfe3ea] bg-white" />
      </main>
    );
  }

  if (!profile) {
    return (
      <main className="mx-auto max-w-3xl space-y-3 px-4 py-16 text-center">
        <h1 className="text-2xl font-bold text-slate-900">
          Không tìm thấy người dùng
        </h1>
        <p className="text-sm text-slate-600">
          {error || `Tài khoản @${username} không tồn tại.`}
        </p>
        <Link
          to="/ratings"
          className="inline-block text-sm font-medium text-[#0f766e] hover:underline"
        >
          Xem bảng xếp hạng Rating
        </Link>
      </main>
    );
  }

  const tier = getRatingTierMeta(profile.rating);

  return (
    <main className="mx-auto w-full max-w-6xl flex-1 space-y-5 px-4 py-6 sm:px-6">
      {/* Header hồ sơ */}
      <section className="flex flex-col justify-between gap-4 rounded-xl border border-[#dfe3ea] bg-white p-6 sm:flex-row sm:items-center">
        <div className="flex items-center gap-4">
          <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-full border border-[#1fa6a0]/30 bg-[#1fa6a0]/10 text-[#0f766e]">
            <User className="h-8 w-8" />
          </div>
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className={`font-mono text-2xl font-bold ${tier.textClass}`}>
                {profile.username}
              </h1>
              <span
                className={`rounded border px-2 py-0.5 text-[11px] font-semibold ${tier.badgeClass}`}
              >
                {tier.name}
              </span>
            </div>
            <p className="text-xs text-slate-500">
              Vai trò: <strong className="text-slate-700">{profile.role}</strong> ·
              Tham gia {new Date(profile.created_at).toLocaleDateString('vi-VN')}
            </p>
          </div>
        </div>

        <div className="rounded-xl border border-[#dfe3ea] bg-slate-50 px-5 py-3 text-center">
          <div className="text-[11px] font-medium uppercase text-slate-500">
            Rating
          </div>
          <div className={`font-mono text-3xl font-bold ${tier.textClass}`}>
            {profile.rating}
          </div>
          <div className="text-[11px] text-slate-500">
            Cao nhất: <strong className="font-mono">{profile.max_rating}</strong>
          </div>
        </div>
      </section>

      {/* Stats */}
      <section className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="flex items-center gap-3 rounded-lg border border-[#dfe3ea] bg-white p-4">
          <Trophy className="h-6 w-6 text-amber-500" />
          <div>
            <div className="text-xs text-slate-500">Thứ hạng</div>
            <div className="font-mono text-lg font-bold text-slate-900">
              #{profile.rank}
            </div>
          </div>
        </div>
        <div className="flex items-center gap-3 rounded-lg border border-[#dfe3ea] bg-white p-4">
          <CheckCircle2 className="h-6 w-6 text-emerald-500" />
          <div>
            <div className="text-xs text-slate-500">Bài đã giải (AC)</div>
            <div className="font-mono text-lg font-bold text-slate-900">
              {profile.solved_count}
            </div>
          </div>
        </div>
        <div className="flex items-center gap-3 rounded-lg border border-[#dfe3ea] bg-white p-4">
          <Code2 className="h-6 w-6 text-[#0f766e]" />
          <div>
            <div className="text-xs text-slate-500">Tổng lượt nộp</div>
            <div className="font-mono text-lg font-bold text-slate-900">
              {profile.submissions_count} ({profile.ac_rate}%)
            </div>
          </div>
        </div>
        <div className="flex items-center gap-3 rounded-lg border border-[#dfe3ea] bg-white p-4">
          <TrendingUp className="h-6 w-6 text-[#0f766e]" />
          <div>
            <div className="text-xs text-slate-500">Kỳ thi Rated</div>
            <div className="font-mono text-lg font-bold text-slate-900">
              {profile.contests_rated}
            </div>
          </div>
        </div>
      </section>

      {/* Rating Chart */}
      <section className="oj-panel p-5">
        <h2 className="mb-3 flex items-center gap-2 text-base font-bold text-slate-900">
          <TrendingUp className="h-4 w-4 text-[#0f766e]" />
          Biểu đồ biến động Rating
        </h2>
        <RatingChart
          history={profile.rating_history}
          currentRating={profile.rating}
        />
      </section>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        {/* Rating history table */}
        <section className="oj-panel overflow-hidden">
          <div className="oj-sidebox-title">Lịch sử thay đổi Rating</div>
          {profile.rating_history.length === 0 ? (
            <p className="px-4 py-8 text-center text-xs text-slate-500">
              Chưa tham gia kỳ thi Rated nào.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-slate-100 bg-slate-50 text-slate-500">
                  <tr>
                    <th className="px-3.5 py-2 font-semibold">Kỳ thi</th>
                    <th className="px-3 py-2 text-right font-semibold">Hạng</th>
                    <th className="px-3 py-2 text-right font-semibold">Delta</th>
                    <th className="px-3.5 py-2 text-right font-semibold">Mới</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {[...profile.rating_history].reverse().map((h) => (
                    <tr key={h.contest_id} className="hover:bg-slate-50">
                      <td className="px-3.5 py-2.5">
                        <Link
                          to={`/contests/${h.contest_id}`}
                          className="font-medium text-slate-900 hover:text-[#0f766e] hover:underline"
                        >
                          {h.contest_title}
                        </Link>
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono">#{h.rank}</td>
                      <td
                        className={`px-3 py-2.5 text-right font-mono font-bold ${
                          h.delta >= 0 ? 'text-emerald-600' : 'text-red-600'
                        }`}
                      >
                        {h.delta >= 0 ? `+${h.delta}` : h.delta}
                      </td>
                      <td
                        className={`px-3.5 py-2.5 text-right font-mono font-bold ${
                          getRatingTierMeta(h.new_rating).textClass
                        }`}
                      >
                        {h.new_rating}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        {/* Recent AC problems */}
        <section className="oj-panel overflow-hidden">
          <div className="oj-sidebox-title flex items-center gap-1.5">
            <Award className="h-4 w-4 text-emerald-500" />
            Bài tập đã giải gần đây
          </div>
          {profile.recent_accepted.length === 0 ? (
            <p className="px-4 py-8 text-center text-xs text-slate-500">
              Chưa có bài nộp AC nào.
            </p>
          ) : (
            <div className="divide-y divide-slate-100">
              {profile.recent_accepted.map((prob) => (
                <div
                  key={prob.problem_id}
                  className="flex items-center justify-between gap-2 px-4 py-2.5 text-xs hover:bg-slate-50"
                >
                  <div className="min-w-0">
                    <Link
                      to={`/problems/${prob.problem_code}`}
                      className="font-medium text-slate-900 hover:text-[#0f766e] hover:underline"
                    >
                      <span className="mr-1.5 font-mono font-semibold text-[#0f766e]">
                        {prob.problem_code}
                      </span>
                      {prob.problem_title}
                    </Link>
                  </div>
                  <span className="shrink-0 text-[11px] text-slate-500">
                    {new Date(prob.accepted_at).toLocaleDateString('vi-VN')}
                  </span>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </main>
  );
}
