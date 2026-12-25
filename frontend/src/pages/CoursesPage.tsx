import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  ArrowRight,
  BookOpen,
  CheckCircle2,
  ClipboardList,
  Code2,
  Globe,
  Lock,
  Plus,
  Search,
  Trophy,
  Users,
  X,
} from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { useAuth } from '@/context/AuthContext';
import {
  createOrg,
  joinOrg,
  leaveOrg,
  listOrgs,
} from '@/services/organizationService';
import type { OrganizationSummary } from '@/types/organization';

export function CoursesPage() {
  const { status } = useAuth();
  const navigate = useNavigate();
  const isAuthenticated = status === 'authenticated';

  const [orgs, setOrgs] = useState<OrganizationSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [searchInput, setSearchInput] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [onlyMine, setOnlyMine] = useState(false);

  const [busyOrgId, setBusyOrgId] = useState<number | null>(null);
  const [actionMessage, setActionMessage] = useState<string | null>(null);

  const [showCreateForm, setShowCreateForm] = useState(false);
  const [formCode, setFormCode] = useState('');
  const [formName, setFormName] = useState('');
  const [formDesc, setFormDesc] = useState('');
  const [formPublic, setFormPublic] = useState(true);
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);

  const fetchOrgs = useCallback(
    async (signal?: AbortSignal) => {
      setLoading(true);
      setError(null);
      try {
        const res = await listOrgs(
          { search: searchQuery, onlyMine: isAuthenticated && onlyMine },
          signal,
        );
        setOrgs(res.items);
      } catch (err) {
        if ((err as { code?: string }).code === 'ABORTED') return;
        setError(
          err instanceof Error
            ? err.message
            : 'Không thể tải danh sách nhóm / lớp học.',
        );
      } finally {
        setLoading(false);
      }
    },
    [searchQuery, onlyMine, isAuthenticated],
  );

  useEffect(() => {
    const controller = new AbortController();
    void fetchOrgs(controller.signal);
    return () => controller.abort();
  }, [fetchOrgs]);

  const handleSearchSubmit = (e: FormEvent) => {
    e.preventDefault();
    setSearchQuery(searchInput.trim());
  };

  const handleToggleMembership = async (org: OrganizationSummary) => {
    if (!isAuthenticated) {
      navigate('/login');
      return;
    }
    setBusyOrgId(org.id);
    setActionMessage(null);
    setError(null);
    try {
      const res = org.is_member ? await leaveOrg(org.id) : await joinOrg(org.id);
      setOrgs((prev) =>
        prev
          .map((item) =>
            item.id === org.id
              ? {
                  ...item,
                  is_member: res.is_member,
                  my_role: res.role,
                  member_count: res.member_count,
                }
              : item,
          )
          .filter((item) => !(onlyMine && !item.is_member)),
      );
      setActionMessage(
        res.is_member
          ? `Đã tham gia nhóm "${org.name}".`
          : `Đã rời khỏi nhóm "${org.name}".`,
      );
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Không thể cập nhật trạng thái tham gia nhóm.',
      );
    } finally {
      setBusyOrgId(null);
    }
  };

  const handleCreateOrg = async (e: FormEvent) => {
    e.preventDefault();
    if (!isAuthenticated) {
      navigate('/login');
      return;
    }
    setCreating(true);
    setCreateError(null);
    try {
      const created = await createOrg({
        code: formCode.trim(),
        name: formName.trim(),
        description: formDesc.trim() || null,
        is_public: formPublic,
      });
      setFormCode('');
      setFormName('');
      setFormDesc('');
      setFormPublic(true);
      setShowCreateForm(false);
      navigate(`/orgs/${created.id}`);
    } catch (err) {
      setCreateError(
        err instanceof Error ? err.message : 'Không thể tạo nhóm mới.',
      );
    } finally {
      setCreating(false);
    }
  };

  return (
    <main className="mx-auto w-full max-w-6xl flex-1 space-y-5 px-4 py-6 sm:px-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-bold tracking-tight text-slate-900">
            <Users className="h-6 w-6 text-[#0f766e]" />
            Nhóm / Tổ chức (Org)
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Người dùng có thể tạo nhóm riêng, đăng ký làm Setter nội bộ và tổ chức bài tập, kỳ thi nội bộ không cần quyền Admin/Setter toàn hệ thống.
          </p>
        </div>

        <Button
          type="button"
          onClick={() => {
            if (!isAuthenticated) {
              navigate('/login');
              return;
            }
            setShowCreateForm((prev) => !prev);
            setCreateError(null);
          }}
          className="h-9 shrink-0 bg-[#0f766e] text-white hover:bg-[#0d655e]"
        >
          {showCreateForm ? (
            <>
              <X className="h-4 w-4" /> Đóng biểu mẫu
            </>
          ) : (
            <>
              <Plus className="h-4 w-4" /> Tạo nhóm mới
            </>
          )}
        </Button>
      </div>

      {showCreateForm && (
        <section className="rounded-lg border border-[#1fa6a0]/40 bg-white p-5 shadow-xs">
          <h2 className="mb-3 text-base font-semibold text-slate-900">
            Tạo nhóm / lớp học mới
          </h2>
          <form onSubmit={handleCreateOrg} className="space-y-4">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="space-y-1">
                <label className="text-xs font-medium text-slate-700">
                  Mã nhóm (duy nhất, viết hoa không dấu) *
                </label>
                <input
                  type="text"
                  required
                  value={formCode}
                  onChange={(e) => setFormCode(e.target.value)}
                  placeholder="VD: CPP-K2026"
                  className="h-9 w-full rounded-md border border-[#dfe3ea] bg-white px-3 font-mono text-sm uppercase focus:border-[#1fa6a0] focus:outline-none"
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-medium text-slate-700">
                  Tên nhóm / lớp học *
                </label>
                <input
                  type="text"
                  required
                  value={formName}
                  onChange={(e) => setFormName(e.target.value)}
                  placeholder="VD: Lập trình C++ Nâng cao"
                  className="h-9 w-full rounded-md border border-[#dfe3ea] bg-white px-3 text-sm focus:border-[#1fa6a0] focus:outline-none"
                />
              </div>
            </div>

            <div className="space-y-1">
              <label className="text-xs font-medium text-slate-700">Mô tả</label>
              <textarea
                rows={2}
                value={formDesc}
                onChange={(e) => setFormDesc(e.target.value)}
                placeholder="Giới thiệu mục tiêu, nội dung khóa học và đối tượng tham gia..."
                className="w-full rounded-md border border-[#dfe3ea] bg-white px-3 py-2 text-sm focus:border-[#1fa6a0] focus:outline-none"
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3">
              <label className="flex cursor-pointer items-center gap-2 text-sm text-slate-700">
                <input
                  type="checkbox"
                  checked={formPublic}
                  onChange={(e) => setFormPublic(e.target.checked)}
                  className="h-4 w-4 rounded border-slate-300 accent-[#0f766e]"
                />
                Cho phép mọi người tự do tham gia (công khai)
              </label>

              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setShowCreateForm(false)}
                  className="h-9 border-[#dfe3ea]"
                >
                  Hủy
                </Button>
                <Button
                  type="submit"
                  disabled={creating}
                  className="h-9 bg-[#0f766e] text-white hover:bg-[#0d655e]"
                >
                  {creating ? 'Đang tạo...' : 'Tạo nhóm'}
                </Button>
              </div>
            </div>

            {createError && (
              <p className="rounded border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
                {createError}
              </p>
            )}
          </form>
        </section>
      )}

      {/* Search & Filter */}
      <div className="flex flex-col gap-3 rounded-lg border border-[#dfe3ea] bg-white p-3 sm:flex-row sm:items-center sm:justify-between">
        <form onSubmit={handleSearchSubmit} className="flex flex-1 items-center gap-2">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4 text-slate-400" />
            <input
              type="text"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Tìm theo tên nhóm, mã lớp hoặc mô tả..."
              className="h-9 w-full rounded-md border border-[#dfe3ea] bg-slate-50 pl-8 pr-3 text-sm focus:border-[#1fa6a0] focus:bg-white focus:outline-none"
            />
          </div>
          <Button type="submit" variant="outline" className="h-9 border-[#dfe3ea] text-sm">
            Tìm kiếm
          </Button>
        </form>

        <div className="inline-flex rounded-md border border-[#dfe3ea] bg-slate-50 p-0.5">
          <button
            type="button"
            onClick={() => setOnlyMine(false)}
            className={`rounded px-3 py-1.5 text-xs font-medium transition-colors ${
              !onlyMine
                ? 'bg-white text-[#0f766e] shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Tất cả
          </button>
          <button
            type="button"
            onClick={() => {
              if (!isAuthenticated) {
                navigate('/login');
                return;
              }
              setOnlyMine(true);
            }}
            className={`rounded px-3 py-1.5 text-xs font-medium transition-colors ${
              onlyMine
                ? 'bg-white text-[#0f766e] shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Nhóm của tôi
          </button>
        </div>
      </div>

      {actionMessage && (
        <div className="rounded-md border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-800">
          {actionMessage}
        </div>
      )}

      {error && (
        <div className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
          {error}
        </div>
      )}

      {loading ? (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
          {[1, 2, 3].map((i) => (
            <div
              key={i}
              className="h-52 animate-pulse rounded-lg border border-[#dfe3ea] bg-white p-5"
            />
          ))}
        </div>
      ) : orgs.length === 0 ? (
        <div className="rounded-lg border border-dashed border-[#dfe3ea] bg-white py-14 text-center">
          <Users className="mx-auto mb-2 h-8 w-8 text-slate-300" />
          <p className="text-sm font-medium text-slate-700">
            {onlyMine
              ? 'Bạn chưa tham gia nhóm / lớp học nào.'
              : 'Không tìm thấy nhóm / lớp học phù hợp.'}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Thử đổi từ khóa tìm kiếm hoặc tạo nhóm mới để bắt đầu.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
          {orgs.map((org) => (
            <article
              key={org.id}
              className="flex flex-col justify-between rounded-lg border border-[#dfe3ea] bg-white p-5 transition-colors hover:border-[#1fa6a0]"
            >
              <div className="space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1 rounded border border-[#1fa6a0]/30 bg-[#1fa6a0]/10 px-2 py-0.5 font-mono text-[11px] font-semibold text-[#0f766e]">
                    {org.is_public ? (
                      <Globe className="h-3 w-3" />
                    ) : (
                      <Lock className="h-3 w-3" />
                    )}
                    {org.code}
                  </span>
                  {org.my_role && (
                    <span className="rounded bg-slate-100 px-2 py-0.5 text-[10px] font-semibold uppercase text-slate-700">
                      {org.my_role}
                    </span>
                  )}
                </div>

                <Link
                  to={`/orgs/${org.id}`}
                  className="block text-base font-bold leading-snug text-slate-900 hover:text-[#0f766e]"
                >
                  {org.name}
                </Link>

                {org.created_by_username && (
                  <p className="text-xs text-slate-500">
                    Phụ trách:{' '}
                    <span className="font-medium text-slate-700">
                      {org.created_by_username}
                    </span>
                  </p>
                )}

                <p className="line-clamp-3 text-sm text-slate-600">
                  {org.description || 'Chưa có mô tả cho nhóm này.'}
                </p>
              </div>

              <div className="mt-4 space-y-3 border-t border-slate-100 pt-3">
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-600">
                  <span className="inline-flex items-center gap-1">
                    <Users className="h-3.5 w-3.5 text-slate-400" />
                    {org.member_count} TV
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <Code2 className="h-3.5 w-3.5 text-slate-400" />
                    {org.problem_count} bài
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <Trophy className="h-3.5 w-3.5 text-slate-400" />
                    {org.contest_count} thi
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <BookOpen className="h-3.5 w-3.5 text-slate-400" />
                    {org.course_count} khóa
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <ClipboardList className="h-3.5 w-3.5 text-slate-400" />
                    {org.quiz_count} quiz
                  </span>
                </div>

                <div className="flex items-center gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={busyOrgId === org.id}
                    onClick={() => void handleToggleMembership(org)}
                    className={`h-8 flex-1 text-xs ${
                      org.is_member
                        ? 'border-emerald-200 bg-emerald-50 text-emerald-800 hover:bg-emerald-100'
                        : 'border-[#dfe3ea] text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    {org.is_member ? (
                      <>
                        <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                        Rời nhóm
                      </>
                    ) : (
                      'Tham gia'
                    )}
                  </Button>
                  <Button
                    asChild
                    size="sm"
                    className="h-8 flex-1 bg-[#0f766e] text-xs text-white hover:bg-[#0d655e]"
                  >
                    <Link to={`/orgs/${org.id}`}>
                      Vào nhóm <ArrowRight className="h-3.5 w-3.5" />
                    </Link>
                  </Button>
                </div>
              </div>
            </article>
          ))}
        </div>
      )}
    </main>
  );
}
