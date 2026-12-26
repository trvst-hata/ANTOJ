import { useCallback, useEffect, useMemo, useState, type ChangeEvent, type FormEvent } from 'react';
import {
  CheckCircle2,
  Code2,
  Globe,
  Info,
  Pencil,
  Settings,
  Star,
  TrendingUp,
  Trophy,
  Upload,
  User,
} from 'lucide-react';
import { Link, useParams } from 'react-router-dom';
import { RatingChart } from '@/components/RatingChart';
import { VerdictBadge } from '@/components/VerdictBadge';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { useAuth } from '@/context/AuthContext';
import { fetchUserProfile, updateMyProfile } from '@/services/ratingService';
import type { UserProfileResponse } from '@/types/rating';
import { getRatingTierMeta } from '@/utils/ratingTier';

type ProfileTab = 'overview' | 'problems' | 'submissions' | 'settings';

function heatColor(count: number): string {
  if (count <= 0) return 'bg-slate-200/80';
  if (count === 1) return 'bg-emerald-200';
  if (count <= 3) return 'bg-emerald-400';
  if (count <= 6) return 'bg-emerald-600';
  return 'bg-emerald-800';
}

function buildHeatmapColumns(map: Record<string, number>): Array<Array<{ key: string; count: number }>> {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  // Start 52 full weeks back aligned to Monday (0=Mon..6=Sun)
  const dayOfWeek = (today.getDay() + 6) % 7;
  const start = new Date(today);
  start.setDate(today.getDate() - (51 * 7 + dayOfWeek));

  const cols: Array<Array<{ key: string; count: number }>> = [];
  const cur = new Date(start);
  for (let w = 0; w < 52; w += 1) {
    const col: Array<{ key: string; count: number }> = [];
    for (let d = 0; d < 7; d += 1) {
      const y = cur.getFullYear();
      const m = String(cur.getMonth() + 1).padStart(2, '0');
      const day = String(cur.getDate()).padStart(2, '0');
      const key = `${y}-${m}-${day}`;
      col.push({ key, count: cur <= today ? (map[key] ?? 0) : -1 });
      cur.setDate(cur.getDate() + 1);
    }
    cols.push(col);
  }
  return cols;
}

