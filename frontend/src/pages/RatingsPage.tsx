import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Award, HeartHandshake, Search, Star, Trophy, User } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { fetchLeaderboard } from '@/services/ratingService';
import type { LeaderboardResponse, LeaderboardSortBy } from '@/types/rating';
import { getRatingTierMeta, RATING_TIERS } from '@/utils/ratingTier';

const TABS: Array<{ key: LeaderboardSortBy; label: string; icon: typeof Trophy }> = [
  { key: 'rating', label: 'Theo Rating', icon: Star },
  { key: 'score', label: 'Theo Tổng điểm', icon: Trophy },
  { key: 'contribution', label: 'Theo Đóng góp', icon: HeartHandshake },
];

export function RatingsPage() {
  const [sortBy, setSortBy] = useState<LeaderboardSortBy>('rating');
  const [data, setData] = useState<LeaderboardResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [searchInput, setSearchInput] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [tierFilter, setTierFilter] = useState('');

  const loadLeaderboard = useCallback(
    async (signal?: AbortSignal) => {
      setLoading(true);
      setError(null);
      try {
        const res = await fetchLeaderboard(
          { limit: 100, search: searchQuery, tier: tierFilter, sort_by: sortBy },
          signal,
        );
        if (!signal?.aborted) setData(res);
      } catch (err) {
        if ((err as { code?: string }).code === 'ABORTED') return;
        setError(
          err instanceof Error ? err.message : 'Không thể tải bảng xếp hạng.',
        );
      } finally {
        if (!signal?.aborted) setLoading(false);
      }
    },
    [searchQuery, tierFilter, sortBy],
  );

  useEffect(() => {
    const controller = new AbortController();
    void loadLeaderboard(controller.signal);
    return () => controller.abort();
  }, [loadLeaderboard]);

  const handleSearch = (e: FormEvent) => {
    e.preventDefault();
    setSearchQuery(searchInput.trim());
  };

  const myRank = data?.my_rank ?? null;
  const myTier = myRank ? getRatingTierMeta(myRank.rating) : null;

  return (
    <main className="mx-auto w-full max-w-6xl flex-1 space-y-5 px-4 py-6 sm:px-6">
      <div>
        <h1 className="flex items-center gap-2 text-2xl font-bold tracking-tight text-slate-900">
          <Trophy className="h-6 w-6 text-amber-500" />
          Bảng xếp hạng
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          Xếp hạng thành viên ANTOJ theo điểm Elo Rating, tổng điểm bài tập đã giải và đóng góp cộng đồng.
        </p>
      </div>

      {/* 3 Ranking Mode Tabs */}
      <div className="oj-panel flex items-center gap-1 overflow-x-auto p-1.5">
        {TABS.map((t) => {
          const active = sortBy === t.key;
          return (
            <button
              key={t.key}
              type="button"
              onClick={() => setSortBy(t.key)}
              className={`inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded px-3.5 py-2 text-xs font-semibold transition ${
                active
                  ? 'bg-[#0f766e] text-white'
                  : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
              }`}
            >
              <t.icon className="h-3.5 w-3.5" />
              <span>{t.label}</span>
            </button>
          );
        })}
      </div>

      {myRank && myTier && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[#1fa6a0]/40 bg-white px-4 py-3 text-sm">
          <div className="flex flex-wrap items-center gap-3">
            <Award className="h-5 w-5 text-[#0f766e]" />
            <span>
              Vị trí hiện tại:{' '}
              <strong className="font-mono text-slate-900">#{myRank.rank}</strong>
            </span>
            <span className={`rounded border px-2 py-0.5 text-[11px] font-semibold ${myTier.badgeClass}`}>
              {myTier.name}
            </span>
            <span className="text-xs text-slate-600">
              Rating: <strong className={`font-mono ${myTier.textClass}`}>{myRank.rating}</strong>
              {' · '}Tổng điểm: <strong className="font-mono text-slate-900">{myRank.total_score}</strong>
              {' · '}Đóng góp: <strong className="font-mono text-emerald-700">{myRank.contribution}</strong>
              {' · '}{myRank.solved_count} AC
            </span>
          </div>
          <Link
            to={`/users/${myRank.username}`}
            className="text-xs font-semibold text-[#0f766e] hover:underline"
          >
            Xem hồ sơ →
          </Link>
        </div>
      )}

      {/* Search & Tier filter */}
      <div className="flex flex-col gap-3 rounded-lg border border-[#dfe3ea] bg-white p-3 sm:flex-row sm:items-center">
        <form onSubmit={handleSearch} className="flex flex-1 items-center gap-2">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4 text-slate-400" />
            <input
              type="text"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Tìm theo username hoặc tên hiển thị..."
              className="h-9 w-full rounded-md border border-[#dfe3ea] bg-slate-50 pl-8 pr-3 text-sm focus:border-[#1fa6a0] focus:bg-white focus:outline-none"
            />
          </div>
          <Button type="submit" variant="outline" className="h-9 border-[#dfe3ea] text-sm">
            Tìm
          </Button>
        </form>

        <select
          value={tierFilter}
          onChange={(e) => setTierFilter(e.target.value)}
          className="h-9 rounded-md border border-[#dfe3ea] bg-white px-3 text-sm focus:border-[#1fa6a0] focus:outline-none"
        >
          <option value="">Tất cả bậc Rank</option>
          {RATING_TIERS.map((t) => (
            <option key={t.name} value={t.name}>
              {t.name} ({t.range})
            </option>
          ))}
        </select>
      </div>

      {error && (
        <div className="rounded-md border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      )}

      <div className="oj-panel overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-[#dfe3ea] bg-slate-50 text-xs uppercase text-slate-500">
              <tr>
                <th className="px-4 py-3 font-semibold">Hạng</th>
                <th className="px-4 py-3 font-semibold">Thành viên</th>
                <th className="px-4 py-3 font-semibold">Bậc</th>
                <th className={`px-4 py-3 text-right font-semibold ${sortBy === 'rating' ? 'text-[#0f766e]' : ''}`}>
                  Rating
                </th>
                <th className={`px-4 py-3 text-right font-semibold ${sortBy === 'score' ? 'text-[#0f766e]' : ''}`}>
                  Tổng điểm
                </th>
                <th className={`px-4 py-3 text-right font-semibold ${sortBy === 'contribution' ? 'text-[#0f766e]' : ''}`}>
                  Đóng góp
                </th>
                <th className="px-4 py-3 text-right font-semibold">Bài AC</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={7} className="px-4 py-10 text-center text-xs text-slate-500">
                    Đang tải bảng xếp hạng...
                  </td>
                </tr>
              ) : !data || data.items.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-10 text-center text-xs text-slate-500">
                    Không tìm thấy thành viên nào phù hợp.
                  </td>
                </tr>
              ) : (
                data.items.map((u) => {
                  const tier = getRatingTierMeta(u.rating);
                  const isMe = myRank?.user_id === u.user_id;
                  return (
                    <tr
                      key={u.user_id}
                      className={isMe ? 'bg-teal-50/50' : 'hover:bg-slate-50/70'}
                    >
                      <td className="px-4 py-2.5 font-mono text-xs font-bold text-slate-700">
                        #{u.rank}
                      </td>
                      <td className="px-4 py-2.5">
                        <Link
                          to={`/users/${u.username}`}
                          className="inline-flex items-center gap-2 hover:underline"
                        >
                          {u.avatar_url ? (
                            <img
                              src={u.avatar_url}
                              alt={u.username}
                              className="h-7 w-7 rounded-full border border-slate-200 object-cover"
                            />
                          ) : (
                            <span className="flex h-7 w-7 items-center justify-center rounded-full bg-slate-100 text-slate-500">
                              <User className="h-3.5 w-3.5" />
                            </span>
                          )}
                          <div>
                            <div className={`font-semibold leading-tight ${tier.textClass}`}>
                              {u.username}
                            </div>
                            {u.display_name && (
                              <div className="text-[11px] text-slate-500">{u.display_name}</div>
                            )}
                          </div>
                        </Link>
                      </td>
                      <td className="px-4 py-2.5">
                        <span
                          className={`inline-block rounded border px-2 py-0.5 text-[10px] font-semibold ${tier.badgeClass}`}
                        >
                          {tier.name}
                        </span>
                      </td>
                      <td
                        className={`px-4 py-2.5 text-right font-mono tabular-nums ${
                          sortBy === 'rating' ? `font-bold ${tier.textClass}` : 'text-xs text-slate-600'
                        }`}
                      >
                        {u.rating}
                      </td>
                      <td
                        className={`px-4 py-2.5 text-right font-mono tabular-nums ${
                          sortBy === 'score' ? 'font-bold text-[#0f766e]' : 'text-xs text-slate-600'
                        }`}
                      >
                        {u.total_score}
                      </td>
                      <td
                        className={`px-4 py-2.5 text-right font-mono tabular-nums ${
                          sortBy === 'contribution' ? 'font-bold text-emerald-700' : 'text-xs text-slate-600'
                        }`}
                      >
                        {u.contribution}
                      </td>
                      <td className="px-4 py-2.5 text-right font-mono text-xs font-semibold tabular-nums text-emerald-700">
                        {u.solved_count}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </main>
  );
}
