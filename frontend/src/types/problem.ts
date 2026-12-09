export type ProblemDifficulty = 'EASY' | 'MEDIUM' | 'HARD';
export type SupportedLanguage = 'cpp' | 'python';
export type SubmissionStatus = 'Pending' | 'Judging' | 'Completed' | 'Failed';
export type JudgeVerdict = 'AC' | 'WA' | 'TLE' | 'MLE' | 'RE' | 'CE';

export interface SampleTestCase {
  id: number;
  input_data: string;
  expected_output: string;
  order_index: number;
}

export interface ProblemDetail {
  id: number;
  code: string;
  title: string;
  description: string;
  input_format?: string | null;
  output_format?: string | null;
  constraints?: string | null;
  difficulty: ProblemDifficulty;
  time_limit_ms: number;
  memory_limit_mb: number;
  is_public: boolean;
  contest_id?: number | null;
  created_at: string;
  sample_test_cases: SampleTestCase[];
}

export interface SubmissionCreatePayload {
  problem_id: number;
  language: SupportedLanguage;
  source_code: string;
}

export interface SubmissionCreateResult {
  submission_id: number;
  user_id: number;
  problem_id: number;
  language: SupportedLanguage;
  status: SubmissionStatus | string;
  verdict: JudgeVerdict | null;
  created_at: string;
  queue_name: string;
}

export interface SubmissionDetail {
  id: number;
  submission_id: number;
  user_id: number;
  problem_id: number;
  language: SupportedLanguage;
  source_code: string;
  status: SubmissionStatus | string;
  verdict: JudgeVerdict | null;
  execution_time_ms: number | null;
  memory_kb: number | null;
  created_at: string;
}
