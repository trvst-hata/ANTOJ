import { useState, type ChangeEvent } from 'react';
import { FilePlus2, FolderUp, Plus, Search, Trash2, CheckCircle2, EyeOff, Eye } from 'lucide-react';
import { MOCK_ADMIN_PROBLEMS, type AdminProblem } from '../mocks/adminProblemsData';

export function AdminProblemsPage() {
  const [problems, setProblems] = useState<AdminProblem[]>(MOCK_ADMIN_PROBLEMS);
  const [search, setSearch] = useState('');
  const [selectedId, setSelectedId] = useState<string>(MOCK_ADMIN_PROBLEMS[0].id);

  const selectedProblem = problems.find((p) => p.id === selectedId) ?? problems[0];

  const filteredProblems = problems.filter(
    (p) =>
      p.title.toLowerCase().includes(search.toLowerCase()) ||
      p.code.toLowerCase().includes(search.toLowerCase())
  );

  const handleTogglePublic = (id: string) => {
    setProblems((prev) =>
      prev.map((p) => (p.id === id ? { ...p, isPublic: !p.isPublic } : p))
    );
  };

  const handleUploadTestCase = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !selectedProblem) return;

    const newTc = {
      id: `tc-${Date.now()}`,
      inputFile: file.name,
      outputFile: file.name.replace(/\.[^/.]+$/, '') + '.out',
      score: 10,
      isSample: false,
    };

    setProblems((prev) =>
      prev.map((p) =>
        p.id === selectedProblem.id
          ? { ...p, testCases: [...p.testCases, newTc] }
          : p
      )
    );
    e.target.value = '';
  };

  const handleDeleteTestCase = (tcId: string) => {
    if (!selectedProblem) return;
    setProblems((prev) =>
      prev.map((p) =>
        p.id === selectedProblem.id
          ? { ...p, testCases: p.testCases.filter((tc) => tc.id !== tcId) }
          : p
      )
    );
  };

  return (
    <main className="max-w-5xl mx-auto px-4 py-8 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold flex items-center gap-2">
            <FilePlus2 className="w-6 h-6 text-primary" />
            Quản lý Ngân hàng Đề bài
          </h1>
          <p className="text-sm text-muted-foreground mt-1">
            Quản lý bài tập, trạng thái hiển thị và tải lên bộ Test Case (chế độ Mock UI).
          </p>
        </div>
        <button
          type="button"
          className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-primary text-primary-foreground text-sm font-medium hover:opacity-90"
        >
          <Plus className="w-4 h-4" /> Thêm bài tập mới
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-5 gap-6">
        {/* Cột trái: Danh sách bài tập */}
        <div className="lg:col-span-3 space-y-4">
          <div className="relative">
            <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Tìm theo mã bài hoặc tên đề..."
              className="w-full pl-9 pr-4 py-2 rounded-lg border bg-background text-sm focus:outline-none focus:ring-2 focus:ring-primary/40"
            />
          </div>

          <div className="rounded-xl border bg-card overflow-hidden">
            <table className="w-full text-sm text-left">
              <thead className="bg-muted/60 text-muted-foreground border-b">
                <tr>
                  <th className="py-3 px-4">Mã</th>
                  <th className="py-3 px-4">Tên bài tập</th>
                  <th className="py-3 px-4">Test</th>
                  <th className="py-3 px-4 text-right">Hiển thị</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {filteredProblems.map((prob) => (
                  <tr
                    key={prob.id}
                    onClick={() => setSelectedId(prob.id)}
                    className={`cursor-pointer hover:bg-muted/40 ${
                      selectedProblem?.id === prob.id ? 'bg-primary/5' : ''
                    }`}
                  >
                    <td className="py-3 px-4 font-bold">{prob.code}</td>
                    <td className="py-3 px-4 font-medium">
                      <div>{prob.title}</div>
                      <div className="text-xs text-muted-foreground">
                        {prob.timeLimitMs}ms • {prob.memoryLimitMb}MB
                      </div>
                    </td>
                    <td className="py-3 px-4">{prob.testCases.length}</td>
                    <td className="py-3 px-4 text-right">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleTogglePublic(prob.id);
                        }}
                        className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-medium ${
                          prob.isPublic
                            ? 'bg-emerald-500/15 text-emerald-600'
                            : 'bg-zinc-500/15 text-zinc-500'
                        }`}
                      >
                        {prob.isPublic ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
                        {prob.isPublic ? 'Công khai' : 'Ẩn'}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* Cột phải: Quản lý Test Case */}
        <div className="lg:col-span-2 rounded-xl border bg-card p-5 space-y-4 h-fit">
          <div>
            <span className="text-xs font-semibold text-primary uppercase">
              Test Cases • {selectedProblem?.code}
            </span>
            <h2 className="text-lg font-bold mt-0.5">{selectedProblem?.title}</h2>
          </div>

          <label className="flex flex-col items-center justify-center gap-2 p-5 rounded-xl border-2 border-dashed border-muted-foreground/30 hover:border-primary/60 cursor-pointer transition bg-muted/20">
            <FolderUp className="w-6 h-6 text-primary" />
            <span className="text-sm font-medium">Chọn file Test Case (.inp / .zip)</span>
            <span className="text-xs text-muted-foreground">Hệ thống sẽ tự thêm vào danh sách</span>
            <input type="file" accept=".inp,.in,.txt,.zip" className="hidden" onChange={handleUploadTestCase} />
          </label>

          <div className="space-y-2">
            {selectedProblem?.testCases.length === 0 ? (
              <p className="text-sm text-muted-foreground text-center py-4">
                Chưa có test case nào cho bài tập này.
              </p>
            ) : (
              selectedProblem?.testCases.map((tc) => (
                <div
                  key={tc.id}
                  className="flex items-center justify-between p-3 rounded-lg border bg-background text-sm"
                >
                  <div>
                    <div className="font-medium flex items-center gap-1.5">
                      {tc.inputFile} / {tc.outputFile}
                      {tc.isSample && (
                        <span className="text-[10px] px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-600 inline-flex items-center gap-0.5">
                          <CheckCircle2 className="w-3 h-3" /> Mẫu
                        </span>
                      )}
                    </div>
                    <div className="text-xs text-muted-foreground">Điểm: {tc.score}</div>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleDeleteTestCase(tc.id)}
                    className="p-1.5 text-muted-foreground hover:text-destructive rounded"
                    title="Xóa test case"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </main>
  );
}
