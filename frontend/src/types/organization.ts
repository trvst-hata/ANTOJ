import type { ContestSummary } from '@/types/contest';

export type OrgRole = 'OWNER' | 'INSTRUCTOR' | 'MEMBER';
export type QuizOption = 'A' | 'B' | 'C' | 'D';
export type ProblemDifficulty = 'EASY' | 'MEDIUM' | 'HARD';
export type SetterRequestStatus = 'PENDING' | 'APPROVED' | 'REJECTED';

export interface OrganizationCreatePayload {
  code: string;
  name: string;
  description?: string | null;
  is_public?: boolean;
}

export interface OrganizationSummary {
  id: number;
  code: string;
  name: string;
  description: string | null;
  is_public: boolean;
  created_by: number | null;
  created_by_username: string | null;
  created_at: string;
  member_count: number;
  course_count: number;
  quiz_count: number;
  problem_count: number;
  contest_count: number;
  is_member: boolean;
  my_role: OrgRole | null;
}

export interface OrganizationListResponse {
  items: OrganizationSummary[];
  total: number;
}

export interface OrganizationMembershipResponse {
  org_id: number;
  user_id: number;
  role: OrgRole | null;
  is_member: boolean;
  member_count: number;
}

export interface OrganizationMemberItem {
  user_id: number;
  username: string;
  role: OrgRole;
  joined_at: string;
}

export interface CourseCreatePayload {
  title: string;
  description?: string | null;
  order_index?: number;
}

export interface LessonCreatePayload {
  title: string;
  content_md?: string | null;
  problem_id?: number | null;
  problem_code?: string | null;
  order_index?: number;
}

export interface CourseLessonItem {
  id: number;
  course_id: number;
  title: string;
  content_md: string | null;
  problem_id: number | null;
  problem_code: string | null;
  problem_title: string | null;
  problem_difficulty: string | null;
  solved: boolean;
  order_index: number;
  created_at: string;
}

export interface CourseDetailItem {
  id: number;
  org_id: number | null;
  org_name?: string | null;
  org_code?: string | null;
  title: string;
  description: string | null;
  order_index: number;
  created_at: string;
  completed_problems: number;
  total_problems: number;
  lessons: CourseLessonItem[];
}

export interface QuizQuestionCreateItem {
  question_text: string;
  option_a: string;
  option_b: string;
  option_c: string;
  option_d: string;
  correct_option: QuizOption;
  explanation?: string | null;
  order_index?: number | null;
}

export interface QuizCreatePayload {
  title: string;
  description?: string | null;
  course_id?: number | null;
  time_limit_minutes?: number;
  questions: QuizQuestionCreateItem[];
}

export interface QuizSummaryItem {
  id: number;
  org_id: number | null;
  org_name?: string | null;
  org_code?: string | null;
  course_id: number | null;
  title: string;
  description: string | null;
  time_limit_minutes: number;
  question_count: number;
  my_best_score: number | null;
  my_attempt_count: number;
  created_at: string;
}

export interface QuizQuestionPublicItem {
  id: number;
  question_text: string;
  option_a: string;
  option_b: string;
  option_c: string;
  option_d: string;
  order_index: number;
}

export interface QuizDetailResponse {
  id: number;
  org_id: number | null;
  course_id: number | null;
  title: string;
  description: string | null;
  time_limit_minutes: number;
  created_at: string;
  questions: QuizQuestionPublicItem[];
}

export interface QuizAttemptSubmitPayload {
  answers: Record<string, QuizOption>;
}

export interface QuizQuestionReviewItem {
  question_id: number;
  question_text: string;
  selected_option: QuizOption | null;
  correct_option: QuizOption;
  is_correct: boolean;
  explanation: string | null;
}

export interface QuizAttemptResultResponse {
  id: number;
  quiz_id: number;
  score: number;
  total_questions: number;
  percentage: number;
  submitted_at: string;
  review: QuizQuestionReviewItem[];
}

export interface QuizAttemptHistoryItem {
  id: number;
  quiz_id: number;
  score: number;
  total_questions: number;
  percentage: number;
  submitted_at: string;
}

export interface OrgTestCaseCreatePayload {
  input_data: string;
  expected_output: string;
  is_sample?: boolean;
}

export interface OrgProblemCreatePayload {
  code: string;
  title: string;
  description: string;
  input_format?: string | null;
  output_format?: string | null;
  constraints?: string | null;
  difficulty?: ProblemDifficulty;
  time_limit_ms?: number;
  memory_limit_mb?: number;
  max_score?: number;
  test_cases?: OrgTestCaseCreatePayload[];
}

export interface OrgProblemItem {
  id: number;
  org_id: number;
  code: string;
  title: string;
  difficulty: string;
  time_limit_ms: number;
  memory_limit_mb: number;
  max_score?: number;
  is_public: boolean;
  test_case_count: number;
  sample_count: number;
  solved: boolean;
  created_at: string;
}

export interface OrgContestCreatePayload {
  title: string;
  description?: string | null;
  start_time: string;
  end_time: string;
  is_rated?: boolean;
  password?: string | null;
  problem_codes?: string[];
}

export interface OrgSetterRequestCreatePayload {
  reason: string;
}

export interface OrgSetterRequestReviewPayload {
  action: 'APPROVE' | 'REJECT';
  review_note?: string | null;
}

export interface OrgSetterRequestItem {
  id: number;
  org_id: number;
  user_id: number;
  username: string;
  reason: string;
  status: SetterRequestStatus;
  review_note: string | null;
  reviewed_by: number | null;
  created_at: string;
  reviewed_at: string | null;
}

export interface CourseListResponse {
  items: CourseDetailItem[];
  total: number;
  can_manage: boolean;
}

export interface QuizListResponse {
  items: QuizSummaryItem[];
  total: number;
  can_manage: boolean;
}

export interface OrganizationDetailResponse {
  id: number;
  code: string;
  name: string;
  description: string | null;
  is_public: boolean;
  created_by: number | null;
  created_by_username: string | null;
  created_at: string;
  member_count: number;
  is_member: boolean;
  my_role: OrgRole | null;
  can_manage: boolean;
  is_owner: boolean;
  setter_requests: OrgSetterRequestItem[];
  my_setter_request: OrgSetterRequestItem | null;
  courses: CourseDetailItem[];
  quizzes: QuizSummaryItem[];
  problems: OrgProblemItem[];
  contests: ContestSummary[];
  members: OrganizationMemberItem[];
}
