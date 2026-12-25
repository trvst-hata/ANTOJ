import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  ArrowLeft,
  BookOpen,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  ClipboardList,
  Clock,
  Code2,
  History,
  Plus,
  Trash2,
  XCircle,
} from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import MarkdownRenderer from '@/components/MarkdownRenderer';
import { Button } from '@/components/ui/button';
import { useAuth } from '@/context/AuthContext';
import {
  createStandaloneCourse,
  createStandaloneLesson,
  createStandaloneQuiz,
  deleteStandaloneCourse,
  getStandaloneQuizDetail,
  listAllCourses,
  listAllQuizzes,
  listStandaloneQuizAttempts,
  submitStandaloneQuizAttempt,
} from '@/services/organizationService';
import type {
  CourseDetailItem,
  QuizAttemptHistoryItem,
  QuizAttemptResultResponse,
  QuizDetailResponse,
  QuizOption,
  QuizQuestionCreateItem,
  QuizSummaryItem,
} from '@/types/organization';

type TabKey = 'courses' | 'quizzes';

const EMPTY_QUESTION: QuizQuestionCreateItem = {
  question_text: '',
  option_a: '',
  option_b: '',
  option_c: '',
  option_d: '',
  correct_option: 'A',
  explanation: '',
};

export function LearningPage() {
  const { status } = useAuth();
  const isAuthenticated = status === 'authenticated';
  const navigate = useNavigate();

  const [activeTab, setActiveTab] = useState<TabKey>('courses');
  const [hideOrgItems, setHideOrgItems] = useState(false);
  const [courses, setCourses] = useState<CourseDetailItem[]>([]);
  const [quizzes, setQuizzes] = useState<QuizSummaryItem[]>([]);
  const [canManage, setCanManage] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Courses & lessons state
  const [expandedLessonIds, setExpandedLessonIds] = useState<number[]>([]);
  const [showCourseForm, setShowCourseForm] = useState(false);
  const [courseTitle, setCourseTitle] = useState('');
  const [courseDesc, setCourseDesc] = useState('');
  const [creatingCourse, setCreatingCourse] = useState(false);

  const [lessonFormCourseId, setLessonFormCourseId] = useState<number | null>(null);
  const [lessonTitle, setLessonTitle] = useState('');
  const [lessonProblemCode, setLessonProblemCode] = useState('');
  const [lessonContent, setLessonContent] = useState('');
  const [creatingLesson, setCreatingLesson] = useState(false);

  // Quiz taking & history state
  const [activeQuiz, setActiveQuiz] = useState<QuizDetailResponse | null>(null);
  const [quizLoading, setQuizLoading] = useState(false);
  const [selectedAnswers, setSelectedAnswers] = useState<Record<string, QuizOption>>({});
  const [submittingQuiz, setSubmittingQuiz] = useState(false);
  const [quizResult, setQuizResult] = useState<QuizAttemptResultResponse | null>(null);
  const [attemptHistory, setAttemptHistory] = useState<QuizAttemptHistoryItem[]>([]);

  // Quiz creation state
  const [showQuizForm, setShowQuizForm] = useState(false);
  const [quizTitle, setQuizTitle] = useState('');
  const [quizDesc, setQuizDesc] = useState('');
  const [quizCourseId, setQuizCourseId] = useState<string>('');
  const [quizTimeLimit, setQuizTimeLimit] = useState(15);
  const [quizQuestions, setQuizQuestions] = useState<QuizQuestionCreateItem[]>([
    { ...EMPTY_QUESTION },
  ]);
  const [creatingQuiz, setCreatingQuiz] = useState(false);

  const loadData = useCallback(async (signal?: AbortSignal) => {
    setLoading(true);
    setError(null);
    try {
      const [cRes, qRes] = await Promise.all([
        listAllCourses(signal),
        listAllQuizzes(signal),
      ]);
      setCourses(cRes.items);
      setQuizzes(qRes.items);
      setCanManage(Boolean(cRes.can_manage || qRes.can_manage));
      const firstLessonId = cRes.items[0]?.lessons[0]?.id;
      if (firstLessonId !== undefined) {
        setExpandedLessonIds((prev) =>
          prev.length === 0 ? [firstLessonId] : prev,
        );
      }
    } catch (err) {
      if ((err as { code?: string }).code === 'ABORTED') return;
      setError(
        err instanceof Error
          ? err.message
          : 'Không thể tải danh sách khóa học và quiz.',
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    void loadData(controller.signal);
    return () => controller.abort();
  }, [loadData]);

  const toggleLesson = (lessonId: number) => {
    setExpandedLessonIds((prev) =>
      prev.includes(lessonId)
        ? prev.filter((id) => id !== lessonId)
        : [...prev, lessonId],
    );
  };

  const handleCreateCourse = async (e: FormEvent) => {
    e.preventDefault();
    setCreatingCourse(true);
    setError(null);
    setNotice(null);
    try {
      await createStandaloneCourse({
        title: courseTitle.trim(),
        description: courseDesc.trim() || null,
        order_index: courses.length + 1,
      });
      setCourseTitle('');
      setCourseDesc('');
      setShowCourseForm(false);
      setNotice('Đã tạo khóa học mới.');
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể tạo khóa học.');
    } finally {
      setCreatingCourse(false);
    }
  };

  const handleDeleteCourse = async (courseId: number, title: string) => {
    if (!window.confirm(`Xóa khóa học "${title}" và toàn bộ bài học bên trong?`)) return;
    setError(null);
    setNotice(null);
    try {
      await deleteStandaloneCourse(courseId);
      setNotice(`Đã xóa khóa học "${title}".`);
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể xóa khóa học.');
    }
  };

  const handleCreateLesson = async (
    e: FormEvent,
    courseId: number,
    nextOrder: number,
  ) => {
    e.preventDefault();
    setCreatingLesson(true);
    setError(null);
    setNotice(null);
    try {
      const created = await createStandaloneLesson(courseId, {
        title: lessonTitle.trim(),
        content_md: lessonContent.trim() || null,
        problem_code: lessonProblemCode.trim() || null,
        order_index: nextOrder,
      });
      setLessonTitle('');
      setLessonProblemCode('');
      setLessonContent('');
      setLessonFormCourseId(null);
      setExpandedLessonIds((prev) => [...prev, created.id]);
      setNotice('Đã thêm bài học mới.');
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể thêm bài học.');
    } finally {
      setCreatingLesson(false);
    }
  };

  const handleOpenQuiz = async (quizId: number) => {
    setQuizLoading(true);
    setError(null);
    setNotice(null);
    setQuizResult(null);
    setSelectedAnswers({});
    setAttemptHistory([]);
    try {
      const detail = await getStandaloneQuizDetail(quizId);
      setActiveQuiz(detail);
      if (isAuthenticated) {
        const hist = await listStandaloneQuizAttempts(quizId);
        setAttemptHistory(hist);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể tải bài quiz.');
    } finally {
      setQuizLoading(false);
    }
  };

  const handleSubmitQuiz = async () => {
    if (!activeQuiz) return;
    if (!isAuthenticated) {
      navigate('/login');
      return;
    }
    setSubmittingQuiz(true);
    setError(null);
    try {
      const result = await submitStandaloneQuizAttempt(activeQuiz.id, {
        answers: selectedAnswers,
      });
      setQuizResult(result);
      const hist = await listStandaloneQuizAttempts(activeQuiz.id);
      setAttemptHistory(hist);
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể nộp bài quiz.');
    } finally {
      setSubmittingQuiz(false);
    }
  };

  const handleUpdateQuestion = (
    idx: number,
    patch: Partial<QuizQuestionCreateItem>,
  ) => {
    setQuizQuestions((prev) =>
      prev.map((q, i) => (i === idx ? { ...q, ...patch } : q)),
    );
  };

  const handleCreateQuiz = async (e: FormEvent) => {
    e.preventDefault();
    setCreatingQuiz(true);
    setError(null);
    setNotice(null);
    try {
      await createStandaloneQuiz({
        title: quizTitle.trim(),
        description: quizDesc.trim() || null,
        course_id: quizCourseId ? Number(quizCourseId) : null,
        time_limit_minutes: quizTimeLimit,
        questions: quizQuestions.map((q, idx) => ({
          ...q,
          explanation: q.explanation?.trim() || null,
          order_index: idx + 1,
        })),
      });
      setQuizTitle('');
      setQuizDesc('');
      setQuizCourseId('');
      setQuizTimeLimit(15);
      setQuizQuestions([{ ...EMPTY_QUESTION }]);
      setShowQuizForm(false);
      setNotice('Đã tạo bài quiz mới.');
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể tạo bài quiz.');
    } finally {
      setCreatingQuiz(false);
    }
  };

  return (
    <main className="mx-auto w-full max-w-6xl flex-1 space-y-5 px-4 py-6 sm:px-6">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-bold tracking-tight text-slate-900">
            <BookOpen className="h-6 w-6 text-[#0f766e]" />
            Khóa học & Quiz trắc nghiệm
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Tài liệu học tập theo lộ trình Markdown/LaTeX, bài tập thực hành gắn kèm và hệ thống câu hỏi trắc nghiệm tự chấm.
          </p>
        </div>
        <Link
          to="/orgs"
          className="text-xs font-medium text-[#0f766e] hover:underline"
        >
          Chuyển sang Nhóm (Org) →
        </Link>
      </div>

      {notice && (
        <div className="rounded-md border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-800">
          {notice}
        </div>
      )}
      {error && (
        <div className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
          {error}
        </div>
      )}

      {/* Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#dfe3ea]">
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => {
              setActiveTab('courses');
              setActiveQuiz(null);
              setQuizResult(null);
            }}
            className={`relative inline-flex items-center gap-1.5 px-4 py-2.5 text-sm font-medium transition-colors ${
              activeTab === 'courses'
                ? 'text-[#0f766e] after:absolute after:inset-x-0 after:bottom-0 after:h-0.5 after:bg-[#1fa6a0]'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <BookOpen className="h-4 w-4" />
            Khóa học & Lộ trình ({hideOrgItems ? courses.filter((c) => !c.org_id).length : courses.length})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('quizzes')}
            className={`relative inline-flex items-center gap-1.5 px-4 py-2.5 text-sm font-medium transition-colors ${
              activeTab === 'quizzes'
                ? 'text-[#0f766e] after:absolute after:inset-x-0 after:bottom-0 after:h-0.5 after:bg-[#1fa6a0]'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <ClipboardList className="h-4 w-4" />
            Quiz trắc nghiệm ({hideOrgItems ? quizzes.filter((q) => !q.org_id).length : quizzes.length})
          </button>
        </div>

        <label className="flex cursor-pointer items-center gap-2 pb-1 text-xs text-slate-700">
          <input
            type="checkbox"
            checked={hideOrgItems}
            onChange={(e) => setHideOrgItems(e.target.checked)}
            className="h-3.5 w-3.5 accent-[#0f766e]"
          />
          <span>Ẩn khóa học & quiz của nhóm</span>
        </label>
      </div>

      {loading ? (
        <div className="h-44 animate-pulse rounded-lg border border-[#dfe3ea] bg-white" />
      ) : activeTab === 'courses' ? (
        <section className="space-y-4">
          {canManage && (
            <div className="flex justify-end">
              <Button
                type="button"
                size="sm"
                onClick={() => setShowCourseForm((prev) => !prev)}
                className="h-8 bg-[#0f766e] text-xs text-white hover:bg-[#0d655e]"
              >
                <Plus className="h-3.5 w-3.5" />
                {showCourseForm ? 'Đóng form' : 'Thêm khóa học'}
              </Button>
            </div>
          )}

          {showCourseForm && canManage && (
            <form
              onSubmit={handleCreateCourse}
              className="space-y-3 rounded-lg border border-[#1fa6a0]/40 bg-white p-4"
            >
              <h3 className="text-sm font-semibold text-slate-900">Tạo khóa học mới</h3>
              <input
                type="text"
                required
                value={courseTitle}
                onChange={(e) => setCourseTitle(e.target.value)}
                placeholder="Tên khóa học..."
                className="h-9 w-full rounded-md border border-[#dfe3ea] px-3 text-sm focus:border-[#1fa6a0] focus:outline-none"
              />
              <textarea
                rows={2}
                value={courseDesc}
                onChange={(e) => setCourseDesc(e.target.value)}
                placeholder="Mô tả ngắn nội dung khóa học..."
                className="w-full rounded-md border border-[#dfe3ea] px-3 py-2 text-sm focus:border-[#1fa6a0] focus:outline-none"
              />
              <div className="flex justify-end gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setShowCourseForm(false)}
                >
                  Hủy
                </Button>
                <Button
                  type="submit"
                  size="sm"
                  disabled={creatingCourse}
                  className="bg-[#0f766e] text-white hover:bg-[#0d655e]"
                >
                  {creatingCourse ? 'Đang lưu...' : 'Lưu khóa học'}
                </Button>
              </div>
            </form>
          )}

          {courses.filter((c) => !(hideOrgItems && c.org_id != null)).length === 0 ? (
            <div className="rounded-lg border border-dashed border-[#dfe3ea] bg-white py-12 text-center text-sm text-slate-500">
              Chưa có khóa học nào.
            </div>
          ) : (
            courses
              .filter((c) => !(hideOrgItems && c.org_id != null))
              .map((course) => {
              const progress =
                course.total_problems > 0
                  ? Math.round((course.completed_problems / course.total_problems) * 100)
                  : 0;
              return (
                <article
                  key={course.id}
                  className="overflow-hidden rounded-lg border border-[#dfe3ea] bg-white"
                >
                  <div className="flex flex-col gap-3 border-b border-slate-100 bg-slate-50/70 p-4 sm:flex-row sm:items-start sm:justify-between">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <h2 className="text-base font-bold text-slate-900">
                          {course.title}
                        </h2>
                        {course.org_id ? (
                          <Link
                            to={`/orgs/${course.org_id}`}
                            className="rounded bg-slate-700 px-2 py-0.5 text-[10px] font-semibold text-white hover:bg-[#0f766e]"
                          >
                            {course.org_name || course.org_code || `Nhóm #${course.org_id}`}
                          </Link>
                        ) : (
                          <span className="rounded border border-sky-200 bg-sky-50 px-1.5 py-0.5 text-[10px] font-semibold text-sky-700">
                            ✓ Chính thức
                          </span>
                        )}
                      </div>
                      {course.description && (
                        <p className="text-xs text-slate-600">{course.description}</p>
                      )}
                      {course.total_problems > 0 && (
                        <div className="flex items-center gap-2 pt-1">
                          <div className="h-1.5 w-36 overflow-hidden rounded-full bg-slate-200">
                            <div
                              className="h-full rounded-full bg-emerald-500 transition-all"
                              style={{ width: `${progress}%` }}
                            />
                          </div>
                          <span className="text-[11px] font-medium text-slate-600">
                            {course.completed_problems}/{course.total_problems} bài tập AC ({progress}%)
                          </span>
                        </div>
                      )}
                    </div>

                    {canManage && (
                      <div className="flex shrink-0 items-center gap-2">
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() =>
                            setLessonFormCourseId((prev) =>
                              prev === course.id ? null : course.id,
                            )
                          }
                          className="h-8 border-[#dfe3ea] text-xs"
                        >
                          <Plus className="h-3.5 w-3.5" /> Thêm bài học
                        </Button>
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => void handleDeleteCourse(course.id, course.title)}
                          className="h-8 border-red-200 text-xs text-red-600 hover:bg-red-50"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </Button>
                      </div>
                    )}
                  </div>

                  {lessonFormCourseId === course.id && canManage && (
                    <form
                      onSubmit={(e) =>
                        void handleCreateLesson(e, course.id, course.lessons.length + 1)
                      }
                      className="space-y-3 border-b border-slate-100 bg-teal-50/30 p-4"
                    >
                      <h4 className="text-xs font-semibold text-[#0f766e]">
                        Thêm bài học vào "{course.title}"
                      </h4>
                      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                        <input
                          type="text"
                          required
                          value={lessonTitle}
                          onChange={(e) => setLessonTitle(e.target.value)}
                          placeholder="Tiêu đề bài học *"
                          className="h-9 rounded-md border border-[#dfe3ea] bg-white px-3 text-sm sm:col-span-2 focus:border-[#1fa6a0] focus:outline-none"
                        />
                        <input
                          type="text"
                          value={lessonProblemCode}
                          onChange={(e) => setLessonProblemCode(e.target.value)}
                          placeholder="Mã bài tập (VD: APLUSB)"
                          className="h-9 rounded-md border border-[#dfe3ea] bg-white px-3 font-mono text-sm uppercase focus:border-[#1fa6a0] focus:outline-none"
                        />
                      </div>
                      <textarea
                        rows={4}
                        value={lessonContent}
                        onChange={(e) => setLessonContent(e.target.value)}
                        placeholder="Nội dung bài học (Markdown & LaTeX)..."
                        className="w-full rounded-md border border-[#dfe3ea] bg-white px-3 py-2 font-mono text-xs focus:border-[#1fa6a0] focus:outline-none"
                      />
                      <div className="flex justify-end gap-2">
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => setLessonFormCourseId(null)}
                        >
                          Hủy
                        </Button>
                        <Button
                          type="submit"
                          size="sm"
                          disabled={creatingLesson}
                          className="bg-[#0f766e] text-white hover:bg-[#0d655e]"
                        >
                          {creatingLesson ? 'Đang thêm...' : 'Lưu bài học'}
                        </Button>
                      </div>
                    </form>
                  )}

                  <div className="divide-y divide-slate-100">
                    {course.lessons.length === 0 ? (
                      <p className="p-4 text-xs text-slate-500">
                        Chưa có bài học nào trong khóa học này.
                      </p>
                    ) : (
                      course.lessons.map((lesson) => {
                        const isOpen = expandedLessonIds.includes(lesson.id);
                        return (
                          <div key={lesson.id}>
                            <button
                              type="button"
                              onClick={() => toggleLesson(lesson.id)}
                              className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left transition-colors hover:bg-slate-50"
                            >
                              <div className="flex min-w-0 items-center gap-2">
                                {isOpen ? (
                                  <ChevronDown className="h-4 w-4 shrink-0 text-slate-400" />
                                ) : (
                                  <ChevronRight className="h-4 w-4 shrink-0 text-slate-400" />
                                )}
                                <span className="truncate text-sm font-medium text-slate-900">
                                  {lesson.title}
                                </span>
                              </div>
                              <div className="flex shrink-0 items-center gap-2">
                                {lesson.problem_code && (
                                  <span className="inline-flex items-center gap-1 rounded border border-[#dfe3ea] bg-slate-50 px-2 py-0.5 font-mono text-[11px] font-medium text-slate-700">
                                    <Code2 className="h-3 w-3 text-[#0f766e]" />
                                    {lesson.problem_code}
                                  </span>
                                )}
                                {lesson.solved && (
                                  <span className="inline-flex items-center gap-1 rounded border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-700">
                                    <CheckCircle2 className="h-3 w-3" /> Đã AC
                                  </span>
                                )}
                              </div>
                            </button>

                            {isOpen && (
                              <div className="space-y-3 border-t border-slate-100 bg-white px-6 py-4">
                                <MarkdownRenderer content={lesson.content_md} />
                                {lesson.problem_code && (
                                  <div className="flex items-center justify-between rounded-md border border-[#dfe3ea] bg-slate-50 px-3 py-2">
                                    <div className="text-xs">
                                      <span className="text-slate-500">
                                        Bài tập thực hành:{' '}
                                      </span>
                                      <span className="font-mono font-semibold text-slate-900">
                                        {lesson.problem_code}
                                      </span>
                                      {lesson.problem_title && (
                                        <span className="text-slate-600">
                                          {' '}
                                          — {lesson.problem_title}
                                        </span>
                                      )}
                                    </div>
                                    <Link
                                      to={`/problems/${lesson.problem_code}`}
                                      className="inline-flex items-center gap-1 rounded bg-[#0f766e] px-2.5 py-1 text-xs font-medium text-white hover:bg-[#0d655e]"
                                    >
                                      {lesson.solved ? 'Xem lại bài' : 'Giải bài ngay'}
                                    </Link>
                                  </div>
                                )}
                              </div>
                            )}
                          </div>
                        );
                      })
                    )}
                  </div>
                </article>
              );
            })
          )}
        </section>
      ) : (
        <section className="space-y-4">
          {activeQuiz ? (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    setActiveQuiz(null);
                    setQuizResult(null);
                  }}
                  className="h-8 border-[#dfe3ea] text-xs"
                >
                  <ArrowLeft className="h-3.5 w-3.5" /> Danh sách Quiz
                </Button>
                <span className="inline-flex items-center gap-1 text-xs text-slate-600">
                  <Clock className="h-3.5 w-3.5 text-[#0f766e]" />
                  Thời gian gợi ý: {activeQuiz.time_limit_minutes} phút
                </span>
              </div>

              <div className="rounded-lg border border-[#dfe3ea] bg-white p-5">
                <h2 className="text-xl font-bold text-slate-900">
                  {activeQuiz.title}
                </h2>
                {activeQuiz.description && (
                  <p className="mt-1 text-sm text-slate-600">
                    {activeQuiz.description}
                  </p>
                )}

                {quizResult && (
                  <div className="mt-4 rounded-lg border border-[#1fa6a0]/40 bg-teal-50/50 p-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <p className="text-xs font-medium uppercase text-[#0f766e]">
                          Kết quả chấm tự động
                        </p>
                        <p className="text-2xl font-bold text-slate-900">
                          {quizResult.score}/{quizResult.total_questions} câu đúng (
                          {quizResult.percentage}%)
                        </p>
                      </div>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => {
                          setQuizResult(null);
                          setSelectedAnswers({});
                        }}
                        className="h-8 border-[#dfe3ea] bg-white text-xs"
                      >
                        Làm lại bài
                      </Button>
                    </div>
                  </div>
                )}

                <div className="mt-5 space-y-5">
                  {activeQuiz.questions.map((q, idx) => {
                    const reviewItem = quizResult?.review.find(
                      (r) => r.question_id === q.id,
                    );
                    const options: { key: QuizOption; text: string }[] = [
                      { key: 'A', text: q.option_a },
                      { key: 'B', text: q.option_b },
                      { key: 'C', text: q.option_c },
                      { key: 'D', text: q.option_d },
                    ];

                    return (
                      <div
                        key={q.id}
                        className={`rounded-lg border p-4 ${
                          reviewItem
                            ? reviewItem.is_correct
                              ? 'border-emerald-200 bg-emerald-50/30'
                              : 'border-red-200 bg-red-50/30'
                            : 'border-[#dfe3ea] bg-white'
                        }`}
                      >
                        <div className="mb-3 flex items-start gap-2">
                          <span className="mt-0.5 inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-slate-100 text-[11px] font-bold text-slate-700">
                            {idx + 1}
                          </span>
                          <p className="text-sm font-medium text-slate-900">
                            {q.question_text}
                          </p>
                        </div>

                        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                          {options.map((opt) => {
                            const selected =
                              selectedAnswers[String(q.id)] === opt.key;
                            const isCorrectOpt =
                              reviewItem?.correct_option === opt.key;
                            const isWrongSelected =
                              reviewItem &&
                              selected &&
                              !reviewItem.is_correct &&
                              opt.key === reviewItem.selected_option;

                            return (
                              <label
                                key={opt.key}
                                className={`flex cursor-pointer items-center gap-2.5 rounded-md border px-3 py-2 text-sm transition-colors ${
                                  reviewItem
                                    ? isCorrectOpt
                                      ? 'border-emerald-400 bg-emerald-50 text-emerald-900'
                                      : isWrongSelected
                                        ? 'border-red-400 bg-red-50 text-red-900'
                                        : 'border-slate-200 bg-white text-slate-600'
                                    : selected
                                      ? 'border-[#1fa6a0] bg-teal-50/60 text-slate-900'
                                      : 'border-[#dfe3ea] hover:bg-slate-50'
                                }`}
                              >
                                <input
                                  type="radio"
                                  name={`quiz-q-${q.id}`}
                                  value={opt.key}
                                  checked={selected}
                                  disabled={Boolean(reviewItem)}
                                  onChange={() =>
                                    setSelectedAnswers((prev) => ({
                                      ...prev,
                                      [String(q.id)]: opt.key,
                                    }))
                                  }
                                  className="accent-[#0f766e]"
                                />
                                <span className="font-mono text-xs font-bold">
                                  {opt.key}.
                                </span>
                                <span className="flex-1">{opt.text}</span>
                                {reviewItem && isCorrectOpt && (
                                  <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
                                )}
                                {reviewItem && isWrongSelected && (
                                  <XCircle className="h-4 w-4 shrink-0 text-red-600" />
                                )}
                              </label>
                            );
                          })}
                        </div>

                        {reviewItem && reviewItem.explanation && (
                          <div className="mt-3 rounded border border-slate-200 bg-white px-3 py-2 text-xs text-slate-700">
                            <strong className="text-[#0f766e]">Giải thích: </strong>
                            {reviewItem.explanation}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>

                {!quizResult && (
                  <div className="mt-5 flex items-center justify-between border-t border-slate-100 pt-4">
                    <span className="text-xs text-slate-500">
                      Đã chọn {Object.keys(selectedAnswers).length}/
                      {activeQuiz.questions.length} câu
                    </span>
                    <Button
                      type="button"
                      disabled={submittingQuiz}
                      onClick={() => void handleSubmitQuiz()}
                      className="h-9 bg-[#0f766e] px-5 text-sm text-white hover:bg-[#0d655e]"
                    >
                      {submittingQuiz
                        ? 'Đang chấm điểm...'
                        : isAuthenticated
                          ? 'Nộp bài & Chấm điểm'
                          : 'Đăng nhập để nộp bài'}
                    </Button>
                  </div>
                )}
              </div>

              {isAuthenticated && attemptHistory.length > 0 && (
                <div className="rounded-lg border border-[#dfe3ea] bg-white p-4">
                  <h3 className="mb-2 flex items-center gap-1.5 text-sm font-semibold text-slate-900">
                    <History className="h-4 w-4 text-[#0f766e]" />
                    Lịch sử làm bài của bạn
                  </h3>
                  <div className="divide-y divide-slate-100 text-xs">
                    {attemptHistory.map((h) => (
                      <div
                        key={h.id}
                        className="flex items-center justify-between py-2"
                      >
                        <span className="font-semibold text-slate-800">
                          {h.score}/{h.total_questions} câu ({h.percentage}%)
                        </span>
                        <span className="text-slate-500">
                          {new Date(h.submitted_at).toLocaleString('vi-VN')}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          ) : (
            <>
              {canManage && (
                <div className="flex justify-end">
                  <Button
                    type="button"
                    size="sm"
                    onClick={() => setShowQuizForm((prev) => !prev)}
                    className="h-8 bg-[#0f766e] text-xs text-white hover:bg-[#0d655e]"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    {showQuizForm ? 'Đóng form tạo Quiz' : 'Tạo bài Quiz mới'}
                  </Button>
                </div>
              )}

              {showQuizForm && canManage && (
                <form
                  onSubmit={handleCreateQuiz}
                  className="space-y-4 rounded-lg border border-[#1fa6a0]/40 bg-white p-5"
                >
                  <h3 className="text-base font-semibold text-slate-900">
                    Tạo Quiz trắc nghiệm mới
                  </h3>
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
                    <input
                      type="text"
                      required
                      value={quizTitle}
                      onChange={(e) => setQuizTitle(e.target.value)}
                      placeholder="Tên bài quiz *"
                      className="h-9 rounded-md border border-[#dfe3ea] px-3 text-sm sm:col-span-2 focus:border-[#1fa6a0] focus:outline-none"
                    />
                    <select
                      value={quizCourseId}
                      onChange={(e) => setQuizCourseId(e.target.value)}
                      className="h-9 rounded-md border border-[#dfe3ea] bg-white px-2 text-sm focus:border-[#1fa6a0] focus:outline-none"
                    >
                      <option value="">Không gắn khóa học</option>
                      {courses.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.title}
                        </option>
                      ))}
                    </select>
                    <input
                      type="number"
                      min={1}
                      max={240}
                      value={quizTimeLimit}
                      onChange={(e) => setQuizTimeLimit(Number(e.target.value) || 15)}
                      placeholder="Phút"
                      className="h-9 rounded-md border border-[#dfe3ea] px-3 text-sm focus:border-[#1fa6a0] focus:outline-none"
                    />
                  </div>
                  <input
                    type="text"
                    value={quizDesc}
                    onChange={(e) => setQuizDesc(e.target.value)}
                    placeholder="Mô tả ngắn cho bài quiz..."
                    className="h-9 w-full rounded-md border border-[#dfe3ea] px-3 text-sm focus:border-[#1fa6a0] focus:outline-none"
                  />

                  <div className="space-y-3">
                    {quizQuestions.map((q, idx) => (
                      <div
                        key={idx}
                        className="space-y-2 rounded-md border border-[#dfe3ea] bg-slate-50/60 p-3"
                      >
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-semibold text-slate-700">
                            Câu hỏi {idx + 1}
                          </span>
                          {quizQuestions.length > 1 && (
                            <button
                              type="button"
                              onClick={() =>
                                setQuizQuestions((prev) =>
                                  prev.filter((_, i) => i !== idx),
                                )
                              }
                              className="text-xs text-red-600 hover:underline"
                            >
                              Xóa câu
                            </button>
                          )}
                        </div>
                        <input
                          type="text"
                          required
                          value={q.question_text}
                          onChange={(e) =>
                            handleUpdateQuestion(idx, { question_text: e.target.value })
                          }
                          placeholder="Nội dung câu hỏi *"
                          className="h-9 w-full rounded-md border border-[#dfe3ea] bg-white px-3 text-sm"
                        />
                        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                          <input
                            type="text"
                            required
                            value={q.option_a}
                            onChange={(e) =>
                              handleUpdateQuestion(idx, { option_a: e.target.value })
                            }
                            placeholder="Đáp án A *"
                            className="h-8 rounded border border-[#dfe3ea] bg-white px-2.5 text-xs"
                          />
                          <input
                            type="text"
                            required
                            value={q.option_b}
                            onChange={(e) =>
                              handleUpdateQuestion(idx, { option_b: e.target.value })
                            }
                            placeholder="Đáp án B *"
                            className="h-8 rounded border border-[#dfe3ea] bg-white px-2.5 text-xs"
                          />
                          <input
                            type="text"
                            required
                            value={q.option_c}
                            onChange={(e) =>
                              handleUpdateQuestion(idx, { option_c: e.target.value })
                            }
                            placeholder="Đáp án C *"
                            className="h-8 rounded border border-[#dfe3ea] bg-white px-2.5 text-xs"
                          />
                          <input
                            type="text"
                            required
                            value={q.option_d}
                            onChange={(e) =>
                              handleUpdateQuestion(idx, { option_d: e.target.value })
                            }
                            placeholder="Đáp án D *"
                            className="h-8 rounded border border-[#dfe3ea] bg-white px-2.5 text-xs"
                          />
                        </div>
                        <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                          <select
                            value={q.correct_option}
                            onChange={(e) =>
                              handleUpdateQuestion(idx, {
                                correct_option: e.target.value as QuizOption,
                              })
                            }
                            className="h-8 rounded border border-[#dfe3ea] bg-white px-2 text-xs font-medium"
                          >
                            <option value="A">Đáp án đúng: A</option>
                            <option value="B">Đáp án đúng: B</option>
                            <option value="C">Đáp án đúng: C</option>
                            <option value="D">Đáp án đúng: D</option>
                          </select>
                          <input
                            type="text"
                            value={q.explanation ?? ''}
                            onChange={(e) =>
                              handleUpdateQuestion(idx, { explanation: e.target.value })
                            }
                            placeholder="Giải thích đáp án (tùy chọn)"
                            className="h-8 rounded border border-[#dfe3ea] bg-white px-2.5 text-xs sm:col-span-2"
                          />
                        </div>
                      </div>
                    ))}
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() =>
                        setQuizQuestions((prev) => [...prev, { ...EMPTY_QUESTION }])
                      }
                      className="h-8 border-[#dfe3ea] text-xs"
                    >
                      <Plus className="h-3.5 w-3.5" /> Thêm câu hỏi
                    </Button>
                    <div className="flex gap-2">
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => setShowQuizForm(false)}
                      >
                        Hủy
                      </Button>
                      <Button
                        type="submit"
                        size="sm"
                        disabled={creatingQuiz}
                        className="bg-[#0f766e] text-white hover:bg-[#0d655e]"
                      >
                        {creatingQuiz ? 'Đang lưu...' : 'Lưu bài Quiz'}
                      </Button>
                    </div>
                  </div>
                </form>
              )}

              {quizzes.filter((q) => !(hideOrgItems && q.org_id != null)).length === 0 ? (
                <div className="rounded-lg border border-dashed border-[#dfe3ea] bg-white py-12 text-center text-sm text-slate-500">
                  Chưa có bài quiz trắc nghiệm nào.
                </div>
              ) : (
                <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                  {quizzes
                    .filter((q) => !(hideOrgItems && q.org_id != null))
                    .map((quiz) => (
                    <article
                      key={quiz.id}
                      className="flex flex-col justify-between rounded-lg border border-[#dfe3ea] bg-white p-5"
                    >
                      <div className="space-y-1.5">
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="text-base font-bold text-slate-900">
                            {quiz.title}
                          </h3>
                          {quiz.org_id ? (
                            <Link
                              to={`/orgs/${quiz.org_id}`}
                              className="rounded bg-slate-700 px-2 py-0.5 text-[10px] font-semibold text-white hover:bg-[#0f766e]"
                            >
                              {quiz.org_name || quiz.org_code || `Nhóm #${quiz.org_id}`}
                            </Link>
                          ) : (
                            <span className="rounded border border-sky-200 bg-sky-50 px-1.5 py-0.5 text-[10px] font-semibold text-sky-700">
                              ✓ Chính thức
                            </span>
                          )}
                        </div>
                        {quiz.description && (
                          <p className="text-xs text-slate-600">{quiz.description}</p>
                        )}
                        <div className="flex flex-wrap items-center gap-3 pt-1 text-xs text-slate-600">
                          <span>{quiz.question_count} câu hỏi</span>
                          <span>·</span>
                          <span className="inline-flex items-center gap-1">
                            <Clock className="h-3.5 w-3.5 text-slate-400" />
                            {quiz.time_limit_minutes} phút
                          </span>
                          {quiz.my_best_score !== null && (
                            <>
                              <span>·</span>
                              <span className="font-semibold text-emerald-700">
                                Cao nhất: {quiz.my_best_score}/{quiz.question_count} (
                                {quiz.my_attempt_count} lần)
                              </span>
                            </>
                          )}
                        </div>
                      </div>
                      <div className="mt-4">
                        <Button
                          type="button"
                          size="sm"
                          disabled={quizLoading}
                          onClick={() => void handleOpenQuiz(quiz.id)}
                          className="h-8 bg-[#0f766e] text-xs text-white hover:bg-[#0d655e]"
                        >
                          {quiz.my_attempt_count > 0 ? 'Làm lại Quiz' : 'Bắt đầu làm Quiz'}
                        </Button>
                      </div>
                    </article>
                  ))}
                </div>
              )}
            </>
          )}
        </section>
      )}
    </main>
  );
}
