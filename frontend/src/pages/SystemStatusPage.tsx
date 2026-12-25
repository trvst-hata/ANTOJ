import { useCallback, useEffect, useState } from 'react';
import { Activity, Cpu, Database, Layers, RotateCw, Server } from 'lucide-react';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { ApiError } from '@/services/api';
import { fetchSystemStatus } from '@/services/systemService';
import type { SystemStatusResponse } from '@/types/problem';

function formatLastSeen(iso: string | null): string {
  if (!iso) return 'Chưa ghi nhận tín hiệu';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString('vi-VN', {
    hour12: false,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
}

export function SystemStatusPage() {
  const [data, setData] = useState<SystemStatusResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [refreshNonce, setRefreshNonce] = useState(0);

  const loadStatus = useCallback(async (signal: AbortSignal) => {
    setLoading(true);
    setErrorMessage(null);
    try {
      const res = await fetchSystemStatus(signal);
      if (!signal.aborted) {
        setData(res);
      }
    } catch (error: unknown) {
      if (signal.aborted) return;
      if (error instanceof ApiError && error.code === 'ABORTED') return;
      setErrorMessage(
        error instanceof Error
          ? error.message
          : 'Không thể tải trạng thái hệ thống máy chấm.',
      );
    } finally {
      if (!signal.aborted) {
        setLoading(false);
      }
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    void loadStatus(controller.signal);
    return () => controller.abort();
  }, [loadStatus, refreshNonce]);

  return (
    <main className="mx-auto w-full max-w-5xl flex-1 space-y-5 px-4 py-6 sm:px-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-semibold tracking-tight text-slate-900">
            <Activity className="h-5 w-5 text-[#1fa6a0]" aria-hidden="true" />
            <span>Trạng thái máy chấm</span>
          </h1>
          <p className="mt-1 text-xs text-slate-500">
            Theo dõi tình trạng CSDL, hàng đợi Redis, Judge Worker và danh sách trình biên dịch hỗ trợ.
          </p>
        </div>

        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={loading}
          onClick={() => setRefreshNonce((n) => n + 1)}
        >
          <RotateCw className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Làm mới</span>
        </Button>
      </div>

      {errorMessage && (
        <Alert variant="destructive">
          <AlertTitle>Không thể kiểm tra trạng thái</AlertTitle>
          <AlertDescription>{errorMessage}</AlertDescription>
        </Alert>
      )}

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="flex items-center gap-1.5 text-xs font-medium text-slate-500">
              <Database className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Cơ sở dữ liệu</span>
            </CardTitle>
          </CardHeader>
          <CardContent>
            {data?.database === 'ok' ? (
              <Badge variant="success">Hoạt động</Badge>
            ) : loading ? (
              <span className="text-xs text-slate-400">Đang kiểm tra...</span>
            ) : (
              <Badge variant="destructive">Lỗi kết nối</Badge>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="flex items-center gap-1.5 text-xs font-medium text-slate-500">
              <Layers className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Redis Queue</span>
            </CardTitle>
          </CardHeader>
          <CardContent className="flex items-center justify-between">
            {data?.redis === 'ok' ? (
              <Badge variant="success">Hoạt động</Badge>
            ) : loading ? (
              <span className="text-xs text-slate-400">Đang kiểm tra...</span>
            ) : (
              <Badge variant="destructive">Lỗi kết nối</Badge>
            )}
            <span className="font-mono text-xs tabular-nums text-slate-600">
              Hàng đợi: <strong>{data?.queue_length ?? 0}</strong>
            </span>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="flex items-center gap-1.5 text-xs font-medium text-slate-500">
              <Server className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Judge Worker</span>
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-1">
            {data?.worker_online ? (
              <Badge variant="success">Online</Badge>
            ) : loading ? (
              <span className="text-xs text-slate-400">Đang kiểm tra...</span>
            ) : (
              <Badge variant="warning">Offline</Badge>
            )}
            <p className="font-mono text-[11px] text-slate-500">
              {formatLastSeen(data?.worker_last_seen ?? null)}
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="flex items-center gap-1.5 text-xs font-medium text-slate-500">
              <Cpu className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Lượt nộp 24 giờ</span>
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="font-mono text-2xl font-semibold tabular-nums text-slate-900">
              {data?.submissions_24h ?? 0}
            </div>
            <p className="mt-0.5 truncate font-mono text-[11px] text-slate-500">
              {data?.sandbox_image ?? 'antoj-judge-sandbox:latest'}
            </p>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader className="border-b border-slate-200 py-3">
          <CardTitle className="text-base font-semibold text-slate-900">
            Ngôn ngữ & Trình biên dịch hỗ trợ ({data?.supported_languages.length ?? 0})
          </CardTitle>
        </CardHeader>
        <CardContent className="p-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="w-32">Mã</TableHead>
                <TableHead>Ngôn ngữ</TableHead>
                <TableHead>Trình biên dịch / Runtime</TableHead>
                <TableHead className="w-28 text-right">Phần mở rộng</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {(data?.supported_languages ?? []).map((lang) => (
                <TableRow key={lang.id}>
                  <TableCell className="font-mono text-xs font-semibold text-[#1fa6a0]">
                    {lang.id}
                  </TableCell>
                  <TableCell className="font-medium text-slate-900">
                    {lang.label}
                  </TableCell>
                  <TableCell className="font-mono text-xs text-slate-600">
                    {lang.compiler}
                  </TableCell>
                  <TableCell className="text-right font-mono text-xs text-slate-500">
                    {lang.file_extension}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </main>
  );
}
