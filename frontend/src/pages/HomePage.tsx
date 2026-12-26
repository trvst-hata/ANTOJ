import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  ArrowRight,
  Award,
  BookOpen,
  Calendar,
  Code2,
  MessageSquare,
  Plus,
  Send,
  Star,
  ThumbsUp,
  Trash2,
  TrendingUp,
  Trophy,
  User,
  Users,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import MarkdownRenderer from '@/components/MarkdownRenderer';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { useAuth } from '@/context/AuthContext';
import {
  createAnnouncement,
  createAnnouncementComment,
  deleteAnnouncement,
  fetchAnnouncementComments,
  fetchAnnouncements,
  toggleAnnouncementLike,
} from '@/services/communityService';
import { fetchHomeSummary } from '@/services/ratingService';
import type {
  AnnouncementCommentItem,
  AnnouncementItem,
} from '@/types/community';
import type { HomeSummaryResponse } from '@/types/rating';
import { formatDateShortVi } from '@/utils/ojFormat';
import { getRatingTierMeta, RATING_TIERS } from '@/utils/ratingTier';

export function HomePage() {
  const { status: authStatus } = useAuth();
  const isAuthenticated = authStatus === 'authenticated';

  const [summary, setSummary] = useState<HomeSummaryResponse | null>(null);
  const [announcements, setAnnouncements] = useState<AnnouncementItem[]>([]);
  const [canManagePosts, setCanManagePosts] = useState(false);
  const [loading, setLoading] = useState(true);

  const [expandedPostIds, setExpandedPostIds] = useState<number[]>([]);
  const [openCommentsIds, setOpenCommentsIds] = useState<number[]>([]);
  const [commentsByPost, setCommentsByPost] = useState<Record<number, AnnouncementCommentItem[]>>({});
  const [commentDrafts, setCommentDrafts] = useState<Record<number, string>>({});

  // Composer state for Admin/Setter
  const [showComposer, setShowComposer] = useState(false);
  const [composerPreview, setComposerPreview] = useState(false);
  const [postTitle, setPostTitle] = useState('');
  const [postTag, setPostTag] = useState('Thông báo');
  const [postContent, setPostContent] = useState('');
  const [postPinned, setPostPinned] = useState(false);
  const [posting, setPosting] = useState(false);

  const loadFeed = useCallback(async (signal?: AbortSignal) => {
    try {
      const data = await fetchAnnouncements(signal);
      if (signal?.aborted) return;
      setAnnouncements(data.items);
      setCanManagePosts(data.can_manage);
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    Promise.all([
      fetchHomeSummary(controller.signal).then((data) => {
        if (!controller.signal.aborted) setSummary(data);
      }),
      loadFeed(controller.signal),
    ])
      .catch(() => {})
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [loadFeed]);

  async function handleCreatePost(e: FormEvent) {
    e.preventDefault();
    if (!postTitle.trim() || !postContent.trim()) return;
    setPosting(true);
    try {
      await createAnnouncement({
        title: postTitle.trim(),
        tag: postTag.trim() || 'Thông báo',
        content_md: postContent,
        is_pinned: postPinned,
      });
      setPostTitle('');
      setPostContent('');
      setPostPinned(false);
      setShowComposer(false);
      setComposerPreview(false);
      await loadFeed();
    } finally {
      setPosting(false);
    }
  }

  async function handleDeletePost(id: number) {
    if (!window.confirm('Xoá bài viết này?')) return;
    await deleteAnnouncement(id);
    await loadFeed();
  }

  async function handleToggleLike(id: number) {
    if (!isAuthenticated) return;
    const res = await toggleAnnouncementLike(id);
    setAnnouncements((prev) =>
      prev.map((a) =>
        a.id === id
          ? { ...a, likes_count: res.likes_count, liked_by_me: res.liked_by_me }
          : a,
      ),
    );
  }

  async function handleToggleComments(id: number) {
    if (openCommentsIds.includes(id)) {
      setOpenCommentsIds((prev) => prev.filter((x) => x !== id));
      return;
    }
    setOpenCommentsIds((prev) => [...prev, id]);
    const list = await fetchAnnouncementComments(id);
    setCommentsByPost((prev) => ({ ...prev, [id]: list }));
  }

  async function handleAddComment(e: FormEvent, id: number) {
    e.preventDefault();
    const draft = (commentDrafts[id] ?? '').trim();
    if (!draft) return;
    const created = await createAnnouncementComment(id, draft);
    setCommentDrafts((prev) => ({ ...prev, [id]: '' }));
    setCommentsByPost((prev) => ({ ...prev, [id]: [...(prev[id] ?? []), created] }));
    setAnnouncements((prev) =>
      prev.map((a) => (a.id === id ? { ...a, comments_count: a.comments_count + 1 } : a)),
    );
  }

  const myRating = summary?.my_rating ?? null;
  const myTier = myRating ? getRatingTierMeta(myRating.rating) : null;
  const latestHistory = summary?.my_recent_history[0] ?? null;

  return (
    <main className="mx-auto w-full max-w-7xl flex-1 space-y-5 px-4 py-6 sm:px-6">
      {/* Compact Hero */}
      <section className="rounded-xl border border-[#dfe3ea] bg-white p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="max-w-2xl space-y-2">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-[#1fa6a0]/30 bg-[#1fa6a0]/10 px-2.5 py-0.5 text-xs font-semibold text-[#0f766e]">
              <img src="/ant-logo.png" alt="ANTOJ" className="h-4 w-4 object-contain" />
              ANT Online Judge
            </span>
            <h1 className="text-xl font-bold tracking-tight text-slate-900 sm:text-2xl">
              Luyện tập thuật toán &amp; chinh phục bảng xếp hạng Rating
            </h1>
            <div className="flex flex-wrap gap-2 pt-1">
              <Link
                to="/problems"
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#0f766e] px-3.5 py-1.5 text-xs font-medium text-white hover:bg-[#0d655e]"
              >
                <Code2 className="h-3.5 w-3.5" /> Làm bài tập
              </Link>
              <Link
                to="/contests"
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#dfe3ea] bg-white px-3.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                <Trophy className="h-3.5 w-3.5 text-amber-500" /> Kỳ thi
              </Link>
              <Link
                to="/courses"
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#dfe3ea] bg-white px-3.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                <BookOpen className="h-3.5 w-3.5 text-[#0f766e]" /> Khóa học
              </Link>
              <Link
                to="/orgs"
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#dfe3ea] bg-white px-3.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                <Users className="h-3.5 w-3.5 text-[#0f766e]" /> Nhóm
              </Link>
              <Link
                to="/ratings"
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#dfe3ea] bg-white px-3.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                <TrendingUp className="h-3.5 w-3.5 text-[#0f766e]" /> Xếp hạng
              </Link>
            </div>
          </div>

          <div className="grid grid-cols-4 gap-2 sm:gap-3">
            {[
              { label: 'Bài tập', value: summary?.stats.total_problems ?? '—' },
              { label: 'Thành viên', value: summary?.stats.total_users ?? '—' },
              { label: 'Bài nộp', value: summary?.stats.total_submissions ?? '—' },
              { label: 'Kỳ thi', value: summary?.stats.total_contests ?? '—' },
            ].map((stat) => (
              <div key={stat.label} className="rounded-lg border border-[#dfe3ea] bg-slate-50 px-3 py-2 text-center">
                <div className="font-mono text-lg font-bold text-[#0f766e]">{stat.value}</div>
                <div className="text-[10px] text-slate-500">{stat.label}</div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Main 2-column LQDOJ Feed */}
      <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-[minmax(0,1fr)_320px]">
        {/* LEFT COLUMN: RICH MARKDOWN/HTML FEED */}
        <div className="min-w-0 space-y-4">
          {canManagePosts && (
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold text-slate-700">Bảng tin &amp; Bài viết cộng đồng</h2>
              <Button
                type="button"
                size="sm"
                className="h-8 bg-[#0f766e] text-xs text-white hover:bg-[#0d655e]"
                onClick={() => setShowComposer((v) => !v)}
              >
                <Plus className="h-3.5 w-3.5" />
                {showComposer ? 'Đóng trình soạn' : 'Đăng bài viết'}
              </Button>
            </div>
          )}

          {showComposer && canManagePosts && (
            <form onSubmit={handleCreatePost} className="oj-panel space-y-3 p-4">
              <div className="grid gap-3 sm:grid-cols-[1fr_160px]">
                <Input
                  required
                  placeholder="Tiêu đề bài viết / thông báo *"
                  value={postTitle}
                  onChange={(e) => setPostTitle(e.target.value)}
                  className="h-9 text-sm"
                />
                <Input
                  placeholder="Nhãn (VD: Thông báo)"
                  value={postTag}
                  onChange={(e) => setPostTag(e.target.value)}
                  className="h-9 text-sm"
                />
              </div>
              <div className="flex items-center justify-between">
                <label className="flex cursor-pointer items-center gap-2 text-xs text-slate-700">
                  <input
                    type="checkbox"
                    checked={postPinned}
                    onChange={(e) => setPostPinned(e.target.checked)}
                    className="h-3.5 w-3.5 accent-[#0f766e]"
                  />
                  <span>Ghim bài viết lên đầu trang chủ</span>
                </label>
                <div className="flex gap-1 text-xs">
                  <button
                    type="button"
                    onClick={() => setComposerPreview(false)}
                    className={`rounded px-2.5 py-1 font-medium ${!composerPreview ? 'bg-[#0f766e] text-white' : 'bg-slate-100 text-slate-600'}`}
                  >
                    Soạn Markdown/HTML
                  </button>
                  <button
                    type="button"
                    onClick={() => setComposerPreview(true)}
                    className={`rounded px-2.5 py-1 font-medium ${composerPreview ? 'bg-[#0f766e] text-white' : 'bg-slate-100 text-slate-600'}`}
                  >
                    Xem trước
                  </button>
                </div>
              </div>
              {composerPreview ? (
                <div className="min-h-[160px] rounded-md border border-[#dfe3ea] bg-slate-50/50 p-3">
                  <MarkdownRenderer content={postContent} allowHtml />
                </div>
              ) : (
                <Textarea
                  required
                  rows={7}
                  placeholder="Nội dung hỗ trợ đầy đủ Markdown, LaTeX ($...$) và HTML an toàn (<img>, <div>, <strong>, ...)"
                  value={postContent}
                  onChange={(e) => setPostContent(e.target.value)}
                  className="font-mono text-xs"
                />
              )}
              <div className="flex justify-end gap-2">
                <Button type="button" variant="outline" size="sm" onClick={() => setShowComposer(false)}>
                  Hủy
                </Button>
                <Button type="submit" size="sm" disabled={posting} className="bg-[#0f766e] text-white">
                  {posting ? 'Đang đăng...' : 'Xuất bản bài viết'}
                </Button>
              </div>
            </form>
          )}

          {loading && announcements.length === 0 ? (
            <div className="oj-panel h-48 animate-pulse bg-slate-100" />
          ) : announcements.length === 0 ? (
            <div className="oj-panel py-12 text-center text-sm text-slate-500">
              Chưa có bài viết thông báo nào.
            </div>
          ) : (
            announcements.map((post) => {
              const isLong = post.content_md.length > 520;
              const isExpanded = expandedPostIds.includes(post.id);
              const commentsOpen = openCommentsIds.includes(post.id);
              const comments = commentsByPost[post.id] ?? [];

              return (
                <article key={post.id} className="oj-panel overflow-hidden">
                  <div className="space-y-3 p-5">
                    {/* Post header */}
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                        {post.author_avatar_url ? (
                          <img
                            src={post.author_avatar_url}
                            alt={post.author_username || 'admin'}
                            className="h-6 w-6 rounded-full object-cover"
                          />
                        ) : (
                          <span className="flex h-6 w-6 items-center justify-center rounded-full bg-teal-50 text-[#0f766e]">
                            <User className="h-3.5 w-3.5" />
                          </span>
                        )}
                        <span className="font-semibold text-slate-800">
                          {post.author_username || 'Ban quản trị'}
                        </span>
                        <span>·</span>
                        <span>{new Date(post.created_at).toLocaleString('vi-VN')}</span>
                        <span className="rounded bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-600">
                          {post.tag}
                        </span>
                        {post.is_pinned && (
                          <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-500" aria-label="Đã ghim" />
                        )}
                      </div>
                      {canManagePosts && (
                        <button
                          type="button"
                          onClick={() => void handleDeletePost(post.id)}
                          title="Xoá bài viết"
                          className="rounded p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      )}
                    </div>

                    <h2 className="text-xl font-bold leading-snug text-[#0f766e]">
                      {post.title}
                    </h2>

                    <div className={isLong && !isExpanded ? 'relative max-h-72 overflow-hidden' : ''}>
                      <MarkdownRenderer content={post.content_md} allowHtml />
                      {isLong && !isExpanded && (
                        <div className="pointer-events-none absolute inset-x-0 bottom-0 flex h-16 items-end justify-end bg-gradient-to-t from-white via-white/90 to-transparent pr-1 pb-1">
                          <button
                            type="button"
                            onClick={() => setExpandedPostIds((prev) => [...prev, post.id])}
                            className="pointer-events-auto rounded px-2 py-0.5 text-xs font-semibold text-[#0f766e] hover:underline"
                          >
                            ...Xem thêm
                          </button>
                        </div>
                      )}
                    </div>
                    {isLong && isExpanded && (
                      <button
                        type="button"
                        onClick={() => setExpandedPostIds((prev) => prev.filter((x) => x !== post.id))}
                        className="text-xs font-semibold text-slate-500 hover:text-[#0f766e]"
                      >
                        Thu gọn
                      </button>
                    )}
                  </div>

                  {/* Action bar (Like / Comment) */}
                  <div className="flex items-center gap-6 border-t border-slate-100 bg-slate-50/50 px-5 py-2.5 text-xs text-slate-600">
                    <button
                      type="button"
                      disabled={!isAuthenticated}
                      onClick={() => void handleToggleLike(post.id)}
                      className={`inline-flex items-center gap-1.5 font-medium transition ${
                        post.liked_by_me ? 'text-[#0f766e]' : 'hover:text-[#0f766e]'
                      } disabled:cursor-not-allowed disabled:opacity-60`}
                    >
                      <ThumbsUp className={`h-4 w-4 ${post.liked_by_me ? 'fill-[#0f766e]' : ''}`} />
                      <span>{post.likes_count}</span>
                      <span>Thích</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleToggleComments(post.id)}
                      className="inline-flex items-center gap-1.5 font-medium transition hover:text-[#0f766e]"
                    >
                      <MessageSquare className="h-4 w-4" />
                      <span>Bình luận</span>
                      <span className="font-mono">{post.comments_count}</span>
                    </button>
                  </div>

                  {/* Expandable comments drawer */}
                  {commentsOpen && (
                    <div className="space-y-3 border-t border-slate-100 bg-slate-50/40 px-5 py-3">
                      {comments.length === 0 ? (
                        <p className="text-xs text-slate-500">Chưa có bình luận nào.</p>
                      ) : (
                        <div className="space-y-2">
                          {comments.map((c) => (
                            <div key={c.id} className="rounded-md border border-slate-200 bg-white px-3 py-2 text-xs">
                              <div className="flex items-center gap-2 text-slate-500">
                                <Link to={`/users/${c.username}`} className="font-semibold text-slate-900 hover:text-[#0f766e]">
                                  {c.username}
                                </Link>
                                <span>· {new Date(c.created_at).toLocaleString('vi-VN')}</span>
                              </div>
                              <p className="mt-1 whitespace-pre-wrap text-slate-700">{c.content}</p>
                            </div>
                          ))}
                        </div>
                      )}
                      {isAuthenticated ? (
                        <form onSubmit={(e) => void handleAddComment(e, post.id)} className="flex gap-2">
                          <Input
                            placeholder="Viết bình luận..."
                            value={commentDrafts[post.id] ?? ''}
                            onChange={(e) =>
                              setCommentDrafts((prev) => ({ ...prev, [post.id]: e.target.value }))
                            }
                            className="h-8 bg-white text-xs"
                          />
                          <Button type="submit" size="sm" className="h-8 bg-[#0f766e] px-3 text-xs text-white">
                            <Send className="h-3.5 w-3.5" />
                          </Button>
                        </form>
                      ) : (
                        <p className="text-xs text-slate-500">
                          <Link to="/login" className="font-semibold text-[#0f766e] hover:underline">Đăng nhập</Link> để bình luận.
                        </p>
                      )}
                    </div>
                  )}
                </article>
              );
            })
          )}
        </div>

        {/* RIGHT STICKY SIDEBAR */}
        <aside className="space-y-4 lg:sticky lg:top-16">
          {/* My Rating Mini Summary */}
          {myRating && myTier && (
            <div className="oj-panel overflow-hidden">
              <div className="oj-sidebox-title flex items-center justify-between">
                <span className="inline-flex items-center gap-1.5">
                  <Award className="h-4 w-4 text-[#0f766e]" />
                  <span>{myRating.username}</span>
                </span>
                <span className={`rounded border px-1.5 py-0.5 text-[10px] font-semibold ${myTier.badgeClass}`}>
                  {myTier.name}
                </span>
              </div>
              <dl className="divide-y divide-slate-100 text-xs">
                <div className="flex items-center justify-between px-3.5 py-2">
                  <dt className="text-slate-500">Rating</dt>
                  <dd className={`font-mono font-bold ${myTier.textClass}`}>
                    {myRating.rating}
                    {latestHistory && (
                      <span className={`ml-1.5 text-[11px] ${latestHistory.delta >= 0 ? 'text-emerald-600' : 'text-rose-600'}`}>
                        ({latestHistory.delta >= 0 ? `+${latestHistory.delta}` : latestHistory.delta})
                      </span>
                    )}
                  </dd>
                </div>
                <div className="flex items-center justify-between px-3.5 py-2">
                  <dt className="text-slate-500">Bài đã giải</dt>
                  <dd className="font-mono font-semibold text-slate-900">{myRating.solved_count}</dd>
                </div>
                <div className="flex items-center justify-between px-3.5 py-2">
                  <dt className="text-slate-500">Tổng điểm</dt>
                  <dd className="font-mono font-semibold text-slate-900">{myRating.total_score}</dd>
                </div>
                <div className="flex items-center justify-between px-3.5 py-2">
                  <dt className="text-slate-500">Hạng Rating</dt>
                  <dd className="font-mono font-semibold text-slate-900">#{myRating.rating_rank || myRating.rank}</dd>
                </div>
                <div className="flex items-center justify-between px-3.5 py-2">
                  <dt className="text-slate-500">Hạng điểm</dt>
                  <dd className="font-mono font-semibold text-slate-900">#{myRating.score_rank || myRating.rank}</dd>
                </div>
                <div className="flex items-center justify-between px-3.5 py-2">
                  <dt className="text-slate-500">Đóng góp</dt>
                  <dd className="font-mono font-semibold text-emerald-700">{myRating.contribution}</dd>
                </div>
              </dl>
              <div className="border-t border-slate-100 bg-slate-50/60 px-3.5 py-2 text-center">
                <Link to={`/users/${myRating.username}`} className="text-xs font-medium text-[#0f766e] hover:underline">
                  Trang cá nhân →
                </Link>
              </div>
            </div>
          )}

          {/* Recent Contests */}
          <div className="oj-panel overflow-hidden">
            <div className="oj-sidebox-title flex items-center justify-between">
              <span className="inline-flex items-center gap-1.5">
                <Trophy className="h-4 w-4 text-amber-500" />
                <span>Kỳ thi gần đây</span>
              </span>
              <Link to="/contests" className="text-[11px] font-medium text-[#0f766e] hover:underline">
                Tất cả →
              </Link>
            </div>
            {!summary || summary.recent_contests.length === 0 ? (
              <p className="px-4 py-5 text-center text-xs text-slate-500">Chưa có kỳ thi nào.</p>
            ) : (
              <div className="divide-y divide-slate-100">
                {summary.recent_contests.map((c) => (
                  <div key={c.id} className="space-y-0.5 px-3.5 py-2.5 text-xs hover:bg-slate-50">
                    <Link to={`/contests/${c.id}`} className="block truncate font-semibold text-slate-900 hover:text-[#0f766e]">
                      {c.title}
                    </Link>
                    <p className="flex items-center gap-2 font-mono text-[11px] text-slate-500">
                      <Calendar className="h-3 w-3" />
                      {formatDateShortVi(c.start_time)}
                      <span>· {c.is_rated !== false ? 'Rated' : 'Unrated'}</span>
                    </p>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Top Rating */}
          <div className="oj-panel overflow-hidden">
            <div className="oj-sidebox-title flex items-center justify-between">
              <span>Top Rating</span>
              <span className="text-[11px] font-normal text-slate-500">Top 10</span>
            </div>
            {!summary || summary.top_rated.length === 0 ? (
              <p className="px-4 py-5 text-center text-xs text-slate-500">Chưa có dữ liệu.</p>
            ) : (
              <div className="divide-y divide-slate-100">
                {summary.top_rated.map((u) => {
                  const tier = getRatingTierMeta(u.rating);
                  return (
                    <div key={u.user_id} className="flex items-center justify-between gap-2 px-3.5 py-2 text-xs hover:bg-slate-50">
                      <div className="flex min-w-0 items-center gap-2">
                        <span className="w-6 shrink-0 font-mono font-bold text-slate-500">#{u.rank}</span>
                        <Link to={`/users/${u.username}`} className={`truncate font-semibold hover:underline ${tier.textClass}`}>
                          {u.username}
                        </Link>
                      </div>
                      <span className={`font-mono font-bold tabular-nums ${tier.textClass}`}>{u.rating}</span>
                    </div>
                  );
                })}
              </div>
            )}
            <div className="border-t border-slate-100 bg-slate-50/60 px-3.5 py-2 text-center">
              <Link to="/ratings" className="text-xs font-medium text-[#0f766e] hover:underline">
                Xem bảng xếp hạng →
              </Link>
            </div>
          </div>

          {/* Tier Legend */}
          <div className="oj-panel overflow-hidden">
            <div className="oj-sidebox-title">Thang điểm Rating</div>
            <div className="divide-y divide-slate-100 text-xs">
              {RATING_TIERS.map((t) => (
                <div key={t.name} className="flex items-center justify-between px-3.5 py-1.5">
                  <span className={`font-semibold ${t.textClass}`}>{t.name}</span>
                  <span className="font-mono text-[11px] text-slate-500">{t.range}</span>
                </div>
              ))}
            </div>
          </div>

          <div className="flex items-center justify-center gap-3 text-xs text-slate-500">
            <Link to="/proposals" className="hover:text-[#0f766e] hover:underline">Đề xuất bài tập</Link>
            <span>·</span>
            <Link to="/reports" className="hover:text-[#0f766e] hover:underline">Báo cáo lỗi</Link>
            <ArrowRight className="h-3 w-3" />
          </div>
        </aside>
      </div>
    </main>
  );
}
