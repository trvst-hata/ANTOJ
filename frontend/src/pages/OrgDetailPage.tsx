import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  ArrowLeft,
  BookOpen,
  CalendarClock,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  ClipboardList,
  Clock,
  Code2,
  Globe,
  History,
  Home,
  Info,
  Lock,
  Pencil,
  Plus,
  Send,
  Settings,
  ShieldCheck,
  Trash2,
  Trophy,
  Users,
  XCircle,
} from 'lucide-react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import MarkdownRenderer from '@/components/MarkdownRenderer';
import { Button } from '@/components/ui/button';
import { useAuth } from '@/context/AuthContext';
import {
  addOrgProblemTestcase,
  createCourse,
  createLesson,
  createOrgContest,
  createOrgProblem,
  createQuiz,
  createSetterRequest,
  deleteCourse,
  deleteOrgContest,
  deleteOrgProblem,
  getOrgDetail,
  getQuizDetail,
  joinOrg,
  leaveOrg,
  listQuizAttempts,
  reviewSetterRequest,
  submitQuizAttempt,
} from '@/services/organizationService';
import type {
  OrganizationDetailResponse,
  OrgTestCaseCreatePayload,
  ProblemDifficulty,
  QuizAttemptHistoryItem,
  QuizAttemptResultResponse,
  QuizDetailResponse,
  QuizOption,
  QuizQuestionCreateItem,
} from '@/types/organization';

type TabKey = 'home' | 'problems' | 'contests' | 'courses' | 'quizzes' | 'members';

const ROLE_LABEL: Record<string, string> = {
  OWNER: 'Chủ nhóm',
  INSTRUCTOR: 'Setter nội bộ',
  MEMBER: 'Thành viên',
};

const ROLE_BADGE_CLASS: Record<string, string> = {
  OWNER: 'border-amber-200 bg-amber-50 text-amber-800',
  INSTRUCTOR: 'border-[#1fa6a0]/40 bg-[#1fa6a0]/10 text-[#0f766e]',
  MEMBER: 'border-slate-200 bg-slate-50 text-slate-600',
};

const DIFF_BADGE_CLASS: Record<string, string> = {
  EASY: 'border-emerald-200 bg-emerald-50 text-emerald-700',
  MEDIUM: 'border-amber-200 bg-amber-50 text-amber-700',
  HARD: 'border-red-200 bg-red-50 text-red-700',
};

const DEFAULT_CONTEST_BADGE = { label: 'Đã kết thúc', cls: 'border-slate-200 bg-slate-100 text-slate-600' };

const CONTEST_STATUS_BADGE: Record<string, { label: string; cls: string }> = {
  UPCOMING: { label: 'Sắp diễn ra', cls: 'border-amber-200 bg-amber-50 text-amber-800' },
  RUNNING: { label: 'Đang diễn ra', cls: 'border-emerald-200 bg-emerald-50 text-emerald-700' },
  ENDED: DEFAULT_CONTEST_BADGE,
};

function getContestBadge(status: string): { label: string; cls: string } {
  return CONTEST_STATUS_BADGE[status] ?? DEFAULT_CONTEST_BADGE;
}

const EMPTY_TC: OrgTestCaseCreatePayload = {
  input_data: '',
  expected_output: '',
  is_sample: true,
};

const EMPTY_QUESTION: QuizQuestionCreateItem = {
  question_text: '',
  option_a: '',
  option_b: '',
  option_c: '',
  option_d: '',
  correct_option: 'A',
  explanation: '',
};

