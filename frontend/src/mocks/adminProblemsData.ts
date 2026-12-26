export interface TestCaseItem {
  id: string;
  inputFile: string;
  outputFile: string;
  score: number;
  isSample: boolean;
}

export interface AdminProblem {
  id: string;
  code: string;
  title: string;
  difficulty: 'EASY' | 'MEDIUM' | 'HARD';
  timeLimitMs: number;
  memoryLimitMb: number;
  isPublic: boolean;
  testCases: TestCaseItem[];
}

export const MOCK_ADMIN_PROBLEMS: AdminProblem[] = [
  {
    id: '1',
    code: 'P001',
    title: 'Tổng hai số nguyên lớn',
    difficulty: 'EASY',
    timeLimitMs: 1000,
    memoryLimitMb: 256,
    isPublic: true,
    testCases: [
      { id: 'tc-1', inputFile: '01.inp', outputFile: '01.out', score: 20, isSample: true },
      { id: 'tc-2', inputFile: '02.inp', outputFile: '02.out', score: 40, isSample: false },
      { id: 'tc-3', inputFile: '03.inp', outputFile: '03.out', score: 40, isSample: false },
    ],
  },
  {
    id: '2',
    code: 'P002',
    title: 'Dãy con tăng dài nhất (LIS)',
    difficulty: 'MEDIUM',
    timeLimitMs: 1000,
    memoryLimitMb: 256,
    isPublic: true,
    testCases: [
      { id: 'tc-4', inputFile: '01.inp', outputFile: '01.out', score: 50, isSample: true },
      { id: 'tc-5', inputFile: '02.inp', outputFile: '02.out', score: 50, isSample: false },
    ],
  },
  {
    id: '3',
    code: 'P003',
    title: 'Truy vấn cây phân đoạn (Segment Tree)',
    difficulty: 'HARD',
    timeLimitMs: 2000,
    memoryLimitMb: 512,
    isPublic: false,
    testCases: [],
  },
];
