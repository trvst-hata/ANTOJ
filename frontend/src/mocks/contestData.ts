export type ContestStatus = 'RUNNING' | 'UPCOMING' | 'ENDED';

export interface ContestProblem {
  code: string;
  id: string;
  title: string;
  points: number;
  solvedCount: number;
  myStatus?: 'AC' | 'WA' | null;
}

export interface StandingRow {
  rank: number;
  username: string;
  fullName: string;
  totalScore: number;
  penaltyMinutes: number;
  problems: Record<
    string,
    { status: 'AC' | 'WA' | 'NONE'; wrongAttempts: number; timeMinutes?: number }
  >;
}

export interface ContestDetail {
  id: string;
  title: string;
  description: string;
  startTime: string; // ISO string để tính thời gian thực
  endTime: string;   // ISO string để tính thời gian thực
  durationMinutes: number;
  participants: number;
  status: ContestStatus;
  problems: ContestProblem[];
  standings: StandingRow[];
}

export const MOCK_CONTESTS: ContestDetail[] = [
  {
    id: 'antoj-weekly-01',
    title: 'ANTOJ Weekly Contest #1 - Thuật toán cơ bản',
    description: 'Kỳ thi luyện tập cấu trúc dữ liệu và giải thuật dành cho sinh viên.',
    startTime: new Date(Date.now() - 30 * 60 * 1000).toISOString(), // Đã bắt đầu 30p trước
    endTime: new Date(Date.now() + 90 * 60 * 1000).toISOString(),   // Còn 90p nữa kết thúc
    durationMinutes: 120,
    participants: 48,
    status: 'RUNNING',
    problems: [
      { code: 'A', id: '1', title: 'Tổng hai số nguyên lớn', points: 100, solvedCount: 45, myStatus: 'AC' },
      { code: 'B', id: '2', title: 'Dãy con tăng dài nhất', points: 200, solvedCount: 28, myStatus: 'AC' },
      { code: 'C', id: '3', title: 'Đường đi ngắn nhất trên lưới', points: 300, solvedCount: 12, myStatus: 'WA' },
      { code: 'D', id: '4', title: 'Truy vấn cây phân đoạn', points: 400, solvedCount: 3, myStatus: null },
    ],
    standings: [
      {
        rank: 1,
        username: 'trvst_hata',
        fullName: 'Bùi Anh Tài',
        totalScore: 600,
        // 8 + (25 + 1*20) + 51 = 104 phút
        penaltyMinutes: 104,
        problems: {
          A: { status: 'AC', wrongAttempts: 0, timeMinutes: 8 },
          B: { status: 'AC', wrongAttempts: 1, timeMinutes: 25 },
          C: { status: 'AC', wrongAttempts: 0, timeMinutes: 51 },
          D: { status: 'NONE', wrongAttempts: 0 },
        },
      },
      {
        rank: 2,
        username: 'maianh_ngo',
        fullName: 'Ngô Mai Anh',
        totalScore: 300,
        // 12 + 30 = 42 phút
        penaltyMinutes: 42,
        problems: {
          A: { status: 'AC', wrongAttempts: 0, timeMinutes: 12 },
          B: { status: 'AC', wrongAttempts: 0, timeMinutes: 30 },
          C: { status: 'WA', wrongAttempts: 2 },
          D: { status: 'NONE', wrongAttempts: 0 },
        },
      },
      {
        rank: 3,
        username: 'nl_coder',
        fullName: 'Nguyễn Linh',
        totalScore: 300,
        // (15 + 1*20) + 50 = 85 phút
        penaltyMinutes: 85,
        problems: {
          A: { status: 'AC', wrongAttempts: 1, timeMinutes: 15 },
          B: { status: 'AC', wrongAttempts: 0, timeMinutes: 50 },
          C: { status: 'NONE', wrongAttempts: 0 },
          D: { status: 'NONE', wrongAttempts: 0 },
        },
      },
    ],
  },
  {
    id: 'hue-icpc-warmup',
    title: 'Hue University ICPC Warm-up 2026',
    description: 'Thi thử theo thể thức ICPC tính điểm và thời gian phạt (Penalty).',
    startTime: new Date(Date.now() + 2 * 24 * 60 * 60 * 1000).toISOString(), // 2 ngày nữa
    endTime: new Date(Date.now() + (2 * 24 + 3) * 60 * 60 * 1000).toISOString(),
    durationMinutes: 180,
    participants: 92,
    status: 'UPCOMING',
    problems: [],
    standings: [],
  },
  {
    id: 'intro-cpp-contest',
    title: 'Kỳ thi Nhập môn Lập trình C++/Python',
    description: 'Tổng hợp các bài tập vòng lặp, mảng và xử lý chuỗi.',
    startTime: new Date(Date.now() - 5 * 24 * 60 * 60 * 1000).toISOString(),
    endTime: new Date(Date.now() - 5 * 24 * 60 * 60 * 1000 + 90 * 60 * 1000).toISOString(),
    durationMinutes: 90,
    participants: 115,
    status: 'ENDED',
    problems: [
      { code: 'A', id: '1', title: 'Đếm số nguyên tố', points: 100, solvedCount: 98, myStatus: 'AC' },
      { code: 'B', id: '2', title: 'Chuẩn hóa xâu ký tự', points: 150, solvedCount: 80, myStatus: 'AC' },
      { code: 'C', id: '3', title: 'Sắp xếp mảng', points: 200, solvedCount: 65, myStatus: null },
    ],
    standings: [],
  },
];