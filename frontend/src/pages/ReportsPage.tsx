import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { AlertTriangle, Bug, Flag, Plus } from 'lucide-react';
import { Link, useSearchParams } from 'react-router-dom';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { useAuth } from '@/context/AuthContext';
import {
  createReport,
  fetchReports,
  updateReportStatus,
} from '@/services/communityService';
import type { ReportItem, ReportStatus, ReportType } from '@/types/community';

const TYPE_META: Record<ReportType, { label: string; icon: typeof Bug; cls: string }> = {
  BUG: { label: 'Báo cáo lỗi', icon: Bug, cls: 'border-rose-200 bg-rose-50 text-rose-700' },
  CHEATING: { label: 'Báo cáo tiêu cực', icon: AlertTriangle, cls: 'border-amber-200 bg-amber-50 text-amber-800' },
  OTHER: { label: 'Khác', icon: Flag, cls: 'border-slate-200 bg-slate-50 text-slate-700' },
};

const STATUS_META: Record<ReportStatus, { label: string; cls: string }> = {
  OPEN: { label: 'Mới mở', cls: 'border-sky-200 bg-sky-50 text-sky-700' },
  IN_PROGRESS: { label: 'Đang xử lý', cls: 'border-amber-200 bg-amber-50 text-amber-700' },
  RESOLVED: { label: 'Đã xử lý', cls: 'border-emerald-200 bg-emerald-50 text-emerald-700' },
  DISMISSED: { label: 'Bỏ qua', cls: 'border-slate-200 bg-slate-100 text-slate-600' },
};

