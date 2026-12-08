export function AuthSkeleton() {
  return (
    <div
      aria-label="Đang khôi phục phiên đăng nhập"
      className="mx-auto flex w-full max-w-5xl flex-1 items-start px-4 py-6 sm:px-6"
    >
      <div className="w-full rounded-lg border border-slate-200 bg-white p-6">
        <div className="h-6 w-48 animate-pulse rounded bg-slate-200" />
        <div className="mt-4 space-y-3">
          <div className="h-9 w-full animate-pulse rounded bg-slate-100" />
          <div className="h-9 w-full animate-pulse rounded bg-slate-100" />
          <div className="h-9 w-full animate-pulse rounded bg-slate-100" />
        </div>
      </div>
    </div>
  );
}
