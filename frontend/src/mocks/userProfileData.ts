export interface UserProfile {
  username: string;
  fullName: string;
  role: string;
  rating: number;
  rank: number;
  solvedCount: number;
  submissionsCount: number;
  joinedAt: string;
  recentAccepted: { id: string; title: string; date: string }[];
}

export const MOCK_USERS: UserProfile[] = [
  {
    username: 'maianh_ngo',
    fullName: 'Ngô Mai Anh',
    role: 'Sinh viên',
    rating: 1580,
    rank: 2,
    solvedCount: 64,
    submissionsCount: 112,
    joinedAt: '09/2025',
    recentAccepted: [
      { id: '1', title: 'Tổng hai số nguyên lớn', date: '21/12/2026' },
      { id: '2', title: 'Dãy con tăng dài nhất', date: '20/12/2026' },
    ],
  },
  {
    username: 'trvst_hata',
    fullName: 'Bùi Anh Tài',
    role: 'Quản trị viên',
    rating: 1840,
    rank: 1,
    solvedCount: 95,
    submissionsCount: 140,
    joinedAt: '08/2025',
    recentAccepted: [
      { id: '3', title: 'Đường đi ngắn nhất trên lưới', date: '22/12/2026' },
      { id: '4', title: 'Truy vấn cây phân đoạn', date: '19/12/2026' },
    ],
  },
  {
    username: 'nl_coder',
    fullName: 'Nguyễn Linh',
    role: 'Sinh viên',
    rating: 1490,
    rank: 3,
    solvedCount: 51,
    submissionsCount: 98,
    joinedAt: '09/2025',
    recentAccepted: [
      { id: '1', title: 'Tổng hai số nguyên lớn', date: '18/12/2026' },
    ],
  },
];
