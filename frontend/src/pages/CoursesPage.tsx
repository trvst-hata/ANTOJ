import { useState } from 'react';
import { BookOpen, CheckCircle2, Users } from 'lucide-react';
import { MOCK_COURSES } from '../mocks/coursesData';

export function CoursesPage() {
  const [joinedIds, setJoinedIds] = useState<string[]>(['dsa-2026', 'intro-cpp-2026']);

  const handleToggleJoin = (id: string) => {
    setJoinedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  return (
    <main className="max-w-5xl mx-auto px-4 py-8 space-y-6">
      <div>
        <h1 className="text-2xl font-bold flex items-center gap-2">
          <BookOpen className="w-6 h-6 text-primary" />
          Nhóm / Lớp học & Lộ trình bài tập
        </h1>
        <p className="text-sm text-muted-foreground mt-1">
          Tham gia các lớp học để theo dõi tiến độ giải bài theo từng chủ đề (chế độ Mock UI).
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
        {MOCK_COURSES.map((course) => {
          const isJoined = joinedIds.includes(course.id);
          const progress = Math.round((course.completedProblems / course.totalProblems) * 100);

          return (
            <div key={course.id} className="p-5 rounded-xl border bg-card flex flex-col justify-between gap-4">
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold px-2.5 py-0.5 rounded-full bg-primary/10 text-primary">
                    {course.code}
                  </span>
                  <span className="text-xs text-muted-foreground flex items-center gap-1">
                    <Users className="w-3.5 h-3.5" /> {course.membersCount}
                  </span>
                </div>
                <h2 className="font-bold text-lg leading-snug">{course.title}</h2>
                <p className="text-xs text-muted-foreground">Phụ trách: {course.instructor}</p>
                <p className="text-sm text-muted-foreground">{course.description}</p>
              </div>

              <div className="space-y-3">
                <div className="space-y-1">
                  <div className="flex justify-between text-xs font-medium">
                    <span>Tiến độ</span>
                    <span>
                      {course.completedProblems}/{course.totalProblems} bài ({progress}%)
                    </span>
                  </div>
                  <div className="w-full h-2 rounded-full bg-muted overflow-hidden">
                    <div
                      className="h-full bg-emerald-500 rounded-full transition-all"
                      style={{ width: `${progress}%` }}
                    />
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => handleToggleJoin(course.id)}
                  className={`w-full py-2 rounded-lg text-sm font-medium transition flex items-center justify-center gap-1.5 ${
                    isJoined
                      ? 'border bg-secondary text-secondary-foreground hover:bg-secondary/80'
                      : 'bg-primary text-primary-foreground hover:opacity-90'
                  }`}
                >
                  {isJoined ? (
                    <>
                      <CheckCircle2 className="w-4 h-4 text-emerald-500" /> Đã tham gia
                    </>
                  ) : (
                    'Tham gia lớp học'
                  )}
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </main>
  );
}
