import { useEffect, useState } from 'react';
import { History, Loader2, Trophy } from 'lucide-react';
import { Link } from 'react-router-dom';
import {
  fetchTopSubmissions,
  filterSubmissions,
  type TopSubmissionItem,
} from '@/services/submissionFilters';

interface ProblemSubmissionsTabsProps {
  problemId: number;
  problemRef: string;
}

export default function ProblemSubmissionsTabs({
  problemId,
  problemRef,
}: ProblemSubmissionsTabsProps) {
  const [activeTab, setActiveTab] = useState<'top' | 'mine'>('top');
  const [languageFilter, setLanguageFilter] = useState('all');
  const [items, setItems] = useState<TopSubmissionItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (activeTab !== 'top') return;
    const controller = new AbortController();
    setLoading(true);
    setError(null);
    fetchTopSubmissions(problemRef, 20, controller.signal)
      .then((data) => {
        if (!controller.signal.aborted) {
          setItems(data);
        }
      })
      .catch((err: unknown) => {
        if (!controller.signal.aborted) {
          setError(
            err instanceof Error
              ? err.message
              : 'Không thể tải top lời giải.',
          );
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      });

    return () => controller.abort();
  }, [activeTab, problemRef]);

  const filtered = filterSubmissions(items, { language: languageFilter });

  return (
    <div
      className="w-full border-t border-[#dfe3ea] bg-white px-3 py-3 text-xs text-slate-700"
      data-problem-id={problemId}
    >
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => setActiveTab('top')}
            className={`inline-flex items-center gap-1 rounded px-2.5 py-1 font-medium transition ${
              activeTab === 'top'
                ? 'bg-blue-600 text-white'
                : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
            }`}
          >
            <Trophy className="h-3.5 w-3.5" />
            Top lời giải (AC)
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('mine')}
            className={`inline-flex items-center gap-1 rounded px-2.5 py-1 font-medium transition ${
              activeTab === 'mine'
                ? 'bg-blue-600 text-white'
                : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
            }`}
          >
            <History className="h-3.5 w-3.5" />
            Lịch sử của tôi
          </button>
        </div>

        {activeTab === 'top' && (
          <select
            value={languageFilter}
            onChange={(e) => setLanguageFilter(e.target.value)}
            className="rounded border border-slate-200 bg-white px-2 py-1 text-xs"
            aria-label="Lọc ngôn ngữ top lời giải"
          >
            <option value="all">Tất cả ngôn ngữ</option>
            <option value="cpp">C++</option>
            <option value="python">Python</option>
            <option value="c">C</option>
            <option value="java">Java</option>
            <option value="javascript">JavaScript</option>
          </select>
        )}
      </div>

      {activeTab === 'mine' ? (
        <div className="rounded border border-slate-100 bg-slate-50 px-3 py-2">
          Xem toàn bộ lịch sử nộp bài của bạn tại{' '}
          <Link to="/submissions" className="oj-link font-medium">
            trang Lịch sử nộp bài
          </Link>
          .
        </div>
      ) : loading ? (
        <div className="flex items-center gap-1.5 py-2 text-slate-500">
          <Loader2 className="h-3.5 w-3.5 animate-spin" />
          Đang tải top lời giải...
        </div>
      ) : error ? (
        <div className="rounded border border-rose-200 bg-rose-50 px-2.5 py-2 text-rose-700">
          {error}
        </div>
      ) : filtered.length === 0 ? (
        <div className="py-2 text-slate-500">
          Chưa có lời giải AC nào phù hợp bộ lọc.
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-200 text-slate-500">
              <tr>
                <th className="py-1 pr-2">#</th>
                <th className="py-1 pr-2">Người nộp</th>
                <th className="py-1 pr-2">Ngôn ngữ</th>
                <th className="py-1 pr-2">Thời gian</th>
                <th className="py-1 pr-2">Bộ nhớ</th>
                <th className="py-1 text-right">Mã nguồn</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.map((item, idx) => (
                <tr key={item.id}>
                  <td className="py-1.5 pr-2 font-mono text-slate-500">
                    {idx + 1}
                  </td>
                  <td className="py-1.5 pr-2 font-medium">{item.username}</td>
                  <td className="py-1.5 pr-2 uppercase">{item.language}</td>
                  <td className="py-1.5 pr-2 font-mono">
                    {item.execution_time_ms != null
                      ? `${item.execution_time_ms} ms`
                      : '-'}
                  </td>
                  <td className="py-1.5 pr-2 font-mono">
                    {item.memory_kb != null ? `${item.memory_kb} KB` : '-'}
                  </td>
                  <td className="py-1.5 text-right">
                    {item.can_view_code ? (
                      <Link
                        to={`/submissions/${item.id}`}
                        className="oj-link font-medium"
                      >
                        Xem bài
                      </Link>
                    ) : (
                      <span className="text-slate-400">Riêng tư</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
