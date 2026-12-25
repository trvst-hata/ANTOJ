import MarkdownRenderer from '@/components/MarkdownRenderer';
import { useCallback, useEffect, useState, type ChangeEvent, type FormEvent } from 'react';
import {
  Eye,
  EyeOff,
  FileArchive,
  Pencil,
  Plus,
  RotateCw,
  Search,
  Trash2,
  Upload,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { TagBadge } from '@/components/TagBadge';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { Textarea } from '@/components/ui/textarea';
import { useAuth } from '@/context/AuthContext';
import { ApiError } from '@/services/api';
import {
  createProblem,
  deleteProblem,
  deleteProblemTestCase,
  fetchManageProblems,
  fetchProblemDetail,
  fetchProblemTestCases,
  toggleTestCaseSample,
  updateProblem,
  uploadProblemTestCases,
} from '@/services/problemService';
import { fetchTags } from '@/services/tagService';
import type {
  ProblemDifficulty,
  ProblemManageSummary,
  ProblemVisibilityFilter,
  TestCaseManageItem,
} from '@/types/problem';
import type { Tag } from '@/types/tag';

const PAGE_SIZE = 10;

interface ProblemFormState {
  code: string;
  title: string;
  difficulty: ProblemDifficulty;
  time_limit_ms: string;
  memory_limit_mb: string;
  max_score: string;
  is_public: boolean;
  description: string;
  input_format: string;
  output_format: string;
  constraints: string;
}

const INITIAL_FORM: ProblemFormState = {
  code: '',
  title: '',
  difficulty: 'EASY',
  time_limit_ms: '1000',
  memory_limit_mb: '256',
  max_score: '100',
  is_public: false,
  description: '',
  input_format: '',
  output_format: '',
  constraints: '',
};

const DIFFICULTY_META: Record<
  ProblemDifficulty,
  { label: string; variant: 'success' | 'warning' | 'destructive' }
> = {
  EASY: { label: 'Dễ', variant: 'success' },
  MEDIUM: { label: 'Trung bình', variant: 'warning' },
  HARD: { label: 'Khó', variant: 'destructive' },
};

function previewText(value: string, maxLen = 80): string {
  const compact = value.replace(/\s+/g, ' ').trim();
  if (!compact) return '(trống)';
  return compact.length > maxLen ? `${compact.slice(0, maxLen)}…` : compact;
}

export function AdminProblemsPage() {
  const { user } = useAuth();
  const canManage =
    user?.role === 'SETTER' ||
    user?.role === 'ADMIN' ||
    user?.role === 'SUPER_ADMIN';

  const [searchInput, setSearchInput] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [difficultyFilter, setDifficultyFilter] = useState<ProblemDifficulty | 'ALL'>('ALL');
  const [visibilityFilter, setVisibilityFilter] = useState<ProblemVisibilityFilter>('ALL');
  const [page, setPage] = useState(1);
  const [refreshNonce, setRefreshNonce] = useState(0);

  const [items, setItems] = useState<ProblemManageSummary[]>([]);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [loading, setLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [feedbackMessage, setFeedbackMessage] = useState<string | null>(null);

  const [allTags, setAllTags] = useState<Tag[]>([]);
  const [selectedTagIds, setSelectedTagIds] = useState<number[]>([]);

  const [editingProblemId, setEditingProblemId] = useState<number | null>(null);
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [form, setForm] = useState<ProblemFormState>(INITIAL_FORM);
  const [formLoading, setFormLoading] = useState(false);
  const [formSaving, setFormSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const [selectedProblem, setSelectedProblem] = useState<ProblemManageSummary | null>(null);
  const [testCases, setTestCases] = useState<TestCaseManageItem[]>([]);
  const [tcLoading, setTcLoading] = useState(false);
  const [tcError, setTcError] = useState<string | null>(null);
  const [selectedFiles, setSelectedFiles] = useState<File[]>([]);
  const [uploadAsSample, setUploadAsSample] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [busyTcId, setBusyTcId] = useState<number | null>(null);
  const [deletingProblemId, setDeletingProblemId] = useState<number | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    fetchTags(controller.signal)
      .then((tags) => {
        if (!controller.signal.aborted) {
          setAllTags(tags);
        }
      })
      .catch(() => {
        // Bỏ qua lỗi tải tag phụ để không chặn trang quản lý
      });
    return () => controller.abort();
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedSearch(searchInput);
      setPage(1);
    }, 250);
    return () => window.clearTimeout(timer);
  }, [searchInput]);

  const loadProblems = useCallback(
    async (signal: AbortSignal) => {
      if (!canManage) {
        setLoading(false);
        return;
      }
      setLoading(true);
      setErrorMessage(null);
      try {
        const res = await fetchManageProblems(
          {
            search: debouncedSearch,
            difficulty: difficultyFilter,
            visibility: visibilityFilter,
            page,
            page_size: PAGE_SIZE,
          },
          signal,
        );
        if (signal.aborted) return;
        setItems(res.items);
        setTotal(res.total);
        setTotalPages(res.total_pages);
      } catch (error: unknown) {
        if (signal.aborted) return;
        if (error instanceof ApiError && error.code === 'ABORTED') return;
        setErrorMessage(
          error instanceof Error
            ? error.message
            : 'Không thể tải danh sách đề bài quản trị.',
        );
      } finally {
        if (!signal.aborted) {
          setLoading(false);
        }
      }
    },
    [canManage, debouncedSearch, difficultyFilter, visibilityFilter, page],
  );

  useEffect(() => {
    const controller = new AbortController();
    void loadProblems(controller.signal);
    return () => controller.abort();
  }, [loadProblems, refreshNonce]);

  const loadTestCases = useCallback(async (problemId: number, signal?: AbortSignal) => {
    setTcLoading(true);
    setTcError(null);
    try {
      const data = await fetchProblemTestCases(problemId, signal);
      if (signal?.aborted) return;
      setTestCases(data);
    } catch (error: unknown) {
      if (signal?.aborted) return;
      if (error instanceof ApiError && error.code === 'ABORTED') return;
      setTcError(
        error instanceof Error
          ? error.message
          : 'Không thể tải danh sách Test Case.',
      );
    } finally {
      if (!signal?.aborted) {
        setTcLoading(false);
      }
    }
  }, []);

  useEffect(() => {
    if (!selectedProblem) {
      setTestCases([]);
      return;
    }
    const controller = new AbortController();
    void loadTestCases(selectedProblem.id, controller.signal);
    return () => controller.abort();
  }, [selectedProblem, loadTestCases]);

  if (!canManage) {
    return (
      <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-8 sm:px-6">
        <Alert variant="destructive">
          <AlertTitle>Không có quyền truy cập</AlertTitle>
          <AlertDescription>
            Chỉ tài khoản có vai trò <strong>SETTER</strong>, <strong>ADMIN</strong> hoặc{' '}
            <strong>SUPER_ADMIN</strong> mới có thể quản lý ngân hàng đề bài và tải lên Test Case.
          </AlertDescription>
        </Alert>
      </main>
    );
  }

  function toggleTagId(id: number) {
    setSelectedTagIds((prev) =>
      prev.includes(id) ? prev.filter((tid) => tid !== id) : [...prev, id],
    );
  }

  function openCreateForm() {
    setEditingProblemId(null);
    setForm(INITIAL_FORM);
    setSelectedTagIds([]);
    setFormError(null);
    setFeedbackMessage(null);
    setIsFormOpen(true);
  }

  async function openEditForm(item: ProblemManageSummary) {
    setEditingProblemId(item.id);
    setFormError(null);
    setFeedbackMessage(null);
    setIsFormOpen(true);
    setFormLoading(true);
    try {
      const detail = await fetchProblemDetail(String(item.id));
      setForm({
        code: detail.code,
        title: detail.title,
        difficulty: detail.difficulty,
        time_limit_ms: String(detail.time_limit_ms),
        memory_limit_mb: String(detail.memory_limit_mb),
        max_score: String(detail.max_score ?? 100),
        is_public: detail.is_public,
        description: detail.description,
        input_format: detail.input_format ?? '',
        output_format: detail.output_format ?? '',
        constraints: detail.constraints ?? '',
      });
      setSelectedTagIds(detail.tags?.map((t) => t.id) ?? []);
    } catch (error: unknown) {
      setFormError(
        error instanceof Error
          ? error.message
          : 'Không thể tải thông tin chi tiết đề bài để chỉnh sửa.',
      );
    } finally {
      setFormLoading(false);
    }
  }

  async function handleSaveProblem(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFormError(null);
    setFeedbackMessage(null);

    const code = form.code.trim();
    const title = form.title.trim();
    const description = form.description.trim();
    const timeLimit = Number(form.time_limit_ms);
    const memoryLimit = Number(form.memory_limit_mb);
    const maxScore = Number(form.max_score);

    if (!code) {
      setFormError('Vui lòng nhập mã bài tập.');
      return;
    }
    if (!title) {
      setFormError('Vui lòng nhập tiêu đề bài tập.');
      return;
    }
    if (!description) {
      setFormError('Vui lòng nhập nội dung đề bài.');
      return;
    }
    if (!Number.isInteger(timeLimit) || timeLimit <= 0) {
      setFormError('Giới hạn thời gian (ms) phải là số nguyên dương.');
      return;
    }
    if (!Number.isInteger(memoryLimit) || memoryLimit <= 0) {
      setFormError('Giới hạn bộ nhớ (MB) phải là số nguyên dương.');
      return;
    }
    if (!Number.isInteger(maxScore) || maxScore < 1 || maxScore > 10000) {
      setFormError('Điểm tối đa phải là số nguyên từ 1 đến 10000.');
      return;
    }

    const payload = {
      code,
      title,
      difficulty: form.difficulty,
      time_limit_ms: timeLimit,
      memory_limit_mb: memoryLimit,
      max_score: maxScore,
      is_public: form.is_public,
      description,
      input_format: form.input_format.trim() || null,
      output_format: form.output_format.trim() || null,
      constraints: form.constraints.trim() || null,
      tag_ids: selectedTagIds,
    };

    setFormSaving(true);
    try {
      if (editingProblemId === null) {
        const created = await createProblem(payload);
        setFeedbackMessage(`Đã tạo đề bài "${created.code} — ${created.title}".`);
      } else {
        const updated = await updateProblem(editingProblemId, payload);
        setFeedbackMessage(`Đã cập nhật đề bài "${updated.code} — ${updated.title}".`);
        if (selectedProblem?.id === editingProblemId) {
          setSelectedProblem((prev) =>
            prev
              ? {
                  ...prev,
                  code: updated.code,
                  title: updated.title,
                  difficulty: updated.difficulty,
                  time_limit_ms: updated.time_limit_ms,
                  memory_limit_mb: updated.memory_limit_mb,
                  max_score: updated.max_score ?? 100,
                  is_public: updated.is_public,
                  tags: updated.tags,
                }
              : null,
          );
        }
      }
      setIsFormOpen(false);
      setEditingProblemId(null);
      setForm(INITIAL_FORM);
      setSelectedTagIds([]);
      setRefreshNonce((n) => n + 1);
    } catch (error: unknown) {
      setFormError(
        error instanceof Error
          ? error.message
          : 'Không thể lưu đề bài. Vui lòng kiểm tra dữ liệu và thử lại.',
      );
    } finally {
      setFormSaving(false);
    }
  }

  async function handleDeleteProblem(item: ProblemManageSummary) {
    const confirmed = window.confirm(
      `Bạn chắc chắn muốn xóa đề bài "${item.code} — ${item.title}" cùng toàn bộ Test Case liên quan?`,
    );
    if (!confirmed) return;

    setDeletingProblemId(item.id);
    setErrorMessage(null);
    setFeedbackMessage(null);
    try {
      await deleteProblem(item.id);
      setFeedbackMessage(`Đã xóa đề bài "${item.code}".`);
      if (selectedProblem?.id === item.id) {
        setSelectedProblem(null);
        setTestCases([]);
      }
      setRefreshNonce((n) => n + 1);
    } catch (error: unknown) {
      setErrorMessage(
        error instanceof Error
          ? error.message
          : `Không thể xóa đề bài "${item.code}".`,
      );
    } finally {
      setDeletingProblemId(null);
    }
  }

  function handleFileSelection(event: ChangeEvent<HTMLInputElement>) {
    const list = event.target.files ? Array.from(event.target.files) : [];
    setSelectedFiles(list);
    setTcError(null);
  }

  async function handleUploadTestCases() {
    if (!selectedProblem) return;
    if (selectedFiles.length === 0) {
      setTcError('Vui lòng chọn các file cặp .in/.out hoặc một file nén .zip.');
      return;
    }

    setUploading(true);
    setTcError(null);
    setFeedbackMessage(null);
    try {
      const res = await uploadProblemTestCases(
        selectedProblem.id,
        selectedFiles,
        uploadAsSample,
      );
      setSelectedFiles([]);
      setFeedbackMessage(
        `Đã tải lên thành công ${res.uploaded_count} Test Case cho bài "${selectedProblem.code}".`,
      );
      await loadTestCases(selectedProblem.id);
      setRefreshNonce((n) => n + 1);
    } catch (error: unknown) {
      setTcError(
        error instanceof Error
          ? error.message
          : 'Không thể tải lên Test Case. Chỉ chấp nhận cặp .in/.out UTF-8 hoặc file .zip.',
      );
    } finally {
      setUploading(false);
    }
  }

  async function handleToggleSample(tc: TestCaseManageItem) {
    if (!selectedProblem) return;
    setBusyTcId(tc.id);
    setTcError(null);
    try {
      const updated = await toggleTestCaseSample(
        selectedProblem.id,
        tc.id,
        !tc.is_sample,
      );
      setTestCases((prev) =>
        prev.map((row) => (row.id === updated.id ? updated : row)),
      );
      setRefreshNonce((n) => n + 1);
    } catch (error: unknown) {
      setTcError(
        error instanceof Error
          ? error.message
          : 'Không thể cập nhật trạng thái mẫu cho Test Case.',
      );
    } finally {
      setBusyTcId(null);
    }
  }

  async function handleDeleteTestCase(tc: TestCaseManageItem) {
    if (!selectedProblem) return;
    setBusyTcId(tc.id);
    setTcError(null);
    try {
      await deleteProblemTestCase(selectedProblem.id, tc.id);
      setTestCases((prev) => prev.filter((row) => row.id !== tc.id));
      setRefreshNonce((n) => n + 1);
    } catch (error: unknown) {
      setTcError(
        error instanceof Error
          ? error.message
          : 'Không thể xóa Test Case này.',
      );
    } finally {
      setBusyTcId(null);
    }
  }

  return (
    <main className="mx-auto flex w-full max-w-7xl flex-1 flex-col gap-4 px-4 py-5 sm:px-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-slate-900">
            Quản lý ngân hàng đề bài
          </h1>
          <p className="mt-0.5 text-xs text-slate-500">
            Tạo/sửa đề bài (bao gồm bản nháp ẩn), tải lên bộ Test Case (.in/.out/.zip) và bật/tắt Test mẫu.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => setRefreshNonce((n) => n + 1)}
            disabled={loading}
          >
            <RotateCw className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Làm mới</span>
          </Button>
          <Button type="button" size="sm" onClick={openCreateForm}>
            <Plus className="h-4 w-4" aria-hidden="true" />
            <span>Thêm đề bài</span>
          </Button>
        </div>
      </div>

      {errorMessage && (
        <Alert variant="destructive">
          <AlertTitle>Đã xảy ra lỗi</AlertTitle>
          <AlertDescription>{errorMessage}</AlertDescription>
        </Alert>
      )}

      {feedbackMessage && (
        <Alert variant="success">
          <AlertTitle>Thành công</AlertTitle>
          <AlertDescription>{feedbackMessage}</AlertDescription>
        </Alert>
      )}

      {isFormOpen && (
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-lg">
              {editingProblemId === null ? 'Tạo đề bài mới' : 'Chỉnh sửa đề bài'}
            </CardTitle>
          </CardHeader>
          <CardContent>
            {formLoading ? (
              <p className="py-6 text-sm text-slate-500">Đang tải chi tiết đề bài...</p>
            ) : (
              <form className="grid gap-4" onSubmit={handleSaveProblem}>
                {formError && (
                  <Alert variant="destructive">
                    <AlertDescription>{formError}</AlertDescription>
                  </Alert>
                )}

                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                  <div className="space-y-1.5">
                    <Label htmlFor="problem-code">Mã bài tập *</Label>
                    <Input
                      id="problem-code"
                      placeholder="VD: TWOSUM"
                      value={form.code}
                      onChange={(e) => setForm((f) => ({ ...f, code: e.target.value }))}
                    />
                  </div>
                  <div className="space-y-1.5 sm:col-span-2">
                    <Label htmlFor="problem-title">Tiêu đề *</Label>
                    <Input
                      id="problem-title"
                      placeholder="VD: Tổng hai số bằng K"
                      value={form.title}
                      onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))}
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="problem-difficulty">Độ khó</Label>
                    <Select
                      value={form.difficulty}
                      onValueChange={(value) =>
                        setForm((f) => ({ ...f, difficulty: value as ProblemDifficulty }))
                      }
                    >
                      <SelectTrigger id="problem-difficulty">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="EASY">Dễ</SelectItem>
                        <SelectItem value="MEDIUM">Trung bình</SelectItem>
                        <SelectItem value="HARD">Khó</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                </div>

                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <Label>Chủ đề / Tag ({selectedTagIds.length} đã chọn)</Label>
                    {selectedTagIds.length > 0 && (
                      <button
                        type="button"
                        onClick={() => setSelectedTagIds([])}
                        className="text-xs font-medium text-blue-600 hover:underline"
                      >
                        Bỏ chọn tất cả
                      </button>
                    )}
                  </div>
                  {allTags.length === 0 ? (
                    <p className="text-xs text-slate-500">
                      Chưa có Tag nào trong hệ thống.
                    </p>
                  ) : (
                    <div className="flex flex-wrap gap-1.5 rounded-md border border-[#dfe3ea] bg-slate-50/60 p-2.5">
                      {allTags.map((tag) => (
                        <TagBadge
                          key={tag.id}
                          tag={tag}
                          active={selectedTagIds.includes(tag.id)}
                          onClick={() => toggleTagId(tag.id)}
                        />
                      ))}
                    </div>
                  )}
                </div>

                <div className="grid gap-4 sm:grid-cols-4">
                  <div className="space-y-1.5">
                    <Label htmlFor="problem-tl">Giới hạn thời gian (ms)</Label>
                    <Input
                      id="problem-tl"
                      type="number"
                      min={1}
                      value={form.time_limit_ms}
                      onChange={(e) =>
                        setForm((f) => ({ ...f, time_limit_ms: e.target.value }))
                      }
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="problem-ml">Giới hạn bộ nhớ (MB)</Label>
                    <Input
                      id="problem-ml"
                      type="number"
                      min={1}
                      value={form.memory_limit_mb}
                      onChange={(e) =>
                        setForm((f) => ({ ...f, memory_limit_mb: e.target.value }))
                      }
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="problem-max-score">Điểm tối đa</Label>
                    <Input
                      id="problem-max-score"
                      type="number"
                      min={1}
                      max={10000}
                      value={form.max_score}
                      onChange={(e) =>
                        setForm((f) => ({ ...f, max_score: e.target.value }))
                      }
                    />
                  </div>
                  <div className="flex items-end pb-2">
                    <label className="flex cursor-pointer items-center gap-2 text-sm text-slate-700">
                      <input
                        type="checkbox"
                        className="h-4 w-4 rounded border-slate-300"
                        checked={form.is_public}
                        onChange={(e) =>
                          setForm((f) => ({ ...f, is_public: e.target.checked }))
                        }
                      />
                      <span>Công khai trên kho bài tập</span>
                    </label>
                  </div>
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="problem-desc">
                    Nội dung đề bài (Markdown &amp; LaTeX) *
                  </Label>
                  <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
                    <Textarea
                      id="problem-desc"
                      rows={8}
                      className="font-mono text-sm"
                      placeholder="Mô tả yêu cầu bài toán (hỗ trợ Markdown & LaTeX $...$ / $$...$$)..."
                      value={form.description}
                      onChange={(e) =>
                        setForm((f) => ({ ...f, description: e.target.value }))
                      }
                    />
                    <div className="max-h-[320px] overflow-y-auto rounded-md border border-[#dfe3ea] bg-slate-50/70 p-3">
                      <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-500">
                        Xem trước đề bài
                      </p>
                      <MarkdownRenderer content={form.description} />
                    </div>
                  </div>
                </div>

                <div className="grid gap-4 sm:grid-cols-3">
                  <div className="space-y-1.5">
                    <Label htmlFor="problem-input">Định dạng Input</Label>
                    <Textarea
                      id="problem-input"
                      rows={3}
                      value={form.input_format}
                      onChange={(e) =>
                        setForm((f) => ({ ...f, input_format: e.target.value }))
                      }
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="problem-output">Định dạng Output</Label>
                    <Textarea
                      id="problem-output"
                      rows={3}
                      value={form.output_format}
                      onChange={(e) =>
                        setForm((f) => ({ ...f, output_format: e.target.value }))
                      }
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="problem-constraints">Ràng buộc</Label>
                    <Textarea
                      id="problem-constraints"
                      rows={3}
                      value={form.constraints}
                      onChange={(e) =>
                        setForm((f) => ({ ...f, constraints: e.target.value }))
                      }
                    />
                  </div>
                </div>

                <div className="flex items-center justify-end gap-2 pt-2">
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => {
                      setIsFormOpen(false);
                      setEditingProblemId(null);
                      setSelectedTagIds([]);
                      setFormError(null);
                    }}
                    disabled={formSaving}
                  >
                    Hủy
                  </Button>
                  <Button type="submit" disabled={formSaving}>
                    {formSaving
                      ? 'Đang lưu...'
                      : editingProblemId === null
                        ? 'Tạo đề bài'
                        : 'Lưu thay đổi'}
                  </Button>
                </div>
              </form>
            )}
          </CardContent>
        </Card>
      )}

      <Card>
        <CardHeader className="gap-4 pb-3 sm:flex-row sm:items-center sm:justify-between">
          <CardTitle className="text-base font-medium text-slate-900">
            Danh sách đề bài ({total})
          </CardTitle>
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative w-full sm:w-56">
              <Search
                className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4 text-slate-400"
                aria-hidden="true"
              />
              <Input
                placeholder="Tìm mã hoặc tên bài..."
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                className="pl-8"
              />
            </div>
            <Select
              value={difficultyFilter}
              onValueChange={(value) => {
                setDifficultyFilter(value as ProblemDifficulty | 'ALL');
                setPage(1);
              }}
            >
              <SelectTrigger className="w-[140px]">
                <SelectValue placeholder="Độ khó" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="ALL">Mọi độ khó</SelectItem>
                <SelectItem value="EASY">Dễ</SelectItem>
                <SelectItem value="MEDIUM">Trung bình</SelectItem>
                <SelectItem value="HARD">Khó</SelectItem>
              </SelectContent>
            </Select>
            <Select
              value={visibilityFilter}
              onValueChange={(value) => {
                setVisibilityFilter(value as ProblemVisibilityFilter);
                setPage(1);
              }}
            >
              <SelectTrigger className="w-[150px]">
                <SelectValue placeholder="Trạng thái" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="ALL">Tất cả</SelectItem>
                <SelectItem value="PUBLIC">Công khai</SelectItem>
                <SelectItem value="HIDDEN">Bản nháp / Ẩn</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </CardHeader>
        <CardContent>
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow className="bg-[#f8fafc] hover:bg-[#f8fafc]">
                  <TableHead className="w-[110px] px-3 py-2 text-xs">Mã bài</TableHead>
                  <TableHead className="px-3 py-2 text-xs">Tiêu đề</TableHead>
                  <TableHead className="w-[110px] px-3 py-2 text-xs">Độ khó</TableHead>
                  <TableHead className="w-[130px] px-3 py-2 text-xs">Hiển thị</TableHead>
                  <TableHead className="w-[150px] px-3 py-2 text-xs">Test Case</TableHead>
                  <TableHead className="w-[270px] px-3 py-2 text-right text-xs">Thao tác</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {loading ? (
                  <TableRow>
                    <TableCell colSpan={6} className="py-8 text-center text-sm text-slate-500">
                      Đang tải danh sách đề bài...
                    </TableCell>
                  </TableRow>
                ) : items.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={6} className="py-8 text-center text-sm text-slate-500">
                      Chưa có đề bài nào khớp bộ lọc hiện tại.
                    </TableCell>
                  </TableRow>
                ) : (
                  items.map((item) => {
                    const diffMeta = DIFFICULTY_META[item.difficulty] ?? {
                      label: item.difficulty,
                      variant: 'secondary' as const,
                    };
                    const isSelected = selectedProblem?.id === item.id;
                    return (
                      <TableRow
                        key={item.id}
                        className={isSelected ? 'bg-[#1fa6a0]/5' : 'even:bg-slate-50/40'}
                      >
                        <TableCell className="whitespace-nowrap px-3 py-2.5 font-mono text-xs font-semibold text-slate-700">
                          {item.code}
                        </TableCell>
                        <TableCell className="px-3 py-2.5 font-medium text-slate-900">
                          <div>
                            <Link
                              to={`/problems/${encodeURIComponent(item.code)}`}
                              className="oj-link"
                            >
                              {item.title}
                            </Link>
                            {item.tags && item.tags.length > 0 && (
                              <div className="mt-1 flex flex-wrap gap-1">
                                {item.tags.map((tag) => (
                                  <TagBadge key={tag.id} tag={tag} />
                                ))}
                              </div>
                            )}
                          </div>
                        </TableCell>
                        <TableCell className="whitespace-nowrap px-3 py-2.5">
                          <Badge variant={diffMeta.variant} className="whitespace-nowrap">
                            {diffMeta.label}
                          </Badge>
                        </TableCell>
                        <TableCell className="whitespace-nowrap px-3 py-2.5">
                          {item.is_public ? (
                            <Badge variant="success" className="whitespace-nowrap">
                              <Eye className="mr-1 h-3 w-3 shrink-0" aria-hidden="true" />
                              Công khai
                            </Badge>
                          ) : (
                            <Badge variant="secondary" className="whitespace-nowrap">
                              <EyeOff className="mr-1 h-3 w-3 shrink-0" aria-hidden="true" />
                              Bản nháp
                            </Badge>
                          )}
                        </TableCell>
                        <TableCell className="whitespace-nowrap px-3 py-2.5">
                          <Badge variant="outline" className="whitespace-nowrap font-mono tabular-nums">
                            {item.test_case_count} test / {item.sample_count} mẫu
                          </Badge>
                        </TableCell>
                        <TableCell className="whitespace-nowrap px-3 py-2.5 text-right">
                          <div className="flex items-center justify-end gap-1.5">
                            <Button
                              type="button"
                              variant={isSelected ? 'default' : 'outline'}
                              size="sm"
                              onClick={() => {
                                setSelectedProblem(item);
                                setSelectedFiles([]);
                                setTcError(null);
                              }}
                            >
                              <FileArchive className="h-3.5 w-3.5" aria-hidden="true" />
                              <span>Test Case</span>
                            </Button>
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              onClick={() => void openEditForm(item)}
                            >
                              <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                              <span>Sửa</span>
                            </Button>
                            <Button asChild variant="outline" size="sm">
                              <Link to={`/problems/${encodeURIComponent(item.code)}`}>
                                Xem
                              </Link>
                            </Button>
                            <Button
                              type="button"
                              variant="destructive"
                              size="sm"
                              disabled={deletingProblemId === item.id}
                              onClick={() => void handleDeleteProblem(item)}
                            >
                              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                            </Button>
                          </div>
                        </TableCell>
                      </TableRow>
                    );
                  })
                )}
              </TableBody>
            </Table>
          </div>

          {totalPages > 1 && (
            <div className="mt-4 flex items-center justify-between text-sm text-slate-600">
              <span>
                Trang {page} / {totalPages}
              </span>
              <div className="flex gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={page <= 1 || loading}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                >
                  Trước
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={page >= totalPages || loading}
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                >
                  Sau
                </Button>
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      {selectedProblem && (
        <Card>
          <CardHeader className="gap-2 pb-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <CardTitle className="text-lg">
                Quản lý Test Case —{' '}
                <span className="font-mono text-[#1fa6a0]">{selectedProblem.code}</span>{' '}
                ({selectedProblem.title})
              </CardTitle>
              <p className="mt-1 text-xs text-slate-500">
                Hỗ trợ tải nhiều cặp file cùng tên (<code>test1.in</code> / <code>test1.out</code>) hoặc 1 file <code>.zip</code> (UTF-8).
              </p>
            </div>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setSelectedProblem(null)}
            >
              Đóng
            </Button>
          </CardHeader>
          <CardContent className="space-y-4">
            {tcError && (
              <Alert variant="destructive">
                <AlertDescription>{tcError}</AlertDescription>
              </Alert>
            )}

            <div className="flex flex-col gap-3 rounded-lg border border-dashed border-slate-300 bg-slate-50 p-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="space-y-2">
                <Input
                  type="file"
                  multiple
                  accept=".in,.out,.zip"
                  onChange={handleFileSelection}
                />
                {selectedFiles.length > 0 && (
                  <p className="text-xs text-slate-600">
                    Đã chọn {selectedFiles.length} file:{' '}
                    {selectedFiles.map((f) => f.name).join(', ')}
                  </p>
                )}
                <label className="flex cursor-pointer items-center gap-2 text-xs text-slate-700">
                  <input
                    type="checkbox"
                    className="h-3.5 w-3.5 rounded border-slate-300"
                    checked={uploadAsSample}
                    onChange={(e) => setUploadAsSample(e.target.checked)}
                  />
                  <span>Đánh dấu các Test Case mới là Test mẫu (Sample)</span>
                </label>
              </div>
              <Button
                type="button"
                size="sm"
                disabled={uploading || selectedFiles.length === 0}
                onClick={() => void handleUploadTestCases()}
              >
                <Upload className="h-4 w-4" aria-hidden="true" />
                <span>{uploading ? 'Đang tải lên...' : 'Tải lên Test Case'}</span>
              </Button>
            </div>

            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="w-[70px]">STT</TableHead>
                    <TableHead>Input</TableHead>
                    <TableHead>Expected Output</TableHead>
                    <TableHead className="w-[130px]">Phân loại</TableHead>
                    <TableHead className="w-[210px] text-right">Thao tác</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {tcLoading ? (
                    <TableRow>
                      <TableCell colSpan={5} className="py-6 text-center text-sm text-slate-500">
                        Đang tải Test Case...
                      </TableCell>
                    </TableRow>
                  ) : testCases.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={5} className="py-6 text-center text-sm text-slate-500">
                        Đề bài này chưa có Test Case nào.
                      </TableCell>
                    </TableRow>
                  ) : (
                    testCases.map((tc) => (
                      <TableRow key={tc.id}>
                        <TableCell className="font-mono text-xs">{tc.order_index}</TableCell>
                        <TableCell className="font-mono text-xs text-slate-700">
                          {previewText(tc.input_data)}
                        </TableCell>
                        <TableCell className="font-mono text-xs text-slate-700">
                          {previewText(tc.expected_output)}
                        </TableCell>
                        <TableCell>
                          {tc.is_sample ? (
                            <Badge variant="success">Mẫu (Sample)</Badge>
                          ) : (
                            <Badge variant="secondary">Ẩn (Hidden)</Badge>
                          )}
                        </TableCell>
                        <TableCell className="text-right">
                          <div className="flex items-center justify-end gap-1.5">
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              disabled={busyTcId === tc.id}
                              onClick={() => void handleToggleSample(tc)}
                            >
                              {tc.is_sample ? 'Chuyển sang Ẩn' : 'Đặt làm Mẫu'}
                            </Button>
                            <Button
                              type="button"
                              variant="destructive"
                              size="sm"
                              disabled={busyTcId === tc.id}
                              onClick={() => void handleDeleteTestCase(tc)}
                            >
                              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                            </Button>
                          </div>
                        </TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </div>
          </CardContent>
        </Card>
      )}
    </main>
  );
}