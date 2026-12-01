export function AuthSkeleton() {
  return (
    <div
      aria-label="Đang khôi phục phiên đăng nhập"
      className="mx-auto flex w-full max-w-4xl flex-1 items-center px-4 py-8 sm:px-6"
    >
      <div className="grid w-full overflow-hidden rounded-lg border border-zinc-800 bg-zinc-900/40 lg:grid-cols-[1.05fr_1fr]">
        <div className="border-b border-zinc-800 p-6 lg:border-r lg:border-b-0">
          <div className="mb-4 h-4 w-36 animate-pulse rounded bg-zinc-800" />
          <div className="mb-6 h-3 w-64 animate-pulse rounded bg-zinc-800/70" />
          <div className="space-y-2.5 border-t border-zinc-800 pt-4">
            {Array.from({ length: 5 }).map((_, idx) => (
              <div key={idx} className="flex items-center justify-between gap-4 py-1.5">
                <div className="h-3 w-24 animate-pulse rounded bg-zinc-800/80" />
                <div className="h-3 w-36 animate-pulse rounded bg-zinc-800/60" />
              </div>
            ))}
          </div>
        </div>

        <div className="p-6">
          <div className="mb-5 grid grid-cols-2 gap-1 rounded-md border border-zinc-800 bg-zinc-950 p-1">
            <div className="h-8 animate-pulse rounded bg-zinc-800" />
            <div className="h-8 animate-pulse rounded bg-zinc-900" />
          </div>
          <div className="space-y-4">
            <div className="space-y-1.5">
              <div className="h-3 w-24 animate-pulse rounded bg-zinc-800" />
              <div className="h-9 w-full animate-pulse rounded border border-zinc-800 bg-zinc-950" />
            </div>
            <div className="space-y-1.5">
              <div className="h-3 w-20 animate-pulse rounded bg-zinc-800" />
              <div className="h-9 w-full animate-pulse rounded border border-zinc-800 bg-zinc-950" />
            </div>
            <div className="pt-1">
              <div className="h-9 w-full animate-pulse rounded bg-zinc-800" />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
