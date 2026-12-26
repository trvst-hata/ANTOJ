export interface CourseItem {
  id: string;
  code: string;
  title: string;
  instructor: string;
  membersCount: number;
  totalProblems: number;
  completedProblems: number;
  description: string;
}

export const MOCK_COURSES: CourseItem[] = [
  {
    id: 'dsa-2026',
    code: 'CTDL&GT',
    title: 'Cấu trúc dữ liệu và Giải thuật 2026',
    instructor: 'Khoa Tin học',
    membersCount: 68,
    totalProblems: 20,
    completedProblems: 12,
    description: 'Lộ trình từ mảng, danh sách liên kết, ngăn xếp, hàng đợi đến đồ thị và cây.',
  },
  {
    id: 'intro-cpp-2026',
    code: 'NMLT',
    title: 'Nhập môn Lập trình C++ / Python',
    instructor: 'CLB Tin học',
    membersCount: 112,
    totalProblems: 15,
    completedProblems: 15,
    description: 'Khóa học nền tảng dành cho sinh viên năm nhất luyện tư duy lập trình.',
  },
  {
    id: 'icpc-roadmap',
    code: 'ICPC-2026',
    title: 'Đội tuyển ôn luyện ICPC 2026',
    instructor: 'Bùi Anh Tài',
    membersCount: 24,
    totalProblems: 30,
    completedProblems: 7,
    description: 'Nhóm giải đề nâng cao: Quy hoạch động, Tham lam, Segment Tree.',
  },
];