export function ReportsPage() {
  const { status: authStatus } = useAuth();
  const isAuthenticated = authStatus === 'authenticated';
  const [searchParams, setSearchParams] = useSearchParams();
  const rawType = (searchParams.get('type') || 'ALL').toUpperCase();
  const activeFilter: ReportType | 'ALL' =
    rawType === 'BUG' || rawType === 'CHEATING' || rawType === 'OTHER' ? rawType : 'ALL';

  const [items, setItems] = useState<ReportItem[]>([]);
  const [canManage, setCanManage] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [showForm, setShowForm] = useState(true);
  const [formType, setFormType] = useState<ReportType>(
    activeFilter === 'ALL' ? 'BUG' : activeFilter,
  );
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [targetUrl, setTargetUrl] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (activeFilter !== 'ALL') setFormType(activeFilter);
  }, [activeFilter]);

  const loadReports = useCallback(async (signal?: AbortSignal) => {
    if (!isAuthenticated) return;
    setLoading(true);
    setError(null);
    try {
      const res = await fetchReports(activeFilter, signal);
      if (signal?.aborted) return;
      setItems(res.items);
      setCanManage(res.can_manage);
    } catch (err) {
      if ((err as { code?: string }).code === 'ABORTED') return;
      setError(err instanceof Error ? err.message : 'Không thể tải danh sách báo cáo.');
    } finally {
      if (!signal?.aborted) setLoading(false);
    }
  }, [activeFilter, isAuthenticated]);

  useEffect(() => {
    const controller = new AbortController();
    void loadReports(controller.signal);
    return () => controller.abort();
  }, [loadReports]);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    setNotice(null);
    try {
      await createReport({
        report_type: formType,
        title: title.trim(),
        description: description.trim(),
        target_url: targetUrl.trim() || null,
      });
      setTitle('');
      setDescription('');
      setTargetUrl('');
      setNotice('Đã gửi báo cáo. Ban quản trị sẽ kiểm tra và xử lý sớm nhất.');
      await loadReports();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể gửi báo cáo.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleStatusUpdate(id: number, newStatus: ReportStatus) {
    setError(null);
    try {
      await updateReportStatus(id, newStatus);
      setNotice('Đã cập nhật trạng thái báo cáo.');
      await loadReports();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể cập nhật trạng thái.');
    }
  }

  if (!isAuthenticated) {
    return (
      <main className="mx-auto w-full max-w-2xl flex-1 px-4 py-16 text-center">
        <div className="oj-panel space-y-3 p-8">
          <AlertTriangle className="mx-auto h-10 w-10 text-amber-500" />
          <h1 className="text-xl font-bold text-slate-900">Báo cáo lỗi &amp; tiêu cực</h1>
          <p className="text-sm text-slate-600">
            Vui lòng đăng nhập để gửi báo cáo và theo dõi tiến độ xử lý của Ban quản trị.
          </p>
          <Button asChild size="sm" className="bg-[#0f766e] text-white">
            <Link to="/login">Đăng nhập ngay</Link>
          </Button>
        </div>
      </main>
    );
  }

  return (
    <main className="mx-auto w-full max-w-5xl flex-1 space-y-5 px-4 py-6 sm:px-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Báo cáo lỗi &amp; tiêu cực
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Báo cáo sự cố hệ thống, lỗi test case hoặc hành vi gian lận trong kỳ thi (riêng tư với Ban quản trị).
          </p>
        </div>
        <Button
          type="button"
          size="sm"
          className="h-9 bg-[#0f766e] text-xs text-white"
          onClick={() => setShowForm((v) => !v)}
        >
          <Plus className="h-4 w-4" />
          {showForm ? 'Ẩn form' : 'Tạo báo cáo mới'}
        </Button>
      </div>

      {error && (
        <Alert variant="destructive"><AlertDescription className="text-xs">{error}</AlertDescription></Alert>
      )}
      {notice && (
        <Alert variant="success"><AlertDescription className="text-xs">{notice}</AlertDescription></Alert>
      )}

      {showForm && (
        <form onSubmit={handleSubmit} className="oj-panel space-y-3 p-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <select
              value={formType}
              onChange={(e) => setFormType(e.target.value as ReportType)}
              className="h-9 rounded-md border border-[#dfe3ea] bg-white px-3 text-sm"
            >
              <option value="BUG">Báo cáo lỗi hệ thống / đề bài</option>
              <option value="CHEATING">Báo cáo tiêu cực / gian lận</option>
              <option value="OTHER">Khác</option>
            </select>
            <Input
              placeholder="Link liên quan (bài tập, kỳ thi, bài nộp...)"
              value={targetUrl}
              onChange={(e) => setTargetUrl(e.target.value)}
              className="h-9 text-sm"
            />
          </div>
          <Input
            required
            minLength={3}
            placeholder="Tiêu đề báo cáo *"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            className="h-9 text-sm"
          />
          <Textarea
            required
            minLength={10}
            rows={4}
            placeholder="Mô tả chi tiết lỗi hoặc bằng chứng tiêu cực *"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            className="text-sm"
          />
          <div className="flex justify-end">
            <Button type="submit" size="sm" disabled={submitting} className="bg-[#0f766e] text-white">
              {submitting ? 'Đang gửi...' : 'Gửi báo cáo'}
            </Button>
          </div>
        </form>
      )}

      <div className="oj-panel flex items-center gap-1 overflow-x-auto p-1.5">
        {([
          { key: 'ALL', label: 'Tất cả' },
          { key: 'BUG', label: 'Báo cáo lỗi' },
          { key: 'CHEATING', label: 'Báo cáo tiêu cực' },
          { key: 'OTHER', label: 'Khác' },
        ] as const).map((tab) => (
          <button
            key={tab.key}
            type="button"
            onClick={() => setSearchParams(tab.key === 'ALL' ? {} : { type: tab.key })}
            className={`shrink-0 whitespace-nowrap rounded px-3 py-1.5 text-xs font-medium transition ${
              activeFilter === tab.key
                ? 'bg-[#1fa6a0]/10 text-[#0f766e]'
                : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {loading ? (
        <div className="oj-panel h-24 animate-pulse bg-slate-100" />
      ) : items.length === 0 ? (
        <div className="oj-panel py-10 text-center text-sm text-slate-500">
          Chưa có báo cáo nào.
        </div>
      ) : (
        <div className="space-y-3">
          {items.map((r) => {
            const tm = TYPE_META[r.report_type];
            const sm = STATUS_META[r.status];
            return (
              <article key={r.id} className="oj-panel space-y-2 p-4">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className={`rounded border px-2 py-0.5 text-[10px] font-semibold ${tm.cls}`}>{tm.label}</span>
                      <span className={`rounded border px-2 py-0.5 text-[10px] font-semibold ${sm.cls}`}>{sm.label}</span>
                    </div>
                    <h2 className="text-sm font-bold text-slate-900">{r.title}</h2>
                    <p className="text-xs text-slate-500">
                      Bởi <strong>{r.username}</strong> · {new Date(r.created_at).toLocaleString('vi-VN')}
                    </p>
                  </div>
                  {canManage && (
                    <select
                      value={r.status}
                      onChange={(e) => void handleStatusUpdate(r.id, e.target.value as ReportStatus)}
                      className="h-7 rounded border border-[#dfe3ea] bg-white px-2 text-xs"
                    >
                      <option value="OPEN">Mới mở</option>
                      <option value="IN_PROGRESS">Đang xử lý</option>
                      <option value="RESOLVED">Đã xử lý</option>
                      <option value="DISMISSED">Bỏ qua</option>
                    </select>
                  )}
                </div>
                <p className="whitespace-pre-wrap text-xs text-slate-700">{r.description}</p>
                {r.target_url && (
                  <p className="text-xs text-slate-500">
                    Liên kết: <code className="rounded bg-slate-100 px-1.5 py-0.5">{r.target_url}</code>
                  </p>
                )}
              </article>
            );
          })}
        </div>
      )}
    </main>
  );
}
