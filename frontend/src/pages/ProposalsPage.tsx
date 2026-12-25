import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Check, Lightbulb, Plus, Trophy, X, FileText } from 'lucide-react';
import { Link, useSearchParams } from 'react-router-dom';
import MarkdownRenderer from '@/components/MarkdownRenderer';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { useAuth } from '@/context/AuthContext';
import {
  createProposal,
  fetchProposals,
  reviewProposal,
} from '@/services/communityService';
import type { ProposalItem, ProposalType } from '@/types/community';

const TYPE_META: Record<ProposalType, { label: string; icon: typeof Lightbulb; cls: string }> = {
  IDEA: { label: 'Đề xuất ý tưởng', icon: Lightbulb, cls: 'border-amber-200 bg-amber-50 text-amber-800' },
  PROBLEM: { label: 'Đề xuất bài tập', icon: FileText, cls: 'border-teal-200 bg-teal-50 text-[#0f766e]' },
  CONTEST: { label: 'Đề xuất kỳ thi', icon: Trophy, cls: 'border-blue-200 bg-blue-50 text-blue-700' },
};

const STATUS_META = {
  PENDING: { label: 'Chờ duyệt', cls: 'border-amber-200 bg-amber-50 text-amber-700' },
  APPROVED: { label: 'Đã duyệt', cls: 'border-emerald-200 bg-emerald-50 text-emerald-700' },
  REJECTED: { label: 'Từ chối', cls: 'border-rose-200 bg-rose-50 text-rose-700' },
};