function defaultDateTimeLocal(offsetHours: number): string {
  const d = new Date(Date.now() + offsetHours * 3600 * 1000);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function OrgDetailPage() {
  const { orgId: orgIdParam } = useParams<{ orgId: string }>();
  const orgId = Number(orgIdParam);
  const { status } = useAuth();
  const isAuthenticated = status === 'authenticated';
  const navigate = useNavigate();

  const [org, setOrg] = useState<OrganizationDetailResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<TabKey>('home');
  const [membershipBusy, setMembershipBusy] = useState(false);

  // Create internal problem state
  const [showProblemForm, setShowProblemForm] = useState(false);
  const [probCode, setProbCode] = useState('');
  const [probTitle, setProbTitle] = useState('');
  const [probDiff, setProbDiff] = useState<ProblemDifficulty>('EASY');
  const [probTimeMs, setProbTimeMs] = useState(1000);
  const [probMemMb, setProbMemMb] = useState(256);
  const [probMaxScore, setProbMaxScore] = useState(100);
  const [probDesc, setProbDesc] = useState('');
  const [probInputFmt, setProbInputFmt] = useState('');
  const [probOutputFmt, setProbOutputFmt] = useState('');
  const [probConstraints, setProbConstraints] = useState('');
  const [probTestCases, setProbTestCases] = useState<OrgTestCaseCreatePayload[]>([
    { ...EMPTY_TC },
  ]);
  const [creatingProblem, setCreatingProblem] = useState(false);

  // Add test case inline state
  const [tcProblemId, setTcProblemId] = useState<number | null>(null);
  const [tcInput, setTcInput] = useState('');
  const [tcOutput, setTcOutput] = useState('');
  const [tcSample, setTcSample] = useState(false);
  const [addingTc, setAddingTc] = useState(false);

  // Create internal contest state
  const [showContestForm, setShowContestForm] = useState(false);
  const [contestTitle, setContestTitle] = useState('');
  const [contestDesc, setContestDesc] = useState('');
  const [contestStart, setContestStart] = useState(() => defaultDateTimeLocal(0));
  const [contestEnd, setContestEnd] = useState(() => defaultDateTimeLocal(2));
  const [contestIsRated, setContestIsRated] = useState(false);
  const [contestPassword, setContestPassword] = useState('');
  const [contestCodesInput, setContestCodesInput] = useState('');
  const [creatingContest, setCreatingContest] = useState(false);

  // Internal courses & lessons state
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

  // Internal quiz runner & creator state
  const [activeQuiz, setActiveQuiz] = useState<QuizDetailResponse | null>(null);
  const [quizLoading, setQuizLoading] = useState(false);
  const [selectedAnswers, setSelectedAnswers] = useState<Record<string, QuizOption>>({});
  const [submittingQuiz, setSubmittingQuiz] = useState(false);
  const [quizResult, setQuizResult] = useState<QuizAttemptResultResponse | null>(null);
  const [attemptHistory, setAttemptHistory] = useState<QuizAttemptHistoryItem[]>([]);

  const [showQuizForm, setShowQuizForm] = useState(false);
  const [quizTitle, setQuizTitle] = useState('');
  const [quizDesc, setQuizDesc] = useState('');
  const [quizCourseId, setQuizCourseId] = useState<string>('');
  const [quizTimeLimit, setQuizTimeLimit] = useState(15);
  const [quizQuestions, setQuizQuestions] = useState<QuizQuestionCreateItem[]>([
    { ...EMPTY_QUESTION },
  ]);
  const [creatingQuiz, setCreatingQuiz] = useState(false);

  // Internal setter request state
  const [setterReason, setSetterReason] = useState('');
  const [submittingRequest, setSubmittingRequest] = useState(false);
  const [reviewNotes, setReviewNotes] = useState<Record<number, string>>({});
  const [reviewBusyId, setReviewBusyId] = useState<number | null>(null);

  const loadOrg = useCallback(
    async (signal?: AbortSignal) => {
      if (!Number.isInteger(orgId) || orgId <= 0) {
        setError('Mã nhóm không hợp lệ.');
        setLoading(false);
        return;
      }
      setLoading(true);
      setError(null);
      try {
        const data = await getOrgDetail(orgId, signal);
        setOrg(data);
        const firstLessonId = data.courses[0]?.lessons[0]?.id;
        if (firstLessonId !== undefined) {
          setExpandedLessonIds((prev) =>
            prev.length === 0 ? [firstLessonId] : prev,
          );
        }
      } catch (err) {
        if ((err as { code?: string }).code === 'ABORTED') return;
        setError(
          err instanceof Error ? err.message : 'Không thể tải thông tin nhóm.',
        );
      } finally {
        setLoading(false);
      }
    },
    [orgId],
  );

  useEffect(() => {
    const controller = new AbortController();
    void loadOrg(controller.signal);
    return () => controller.abort();
  }, [loadOrg]);

  const handleToggleJoin = async () => {
    if (!org) return;
    if (!isAuthenticated) {
      navigate('/login');
      return;
    }
    setMembershipBusy(true);
    setError(null);
    setNotice(null);
    try {
      const res = org.is_member ? await leaveOrg(org.id) : await joinOrg(org.id);
      setNotice(res.is_member ? 'Đã tham gia nhóm.' : 'Đã rời khỏi nhóm.');
      await loadOrg();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể cập nhật thành viên.');
    } finally {
      setMembershipBusy(false);
    }
  };

  // --- Problems ---
  const handleCreateProblem = async (e: FormEvent) => {
    e.preventDefault();
    if (!org) return;
    setCreatingProblem(true);
    setError(null);
    setNotice(null);
    try {
      const validCases = probTestCases.filter(
        (tc) => tc.input_data.trim().length > 0 || tc.expected_output.trim().length > 0,
      );
      const created = await createOrgProblem(org.id, {
        code: probCode.trim(),
        title: probTitle.trim(),
        description: probDesc.trim(),
        input_format: probInputFmt.trim() || null,
        output_format: probOutputFmt.trim() || null,
        constraints: probConstraints.trim() || null,
        difficulty: probDiff,
        time_limit_ms: probTimeMs,
        memory_limit_mb: probMemMb,
        max_score: probMaxScore,
        test_cases: validCases,
      });
      setProbCode('');
      setProbTitle('');
      setProbDesc('');
      setProbInputFmt('');
      setProbOutputFmt('');
      setProbConstraints('');
      setProbDiff('EASY');
      setProbTimeMs(1000);
      setProbMemMb(256);
      setProbMaxScore(100);
      setProbTestCases([{ ...EMPTY_TC }]);
      setShowProblemForm(false);
      setNotice(`Đã tạo bài tập nội bộ "${created.code}".`);
      await loadOrg();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể tạo bài tập nội bộ.');
    } finally {
      setCreatingProblem(false);
    }
  };

  const handleAddTestcase = async (e: FormEvent, problemId: number) => {
    e.preventDefault();
    if (!org) return;
    setAddingTc(true);
    setError(null);
    setNotice(null);
    try {
      await addOrgProblemTestcase(org.id, problemId, {
        input_data: tcInput,
        expected_output: tcOutput,
        is_sample: tcSample,
      });
      setTcInput('');
      setTcOutput('');
      setTcSample(false);
      setTcProblemId(null);
      setNotice('Đã thêm test case.');
      await loadOrg();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể thêm test case.');
    } finally {
      setAddingTc(false);
    }
  };

  const handleDeleteProblem = async (problemId: number, code: string) => {
    if (!org) return;
    if (!window.confirm(`Xóa bài tập nội bộ "${code}"?`)) return;
    setError(null);
    setNotice(null);
    try {
      await deleteOrgProblem(org.id, problemId);
      setNotice(`Đã xóa bài tập nội bộ "${code}".`);
      await loadOrg();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể xóa bài tập nội bộ.');
    }
  };

  // --- Contests ---
  const handleQuickAddProblemCode = (code: string) => {
    const existing = contestCodesInput
      .split(',')
      .map((s) => s.trim().toUpperCase())
      .filter(Boolean);
    if (!existing.includes(code.toUpperCase())) {
      setContestCodesInput([...existing, code.toUpperCase()].join(', '));
    }
  };

  const handleCreateContest = async (e: FormEvent) => {
    e.preventDefault();
    if (!org) return;
    setCreatingContest(true);
    setError(null);
    setNotice(null);
    try {
      const codes = contestCodesInput
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
      const created = await createOrgContest(org.id, {
        title: contestTitle.trim(),
        description: contestDesc.trim() || null,
        start_time: new Date(contestStart).toISOString(),
        end_time: new Date(contestEnd).toISOString(),
        is_rated: contestIsRated,
        password: contestPassword.trim() || null,
        problem_codes: codes,
      });
      setContestTitle('');
      setContestDesc('');
      setContestIsRated(false);
      setContestPassword('');
      setContestCodesInput('');
      setShowContestForm(false);
      setNotice(`Đã tạo kỳ thi nội bộ "${created.title}".`);
      await loadOrg();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể tạo kỳ thi nội bộ.');
    } finally {
      setCreatingContest(false);
    }
  };

  const handleDeleteContest = async (contestId: number, title: string) => {
    if (!org) return;
    if (!window.confirm(`Xóa kỳ thi nội bộ "${title}"?`)) return;
    setError(null);
    setNotice(null);
    try {
      await deleteOrgContest(org.id, contestId);
      setNotice(`Đã xóa kỳ thi "${title}".`);
      await loadOrg();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể xóa kỳ thi nội bộ.');
    }
  };

  // --- Courses & Lessons ---
  const toggleLesson = (lessonId: number) => {
    setExpandedLessonIds((prev) =>
      prev.includes(lessonId)
        ? prev.filter((id) => id !== lessonId)
        : [...prev, lessonId],
    );
  };

  const handleCreateCourse = async (e: FormEvent) => {
    e.preventDefault();
    if (!org) return;
    setCreatingCourse(true);
    setError(null);
    setNotice(null);
    try {
      await createCourse(org.id, {
        title: courseTitle.trim(),
        description: courseDesc.trim() || null,
        order_index: org.courses.length + 1,
      });
      setCourseTitle('');
      setCourseDesc('');
      setShowCourseForm(false);
      setNotice('Đã tạo khóa học nội bộ mới.');
      await loadOrg();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể tạo khóa học.');
    } finally {
      setCreatingCourse(false);
    }
  };

  const handleDeleteCourse = async (courseId: number, title: string) => {
    if (!org) return;
    if (!window.confirm(`Xóa khóa học "${title}" và toàn bộ bài học bên trong?`)) return;
    setError(null);
    setNotice(null);
    try {
      await deleteCourse(org.id, courseId);
      setNotice(`Đã xóa khóa học "${title}".`);
      await loadOrg();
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
    if (!org) return;
    setCreatingLesson(true);
    setError(null);
    setNotice(null);
    try {
      const created = await createLesson(org.id, courseId, {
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
      await loadOrg();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể thêm bài học.');
    } finally {
      setCreatingLesson(false);
    }
  };

  // --- Quizzes ---
  const handleOpenQuiz = async (quizId: number) => {
    if (!org) return;
    setQuizLoading(true);
    setError(null);
    setNotice(null);
    setQuizResult(null);
    setSelectedAnswers({});
    setAttemptHistory([]);
    try {
      const detail = await getQuizDetail(org.id, quizId);
      setActiveQuiz(detail);
      if (isAuthenticated) {
        const hist = await listQuizAttempts(org.id, quizId);
        setAttemptHistory(hist);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể tải bài quiz.');
    } finally {
      setQuizLoading(false);
    }
  };

  const handleSubmitQuiz = async () => {
    if (!org || !activeQuiz) return;
    if (!isAuthenticated) {
      navigate('/login');
      return;
    }
    setSubmittingQuiz(true);
    setError(null);
    try {
      const result = await submitQuizAttempt(org.id, activeQuiz.id, {
        answers: selectedAnswers,
      });
      setQuizResult(result);
      const hist = await listQuizAttempts(org.id, activeQuiz.id);
      setAttemptHistory(hist);
      await loadOrg();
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
    if (!org) return;
    setCreatingQuiz(true);
    setError(null);
    setNotice(null);
    try {
      await createQuiz(org.id, {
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
      setNotice('Đã tạo bài quiz nội bộ mới.');
      await loadOrg();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể tạo bài quiz.');
    } finally {
      setCreatingQuiz(false);
    }
  };

  // --- Setter requests ---
  const handleSubmitSetterRequest = async (e: FormEvent) => {
    e.preventDefault();
    if (!org) return;
    setSubmittingRequest(true);
    setError(null);
    setNotice(null);
    try {
      await createSetterRequest(org.id, { reason: setterReason.trim() });
      setSetterReason('');
      setNotice('Đã gửi đơn đăng ký làm Setter nội bộ. Vui lòng chờ chủ nhóm duyệt.');
      await loadOrg();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể gửi đơn đăng ký.');
    } finally {
      setSubmittingRequest(false);
    }
  };

  const handleReviewRequest = async (requestId: number, action: 'APPROVE' | 'REJECT') => {
    if (!org) return;
    setReviewBusyId(requestId);
    setError(null);
    setNotice(null);
    try {
      await reviewSetterRequest(org.id, requestId, {
        action,
        review_note: reviewNotes[requestId]?.trim() || null,
      });
      setNotice(
        action === 'APPROVE'
          ? 'Đã duyệt và cấp quyền Setter nội bộ cho thành viên.'
          : 'Đã từ chối đơn đăng ký.',
      );
      await loadOrg();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể xử lý đơn đăng ký.');
    } finally {
      setReviewBusyId(null);
    }
  };

  const jumpToAction = (tab: TabKey, open?: 'problem' | 'contest' | 'course' | 'quiz') => {
    setActiveTab(tab);
    if (tab !== 'quizzes') {
      setActiveQuiz(null);
      setQuizResult(null);
    }
    if (open === 'problem') setShowProblemForm(true);
    if (open === 'contest') setShowContestForm(true);
    if (open === 'course') setShowCourseForm(true);
    if (open === 'quiz') setShowQuizForm(true);
  };

  if (loading && !org) {
    return (
      <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-8 sm:px-6">
        <div className="h-44 animate-pulse rounded-lg border border-[#dfe3ea] bg-white" />
      </main>
    );
  }

  if (!org) {
    return (
      <main className="mx-auto w-full max-w-4xl flex-1 space-y-4 px-4 py-10 sm:px-6">
        <Link
          to="/orgs"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-[#0f766e] hover:underline"
        >
          <ArrowLeft className="h-4 w-4" /> Quay lại danh sách nhóm
        </Link>
        <div className="rounded-lg border border-red-200 bg-red-50 p-5 text-sm text-red-700">
          {error || 'Không tìm thấy nhóm.'}
        </div>
      </main>
    );
  }

  const pendingReqCount = org.setter_requests.filter((r) => r.status === 'PENDING').length;
  const activeContestsWidget = org.contests
    .filter((c) => c.status === 'RUNNING' || c.status === 'UPCOMING')
    .slice(0, 4);

  const navItems: { key: TabKey; label: string; count?: number; icon: typeof Home }[] = [
    { key: 'home', label: 'Trang chủ', icon: Home },
    { key: 'problems', label: 'Bài tập', count: org.problems.length, icon: Code2 },
    { key: 'contests', label: 'Kỳ thi', count: org.contests.length, icon: Trophy },
    { key: 'courses', label: 'Khóa học', count: org.courses.length, icon: BookOpen },
    { key: 'quizzes', label: 'Quiz', count: org.quizzes.length, icon: ClipboardList },
    { key: 'members', label: 'Thành viên', count: org.members.length, icon: Users },
  ];

  return (
    <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-5 sm:px-6">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2 text-xs">
        <Link
          to="/orgs"
          className="inline-flex items-center gap-1.5 font-medium text-slate-600 hover:text-[#0f766e]"
        >
          <ArrowLeft className="h-3.5 w-3.5" /> Tất cả nhóm
        </Link>
        <div className="flex items-center gap-3">
          <Link to="/contests" className="text-slate-600 hover:text-[#0f766e]">
            Kỳ thi chung
          </Link>
          <Link to="/courses" className="text-slate-600 hover:text-[#0f766e]">
            Khóa học & Quiz chung
          </Link>
        </div>
      </div>

      {/* LQDOJ-style 3-column layout */}
      <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-[200px_minmax(0,1fr)_270px]">
        {/* LEFT VERTICAL TAB SIDEBAR */}
        <aside className="lg:sticky lg:top-16">
          <nav
            aria-label="Điều hướng nhóm"
            className="flex gap-1.5 overflow-x-auto pb-1 lg:flex-col lg:overflow-visible lg:pb-0"
          >
            {navItems.map((item) => {
              const Icon = item.icon;
              const active = activeTab === item.key;
              return (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => jumpToAction(item.key)}
                  className={`flex shrink-0 items-center justify-between gap-2 rounded-lg border px-3 py-2.5 text-left text-sm font-medium transition-colors lg:w-full ${
                    active
                      ? 'border-[#0f766e] bg-[#0f766e] text-white shadow-xs'
                      : 'border-[#dfe3ea] bg-white text-slate-700 hover:border-[#1fa6a0]/50 hover:bg-slate-50'
                  }`}
                >
                  <span className="inline-flex items-center gap-2 whitespace-nowrap">
                    <Icon className="h-4 w-4 shrink-0" />
                    {item.label}
                  </span>
                  {item.count !== undefined && (
                    <span
                      className={`rounded-full px-1.5 py-0.5 font-mono text-[10px] font-semibold tabular-nums ${
                        active
                          ? 'bg-white/20 text-white'
                          : 'bg-slate-100 text-slate-600'
                      }`}
                    >
                      {item.count}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>
        </aside>

        {/* CENTER MAIN COLUMN */}
        <section className="min-w-0 space-y-4">
          {/* Org Banner */}
          <div className="rounded-xl border border-[#1fa6a0]/30 bg-gradient-to-r from-[#0f766e] to-[#1fa6a0] p-5 text-white shadow-xs">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex min-w-0 items-center gap-3.5">
                <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-white/15 backdrop-blur-xs">
                  <Users className="h-6 w-6 text-white" />
                </div>
                <div className="min-w-0 space-y-1">
                  <h1 className="truncate text-xl font-bold tracking-tight">
                    {org.name}
                  </h1>
                  <div className="flex flex-wrap items-center gap-2 text-xs text-white/90">
                    <span className="rounded bg-white/20 px-2 py-0.5 font-mono font-semibold">
                      {org.code}
                    </span>
                    <span className="inline-flex items-center gap-1 rounded bg-white/15 px-2 py-0.5">
                      {org.is_public ? (
                        <>
                          <Globe className="h-3 w-3" /> Công khai
                        </>
                      ) : (
                        <>
                          <Lock className="h-3 w-3" /> Riêng tư
                        </>
                      )}
                    </span>
                    <span className="inline-flex items-center gap-1 rounded bg-white/15 px-2 py-0.5">
                      <Users className="h-3 w-3" /> {org.member_count} thành viên
                    </span>
                    {org.my_role && (
                      <span className="rounded bg-amber-300/90 px-2 py-0.5 font-semibold text-slate-900">
                        {ROLE_LABEL[org.my_role] ?? org.my_role}
                      </span>
                    )}
                  </div>
                </div>
              </div>

              <Button
                type="button"
                variant="outline"
                disabled={membershipBusy}
                onClick={() => void handleToggleJoin()}
                className="h-9 shrink-0 border-white/40 bg-white text-xs font-semibold text-[#0f766e] hover:bg-slate-50"
              >
                {org.is_member ? (
                  <>
                    <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                    Đã tham gia
                  </>
                ) : (
                  'Tham gia nhóm'
                )}
              </Button>
            </div>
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

          {/* TAB: TRANG CHỦ (Overview) */}
          {activeTab === 'home' && (
            <div className="space-y-4">
              {/* Quick Stats */}
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                {[
                  { label: 'Bài tập nội bộ', value: org.problems.length, tab: 'problems' as TabKey },
                  { label: 'Kỳ thi nội bộ', value: org.contests.length, tab: 'contests' as TabKey },
                  { label: 'Khóa học', value: org.courses.length, tab: 'courses' as TabKey },
                  { label: 'Bài Quiz', value: org.quizzes.length, tab: 'quizzes' as TabKey },
                ].map((s) => (
                  <button
                    key={s.label}
                    type="button"
                    onClick={() => setActiveTab(s.tab)}
                    className="rounded-lg border border-[#dfe3ea] bg-white p-3.5 text-left transition hover:border-[#1fa6a0]"
                  >
                    <div className="font-mono text-2xl font-bold text-[#0f766e]">
                      {s.value}
                    </div>
                    <div className="text-xs text-slate-600">{s.label}</div>
                  </button>
                ))}
              </div>

              {/* Recent Contests */}
              <div className="oj-panel overflow-hidden">
                <div className="flex items-center justify-between border-b border-[#dfe3ea] bg-[#f8fafc] px-4 py-2.5">
                  <span className="text-xs font-semibold text-slate-800">
                    Kỳ thi nội bộ gần đây
                  </span>
                  <button
                    type="button"
                    onClick={() => setActiveTab('contests')}
                    className="text-xs font-medium text-[#0f766e] hover:underline"
                  >
                    Xem tất cả →
                  </button>
                </div>
                {org.contests.length === 0 ? (
                  <p className="px-4 py-6 text-center text-xs text-slate-500">
                    Chưa có kỳ thi nội bộ nào trong nhóm.
                  </p>
                ) : (
                  <div className="divide-y divide-slate-100">
                    {org.contests.slice(0, 3).map((c) => {
                      const badge = getContestBadge(c.status);
                      return (
                        <div
                          key={c.id}
                          className="flex flex-wrap items-center justify-between gap-2 px-4 py-3"
                        >
                          <div className="space-y-0.5">
                            <div className="flex items-center gap-2">
                              <Link
                                to={org.is_member || org.can_manage ? `/contests/${c.id}` : '#'}
                                onClick={(e) => {
                                  if (!org.is_member && !org.can_manage) {
                                    e.preventDefault();
                                    setActiveTab('contests');
                                  }
                                }}
                                className="text-sm font-semibold text-slate-900 hover:text-[#0f766e]"
                              >
                                {c.title}
                              </Link>
                              <span className={`rounded border px-1.5 py-0.5 text-[10px] font-semibold ${badge.cls}`}>
                                {badge.label}
                              </span>
                            </div>
                            <p className="text-[11px] text-slate-500">
                              {new Date(c.start_time).toLocaleString('vi-VN')} · {c.problem_count} bài · {c.participant_count} thí sinh
                            </p>
                          </div>
                          {(org.is_member || org.can_manage) && (
                            <Button asChild size="sm" className="h-7 bg-[#0f766e] text-xs text-white hover:bg-[#0d655e]">
                              <Link to={`/contests/${c.id}`}>Vào thi</Link>
                            </Button>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Recent Courses */}
              <div className="oj-panel overflow-hidden">
                <div className="flex items-center justify-between border-b border-[#dfe3ea] bg-[#f8fafc] px-4 py-2.5">
                  <span className="text-xs font-semibold text-slate-800">
                    Khóa học & Lộ trình nội bộ
                  </span>
                  <button
                    type="button"
                    onClick={() => setActiveTab('courses')}
                    className="text-xs font-medium text-[#0f766e] hover:underline"
                  >
                    Xem tất cả →
                  </button>
                </div>
                {org.courses.length === 0 ? (
                  <p className="px-4 py-6 text-center text-xs text-slate-500">
                    Chưa có khóa học nào trong nhóm.
                  </p>
                ) : (
                  <div className="divide-y divide-slate-100">
                    {org.courses.slice(0, 3).map((course) => (
                      <div key={course.id} className="flex items-center justify-between gap-2 px-4 py-3">
                        <div className="min-w-0">
                          <p className="truncate text-sm font-semibold text-slate-900">{course.title}</p>
                          <p className="text-[11px] text-slate-500">
                            {course.lessons.length} bài học · {course.completed_problems}/{course.total_problems} bài tập AC
                          </p>
                        </div>
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => setActiveTab('courses')}
                          className="h-7 border-[#dfe3ea] text-xs"
                        >
                          Mở khóa học
                        </Button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Recent Problems */}
              <div className="oj-panel overflow-hidden">
                <div className="flex items-center justify-between border-b border-[#dfe3ea] bg-[#f8fafc] px-4 py-2.5">
                  <span className="text-xs font-semibold text-slate-800">
                    Bài tập nội bộ mới nhất
                  </span>
                  <button
                    type="button"
                    onClick={() => setActiveTab('problems')}
                    className="text-xs font-medium text-[#0f766e] hover:underline"
                  >
                    Xem tất cả →
                  </button>
                </div>
                {org.problems.length === 0 ? (
                  <p className="px-4 py-6 text-center text-xs text-slate-500">
                    Chưa có bài tập nội bộ nào trong nhóm.
                  </p>
                ) : (
                  <div className="divide-y divide-slate-100">
                    {org.problems.slice(0, 5).map((p) => (
                      <div key={p.id} className="flex items-center justify-between gap-2 px-4 py-2.5">
                        <div className="flex min-w-0 items-center gap-2">
                          <span className="rounded border border-[#dfe3ea] bg-slate-50 px-1.5 py-0.5 font-mono text-[11px] font-semibold text-[#0f766e]">
                            {p.code}
                          </span>
                          <span className="truncate text-sm text-slate-900">{p.title}</span>
                          {p.solved && (
                            <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-600" />
                          )}
                        </div>
                        <span className={`shrink-0 rounded border px-1.5 py-0.5 text-[10px] font-semibold ${DIFF_BADGE_CLASS[p.difficulty] ?? DIFF_BADGE_CLASS.EASY}`}>
                          {p.difficulty}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* TAB: BÀI TẬP NỘI BỘ */}
          {activeTab === 'problems' && (
            <div className="space-y-4">
              {org.can_manage && (
                <div className="flex items-center justify-between gap-2">
                  <p className="text-xs text-slate-500">
                    Chỉ thành viên nhóm mới xem và nộp bài tập nội bộ.
                  </p>
                  <Button
                    type="button"
                    size="sm"
                    onClick={() => setShowProblemForm((prev) => !prev)}
                    className="h-8 shrink-0 bg-[#0f766e] text-xs text-white hover:bg-[#0d655e]"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    {showProblemForm ? 'Đóng form' : 'Tạo bài tập nội bộ'}
                  </Button>
                </div>
              )}

              {showProblemForm && org.can_manage && (
                <form
                  onSubmit={handleCreateProblem}
                  className="space-y-4 rounded-lg border border-[#1fa6a0]/40 bg-white p-4"
                >
                  <h3 className="text-sm font-semibold text-slate-900">
                    Tạo bài tập nội bộ mới (không cần quyền Admin/Setter toàn hệ thống)
                  </h3>
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
                    <input
                      type="text"
                      required
                      value={probCode}
                      onChange={(e) => setProbCode(e.target.value)}
                      placeholder="Mã bài (VD: CLB_SUM) *"
                      className="h-9 rounded-md border border-[#dfe3ea] px-3 font-mono text-sm uppercase focus:border-[#1fa6a0] focus:outline-none"
                    />
                    <input
                      type="text"
                      required
                      value={probTitle}
                      onChange={(e) => setProbTitle(e.target.value)}
                      placeholder="Tiêu đề bài tập *"
                      className="h-9 rounded-md border border-[#dfe3ea] px-3 text-sm sm:col-span-2 focus:border-[#1fa6a0] focus:outline-none"
                    />
                    <select
                      value={probDiff}
                      onChange={(e) => setProbDiff(e.target.value as ProblemDifficulty)}
                      className="h-9 rounded-md border border-[#dfe3ea] bg-white px-2 text-sm"
                    >
                      <option value="EASY">Dễ (EASY)</option>
                      <option value="MEDIUM">Trung bình (MEDIUM)</option>
                      <option value="HARD">Khó (HARD)</option>
                    </select>
                  </div>
                  <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                    <div className="space-y-1">
                      <label className="text-[11px] font-medium text-slate-600">Time (ms)</label>
                      <input
                        type="number"
                        min={100}
                        value={probTimeMs}
                        onChange={(e) => setProbTimeMs(Number(e.target.value) || 1000)}
                        className="h-8 w-full rounded border border-[#dfe3ea] px-2.5 text-xs"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="text-[11px] font-medium text-slate-600">Memory (MB)</label>
                      <input
                        type="number"
                        min={16}
                        value={probMemMb}
                        onChange={(e) => setProbMemMb(Number(e.target.value) || 256)}
                        className="h-8 w-full rounded border border-[#dfe3ea] px-2.5 text-xs"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="text-[11px] font-medium text-slate-600">Điểm tối đa</label>
                      <input
                        type="number"
                        min={1}
                        max={10000}
                        value={probMaxScore}
                        onChange={(e) => setProbMaxScore(Number(e.target.value) || 100)}
                        className="h-8 w-full rounded border border-[#dfe3ea] px-2.5 text-xs"
                      />
                    </div>
                  </div>
                  <textarea
                    rows={4}
                    required
                    value={probDesc}
                    onChange={(e) => setProbDesc(e.target.value)}
                    placeholder="Đề bài (hỗ trợ Markdown & LaTeX) *"
                    className="w-full rounded-md border border-[#dfe3ea] px-3 py-2 text-sm focus:border-[#1fa6a0] focus:outline-none"
                  />
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                    <textarea
                      rows={2}
                      value={probInputFmt}
                      onChange={(e) => setProbInputFmt(e.target.value)}
                      placeholder="Định dạng Input"
                      className="rounded-md border border-[#dfe3ea] px-2.5 py-1.5 text-xs"
                    />
                    <textarea
                      rows={2}
                      value={probOutputFmt}
                      onChange={(e) => setProbOutputFmt(e.target.value)}
                      placeholder="Định dạng Output"
                      className="rounded-md border border-[#dfe3ea] px-2.5 py-1.5 text-xs"
                    />
                    <textarea
                      rows={2}
                      value={probConstraints}
                      onChange={(e) => setProbConstraints(e.target.value)}
                      placeholder="Ràng buộc"
                      className="rounded-md border border-[#dfe3ea] px-2.5 py-1.5 text-xs"
                    />
                  </div>
                  <div className="space-y-2 rounded-md border border-[#dfe3ea] bg-slate-50/70 p-3">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold text-slate-800">
                        Test case ({probTestCases.length})
                      </span>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() =>
                          setProbTestCases((prev) => [
                            ...prev,
                            { input_data: '', expected_output: '', is_sample: false },
                          ])
                        }
                        className="h-7 border-[#dfe3ea] bg-white text-xs"
                      >
                        <Plus className="h-3 w-3" /> Thêm test
                      </Button>
                    </div>
                    {probTestCases.map((tc, idx) => (
                      <div key={idx} className="space-y-2 rounded border border-[#dfe3ea] bg-white p-2.5">
                        <div className="flex items-center justify-between">
                          <label className="flex items-center gap-2 text-xs font-medium text-slate-700">
                            <span>Test #{idx + 1}</span>
                            <input
                              type="checkbox"
                              checked={Boolean(tc.is_sample)}
                              onChange={(e) =>
                                setProbTestCases((prev) =>
                                  prev.map((item, i) =>
                                    i === idx ? { ...item, is_sample: e.target.checked } : item,
                                  ),
                                )
                              }
                              className="accent-[#0f766e]"
                            />
                            <span className="text-[11px] font-normal text-slate-500">Sample</span>
                          </label>
                          {probTestCases.length > 1 && (
                            <button
                              type="button"
                              onClick={() =>
                                setProbTestCases((prev) => prev.filter((_, i) => i !== idx))
                              }
                              className="text-xs text-red-600 hover:underline"
                            >
                              Xóa
                            </button>
                          )}
                        </div>
                        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                          <textarea
                            rows={2}
                            value={tc.input_data}
                            onChange={(e) =>
                              setProbTestCases((prev) =>
                                prev.map((item, i) =>
                                  i === idx ? { ...item, input_data: e.target.value } : item,
                                ),
                              )
                            }
                            placeholder="Input..."
                            className="rounded border border-[#dfe3ea] px-2 py-1 font-mono text-xs"
                          />
                          <textarea
                            rows={2}
                            value={tc.expected_output}
                            onChange={(e) =>
                              setProbTestCases((prev) =>
                                prev.map((item, i) =>
                                  i === idx
                                    ? { ...item, expected_output: e.target.value }
                                    : item,
                                ),
                              )
                            }
                            placeholder="Expected Output..."
                            className="rounded border border-[#dfe3ea] px-2 py-1 font-mono text-xs"
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                  <div className="flex justify-end gap-2">
                    <Button type="button" variant="outline" size="sm" onClick={() => setShowProblemForm(false)}>
                      Hủy
                    </Button>
                    <Button type="submit" size="sm" disabled={creatingProblem} className="bg-[#0f766e] text-white hover:bg-[#0d655e]">
                      {creatingProblem ? 'Đang tạo...' : 'Lưu bài tập nội bộ'}
                    </Button>
                  </div>
                </form>
              )}

              {org.problems.length === 0 ? (
                <div className="rounded-lg border border-dashed border-[#dfe3ea] bg-white py-12 text-center text-sm text-slate-500">
                  Nhóm này chưa có bài tập nội bộ nào.
                </div>
              ) : (
                <div className="oj-panel divide-y divide-slate-100 overflow-hidden">
                  {org.problems.map((p) => (
                    <div key={p.id} className="p-4">
                      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                        <div className="space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="rounded border border-[#dfe3ea] bg-slate-50 px-2 py-0.5 font-mono text-xs font-semibold text-[#0f766e]">
                              {p.code}
                            </span>
                            <span className={`rounded border px-2 py-0.5 text-[10px] font-semibold ${DIFF_BADGE_CLASS[p.difficulty] ?? DIFF_BADGE_CLASS.EASY}`}>
                              {p.difficulty}
                            </span>
                            {p.solved && (
                              <span className="inline-flex items-center gap-1 rounded border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold text-emerald-700">
                                <CheckCircle2 className="h-3 w-3" /> Đã AC
                              </span>
                            )}
                          </div>
                          <p className="text-sm font-semibold text-slate-900">{p.title}</p>
                          <p className="text-xs text-slate-500">
                            {p.max_score ?? 100}đ · {p.time_limit_ms}ms · {p.memory_limit_mb}MB · {p.test_case_count} test ({p.sample_count} mẫu)
                          </p>
                        </div>
                        <div className="flex shrink-0 items-center gap-2">
                          {org.is_member || org.can_manage ? (
                            <Button asChild size="sm" className="h-8 bg-[#0f766e] text-xs text-white hover:bg-[#0d655e]">
                              <Link to={`/problems/${p.code}`}>Giải bài</Link>
                            </Button>
                          ) : (
                            <span className="text-xs text-slate-500">Tham gia nhóm để giải</span>
                          )}
                          {org.can_manage && (
                            <>
                              <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                onClick={() => setTcProblemId((prev) => (prev === p.id ? null : p.id))}
                                className="h-8 border-[#dfe3ea] text-xs"
                              >
                                <Plus className="h-3.5 w-3.5" /> Test
                              </Button>
                              <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                onClick={() => void handleDeleteProblem(p.id, p.code)}
                                className="h-8 border-red-200 text-xs text-red-600 hover:bg-red-50"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </Button>
                            </>
                          )}
                        </div>
                      </div>
                      {tcProblemId === p.id && org.can_manage && (
                        <form onSubmit={(e) => void handleAddTestcase(e, p.id)} className="mt-3 space-y-2 rounded-md border border-[#dfe3ea] bg-slate-50 p-3">
                          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                            <textarea rows={2} required value={tcInput} onChange={(e) => setTcInput(e.target.value)} placeholder="Input..." className="rounded border border-[#dfe3ea] bg-white px-2.5 py-1.5 font-mono text-xs" />
                            <textarea rows={2} required value={tcOutput} onChange={(e) => setTcOutput(e.target.value)} placeholder="Expected Output..." className="rounded border border-[#dfe3ea] bg-white px-2.5 py-1.5 font-mono text-xs" />
                          </div>
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <label className="flex items-center gap-2 text-xs text-slate-700">
                              <input type="checkbox" checked={tcSample} onChange={(e) => setTcSample(e.target.checked)} className="accent-[#0f766e]" />
                              Đặt làm test mẫu (Sample)
                            </label>
                            <div className="flex gap-2">
                              <Button type="button" variant="outline" size="sm" onClick={() => setTcProblemId(null)}>Hủy</Button>
                              <Button type="submit" size="sm" disabled={addingTc} className="bg-[#0f766e] text-white hover:bg-[#0d655e]">
                                {addingTc ? 'Đang lưu...' : 'Lưu test'}
                              </Button>
                            </div>
                          </div>
                        </form>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* TAB: KỲ THI NỘI BỘ */}
          {activeTab === 'contests' && (
            <div className="space-y-4">
              {org.can_manage && (
                <div className="flex items-center justify-between gap-2">
                  <p className="text-xs text-slate-500">
                    Thành viên đã tham gia nhóm cũng sẽ thấy kỳ thi này ở tab Kỳ thi chung.
                  </p>
                  <Button
                    type="button"
                    size="sm"
                    onClick={() => setShowContestForm((prev) => !prev)}
                    className="h-8 shrink-0 bg-[#0f766e] text-xs text-white hover:bg-[#0d655e]"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    {showContestForm ? 'Đóng form' : 'Tạo kỳ thi nội bộ'}
                  </Button>
                </div>
              )}

              {showContestForm && org.can_manage && (
                <form
                  onSubmit={handleCreateContest}
                  className="space-y-3 rounded-lg border border-[#1fa6a0]/40 bg-white p-4"
                >
                  <h3 className="text-sm font-semibold text-slate-900">Tạo kỳ thi nội bộ mới</h3>
                  <input type="text" required value={contestTitle} onChange={(e) => setContestTitle(e.target.value)} placeholder="Tên kỳ thi nội bộ *" className="h-9 w-full rounded-md border border-[#dfe3ea] px-3 text-sm focus:border-[#1fa6a0] focus:outline-none" />
                  <textarea rows={2} value={contestDesc} onChange={(e) => setContestDesc(e.target.value)} placeholder="Mô tả thể lệ, lưu ý..." className="w-full rounded-md border border-[#dfe3ea] px-3 py-2 text-sm focus:border-[#1fa6a0] focus:outline-none" />
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div className="space-y-1">
                      <label className="text-xs font-medium text-slate-700">Bắt đầu *</label>
                      <input type="datetime-local" required value={contestStart} onChange={(e) => setContestStart(e.target.value)} className="h-9 w-full rounded-md border border-[#dfe3ea] px-3 text-sm" />
                    </div>
                    <div className="space-y-1">
                      <label className="text-xs font-medium text-slate-700">Kết thúc *</label>
                      <input type="datetime-local" required value={contestEnd} onChange={(e) => setContestEnd(e.target.value)} className="h-9 w-full rounded-md border border-[#dfe3ea] px-3 text-sm" />
                    </div>
                  </div>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <label className="flex cursor-pointer items-center gap-2 text-xs text-slate-700">
                      <input
                        type="checkbox"
                        checked={contestIsRated}
                        onChange={(e) => setContestIsRated(e.target.checked)}
                        className="h-3.5 w-3.5 accent-[#0f766e]"
                      />
                      <span>Tính điểm Rating (Rated)</span>
                    </label>
                    <input
                      type="password"
                      value={contestPassword}
                      onChange={(e) => setContestPassword(e.target.value)}
                      placeholder="Mật khẩu phòng thi (tuỳ chọn)"
                      className="h-8 w-full rounded-md border border-[#dfe3ea] px-3 text-xs"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <label className="text-xs font-medium text-slate-700">
                      Mã bài tập (phân tách bởi dấu phẩy, tùy chọn)
                    </label>
                    <input type="text" value={contestCodesInput} onChange={(e) => setContestCodesInput(e.target.value)} placeholder="VD: CLB_SUM, APLUSB" className="h-9 w-full rounded-md border border-[#dfe3ea] px-3 font-mono text-sm uppercase" />
                    {org.problems.length > 0 && (
                      <div className="flex flex-wrap items-center gap-1.5 pt-1">
                        <span className="text-[11px] text-slate-500">Chọn nhanh bài nội bộ:</span>
                        {org.problems.map((p) => (
                          <button
                            key={p.id}
                            type="button"
                            onClick={() => handleQuickAddProblemCode(p.code)}
                            className="rounded border border-[#1fa6a0]/40 bg-[#1fa6a0]/10 px-2 py-0.5 font-mono text-[11px] font-medium text-[#0f766e] hover:bg-[#1fa6a0]/20"
                          >
                            + {p.code}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                  <div className="flex justify-end gap-2">
                    <Button type="button" variant="outline" size="sm" onClick={() => setShowContestForm(false)}>Hủy</Button>
                    <Button type="submit" size="sm" disabled={creatingContest} className="bg-[#0f766e] text-white hover:bg-[#0d655e]">
                      {creatingContest ? 'Đang tạo...' : 'Tạo kỳ thi nội bộ'}
                    </Button>
                  </div>
                </form>
              )}

              {org.contests.length === 0 ? (
                <div className="rounded-lg border border-dashed border-[#dfe3ea] bg-white py-12 text-center text-sm text-slate-500">
                  Nhóm này chưa có kỳ thi nội bộ nào.
                </div>
              ) : (
                <div className="space-y-3">
                  {org.contests.map((c) => {
                    const badge = getContestBadge(c.status);
                    return (
                      <article key={c.id} className="oj-panel flex flex-col justify-between gap-3 p-4 sm:flex-row sm:items-center">
                        <div className="min-w-0 space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className={`rounded border px-2 py-0.5 text-[10px] font-semibold ${badge.cls}`}>{badge.label}</span>
                            {c.is_rated ? (
                              <span className="rounded border border-blue-200 bg-blue-50 px-2 py-0.5 text-[10px] font-semibold text-blue-700">
                                Rated
                              </span>
                            ) : (
                              <span className="rounded border border-slate-200 bg-slate-50 px-2 py-0.5 text-[10px] font-semibold text-slate-500">
                                Unrated
                              </span>
                            )}
                            {c.has_password && (
                              <span className="rounded border border-amber-300 bg-amber-50 px-2 py-0.5 text-[10px] font-semibold text-amber-800">
                                🔒 Có mật khẩu
                              </span>
                            )}
                            <span className="inline-flex items-center gap-1 text-xs text-slate-500">
                              <Clock className="h-3 w-3" /> {c.duration_minutes} phút
                            </span>
                          </div>
                          <h3 className="text-base font-bold text-slate-900">{c.title}</h3>
                          {c.description && <p className="text-xs text-slate-600">{c.description}</p>}
                          <p className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                            <CalendarClock className="h-3.5 w-3.5" />
                            {new Date(c.start_time).toLocaleString('vi-VN')} → {new Date(c.end_time).toLocaleString('vi-VN')} · {c.problem_count} bài · {c.participant_count} thí sinh
                          </p>
                        </div>
                        <div className="flex shrink-0 items-center gap-2">
                          {org.is_member || org.can_manage ? (
                            <Button asChild size="sm" className="h-8 bg-[#0f766e] text-xs text-white hover:bg-[#0d655e]">
                              <Link to={`/contests/${c.id}`}>Vào kỳ thi →</Link>
                            </Button>
                          ) : (
                            <span className="text-xs text-slate-500">Tham gia để thi</span>
                          )}
                          {org.can_manage && (
                            <Button
                              asChild
                              variant="outline"
                              size="sm"
                              className="h-8 border-[#dfe3ea] bg-white text-xs"
                            >
                              <Link to={`/contests/${c.id}?edit=1`}>
                                <Pencil className="h-3.5 w-3.5" />
                                <span>Sửa</span>
                              </Link>
                            </Button>
                          )}
                          {org.can_manage && (
                            <Button type="button" variant="outline" size="sm" onClick={() => void handleDeleteContest(c.id, c.title)} className="h-8 border-red-200 text-xs text-red-600 hover:bg-red-50">
                              <Trash2 className="h-3.5 w-3.5" />
                            </Button>
                          )}
                        </div>
                      </article>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* TAB: KHÓA HỌC NỘI BỘ */}
          {activeTab === 'courses' && (
            <div className="space-y-4">
              {org.can_manage && (
                <div className="flex items-center justify-between gap-2">
                  <p className="text-xs text-slate-500">
                    Khóa học của nhóm công khai (hoặc nhóm bạn đã tham gia) cũng hiển thị tại tab Khóa học & Quiz chung.
                  </p>
                  <Button type="button" size="sm" onClick={() => setShowCourseForm((prev) => !prev)} className="h-8 shrink-0 bg-[#0f766e] text-xs text-white hover:bg-[#0d655e]">
                    <Plus className="h-3.5 w-3.5" />
                    {showCourseForm ? 'Đóng form' : 'Thêm khóa học'}
                  </Button>
                </div>
              )}

              {showCourseForm && org.can_manage && (
                <form onSubmit={handleCreateCourse} className="space-y-3 rounded-lg border border-[#1fa6a0]/40 bg-white p-4">
                  <h3 className="text-sm font-semibold text-slate-900">Tạo khóa học nội bộ</h3>
                  <input type="text" required value={courseTitle} onChange={(e) => setCourseTitle(e.target.value)} placeholder="Tên khóa học..." className="h-9 w-full rounded-md border border-[#dfe3ea] px-3 text-sm" />
                  <textarea rows={2} value={courseDesc} onChange={(e) => setCourseDesc(e.target.value)} placeholder="Mô tả khóa học..." className="w-full rounded-md border border-[#dfe3ea] px-3 py-2 text-sm" />
                  <div className="flex justify-end gap-2">
                    <Button type="button" variant="outline" size="sm" onClick={() => setShowCourseForm(false)}>Hủy</Button>
                    <Button type="submit" size="sm" disabled={creatingCourse} className="bg-[#0f766e] text-white hover:bg-[#0d655e]">
                      {creatingCourse ? 'Đang lưu...' : 'Lưu khóa học'}
                    </Button>
                  </div>
                </form>
              )}

              {org.courses.length === 0 ? (
                <div className="rounded-lg border border-dashed border-[#dfe3ea] bg-white py-12 text-center text-sm text-slate-500">
                  Nhóm này chưa có khóa học nào.
                </div>
              ) : (
                org.courses.map((course) => {
                  const progress =
                    course.total_problems > 0
                      ? Math.round((course.completed_problems / course.total_problems) * 100)
                      : 0;
                  return (
                    <article key={course.id} className="oj-panel overflow-hidden">
                      <div className="flex flex-col gap-3 border-b border-slate-100 bg-slate-50/70 p-4 sm:flex-row sm:items-start sm:justify-between">
                        <div className="space-y-1">
                          <h2 className="text-base font-bold text-slate-900">{course.title}</h2>
                          {course.description && <p className="text-xs text-slate-600">{course.description}</p>}
                          {course.total_problems > 0 && (
                            <div className="flex items-center gap-2 pt-1">
                              <div className="h-1.5 w-32 overflow-hidden rounded-full bg-slate-200">
                                <div className="h-full rounded-full bg-emerald-500" style={{ width: `${progress}%` }} />
                              </div>
                              <span className="text-[11px] font-medium text-slate-600">
                                {course.completed_problems}/{course.total_problems} AC ({progress}%)
                              </span>
                            </div>
                          )}
                        </div>
                        {org.can_manage && (
                          <div className="flex shrink-0 items-center gap-2">
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              onClick={() => setLessonFormCourseId((prev) => (prev === course.id ? null : course.id))}
                              className="h-8 border-[#dfe3ea] text-xs"
                            >
                              <Plus className="h-3.5 w-3.5" /> Bài học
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

                      {lessonFormCourseId === course.id && org.can_manage && (
                        <form onSubmit={(e) => void handleCreateLesson(e, course.id, course.lessons.length + 1)} className="space-y-3 border-b border-slate-100 bg-teal-50/30 p-4">
                          <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                            <input type="text" required value={lessonTitle} onChange={(e) => setLessonTitle(e.target.value)} placeholder="Tiêu đề bài học *" className="h-9 rounded-md border border-[#dfe3ea] bg-white px-3 text-sm sm:col-span-2" />
                            <input type="text" value={lessonProblemCode} onChange={(e) => setLessonProblemCode(e.target.value)} placeholder="Mã bài (APLUSB)" className="h-9 rounded-md border border-[#dfe3ea] bg-white px-3 font-mono text-sm uppercase" />
                          </div>
                          <textarea rows={4} value={lessonContent} onChange={(e) => setLessonContent(e.target.value)} placeholder="Nội dung bài học (Markdown & LaTeX)..." className="w-full rounded-md border border-[#dfe3ea] bg-white px-3 py-2 font-mono text-xs" />
                          <div className="flex justify-end gap-2">
                            <Button type="button" variant="outline" size="sm" onClick={() => setLessonFormCourseId(null)}>Hủy</Button>
                            <Button type="submit" size="sm" disabled={creatingLesson} className="bg-[#0f766e] text-white hover:bg-[#0d655e]">
                              {creatingLesson ? 'Đang thêm...' : 'Lưu bài học'}
                            </Button>
                          </div>
                        </form>
                      )}

                      <div className="divide-y divide-slate-100">
                        {course.lessons.length === 0 ? (
                          <p className="p-4 text-xs text-slate-500">Chưa có bài học nào.</p>
                        ) : (
                          course.lessons.map((lesson) => {
                            const isOpen = expandedLessonIds.includes(lesson.id);
                            return (
                              <div key={lesson.id}>
                                <button
                                  type="button"
                                  onClick={() => toggleLesson(lesson.id)}
                                  className="flex w-full items-center justify-between gap-2 px-4 py-3 text-left hover:bg-slate-50"
                                >
                                  <div className="flex min-w-0 items-center gap-2">
                                    {isOpen ? <ChevronDown className="h-4 w-4 shrink-0 text-slate-400" /> : <ChevronRight className="h-4 w-4 shrink-0 text-slate-400" />}
                                    <span className="truncate text-sm font-medium text-slate-900">{lesson.title}</span>
                                  </div>
                                  <div className="flex shrink-0 items-center gap-2">
                                    {lesson.problem_code && (
                                      <span className="rounded border border-[#dfe3ea] bg-slate-50 px-2 py-0.5 font-mono text-[11px] font-medium text-slate-700">
                                        {lesson.problem_code}
                                      </span>
                                    )}
                                    {lesson.solved && (
                                      <span className="inline-flex items-center gap-1 rounded border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold text-emerald-700">
                                        <CheckCircle2 className="h-3 w-3" /> AC
                                      </span>
                                    )}
                                  </div>
                                </button>
                                {isOpen && (
                                  <div className="space-y-3 border-t border-slate-100 bg-white px-5 py-4">
                                    <MarkdownRenderer content={lesson.content_md} />
                                    {lesson.problem_code && (
                                      <div className="flex items-center justify-between rounded-md border border-[#dfe3ea] bg-slate-50 px-3 py-2 text-xs">
                                        <span>
                                          Bài tập: <strong className="font-mono">{lesson.problem_code}</strong>
                                          {lesson.problem_title && ` — ${lesson.problem_title}`}
                                        </span>
                                        <Link to={`/problems/${lesson.problem_code}`} className="rounded bg-[#0f766e] px-2.5 py-1 font-medium text-white hover:bg-[#0d655e]">
                                          {lesson.solved ? 'Xem lại' : 'Giải bài'}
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
            </div>
          )}

          {/* TAB: QUIZ NỘI BỘ */}
          {activeTab === 'quizzes' && (
            <div className="space-y-4">
              {activeQuiz ? (
                <div className="space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <Button type="button" variant="outline" size="sm" onClick={() => { setActiveQuiz(null); setQuizResult(null); }} className="h-8 border-[#dfe3ea] text-xs">
                      <ArrowLeft className="h-3.5 w-3.5" /> Danh sách Quiz
                    </Button>
                    <span className="inline-flex items-center gap-1 text-xs text-slate-600">
                      <Clock className="h-3.5 w-3.5 text-[#0f766e]" /> {activeQuiz.time_limit_minutes} phút
                    </span>
                  </div>
                  <div className="oj-panel p-5">
                    <h2 className="text-lg font-bold text-slate-900">{activeQuiz.title}</h2>
                    {activeQuiz.description && <p className="mt-1 text-xs text-slate-600">{activeQuiz.description}</p>}
                    {quizResult && (
                      <div className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#1fa6a0]/40 bg-teal-50/50 p-4">
                        <div>
                          <p className="text-[11px] font-semibold uppercase text-[#0f766e]">Kết quả chấm tự động</p>
                          <p className="text-xl font-bold text-slate-900">
                            {quizResult.score}/{quizResult.total_questions} câu đúng ({quizResult.percentage}%)
                          </p>
                        </div>
                        <Button type="button" variant="outline" size="sm" onClick={() => { setQuizResult(null); setSelectedAnswers({}); }} className="h-8 bg-white text-xs">
                          Làm lại
                        </Button>
                      </div>
                    )}
                    <div className="mt-4 space-y-4">
                      {activeQuiz.questions.map((q, idx) => {
                        const reviewItem = quizResult?.review.find((r) => r.question_id === q.id);
                        const opts: { key: QuizOption; text: string }[] = [
                          { key: 'A', text: q.option_a },
                          { key: 'B', text: q.option_b },
                          { key: 'C', text: q.option_c },
                          { key: 'D', text: q.option_d },
                        ];
                        return (
                          <div key={q.id} className={`rounded-lg border p-3.5 ${reviewItem ? (reviewItem.is_correct ? 'border-emerald-200 bg-emerald-50/30' : 'border-red-200 bg-red-50/30') : 'border-[#dfe3ea]'}`}>
                            <p className="mb-2.5 text-sm font-medium text-slate-900">{idx + 1}. {q.question_text}</p>
                            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                              {opts.map((opt) => {
                                const selected = selectedAnswers[String(q.id)] === opt.key;
                                const isCorrectOpt = reviewItem?.correct_option === opt.key;
                                const isWrongSelected = reviewItem && selected && !reviewItem.is_correct && opt.key === reviewItem.selected_option;
                                return (
                                  <label key={opt.key} className={`flex cursor-pointer items-center gap-2 rounded border px-3 py-2 text-xs ${reviewItem ? (isCorrectOpt ? 'border-emerald-400 bg-emerald-50 text-emerald-900' : isWrongSelected ? 'border-red-400 bg-red-50 text-red-900' : 'border-slate-200 bg-white text-slate-600') : selected ? 'border-[#1fa6a0] bg-teal-50/60' : 'border-[#dfe3ea] hover:bg-slate-50'}`}>
                                    <input type="radio" name={`org-quiz-${q.id}`} value={opt.key} checked={selected} disabled={Boolean(reviewItem)} onChange={() => setSelectedAnswers((prev) => ({ ...prev, [String(q.id)]: opt.key }))} className="accent-[#0f766e]" />
                                    <span className="font-mono font-bold">{opt.key}.</span>
                                    <span className="flex-1">{opt.text}</span>
                                    {reviewItem && isCorrectOpt && <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />}
                                    {reviewItem && isWrongSelected && <XCircle className="h-3.5 w-3.5 text-red-600" />}
                                  </label>
                                );
                              })}
                            </div>
                            {reviewItem?.explanation && (
                              <p className="mt-2 rounded border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-700">
                                <strong className="text-[#0f766e]">Giải thích: </strong>{reviewItem.explanation}
                              </p>
                            )}
                          </div>
                        );
                      })}
                    </div>
                    {!quizResult && (
                      <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-3">
                        <span className="text-xs text-slate-500">Đã chọn {Object.keys(selectedAnswers).length}/{activeQuiz.questions.length}</span>
                        <Button type="button" disabled={submittingQuiz} onClick={() => void handleSubmitQuiz()} className="h-9 bg-[#0f766e] px-4 text-xs text-white hover:bg-[#0d655e]">
                          {submittingQuiz ? 'Đang chấm...' : isAuthenticated ? 'Nộp bài & Chấm điểm' : 'Đăng nhập để nộp'}
                        </Button>
                      </div>
                    )}
                  </div>
                  {isAuthenticated && attemptHistory.length > 0 && (
                    <div className="oj-panel p-4">
                      <h3 className="mb-2 flex items-center gap-1.5 text-xs font-semibold text-slate-900">
                        <History className="h-3.5 w-3.5 text-[#0f766e]" /> Lịch sử làm bài
                      </h3>
                      <div className="divide-y divide-slate-100 text-xs">
                        {attemptHistory.map((h) => (
                          <div key={h.id} className="flex justify-between py-1.5">
                            <span className="font-semibold">{h.score}/{h.total_questions} ({h.percentage}%)</span>
                            <span className="text-slate-500">{new Date(h.submitted_at).toLocaleString('vi-VN')}</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              ) : (
                <>
                  {org.can_manage && (
                    <div className="flex justify-end">
                      <Button type="button" size="sm" onClick={() => setShowQuizForm((prev) => !prev)} className="h-8 bg-[#0f766e] text-xs text-white hover:bg-[#0d655e]">
                        <Plus className="h-3.5 w-3.5" /> {showQuizForm ? 'Đóng form' : 'Tạo Quiz nội bộ'}
                      </Button>
                    </div>
                  )}
                  {showQuizForm && org.can_manage && (
                    <form onSubmit={handleCreateQuiz} className="space-y-3 rounded-lg border border-[#1fa6a0]/40 bg-white p-4">
                      <h3 className="text-sm font-semibold text-slate-900">Tạo Quiz trắc nghiệm nội bộ</h3>
                      <div className="grid grid-cols-1 gap-2 sm:grid-cols-4">
                        <input type="text" required value={quizTitle} onChange={(e) => setQuizTitle(e.target.value)} placeholder="Tên quiz *" className="h-9 rounded-md border border-[#dfe3ea] px-3 text-sm sm:col-span-2" />
                        <select value={quizCourseId} onChange={(e) => setQuizCourseId(e.target.value)} className="h-9 rounded-md border border-[#dfe3ea] bg-white px-2 text-xs">
                          <option value="">Không gắn khóa học</option>
                          {org.courses.map((c) => <option key={c.id} value={c.id}>{c.title}</option>)}
                        </select>
                        <input type="number" min={1} max={240} value={quizTimeLimit} onChange={(e) => setQuizTimeLimit(Number(e.target.value) || 15)} className="h-9 rounded-md border border-[#dfe3ea] px-3 text-sm" />
                      </div>
                      <input type="text" value={quizDesc} onChange={(e) => setQuizDesc(e.target.value)} placeholder="Mô tả ngắn..." className="h-9 w-full rounded-md border border-[#dfe3ea] px-3 text-sm" />
                      <div className="space-y-2.5">
                        {quizQuestions.map((q, idx) => (
                          <div key={idx} className="space-y-2 rounded border border-[#dfe3ea] bg-slate-50/60 p-3">
                            <div className="flex justify-between text-xs">
                              <span className="font-semibold">Câu {idx + 1}</span>
                              {quizQuestions.length > 1 && (
                                <button type="button" onClick={() => setQuizQuestions((prev) => prev.filter((_, i) => i !== idx))} className="text-red-600 hover:underline">Xóa</button>
                              )}
                            </div>
                            <input type="text" required value={q.question_text} onChange={(e) => handleUpdateQuestion(idx, { question_text: e.target.value })} placeholder="Câu hỏi *" className="h-8 w-full rounded border border-[#dfe3ea] bg-white px-2.5 text-xs" />
                            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                              <input type="text" required value={q.option_a} onChange={(e) => handleUpdateQuestion(idx, { option_a: e.target.value })} placeholder="A *" className="h-8 rounded border border-[#dfe3ea] bg-white px-2 text-xs" />
                              <input type="text" required value={q.option_b} onChange={(e) => handleUpdateQuestion(idx, { option_b: e.target.value })} placeholder="B *" className="h-8 rounded border border-[#dfe3ea] bg-white px-2 text-xs" />
                              <input type="text" required value={q.option_c} onChange={(e) => handleUpdateQuestion(idx, { option_c: e.target.value })} placeholder="C *" className="h-8 rounded border border-[#dfe3ea] bg-white px-2 text-xs" />
                              <input type="text" required value={q.option_d} onChange={(e) => handleUpdateQuestion(idx, { option_d: e.target.value })} placeholder="D *" className="h-8 rounded border border-[#dfe3ea] bg-white px-2 text-xs" />
                            </div>
                            <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                              <select value={q.correct_option} onChange={(e) => handleUpdateQuestion(idx, { correct_option: e.target.value as QuizOption })} className="h-8 rounded border border-[#dfe3ea] bg-white px-2 text-xs">
                                <option value="A">Đúng: A</option><option value="B">Đúng: B</option><option value="C">Đúng: C</option><option value="D">Đúng: D</option>
                              </select>
                              <input type="text" value={q.explanation ?? ''} onChange={(e) => handleUpdateQuestion(idx, { explanation: e.target.value })} placeholder="Giải thích (tùy chọn)" className="h-8 rounded border border-[#dfe3ea] bg-white px-2 text-xs sm:col-span-2" />
                            </div>
                          </div>
                        ))}
                      </div>
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <Button type="button" variant="outline" size="sm" onClick={() => setQuizQuestions((prev) => [...prev, { ...EMPTY_QUESTION }])} className="h-8 text-xs">
                          <Plus className="h-3 w-3" /> Thêm câu
                        </Button>
                        <div className="flex gap-2">
                          <Button type="button" variant="outline" size="sm" onClick={() => setShowQuizForm(false)}>Hủy</Button>
                          <Button type="submit" size="sm" disabled={creatingQuiz} className="bg-[#0f766e] text-white hover:bg-[#0d655e]">
                            {creatingQuiz ? 'Đang lưu...' : 'Lưu Quiz'}
                          </Button>
                        </div>
                      </div>
                    </form>
                  )}

                  {org.quizzes.length === 0 ? (
                    <div className="rounded-lg border border-dashed border-[#dfe3ea] bg-white py-12 text-center text-sm text-slate-500">
                      Nhóm này chưa có bài quiz nào.
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      {org.quizzes.map((quiz) => (
                        <article key={quiz.id} className="oj-panel flex flex-col justify-between p-4">
                          <div className="space-y-1">
                            <h3 className="text-sm font-bold text-slate-900">{quiz.title}</h3>
                            {quiz.description && <p className="text-xs text-slate-600">{quiz.description}</p>}
                            <p className="text-xs text-slate-500">
                              {quiz.question_count} câu · {quiz.time_limit_minutes} phút
                              {quiz.my_best_score !== null && (
                                <span className="ml-2 font-semibold text-emerald-700">
                                  Cao nhất: {quiz.my_best_score}/{quiz.question_count}
                                </span>
                              )}
                            </p>
                          </div>
                          <div className="mt-3">
                            <Button type="button" size="sm" disabled={quizLoading} onClick={() => void handleOpenQuiz(quiz.id)} className="h-8 bg-[#0f766e] text-xs text-white hover:bg-[#0d655e]">
                              {quiz.my_attempt_count > 0 ? 'Làm lại Quiz' : 'Bắt đầu làm'}
                            </Button>
                          </div>
                        </article>
                      ))}
                    </div>
                  )}
                </>
              )}
            </div>
          )}

          {/* TAB: THÀNH VIÊN & SETTER NỘI BỘ */}
          {activeTab === 'members' && (
            <div className="space-y-4">
              {org.is_member && !org.can_manage && (
                <div className="oj-panel space-y-3 border-[#1fa6a0]/40 p-4">
                  <div className="flex items-center gap-2">
                    <ShieldCheck className="h-5 w-5 text-[#0f766e]" />
                    <h2 className="text-sm font-bold text-slate-900">Đăng ký làm Setter nội bộ</h2>
                  </div>
                  <p className="text-xs text-slate-600">
                    Setter nội bộ được phép tạo bài tập, kỳ thi, khóa học và quiz riêng trong nhóm này mà không cần quyền Admin/Setter toàn hệ thống.
                  </p>
                  {org.my_setter_request && (
                    <div className={`rounded border px-3 py-2 text-xs ${org.my_setter_request.status === 'PENDING' ? 'border-amber-200 bg-amber-50 text-amber-800' : org.my_setter_request.status === 'APPROVED' ? 'border-emerald-200 bg-emerald-50 text-emerald-800' : 'border-red-200 bg-red-50 text-red-800'}`}>
                      <strong>
                        Trạng thái:{' '}
                        {org.my_setter_request.status === 'PENDING' ? 'Đang chờ duyệt' : org.my_setter_request.status === 'APPROVED' ? 'Đã được duyệt' : 'Bị từ chối'}
                      </strong>
                      <p className="mt-1">Nội dung: {org.my_setter_request.reason}</p>
                      {org.my_setter_request.review_note && <p className="mt-1">Phản hồi: {org.my_setter_request.review_note}</p>}
                    </div>
                  )}
                  {org.my_setter_request?.status !== 'PENDING' && (
                    <form onSubmit={handleSubmitSetterRequest} className="space-y-2.5">
                      <textarea rows={3} required minLength={5} value={setterReason} onChange={(e) => setSetterReason(e.target.value)} placeholder="Trình bày lý do hoặc kinh nghiệm ra đề..." className="w-full rounded-md border border-[#dfe3ea] px-3 py-2 text-sm" />
                      <div className="flex justify-end">
                        <Button type="submit" size="sm" disabled={submittingRequest} className="h-8 bg-[#0f766e] text-xs text-white hover:bg-[#0d655e]">
                          <Send className="h-3.5 w-3.5" /> {submittingRequest ? 'Đang gửi...' : 'Gửi đơn đăng ký'}
                        </Button>
                      </div>
                    </form>
                  )}
                </div>
              )}

              {org.is_owner && (
                <div className="oj-panel space-y-3 p-4">
                  <div className="flex items-center gap-2">
                    <ShieldCheck className="h-5 w-5 text-[#0f766e]" />
                    <h2 className="text-sm font-bold text-slate-900">
                      Đơn đăng ký Setter nội bộ ({org.setter_requests.length})
                    </h2>
                  </div>
                  {org.setter_requests.length === 0 ? (
                    <p className="text-xs text-slate-500">Chưa có đơn đăng ký nào.</p>
                  ) : (
                    <div className="divide-y divide-slate-100">
                      {org.setter_requests.map((req) => (
                        <div key={req.id} className="space-y-2 py-3">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex items-center gap-2">
                              <Link to={`/users/${req.username}`} className="font-mono text-xs font-semibold hover:text-[#0f766e]">
                                {req.username}
                              </Link>
                              <span className={`rounded border px-2 py-0.5 text-[10px] font-semibold ${req.status === 'PENDING' ? 'border-amber-200 bg-amber-50 text-amber-800' : req.status === 'APPROVED' ? 'border-emerald-200 bg-emerald-50 text-emerald-700' : 'border-red-200 bg-red-50 text-red-700'}`}>
                                {req.status === 'PENDING' ? 'Chờ duyệt' : req.status === 'APPROVED' ? 'Đã duyệt' : 'Từ chối'}
                              </span>
                            </div>
                            <span className="text-[11px] text-slate-500">{new Date(req.created_at).toLocaleString('vi-VN')}</span>
                          </div>
                          <p className="text-sm text-slate-700">{req.reason}</p>
                          {req.status === 'PENDING' && (
                            <div className="flex flex-col gap-2 sm:flex-row">
                              <input type="text" value={reviewNotes[req.id] ?? ''} onChange={(e) => setReviewNotes((prev) => ({ ...prev, [req.id]: e.target.value }))} placeholder="Ghi chú phản hồi..." className="h-8 flex-1 rounded border border-[#dfe3ea] px-2.5 text-xs" />
                              <div className="flex gap-1.5">
                                <Button type="button" size="sm" disabled={reviewBusyId === req.id} onClick={() => void handleReviewRequest(req.id, 'APPROVE')} className="h-8 bg-emerald-600 text-xs text-white hover:bg-emerald-700">
                                  <CheckCircle2 className="h-3.5 w-3.5" /> Duyệt
                                </Button>
                                <Button type="button" variant="outline" size="sm" disabled={reviewBusyId === req.id} onClick={() => void handleReviewRequest(req.id, 'REJECT')} className="h-8 border-red-200 text-xs text-red-600 hover:bg-red-50">
                                  <XCircle className="h-3.5 w-3.5" /> Từ chối
                                </Button>
                              </div>
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              <div className="oj-panel overflow-hidden">
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-[#dfe3ea] bg-slate-50 text-xs uppercase text-slate-500">
                    <tr>
                      <th className="px-4 py-2.5 font-semibold">Thành viên</th>
                      <th className="px-4 py-2.5 font-semibold">Vai trò</th>
                      <th className="px-4 py-2.5 font-semibold">Ngày tham gia</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {org.members.map((m) => (
                      <tr key={m.user_id} className="hover:bg-slate-50/70">
                        <td className="px-4 py-2.5 font-mono text-xs font-semibold text-slate-900">
                          <Link to={`/users/${m.username}`} className="hover:text-[#0f766e] hover:underline">
                            {m.username}
                          </Link>
                        </td>
                        <td className="px-4 py-2.5">
                          <span className={`inline-block rounded border px-2 py-0.5 text-[10px] font-semibold ${ROLE_BADGE_CLASS[m.role] ?? ROLE_BADGE_CLASS.MEMBER}`}>
                            {ROLE_LABEL[m.role] ?? m.role}
                          </span>
                        </td>
                        <td className="px-4 py-2.5 text-xs text-slate-500">
                          {new Date(m.joined_at).toLocaleString('vi-VN')}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </section>

        {/* RIGHT SIDEBAR (LQDOJ-style: Quản lý, Kỳ thi, Giới thiệu) */}
        <aside className="space-y-4 lg:sticky lg:top-16">
          {org.can_manage && (
            <div className="oj-panel overflow-hidden">
              <div className="oj-sidebox-title flex items-center gap-1.5">
                <Settings className="h-3.5 w-3.5 text-[#0f766e]" />
                <span>Quản lý</span>
              </div>
              <div className="divide-y divide-slate-100 text-xs">
                <button type="button" onClick={() => jumpToAction('problems', 'problem')} className="flex w-full items-center gap-2 px-3.5 py-2.5 text-left font-medium text-slate-700 hover:bg-slate-50 hover:text-[#0f766e]">
                  <Plus className="h-3.5 w-3.5 text-[#0f766e]" /> Thêm bài tập nội bộ
                </button>
                <button type="button" onClick={() => jumpToAction('contests', 'contest')} className="flex w-full items-center gap-2 px-3.5 py-2.5 text-left font-medium text-slate-700 hover:bg-slate-50 hover:text-[#0f766e]">
                  <Plus className="h-3.5 w-3.5 text-[#0f766e]" /> Thêm kỳ thi nội bộ
                </button>
                <button type="button" onClick={() => jumpToAction('courses', 'course')} className="flex w-full items-center gap-2 px-3.5 py-2.5 text-left font-medium text-slate-700 hover:bg-slate-50 hover:text-[#0f766e]">
                  <Plus className="h-3.5 w-3.5 text-[#0f766e]" /> Thêm khóa học nội bộ
                </button>
                <button type="button" onClick={() => jumpToAction('quizzes', 'quiz')} className="flex w-full items-center gap-2 px-3.5 py-2.5 text-left font-medium text-slate-700 hover:bg-slate-50 hover:text-[#0f766e]">
                  <Plus className="h-3.5 w-3.5 text-[#0f766e]" /> Thêm quiz nội bộ
                </button>
                {org.is_owner && (
                  <button type="button" onClick={() => jumpToAction('members')} className="flex w-full items-center justify-between gap-2 px-3.5 py-2.5 text-left font-medium text-slate-700 hover:bg-slate-50 hover:text-[#0f766e]">
                    <span className="inline-flex items-center gap-2">
                      <ShieldCheck className="h-3.5 w-3.5 text-[#0f766e]" /> Đơn đăng ký Setter
                    </span>
                    {pendingReqCount > 0 && (
                      <span className="rounded-full bg-amber-500 px-1.5 py-0.5 font-mono text-[10px] font-bold text-white">
                        {pendingReqCount}
                      </span>
                    )}
                  </button>
                )}
              </div>
            </div>
          )}

          <div className="oj-panel overflow-hidden">
            <div className="oj-sidebox-title flex items-center justify-between">
              <span className="inline-flex items-center gap-1.5">
                <Trophy className="h-3.5 w-3.5 text-amber-500" />
                <span>Kỳ thi</span>
              </span>
              <span className="font-mono text-[11px] font-semibold text-slate-500">
                {activeContestsWidget.length}
              </span>
            </div>
            {activeContestsWidget.length === 0 ? (
              <p className="px-3.5 py-4 text-center text-xs text-slate-500">
                Chưa có kỳ thi đang / sắp diễn ra.
              </p>
            ) : (
              <div className="divide-y divide-slate-100">
                {activeContestsWidget.map((c) => {
                  const badge = getContestBadge(c.status);
                  return (
                    <div key={c.id} className="space-y-1 px-3.5 py-2.5">
                      <Link
                        to={org.is_member || org.can_manage ? `/contests/${c.id}` : '#'}
                        onClick={(e) => {
                          if (!org.is_member && !org.can_manage) {
                            e.preventDefault();
                            setActiveTab('contests');
                          }
                        }}
                        className="block text-xs font-semibold text-[#0f766e] hover:underline"
                      >
                        {c.title}
                      </Link>
                      <div className="flex items-center gap-2 text-[10px] text-slate-500">
                        <span className={`rounded border px-1 py-0.5 font-semibold ${badge.cls}`}>{badge.label}</span>
                        <span>{c.problem_count} bài</span>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
            <div className="border-t border-slate-100 px-3.5 py-2 text-center">
              <button type="button" onClick={() => setActiveTab('contests')} className="text-[11px] font-medium text-[#0f766e] hover:underline">
                Xem tất cả →
              </button>
            </div>
          </div>

          <div className="oj-panel overflow-hidden">
            <div className="oj-sidebox-title flex items-center gap-1.5">
              <Info className="h-3.5 w-3.5 text-[#0f766e]" />
              <span>Giới thiệu</span>
            </div>
            <div className="space-y-2 px-3.5 py-3 text-xs text-slate-600">
              <p className="leading-relaxed">
                {org.description || 'Chưa có mô tả cho nhóm này.'}
              </p>
              {org.created_by_username && (
                <p className="border-t border-slate-100 pt-2">
                  Chủ nhóm:{' '}
                  <Link to={`/users/${org.created_by_username}`} className="font-mono font-semibold text-slate-900 hover:text-[#0f766e]">
                    {org.created_by_username}
                  </Link>
                </p>
              )}
            </div>
          </div>
        </aside>
      </div>
    </main>
  );
}
