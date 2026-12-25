import { useState, type FormEvent } from 'react';
import { AlertCircle, Search } from 'lucide-react';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  compareSubmissionPair,
  scanPlagiarismPairs,
} from '@/services/plagiarismService';
import type {
  PlagiarismCompareResponse,
  PlagiarismScanResponse,
} from '@/types/plagiarism';

export function AdminPlagiarismPage() {
  const [contestId, setContestId] = useState('');
  const [problemId, setProblemId] = useState('');
  const [threshold, setThreshold] = useState('70');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [scanResult, setScanResult] = useState<PlagiarismScanResponse | null>(
    null,
  );
  const [comparison, setComparison] =
    useState<PlagiarismCompareResponse | null>(null);

  async function handleScan(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setComparison(null);

    const cid = Number(contestId);
    const pid = Number(problemId);
    const th = Number(threshold);
    if (!Number.isInteger(cid) || cid <= 0 || !Number.isInteger(pid) || pid <= 0) {
      setError('Vui lòng nhập mã kỳ thi và mã bài tập hợp lệ (> 0).');
      return;
    }

    setLoading(true);
    try {
      const data = await scanPlagiarismPairs(cid, pid, Number.isFinite(th) ? th : 70);
      setScanResult(data);
    } catch (err: unknown) {
      setError(
        err instanceof Error ? err.message : 'Không thể quét đạo văn lúc này.',
      );
    } finally {
      setLoading(false);
    }
  }

  async function handleCompare(subA: number, subB: number) {
    setError(null);
    try {
      const data = await compareSubmissionPair(subA, subB);
      setComparison(data);
    } catch (err: unknown) {
      setError(
        err instanceof Error ? err.message : 'Không thể tải dữ liệu so sánh.',
      );
    }
  }

  return (
    <main className="mx-auto w-full max-w-6xl space-y-6 px-4 py-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">
          Kiểm tra đạo văn bài nộp
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          Quét các cặp bài nộp có độ tương đồng token cao trong kỳ thi.
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Tham số quét</CardTitle>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleScan} className="grid gap-4 sm:grid-cols-4">
            <div className="space-y-1.5">
              <Label htmlFor="plag-contest-id">Mã kỳ thi (Contest ID)</Label>
              <Input
                id="plag-contest-id"
                type="number"
                min={1}
                value={contestId}
                onChange={(e) => setContestId(e.target.value)}
                required
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="plag-problem-id">Mã bài tập (Problem ID)</Label>
              <Input
                id="plag-problem-id"
                type="number"
                min={1}
                value={problemId}
                onChange={(e) => setProblemId(e.target.value)}
                required
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="plag-threshold">Ngưỡng tương đồng (%)</Label>
              <Input
                id="plag-threshold"
                type="number"
                min={0}
                max={100}
                step={1}
                value={threshold}
                onChange={(e) => setThreshold(e.target.value)}
              />
            </div>
            <div className="flex items-end">
              <Button type="submit" disabled={loading} className="w-full gap-1.5">
                <Search className="h-4 w-4" />
                {loading ? 'Đang quét...' : 'Quét đạo văn'}
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>

      {error && (
        <Alert variant="destructive">
          <AlertCircle className="h-4 w-4" />
          <AlertTitle>Lỗi</AlertTitle>
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}

      {scanResult && (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">
              Kết quả ({scanResult.pairs.length} cặp nghi ngờ /{' '}
              {scanResult.total_pairs_checked} cặp đã kiểm tra)
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-2">
            {scanResult.pairs.length === 0 ? (
              <p className="text-sm text-slate-500">
                Không phát hiện cặp bài nộp nào vượt ngưỡng {scanResult.threshold}%.
              </p>
            ) : (
              scanResult.pairs.map((pair) => (
                <div
                  key={`${pair.submission_a_id}-${pair.submission_b_id}`}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-slate-200 p-3 text-sm"
                >
                  <div>
                    <span className="font-semibold">{pair.user_a_name}</span> (#
                    {pair.submission_a_id}) ↔{' '}
                    <span className="font-semibold">{pair.user_b_name}</span> (#
                    {pair.submission_b_id})
                  </div>
                  <div className="flex items-center gap-2">
                    <Badge variant="destructive">
                      {pair.similarity_percent.toFixed(1)}%
                    </Badge>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() =>
                        handleCompare(pair.submission_a_id, pair.submission_b_id)
                      }
                    >
                      So sánh mã nguồn
                    </Button>
                  </div>
                </div>
              ))
            )}
          </CardContent>
        </Card>
      )}

      {comparison && (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">
              So sánh chi tiết ({comparison.similarity_percent.toFixed(1)}% —{' '}
              {comparison.matched_blocks.length} đoạn trùng)
            </CardTitle>
          </CardHeader>
          <CardContent className="grid gap-4 md:grid-cols-2">
            <div>
              <p className="mb-1 text-xs font-semibold text-slate-600">
                {comparison.user_a_name} (#{comparison.submission_a_id})
              </p>
              <pre className="max-h-96 overflow-auto rounded border bg-slate-950 p-3 text-xs text-slate-100">
                {comparison.code_a}
              </pre>
            </div>
            <div>
              <p className="mb-1 text-xs font-semibold text-slate-600">
                {comparison.user_b_name} (#{comparison.submission_b_id})
              </p>
              <pre className="max-h-96 overflow-auto rounded border bg-slate-950 p-3 text-xs text-slate-100">
                {comparison.code_b}
              </pre>
            </div>
          </CardContent>
        </Card>
      )}
    </main>
  );
}