export function ProposalsPage() {
  const { status: authStatus } = useAuth();
  const isAuthenticated = authStatus === 'authenticated';
  const [searchParams, setSearchParams] = useSearchParams();
  const rawType = (searchParams.get('type') || 'ALL').toUpperCase();
  const activeFilter: ProposalType | 'ALL' =
    rawType === 'PROBLEM' || rawType === 'CONTEST' || rawType === 'IDEA' ? rawType : 'ALL';

  const [items, setItems] = useState<ProposalItem[]>([]);
  const [canReview, setCanReview] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [showForm, setShowForm] = useState(false);
  const [formType, setFormType] = useState<ProposalType>(
    activeFilter === 'ALL' ? 'PROBLEM' : activeFilter,
  );
  const [title, setTitle] = useState('');
  const [contentMd, setContentMd] = useState('');
  const [difficulty, setDifficulty] = useState('EASY');
  const [sampleInput, setSampleInput] = useState('');
  const [sampleOutput, setSampleOutput] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (activeFilter !== 'ALL') setFormType(activeFilter);
  }, [activeFilter]);

  const loadProposals = useCallback(async (signal?: AbortSignal) => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetchProposals(activeFilter, signal);
      if (signal?.aborted) return;
      setItems(res.items);
      setCanReview(res.can_review);
    } catch (err) {
      if ((err as { code?: string }).code === 'ABORTED') return;
      setError(err instanceof Error ? err.message : 'Không thể tải danh sách đề xuất.');
    } finally {
      if (!signal?.aborted) setLoading(false);
    }
  }, [activeFilter]);

  useEffect(() => {
    const controller = new AbortController();
    void loadProposals(controller.signal);
    return () => controller.abort();
  }, [loadProposals]);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    setNotice(null);
    try {
      await createProposal({
        proposal_type: formType,
        title: title.trim(),
        content_md: contentMd.trim(),
        difficulty: formType === 'PROBLEM' ? difficulty : null,
        sample_input: formType === 'PROBLEM' && sampleInput ? sampleInput : null,
        sample_output: formType === 'PROBLEM' && sampleOutput ? sampleOutput : null,
      });
      setTitle('');
      setContentMd('');
      setSampleInput('');
      setSampleOutput('');
      setShowForm(false);
      setNotice('Đã gửi đề xuất thành công! Đội ngũ Setter/Admin sẽ sớm phản hồi.');
      await loadProposals();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể gửi đề xuất.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleReview(id: number, action: 'APPROVE' | 'REJECT') {
    const note = window.prompt(
      action === 'APPROVE' ? 'Ghi chú duyệt (tuỳ chọn):' : 'Lý do từ chối (tuỳ chọn):',
      '',
    );
    if (note === null) return;
    setError(null);
    try {
      await reviewProposal(id, action, note);
      setNotice(action === 'APPROVE' ? 'Đã duyệt đề xuất.' : 'Đã từ chối đề xuất.');
      await loadProposals();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể cập nhật trạng thái đề xuất.');
    }
  }

  return (
    <main className="mx-auto w-full max-w-5xl flex-1 space-y-5 px-4 py-6 sm:px-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Đề xuất cộng đồng
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Đóng góp ý tưởng tính năng, bài tập mới hoặc kịch bản kỳ thi cho cộng đồng ANTOJ.
          </p>
        </div>
        {isAuthenticated ? (
          <Button
            type="button"
            size="sm"
            className="h-9 bg-[#0f766e] text-xs text-white hover:bg-[#0d655e]"
            onClick={() => setShowForm((v) => !v)}
          >
            <Plus className="h-4 w-4" />
            {showForm ? 'Đóng form' : 'Gửi đề xuất mới'}
          </Button>
        ) : (
          <Button asChild size="sm" variant="outline" className="h-9 border-[#dfe3ea] text-xs">
            <Link to="/login">Đăng nhập để gửi đề xuất</Link>
          </Button>
        )}
      </div>

      {/* Type filter tabs */}
      <div className="oj-panel flex items-center gap-1 overflow-x-auto p-1.5">
        {([
          { key: 'ALL', label: 'Tất cả' },
          { key: 'PROBLEM', label: 'Đề xuất bài tập' },
          { key: 'CONTEST', label: 'Đề xuất kỳ thi' },
          { key: 'IDEA', label: 'Đề xuất ý tưởng' },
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
              onChange={(e) => setFormType(e.target.value as ProposalType)}
              className="h-9 rounded-md border border-[#dfe3ea] bg-white px-3 text-sm"
            >
              <option value="PROBLEM">Đề xuất bài tập</option>
              <option value="CONTEST">Đề xuất kỳ thi</option>
              <option value="IDEA">Đề xuất ý tưởng</option>
            </select>
            {formType === 'PROBLEM' && (
              <select
                value={difficulty}
                onChange={(e) => setDifficulty(e.target.value)}
                className="h-9 rounded-md border border-[#dfe3ea] bg-white px-3 text-sm"
              >
                <option value="EASY">Độ khó: Dễ (EASY)</option>
                <option value="MEDIUM">Độ khó: Trung bình (MEDIUM)</option>
                <option value="HARD">Độ khó: Khó (HARD)</option>
              </select>
            )}
          </div>
          <Input
            required
            minLength={3}
            placeholder="Tiêu đề đề xuất *"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            className="h-9 text-sm"
          />
          <Textarea
            required
            minLength={10}
            rows={5}
            placeholder="Mô tả chi tiết (hỗ trợ Markdown & LaTeX) *"
            value={contentMd}
            onChange={(e) => setContentMd(e.target.value)}
            className="text-sm"
          />
          {formType === 'PROBLEM' && (
            <div className="grid gap-3 sm:grid-cols-2">
              <Textarea
                rows={3}
                placeholder="Sample Input (tuỳ chọn)"
                value={sampleInput}
                onChange={(e) => setSampleInput(e.target.value)}
                className="font-mono text-xs"
              />
              <Textarea
                rows={3}
                placeholder="Sample Output (tuỳ chọn)"
                value={sampleOutput}
                onChange={(e) => setSampleOutput(e.target.value)}
                className="font-mono text-xs"
              />
            </div>
          )}
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" size="sm" onClick={() => setShowForm(false)}>
              Hủy
            </Button>
            <Button type="submit" size="sm" disabled={submitting} className="bg-[#0f766e] text-white">
              {submitting ? 'Đang gửi...' : 'Gửi đề xuất'}
            </Button>
          </div>
        </form>
      )}

      {loading ? (
        <div className="oj-panel h-32 animate-pulse bg-slate-100" />
      ) : items.length === 0 ? (
        <div className="oj-panel py-12 text-center text-sm text-slate-500">
          Chưa có đề xuất nào trong mục này.
        </div>
      ) : (
        <div className="space-y-3">
          {items.map((item) => {
            const tm = TYPE_META[item.proposal_type];
            const sm = STATUS_META[item.status];
            return (
              <article key={item.id} className="oj-panel space-y-2.5 p-4">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className={`rounded border px-2 py-0.5 text-[10px] font-semibold ${tm.cls}`}>
                        {tm.label}
                      </span>
                      <span className={`rounded border px-2 py-0.5 text-[10px] font-semibold ${sm.cls}`}>
                        {sm.label}
                      </span>
                      {item.difficulty && (
                        <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-slate-700">
                          {item.difficulty}
                        </span>
                      )}
                    </div>
                    <h2 className="text-base font-bold text-slate-900">{item.title}</h2>
                    <p className="text-xs text-slate-500">
                      Đề xuất bởi{' '}
                      <Link to={`/users/${item.username}`} className="font-semibold text-[#0f766e] hover:underline">
                        {item.username}
                      </Link>{' '}
                      · {new Date(item.created_at).toLocaleString('vi-VN')}
                    </p>
                  </div>
                  {canReview && item.status === 'PENDING' && (
                    <div className="flex items-center gap-1.5">
                      <Button
                        type="button"
                        size="sm"
                        className="h-7 bg-emerald-600 px-2.5 text-xs text-white hover:bg-emerald-700"
                        onClick={() => void handleReview(item.id, 'APPROVE')}
                      >
                        <Check className="h-3.5 w-3.5" /> Duyệt
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        className="h-7 border-rose-200 px-2.5 text-xs text-rose-600 hover:bg-rose-50"
                        onClick={() => void handleReview(item.id, 'REJECT')}
                      >
                        <X className="h-3.5 w-3.5" /> Từ chối
                      </Button>
                    </div>
                  )}
                </div>

                <MarkdownRenderer content={item.content_md} />

                {(item.sample_input || item.sample_output) && (
                  <div className="grid gap-2 pt-1 sm:grid-cols-2">
                    <pre className="rounded border border-slate-200 bg-slate-50 p-2 font-mono text-xs">{item.sample_input || '(trống)'}</pre>
                    <pre className="rounded border border-slate-200 bg-slate-50 p-2 font-mono text-xs">{item.sample_output || '(trống)'}</pre>
                  </div>
                )}

                {item.review_note && (
                  <div className="rounded border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-600">
                    <strong>Phản hồi ({item.reviewer_username || 'Admin'}):</strong> {item.review_note}
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}
    </main>
  );
}
