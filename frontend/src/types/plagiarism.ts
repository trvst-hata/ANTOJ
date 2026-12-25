export interface MatchedBlock {
  start_line_a: number;
  end_line_a: number;
  start_line_b: number;
  end_line_b: number;
  token_count: number;
}

export interface SuspiciousPair {
  submission_a_id: number;
  submission_b_id: number;
  user_a_id: number;
  user_b_id: number;
  user_a_name: string;
  user_b_name: string;
  language_a: string;
  language_b: string;
  verdict_a: string | null;
  verdict_b: string | null;
  created_at_a: string;
  created_at_b: string;
  similarity_percent: number;
}

export interface PlagiarismScanResponse {
  contest_id: number;
  problem_id: number;
  threshold: number;
  total_submissions: number;
  total_pairs_checked: number;
  pairs: SuspiciousPair[];
}

export interface PlagiarismCompareResponse extends SuspiciousPair {
  code_a: string;
  code_b: string;
  matched_blocks: MatchedBlock[];
}
