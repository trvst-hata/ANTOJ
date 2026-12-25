export interface Announcement {
  id: string;
  title: string;
  content: string;
  createdAt: string;
  tag: 'CONTEST' | 'SYSTEM' | 'NEWS';
}

export const MOCK_STATS = [
  { label: 'Bài tập đã mở', value: '124' },
  { label: 'Thí sinh hoạt động', value: '356' },
  { label: 'Kỳ thi đã tổ chức', value: '12' },
  { label: 'Lượt nộp bài hôm nay', value: '482' },
];

export const MOCK_ANNOUNCEMENTS: Announcement[] = [
  {
    id: 'a1',
    title: 'Mở đăng ký ANTOJ Weekly Contest #1',
    content: 'Kỳ thi luyện tập thuật toán cơ bản dành cho sinh viên Khoa Tin học đã mở đăng ký.',
    createdAt: '20/12/2026',
    tag: 'CONTEST',
  },
  {
    id: 'a2',
    title: 'Cập nhật trình chấm C++ và Python',
    content: 'Hệ thống đã nâng cấp môi trường biên dịch và tối ưu thời gian phản hồi kết quả chấm.',
    createdAt: '18/12/2026',
    tag: 'SYSTEM',
  },
  {
    id: 'a3',
    title: 'Ra mắt lộ trình ôn tập ICPC 2026',
    content: 'Danh sách các bài tập Quy hoạch động, Đồ thị và Cấu trúc dữ liệu đã sẵn sàng.',
    createdAt: '15/12/2026',
    tag: 'NEWS',
  },
];
