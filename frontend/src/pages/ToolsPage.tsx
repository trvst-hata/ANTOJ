import { useMemo, useState } from 'react';
import { Calculator, Copy, Check, Wrench } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';

const CPP_TEMPLATE = `#include <bits/stdc++.h>
using namespace std;

int main() {
    ios::sync_with_stdio(false);
    cin.tie(nullptr);

    // Code here
    return 0;
}
`;

const PY_TEMPLATE = `import sys

def solve():
    data = sys.stdin.read().split()
    if not data:
        return
    # Code here

if __name__ == "__main__":
    solve()
`;

export function ToolsPage() {
  const [nVal, setNVal] = useState('100000');
  const [opsPerSec, setOpsPerSec] = useState('100000000');
  const [diffA, setDiffA] = useState('');
  const [diffB, setDiffB] = useState('');
  const [copied, setCopied] = useState<string | null>(null);

  const complexityRows = useMemo(() => {
    const n = Math.max(1, Number(nVal) || 1);
    const rate = Math.max(1, Number(opsPerSec) || 1e8);
    const items = [
      { label: 'O(1)', ops: 1 },
      { label: 'O(log N)', ops: Math.log2(Math.max(2, n)) },
      { label: 'O(√N)', ops: Math.sqrt(n) },
      { label: 'O(N)', ops: n },
      { label: 'O(N log N)', ops: n * Math.log2(Math.max(2, n)) },
      { label: 'O(N²)', ops: n * n },
    ];
    return items.map((it) => {
      const sec = it.ops / rate;
      const verdict = sec <= 1 ? 'An toàn (< 1s)' : sec <= 2 ? 'Sát giới hạn' : 'Nguy cơ TLE';
      return { ...it, sec, verdict };
    });
  }, [nVal, opsPerSec]);

  const diffResult = useMemo(() => {
    const a = diffA.replace(/\r\n/g, '\n').split('\n');
    const b = diffB.replace(/\r\n/g, '\n').split('\n');
    const maxLen = Math.max(a.length, b.length);
    const diffs: Array<{ line: number; left: string; right: string }> = [];
    for (let i = 0; i < maxLen; i += 1) {
      const la = (a[i] ?? '').trimEnd();
      const lb = (b[i] ?? '').trimEnd();
      if (la !== lb) diffs.push({ line: i + 1, left: la, right: lb });
    }
    return diffs;
  }, [diffA, diffB]);

  const copyText = (key: string, text: string) => {
    void navigator.clipboard.writeText(text);
    setCopied(key);
    window.setTimeout(() => setCopied(null), 1500);
  };

  return (
    <main className="mx-auto w-full max-w-6xl flex-1 space-y-5 px-4 py-6 sm:px-6">
      <div>
        <h1 className="flex items-center gap-2 text-2xl font-bold tracking-tight text-slate-900">
          <Wrench className="h-6 w-6 text-[#0f766e]" />
          Công cụ hỗ trợ lập trình thi đấu
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          Ước tính độ phức tạp thời gian, so sánh Output (Diff) và sao chép nhanh template code.
        </p>
      </div>

      {/* Complexity Estimator */}
      <section className="oj-panel overflow-hidden">
        <div className="oj-sidebox-title flex items-center gap-1.5">
          <Calculator className="h-4 w-4 text-[#0f766e]" />
          Ước tính độ phức tạp &amp; thời gian chạy
        </div>
        <div className="space-y-4 p-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="space-y-1 text-xs font-medium text-slate-700">
              <span>Giá trị N tối đa</span>
              <Input
                type="number"
                value={nVal}
                onChange={(e) => setNVal(e.target.value)}
                className="h-9 font-mono text-sm"
              />
            </label>
            <label className="space-y-1 text-xs font-medium text-slate-700">
              <span>Số phép toán / giây (mặc định C++ ~10⁸)</span>
              <Input
                type="number"
                value={opsPerSec}
                onChange={(e) => setOpsPerSec(e.target.value)}
                className="h-9 font-mono text-sm"
              />
            </label>
          </div>
          <div className="overflow-x-auto rounded border border-[#dfe3ea]">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-slate-500">
                <tr>
                  <th className="px-3 py-2 font-semibold">Độ phức tạp</th>
                  <th className="px-3 py-2 text-right font-semibold">Ước tính phép toán</th>
                  <th className="px-3 py-2 text-right font-semibold">Thời gian</th>
                  <th className="px-3 py-2 font-semibold">Đánh giá</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {complexityRows.map((row) => (
                  <tr key={row.label}>
                    <td className="px-3 py-2 font-mono font-semibold text-slate-900">{row.label}</td>
                    <td className="px-3 py-2 text-right font-mono tabular-nums text-slate-600">
                      {row.ops >= 1e9 ? row.ops.toExponential(2) : Math.round(row.ops).toLocaleString('vi-VN')}
                    </td>
                    <td className="px-3 py-2 text-right font-mono tabular-nums">
                      {row.sec < 0.001 ? '< 1ms' : row.sec < 10 ? `${row.sec.toFixed(3)}s` : `${row.sec.toExponential(1)}s`}
                    </td>
                    <td className="px-3 py-2">
                      <span
                        className={`rounded border px-2 py-0.5 text-[10px] font-semibold ${
                          row.sec <= 1
                            ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                            : row.sec <= 2
                              ? 'border-amber-200 bg-amber-50 text-amber-700'
                              : 'border-rose-200 bg-rose-50 text-rose-700'
                        }`}
                      >
                        {row.verdict}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </section>

      {/* Output Diff */}
      <section className="oj-panel overflow-hidden">
        <div className="oj-sidebox-title">So sánh Output (Expected vs Actual)</div>
        <div className="space-y-3 p-4">
          <div className="grid gap-3 md:grid-cols-2">
            <Textarea
              rows={5}
              placeholder="Output chuẩn (Expected)..."
              value={diffA}
              onChange={(e) => setDiffA(e.target.value)}
              className="font-mono text-xs"
            />
            <Textarea
              rows={5}
              placeholder="Output chương trình của bạn (Actual)..."
              value={diffB}
              onChange={(e) => setDiffB(e.target.value)}
              className="font-mono text-xs"
            />
          </div>
          {!diffA && !diffB ? (
            <p className="text-xs text-slate-500">Dán 2 đoạn output để kiểm tra dòng khác biệt (tự bỏ khoảng trắng cuối dòng).</p>
          ) : diffResult.length === 0 ? (
            <div className="rounded border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-medium text-emerald-700">
              Hai output hoàn toàn khớp nhau!
            </div>
          ) : (
            <div className="max-h-56 overflow-auto rounded border border-rose-200 bg-rose-50/40 text-xs">
              {diffResult.map((d) => (
                <div key={d.line} className="grid grid-cols-[60px_1fr_1fr] gap-2 border-b border-rose-100 px-3 py-1.5 font-mono">
                  <span className="font-bold text-rose-700">Dòng {d.line}</span>
                  <span className="truncate text-emerald-800">- {d.left || '(trống)'}</span>
                  <span className="truncate text-rose-800">+ {d.right || '(trống)'}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      </section>

      {/* Code templates */}
      <section className="grid gap-4 md:grid-cols-2">
        {[
          { key: 'cpp', title: 'Template C++17 Fast I/O', code: CPP_TEMPLATE },
          { key: 'py', title: 'Template Python 3 Fast I/O', code: PY_TEMPLATE },
        ].map((tpl) => (
          <div key={tpl.key} className="oj-panel overflow-hidden">
            <div className="oj-sidebox-title flex items-center justify-between">
              <span>{tpl.title}</span>
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="h-6 border-[#dfe3ea] bg-white px-2 text-[11px]"
                onClick={() => copyText(tpl.key, tpl.code)}
              >
                {copied === tpl.key ? (
                  <>
                    <Check className="h-3 w-3 text-emerald-600" /> Đã chép
                  </>
                ) : (
                  <>
                    <Copy className="h-3 w-3" /> Sao chép
                  </>
                )}
              </Button>
            </div>
            <pre className="overflow-x-auto bg-slate-900 p-3.5 font-mono text-xs text-slate-100">
              {tpl.code}
            </pre>
          </div>
        ))}
      </section>
    </main>
  );
}
