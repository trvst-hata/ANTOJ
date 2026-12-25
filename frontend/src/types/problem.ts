import type { Tag } from './tag';

export type ProblemDifficulty = 'EASY' | 'MEDIUM' | 'HARD';
export type ProblemVisibilityFilter = 'ALL' | 'PUBLIC' | 'HIDDEN';
export type UserProblemStatus = 'AC' | 'ATTEMPTED' | 'UNTRIED';
export type ProblemStatusFilter = 'ALL' | 'SOLVED' | 'ATTEMPTED' | 'UNSOLVED';
export type ProblemSortBy =
  | 'id'
  | 'code'
  | 'title'
  | 'difficulty'
  | 'ac_rate'
  | 'accepted_count';
export type SortOrder = 'asc' | 'desc';
export type SupportedLanguage = 'c' | 'cpp' | 'python' | 'java' | 'javascript';
export type SubmissionStatus = 'Pending' | 'Judging' | 'Completed' | 'Failed';
export type JudgeVerdict = 'AC' | 'PA' | 'WA' | 'TLE' | 'MLE' | 'RE' | 'CE';
export type RunCodeStatus = 'OK' | 'CE' | 'RE' | 'TLE' | 'MLE' | 'FAILED';

export interface RunCodePayload {
  language: SupportedLanguage;
  source_code: string;
  custom_input: string;
  time_limit_ms?: number;
  memory_limit_mb?: number;
}

export interface RunCodeResult {
  status: RunCodeStatus;
  stdout: string;
  stderr: string;
  compile_error?: string | null;
  execution_time_ms: number;
  memory_kb: number;
}

export interface CompilerInfo {
  id: SupportedLanguage;
  label: string;
  compiler: string;
  file_extension: string;
}

export interface SystemStatusResponse {
  status: string;
  database: string;
  redis: string;
  worker_online: boolean;
  worker_last_seen: string | null;
  worker_hostname: string | null;
  sandbox_image: string;
  queue_length: number;
  submissions_24h: number;
  supported_languages: CompilerInfo[];
}

export interface ProblemSummary {
  id: number;
  code: string;
  title: string;
  difficulty: ProblemDifficulty;
  time_limit_ms: number;
  memory_limit_mb: number;
  max_score?: number;
  is_public: boolean;
  contest_id?: number | null;
  created_at: string;
  accepted_count?: number;
  submission_count?: number;
  acceptance_rate?: number;
  user_status?: UserProblemStatus | null;
  tags?: Tag[];
}

export interface ProblemListResponse {
  items: ProblemSummary[];
  total: number;
  page: number;
  page_size: number;
  total_pages: number;
}

export interface ProblemQueryParams {
  search?: string;
  difficulty?: ProblemDifficulty | 'ALL';
  status_filter?: ProblemStatusFilter;
  tags?: string[];
  sort_by?: ProblemSortBy;
  sort_order?: SortOrder;
  page?: number;
  page_size?: number;
}

export interface SampleTestCase {
  id: number;
  input_data: string;
  expected_output: string;
  order_index: number;
}

export interface ProblemDetail extends ProblemSummary {
  description: string;
  input_format?: string | null;
  output_format?: string | null;
  constraints?: string | null;
  sample_test_cases: SampleTestCase[];
}

export interface ProblemManageSummary extends ProblemSummary {
  created_by?: number | null;
  test_case_count: number;
  sample_count: number;
}

export interface ProblemManageListResponse {
  items: ProblemManageSummary[];
  total: number;
  page: number;
  page_size: number;
  total_pages: number;
}

export interface ProblemManageQueryParams {
  search?: string;
  difficulty?: ProblemDifficulty | 'ALL';
  visibility?: ProblemVisibilityFilter;
  page?: number;
  page_size?: number;
}

export interface ProblemCreatePayload {
  code: string;
  title: string;
  description: string;
  input_format?: string | null;
  output_format?: string | null;
  constraints?: string | null;
  difficulty: ProblemDifficulty;
  time_limit_ms: number;
  memory_limit_mb: number;
  max_score?: number;
  is_public: boolean;
  contest_id?: number | null;
  tag_ids?: number[];
}

export type ProblemUpdatePayload = Partial<ProblemCreatePayload>;

export interface ProblemManageResponse extends ProblemSummary {
  description: string;
  input_format?: string | null;
  output_format?: string | null;
  constraints?: string | null;
  created_by?: number | null;
}

export interface TestCaseManageItem {
  id: number;
  problem_id: number;
  input_data: string;
  expected_output: string;
  is_sample: boolean;
  order_index: number;
}

export interface TestCaseUploadResponse {
  uploaded_count: number;
  test_cases: TestCaseManageItem[];
}

export interface SubmissionCreatePayload {
  problem_id: number;
  contest_id?: number;
  language: SupportedLanguage;
  source_code: string;
}

export interface SubmissionCreateResult {
  submission_id: number;
  user_id: number;
  problem_id: number;
  contest_id?: number | null;
  language: SupportedLanguage;
  status: SubmissionStatus | string;
  verdict: JudgeVerdict | null;
  created_at: string;
  queue_name: string;
}

export interface SubmissionTestResult {
  id: number;
  test_case_id: number;
  order_index: number;
  is_sample: boolean;
  status: string;
  passed: boolean;
  execution_time_ms: number | null;
  memory_kb: number | null;
  input_data: string | null;
  expected_output: string | null;
  actual_output: string | null;
}

export interface SubmissionSummary {
  id: number;
  submission_id: number;
  problem_id: number;
  problem_code: string;
  problem_title: string;
  language: SupportedLanguage;
  status: SubmissionStatus | string;
  verdict: JudgeVerdict | null;
  execution_time_ms: number | null;
  memory_kb: number | null;
  score?: number;
  max_score?: number;
  passed_test_cases: number;
  total_test_cases: number;
  created_at: string;
}

export interface SubmissionListResponse {
  items: SubmissionSummary[];
  total: number;
  page: number;
  page_size: number;
  total_pages: number;
}

export interface SubmissionQueryParams {
  problem_id?: number;
  page?: number;
  page_size?: number;
}

export interface SubmissionDetail {
  id: number;
  submission_id: number;
  user_id: number;
  problem_id: number;
  problem_code?: string;
  problem_title?: string;
  language: SupportedLanguage;
  source_code: string;
  status: SubmissionStatus | string;
  verdict: JudgeVerdict | null;
  execution_time_ms: number | null;
  memory_kb: number | null;
  score?: number;
  max_score?: number;
  compile_error?: string | null;
  passed_test_cases?: number;
  total_test_cases?: number;
  test_results?: SubmissionTestResult[];
  created_at: string;
}