import { useEffect, useState } from 'react';
import { ArrowLeft } from 'lucide-react';
import { Link, useParams } from 'react-router-dom';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { apiRequest } from '@/services/api';
import type { ProblemSummary } from '@/types/problem';

interface ProblemDetailPreview extends ProblemSummary {
  description: string;
  input_format?: string | null;
  output_format?: string | null;
  constraints?: string | null;
}

export function ProblemPreviewPage() {
  const { code = '' } = useParams<{ code: string }>();
  const [problem, setProblem] = useState<ProblemDetailPreview | null>(null);
  const [loading, setLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setErrorMessage(null);

    apiRequest<ProblemDetailPreview>(
      `/api/problems/${encodeURIComponent(code)}`,
      { method: 'GET', signal: controller.signal },
    )
      .then((res) => {
        if (!controller.signal.aborted) {
          setProblem(res);
        }
      })
      .catch((err: unknown) => {
        if (controller.signal.aborted) return;
        setErrorMessage(
          err instanceof Error
            ? err.message
            : 'Không thể tải thông tin bài tập.',
        );
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      });

    return () => controller.abort();
  }, [code]);

  return (
    <main className="mx-auto w-full max-w-4xl flex-1 px-4 py-6 sm:px-6">
      <div className="mb-4">
        <Button asChild variant="outline" size="sm">
          <Link to="/problems">
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            Quay lại Danh sách bài tập
          </Link>
        </Button>
      </div>

      {loading ? (
        <Card>
          <CardHeader>
            <div className="h-6 w-64 animate-pulse rounded bg-slate-200" />
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="h-4 w-full animate-pulse rounded bg-slate-100" />
            <div className="h-4 w-4/5 animate-pulse rounded bg-slate-100" />
          </CardContent>
        </Card>
      ) : errorMessage || !problem ? (
        <Alert variant="destructive">
          <AlertTitle>Không tìm thấy bài tập</AlertTitle>
          <AlertDescription>
            {errorMessage ?? `Không tìm thấy bài tập ${code}.`}
          </AlertDescription>
        </Alert>
      ) : (
        <Card>
          <CardHeader className="border-b border-slate-200 pb-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <CardTitle className="text-xl font-semibold text-[#1fa6a0]">
                <span className="mr-2 font-mono">{problem.code}</span>
                {problem.title}
              </CardTitle>
              <div className="flex items-center gap-2">
                <Badge variant="secondary">{problem.difficulty}</Badge>
                <span className="font-mono text-xs tabular-nums text-slate-600">
                  {problem.time_limit_ms} ms · {problem.memory_limit_mb} MB
                </span>
              </div>
            </div>
          </CardHeader>
          <CardContent className="space-y-4 pt-5 text-sm leading-relaxed text-slate-800">
            <p className="whitespace-pre-line">{problem.description}</p>
            {problem.input_format && (
              <div>
                <h4 className="font-semibold text-slate-900">Định dạng Input</h4>
                <p className="mt-1 whitespace-pre-line text-slate-700">
                  {problem.input_format}
                </p>
              </div>
            )}
            {problem.output_format && (
              <div>
                <h4 className="font-semibold text-slate-900">Định dạng Output</h4>
                <p className="mt-1 whitespace-pre-line text-slate-700">
                  {problem.output_format}
                </p>
              </div>
            )}
          </CardContent>
        </Card>
      )}
    </main>
  );
}