export function UserProfilePage() {
  const { username } = useParams<{ username: string }>();
  const { user: authUser, refreshUser } = useAuth();
  const [profile, setProfile] = useState<UserProfileResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<ProfileTab>('overview');

  // Settings form state
  const [displayName, setDisplayName] = useState('');
  const [school, setSchool] = useState('');
  const [bio, setBio] = useState('');
  const [avatarUrl, setAvatarUrl] = useState('');
  const [saving, setSaving] = useState(false);
  const [saveNotice, setSaveNotice] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);

  const isOwnProfile = Boolean(
    authUser && profile && authUser.username.toLowerCase() === profile.username.toLowerCase(),
  );

  const loadProfile = useCallback(async (signal?: AbortSignal) => {
    if (!username) return;
    setLoading(true);
    setError(null);
    try {
      const data = await fetchUserProfile(username, signal);
      if (signal?.aborted) return;
      setProfile(data);
      setDisplayName(data.display_name ?? '');
      setSchool(data.school ?? '');
      setBio(data.bio ?? '');
      setAvatarUrl(data.avatar_url ?? '');
    } catch (err) {
      if ((err as { code?: string }).code === 'ABORTED') return;
      setProfile(null);
      setError(err instanceof Error ? err.message : 'Không tìm thấy người dùng.');
    } finally {
      if (!signal?.aborted) setLoading(false);
    }
  }, [username]);

  useEffect(() => {
    const controller = new AbortController();
    void loadProfile(controller.signal);
    return () => controller.abort();
  }, [loadProfile]);

  const heatmapCols = useMemo(
    () => buildHeatmapColumns(profile?.submission_heatmap ?? {}),
    [profile?.submission_heatmap],
  );

  function handleAvatarFile(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const size = 256;
        const canvas = document.createElement('canvas');
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext('2d');
        if (!ctx) return;
        const minSide = Math.min(img.width, img.height);
        const sx = (img.width - minSide) / 2;
        const sy = (img.height - minSide) / 2;
        ctx.drawImage(img, sx, sy, minSide, minSide, 0, 0, size, size);
        setAvatarUrl(canvas.toDataURL('image/jpeg', 0.85));
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  }

  async function handleSaveSettings(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    setSaveNotice(null);
    setSaveError(null);
    try {
      await updateMyProfile({
        display_name: displayName.trim() || null,
        school: school.trim() || null,
        bio: bio.trim() || null,
        avatar_url: avatarUrl.trim() || null,
      });
      await loadProfile();
      await refreshUser?.();
      setSaveNotice('Đã lưu thông tin hồ sơ thành công.');
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : 'Không thể lưu hồ sơ.');
    } finally {
      setSaving(false);
    }
  }

  if (loading) {
    return (
      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-8 sm:px-6">
        <div className="h-60 animate-pulse rounded-xl border border-[#dfe3ea] bg-white" />
      </main>
    );
  }

  if (!profile) {
    return (
      <main className="mx-auto max-w-3xl space-y-3 px-4 py-16 text-center">
        <h1 className="text-2xl font-bold text-slate-900">Không tìm thấy người dùng</h1>
        <p className="text-sm text-slate-600">{error || `Tài khoản @${username} không tồn tại.`}</p>
        <Link to="/ratings" className="inline-block text-sm font-medium text-[#0f766e] hover:underline">
          Xem bảng xếp hạng
        </Link>
      </main>
    );
  }

  const tier = getRatingTierMeta(profile.rating);
  const minTier = getRatingTierMeta(profile.min_rating);
  const maxTier = getRatingTierMeta(profile.max_rating);

  const statCards = [
    { label: 'Rating', value: String(profile.rating), icon: Star, cls: tier.textClass },
    { label: 'Bài đã giải', value: String(profile.solved_count), icon: CheckCircle2, cls: 'text-emerald-600' },
    { label: 'Tổng điểm', value: String(profile.total_score), icon: Trophy, cls: 'text-[#0f766e]' },
    { label: 'Hạng Rating', value: `#${profile.rank}`, icon: Globe, cls: 'text-slate-800' },
    { label: 'Hạng điểm', value: `#${profile.score_rank || profile.rank}`, icon: Globe, cls: 'text-slate-800' },
    { label: 'Đóng góp', value: String(profile.contribution), icon: Pencil, cls: 'text-emerald-700' },
  ];

  const tabs: Array<{ key: ProfileTab; label: string; icon: typeof Info }> = [
    { key: 'overview', label: 'Giới thiệu', icon: Info },
    { key: 'problems', label: 'Bài tập', icon: CheckCircle2 },
    { key: 'submissions', label: 'Bài nộp', icon: Code2 },
    ...(isOwnProfile ? [{ key: 'settings' as const, label: 'Cài đặt', icon: Settings }] : []),
  ];

  return (
    <main className="mx-auto w-full max-w-6xl flex-1 space-y-4 px-4 py-5 sm:px-6">
      {/* Top username + tabs row (LQDOJ style) */}
      <div className="oj-panel flex flex-wrap items-center justify-between gap-3 px-5 py-2.5">
        <div className="flex items-center gap-2.5">
          <h1 className={`font-mono text-xl font-bold ${tier.textClass}`}>{profile.username}</h1>
          <span className={`rounded border px-2 py-0.5 text-[10px] font-semibold ${tier.badgeClass}`}>
            {tier.name}
          </span>
        </div>
        <div className="flex flex-wrap items-center gap-1">
          {tabs.map((t) => (
            <button
              key={t.key}
              type="button"
              onClick={() => setActiveTab(t.key)}
              className={`inline-flex items-center gap-1.5 rounded px-3 py-1.5 text-xs font-semibold transition ${
                activeTab === t.key
                  ? 'border border-[#1fa6a0]/40 bg-[#1fa6a0]/10 text-[#0f766e]'
                  : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
              }`}
            >
              <t.icon className="h-3.5 w-3.5" />
              <span>{t.label}</span>
            </button>
          ))}
        </div>
      </div>

      {/* LQDOJ Profile Layout: Left avatar sidebar + Right 6 stat cards + content */}
      <div className="grid items-start gap-4 md:grid-cols-[170px_minmax(0,1fr)]">
        {/* LEFT AVATAR + CONTEST STATS */}
        <aside className="space-y-3">
          <div className="oj-panel flex flex-col items-center p-4">
            {profile.avatar_url ? (
              <img
                src={profile.avatar_url}
                alt={profile.username}
                className="h-32 w-32 rounded-full border-2 border-slate-200 object-cover shadow-sm"
              />
            ) : (
              <div className="flex h-32 w-32 items-center justify-center rounded-full border-2 border-[#1fa6a0]/30 bg-[#1fa6a0]/10 text-[#0f766e]">
                <User className="h-14 w-14" />
              </div>
            )}
          </div>

          <div className="oj-panel divide-y divide-slate-100 text-xs">
            <div className="flex items-center justify-between px-3 py-2">
              <span className="text-slate-500">Số kỳ thi</span>
              <span className="font-mono font-bold text-slate-900">{profile.contests_rated}</span>
            </div>
            <div className="flex items-center justify-between px-3 py-2">
              <span className="text-slate-500">Điểm tối thiểu</span>
              <span className={`font-mono font-bold ${minTier.textClass}`}>
                {profile.min_rating}
              </span>
            </div>
            <div className="flex items-center justify-between px-3 py-2">
              <span className="text-slate-500">Điểm tối đa</span>
              <span className={`font-mono font-bold ${maxTier.textClass}`}>
                {profile.max_rating}
              </span>
            </div>
            <div className="flex items-center justify-between px-3 py-2">
              <span className="text-slate-500">Tỉ lệ AC</span>
              <span className="font-mono font-semibold text-emerald-700">{profile.ac_rate}%</span>
            </div>
          </div>
        </aside>

        {/* RIGHT CONTENT */}
        <section className="min-w-0 space-y-4">
          {/* 6 Stat Cards */}
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-6">
            {statCards.map((sc) => (
              <div key={sc.label} className="oj-panel flex items-center gap-2.5 px-3 py-3">
                <sc.icon className={`h-5 w-5 shrink-0 ${sc.cls}`} />
                <div className="min-w-0">
                  <div className={`truncate font-mono text-lg font-bold leading-tight ${sc.cls}`}>
                    {sc.value}
                  </div>
                  <div className="truncate text-[10px] text-slate-500">{sc.label}</div>
                </div>
              </div>
            ))}
          </div>

          {/* Display name / school + bio banner */}
          <div className="oj-panel px-5 py-3 text-center">
            {(profile.display_name || profile.school) && (
              <p className="text-base font-medium text-slate-800">
                {profile.display_name || profile.username}
                {profile.school ? ` (${profile.school})` : ''}
              </p>
            )}
            <p className={`text-xs ${profile.bio ? 'mt-1.5 text-slate-700' : 'italic text-slate-400'}`}>
              {profile.bio || 'Chưa chia sẻ thông tin giới thiệu nào.'}
            </p>
          </div>

          {activeTab === 'overview' && (
            <>
              {/* Yearly submission heatmap */}
              <div className="oj-panel p-4">
                <h2 className="mb-3 text-sm font-bold text-slate-900">
                  {profile.submissions_last_year} bài nộp trong năm qua
                </h2>
                <div className="overflow-x-auto pb-1">
                  <div className="flex items-start gap-2">
                    <div className="flex flex-col gap-[3px] pr-1 text-[9px] text-slate-400">
                      {['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'].map((d) => (
                        <span key={d} className="flex h-[11px] items-center leading-none">
                          {d}
                        </span>
                      ))}
                    </div>
                    <div className="flex gap-[3px]">
                      {heatmapCols.map((col, wIdx) => (
                        <div key={wIdx} className="flex flex-col gap-[3px]">
                          {col.map((cell) =>
                            cell.count < 0 ? (
                              <span key={cell.key} className="h-[11px] w-[11px]" />
                            ) : (
                              <span
                                key={cell.key}
                                title={`${cell.key}: ${cell.count} bài nộp`}
                                className={`h-[11px] w-[11px] rounded-[2px] ${heatColor(cell.count)}`}
                              />
                            ),
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
                <div className="mt-2 flex items-center justify-end gap-1.5 text-[10px] text-slate-500">
                  <span>Ít</span>
                  {[0, 1, 2, 4, 7].map((lvl) => (
                    <span key={lvl} className={`h-2.5 w-2.5 rounded-[2px] ${heatColor(lvl)}`} />
                  ))}
                  <span>Nhiều</span>
                </div>
              </div>

              {/* Rating Chart */}
              <div className="oj-panel p-4">
                <h2 className="mb-3 flex items-center gap-1.5 text-sm font-bold text-slate-900">
                  <TrendingUp className="h-4 w-4 text-[#0f766e]" />
                  Các lần thi (Biến động Rating)
                </h2>
                <RatingChart history={profile.rating_history} currentRating={profile.rating} />
              </div>

              {/* Rated Contests Table */}
              <div className="oj-panel overflow-hidden">
                <div className="oj-sidebox-title">Các kỳ thi tính rating gần đây</div>
                {profile.rating_history.length === 0 ? (
                  <p className="px-4 py-6 text-center text-xs text-slate-500">
                    Chưa tham gia kỳ thi Rated nào.
                  </p>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-slate-50 text-slate-500">
                        <tr>
                          <th className="px-4 py-2 font-semibold">Kỳ thi</th>
                          <th className="px-4 py-2 text-right font-semibold">Hạng</th>
                          <th className="px-4 py-2 text-right font-semibold">Thay đổi</th>
                          <th className="px-4 py-2 text-right font-semibold">Rating</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {[...profile.rating_history].reverse().map((h) => (
                          <tr key={h.contest_id} className="hover:bg-slate-50">
                            <td className="px-4 py-2.5">
                              <Link to={`/contests/${h.contest_id}`} className="font-semibold text-[#0f766e] hover:underline">
                                {h.contest_title}
                              </Link>
                              <div className="text-[10px] text-slate-400">
                                {new Date(h.recorded_at).toLocaleString('vi-VN')}
                              </div>
                            </td>
                            <td className="px-4 py-2.5 text-right font-mono font-semibold text-slate-700">
                              #{h.rank}
                            </td>
                            <td className={`px-4 py-2.5 text-right font-mono font-bold ${h.delta >= 0 ? 'text-emerald-600' : 'text-rose-600'}`}>
                              {h.delta >= 0 ? `+${h.delta}` : h.delta}
                            </td>
                            <td className={`px-4 py-2.5 text-right font-mono font-bold ${getRatingTierMeta(h.new_rating).textClass}`}>
                              {h.new_rating}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </>
          )}

          {activeTab === 'problems' && (
            <div className="oj-panel overflow-hidden">
              <div className="oj-sidebox-title">Bài tập đã giải gần đây ({profile.solved_count} AC)</div>
              {profile.recent_accepted.length === 0 ? (
                <p className="px-4 py-10 text-center text-xs text-slate-500">Chưa có bài AC nào.</p>
              ) : (
                <div className="divide-y divide-slate-100">
                  {profile.recent_accepted.map((p) => (
                    <div key={p.problem_id} className="flex items-center justify-between gap-2 px-4 py-2.5 text-xs hover:bg-slate-50">
                      <Link to={`/problems/${p.problem_code}`} className="font-medium text-slate-900 hover:text-[#0f766e] hover:underline">
                        <span className="mr-2 font-mono font-semibold text-[#0f766e]">{p.problem_code}</span>
                        {p.problem_title}
                      </Link>
                      <span className="text-[11px] text-slate-400">
                        {new Date(p.accepted_at).toLocaleDateString('vi-VN')}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {activeTab === 'submissions' && (
            <div className="oj-panel overflow-hidden">
              <div className="oj-sidebox-title">Bài nộp gần đây ({profile.submissions_count} tổng)</div>
              {profile.recent_submissions.length === 0 ? (
                <p className="px-4 py-10 text-center text-xs text-slate-500">Chưa có bài nộp nào.</p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-50 text-slate-500">
                      <tr>
                        <th className="px-3.5 py-2 font-semibold">Bài tập</th>
                        <th className="px-3 py-2 font-semibold">Ngôn ngữ</th>
                        <th className="px-3 py-2 font-semibold">Kết quả</th>
                        <th className="px-3 py-2 text-right font-semibold">Điểm</th>
                        <th className="px-3.5 py-2 text-right font-semibold">Thời gian</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {profile.recent_submissions.map((s) => (
                        <tr key={s.id} className="hover:bg-slate-50">
                          <td className="px-3.5 py-2">
                            <Link to={`/problems/${s.problem_code}`} className="font-medium text-[#0f766e] hover:underline">
                              {s.problem_code}
                            </Link>
                            <span className="ml-1.5 text-slate-600">{s.problem_title}</span>
                          </td>
                          <td className="px-3 py-2 font-mono uppercase text-slate-600">{s.language}</td>
                          <td className="px-3 py-2">
                            <VerdictBadge status="Completed" verdict={s.verdict} />
                          </td>
                          <td className="px-3 py-2 text-right font-mono font-semibold text-slate-800">
                            {s.score}/{s.max_score}
                          </td>
                          <td className="px-3.5 py-2 text-right text-slate-400">
                            {new Date(s.created_at).toLocaleString('vi-VN')}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}

          {activeTab === 'settings' && isOwnProfile && (
            <form onSubmit={handleSaveSettings} className="oj-panel space-y-4 p-5">
              <h2 className="text-sm font-bold text-slate-900">Chỉnh sửa hồ sơ cá nhân</h2>
              {saveError && (
                <Alert variant="destructive"><AlertDescription className="text-xs">{saveError}</AlertDescription></Alert>
              )}
              {saveNotice && (
                <Alert variant="success"><AlertDescription className="text-xs">{saveNotice}</AlertDescription></Alert>
              )}
              <div className="flex flex-wrap items-center gap-4">
                {avatarUrl ? (
                  <img src={avatarUrl} alt="preview" className="h-20 w-20 rounded-full border border-slate-200 object-cover" />
                ) : (
                  <div className="flex h-20 w-20 items-center justify-center rounded-full border border-slate-200 bg-slate-50 text-slate-400">
                    <User className="h-8 w-8" />
                  </div>
                )}
                <div className="space-y-2">
                  <label className="inline-flex cursor-pointer items-center gap-1.5 rounded border border-[#dfe3ea] bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50">
                    <Upload className="h-3.5 w-3.5" />
                    <span>Tải ảnh đại diện (tự cắt vuông)</span>
                    <input type="file" accept="image/*" onChange={handleAvatarFile} className="hidden" />
                  </label>
                  <Input
                    placeholder="Hoặc dán URL ảnh (https://...)"
                    value={avatarUrl}
                    onChange={(e) => setAvatarUrl(e.target.value)}
                    className="h-8 w-72 text-xs"
                  />
                </div>
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <label className="space-y-1 text-xs font-medium text-slate-700">
                  <span>Họ và tên hiển thị</span>
                  <Input value={displayName} onChange={(e) => setDisplayName(e.target.value)} placeholder="VD: Bùi Anh Tài" className="h-9 text-sm" />
                </label>
                <label className="space-y-1 text-xs font-medium text-slate-700">
                  <span>Trường / Tổ chức</span>
                  <Input value={school} onChange={(e) => setSchool(e.target.value)} placeholder="VD: ĐH Sư phạm, ĐH Huế" className="h-9 text-sm" />
                </label>
              </div>
              <label className="block space-y-1 text-xs font-medium text-slate-700">
                <span>Giới thiệu bản thân (Bio)</span>
                <Textarea rows={3} value={bio} onChange={(e) => setBio(e.target.value)} placeholder="Chia sẻ đôi điều về bạn..." className="text-sm" />
              </label>
              <div className="flex justify-end">
                <Button type="submit" size="sm" disabled={saving} className="bg-[#0f766e] text-white">
                  {saving ? 'Đang lưu...' : 'Lưu thay đổi'}
                </Button>
              </div>
            </form>
          )}
        </section>
      </div>
    </main>
  );
}
