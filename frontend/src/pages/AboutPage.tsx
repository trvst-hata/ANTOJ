import { Award, Code2, ShieldCheck, Trophy, Users } from 'lucide-react';
import { Link } from 'react-router-dom';
import { RATING_TIERS } from '@/utils/ratingTier';

export function AboutPage() {
  return (
    <main className="mx-auto w-full max-w-5xl flex-1 space-y-5 px-4 py-6 sm:px-6">
      <section className="oj-panel p-6 sm:p-7">
        <div className="flex items-center gap-3">
          <img
            src="/ant-logo.png"
            alt="ANTOJ"
            className="h-12 w-12 shrink-0 object-contain"
          />
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-slate-900">
              Giới thiệu ANT Online Judge (ANTOJ)
            </h1>
            <p className="text-sm text-slate-500">
              Nền tảng chấm bài lập trình tự động &amp; học thuật toán dành cho cộng đồng sinh viên.
            </p>
          </div>
        </div>
        <p className="mt-4 text-sm leading-relaxed text-slate-700">
          <strong>ANTOJ</strong> được xây dựng nhằm hỗ trợ sinh viên, giảng viên và các câu lạc bộ
          lập trình rèn luyện cấu trúc dữ liệu, giải thuật, tổ chức kỳ thi ICPC/Rated, học theo
          nhóm lớp và theo dõi sự tiến bộ rõ ràng thông qua hệ thống chấm điểm từng phần
          (Partial Accepted), bảng xếp hạng Elo Rating, tổng điểm bài tập và điểm đóng góp cộng đồng.
        </p>

        <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {[
            { icon: Code2, title: 'Đa ngôn ngữ', desc: 'C, C++17, Python 3, Java, JavaScript trong Docker sandbox cô lập.' },
            { icon: Award, title: 'Chấm điểm từng phần', desc: 'Chạy toàn bộ test case và tính điểm tỷ lệ theo max_score.' },
            { icon: Trophy, title: 'Kỳ thi & Rating', desc: 'ICPC/Partial, mật khẩu phòng thi, tuỳ chọn Rated/Unrated & Elo.' },
            { icon: Users, title: 'Nhóm & Khóa học', desc: 'Tạo lớp học nội bộ, đề thi riêng, khóa học & bài quiz trắc nghiệm.' },
          ].map((item) => (
            <div key={item.title} className="rounded-lg border border-[#dfe3ea] bg-slate-50/70 p-4">
              <item.icon className="h-5 w-5 text-[#0f766e]" />
              <h2 className="mt-2 text-sm font-semibold text-slate-900">{item.title}</h2>
              <p className="mt-1 text-xs leading-relaxed text-slate-600">{item.desc}</p>
            </div>
          ))}
        </div>
      </section>

      <div className="grid gap-5 md:grid-cols-2">
        <section className="oj-panel overflow-hidden">
          <div className="oj-sidebox-title">Quy ước trạng thái chấm (Verdict)</div>
          <dl className="divide-y divide-slate-100 text-xs">
            {[
              ['AC', 'Accepted — Đúng hoàn toàn tất cả test case (đạt 100% điểm tối đa).'],
              ['PA', 'Partial Accepted — Đúng một phần test case (điểm tỷ lệ theo số test đúng).'],
              ['WA', 'Wrong Answer — Sai kết quả đầu ra trên toàn bộ test.'],
              ['TLE', 'Time Limit Exceeded — Vượt quá giới hạn thời gian.'],
              ['MLE', 'Memory Limit Exceeded — Vượt quá giới hạn bộ nhớ.'],
              ['RE', 'Runtime Error — Lỗi phát sinh trong quá trình chạy chương trình.'],
              ['CE', 'Compile Error — Lỗi biên dịch hoặc cú pháp.'],
            ].map(([code, desc]) => (
              <div key={code} className="flex items-start gap-3 px-4 py-2.5">
                <dt className="w-10 shrink-0 font-mono font-bold text-[#0f766e]">{code}</dt>
                <dd className="text-slate-600">{desc}</dd>
              </div>
            ))}
          </dl>
        </section>

        <section className="oj-panel overflow-hidden">
          <div className="oj-sidebox-title flex items-center gap-1.5">
            <ShieldCheck className="h-4 w-4 text-[#0f766e]" />
            Thang bậc Rating &amp; Quy tắc
          </div>
          <div className="divide-y divide-slate-100 text-xs">
            {RATING_TIERS.map((tier) => (
              <div key={tier.name} className="flex items-center justify-between px-4 py-2">
                <span className={`font-semibold ${tier.textClass}`}>{tier.name}</span>
                <span className="font-mono text-slate-500">{tier.range}</span>
              </div>
            ))}
          </div>
          <div className="border-t border-slate-100 bg-slate-50/70 px-4 py-3 text-xs text-slate-600">
            Cần đóng góp ý tưởng hoặc báo lỗi? Ghé{' '}
            <Link to="/proposals" className="font-semibold text-[#0f766e] hover:underline">
              Đề xuất
            </Link>{' '}
            hoặc{' '}
            <Link to="/reports" className="font-semibold text-[#0f766e] hover:underline">
              Báo cáo
            </Link>
            .
          </div>
        </section>
      </div>
    </main>
  );
}
