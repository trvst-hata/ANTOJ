import { useCallback, useEffect, useState } from 'react';
import { RotateCw, Search, ShieldAlert } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { useAuth } from '@/context/AuthContext';
import { ApiError } from '@/services/api';
import { fetchAdminUsers, updateAdminUserRole } from '@/services/adminService';
import type {
  AdminRoleFilter,
  AdminUser,
  AssignableRole,
} from '@/types/admin';
import type { UserRole } from '@/types/auth';

function toAssignableRole(role: UserRole): AssignableRole {
  if (role === 'ADMIN' || role === 'SETTER' || role === 'STUDENT') {
    return role;
  }
  return 'STUDENT';
}

function roleBadgeVariant(
  role: UserRole,
): 'default' | 'warning' | 'secondary' | 'violet' {
  if (role === 'SUPER_ADMIN') return 'violet';
  if (role === 'ADMIN') return 'default';
  if (role === 'SETTER') return 'warning';
  return 'secondary';
}

function roleDisplayLabel(role: UserRole): string {
  if (role === 'USER') return 'STUDENT';
  return role;
}

export function AdminUsersPage() {
  const { user: currentUser } = useAuth();
  const isSuperAdmin = currentUser?.role === 'SUPER_ADMIN';
  const isAdmin = currentUser?.role === 'ADMIN' || isSuperAdmin;

  const [searchInput, setSearchInput] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState<AdminRoleFilter>('ALL');
  const [refreshNonce, setRefreshNonce] = useState(0);

  const [users, setUsers] = useState<AdminUser[]>([]);
  const [pendingRoles, setPendingRoles] = useState<Record<number, AssignableRole>>({});
  const [savingUserId, setSavingUserId] = useState<number | null>(null);
  const [loading, setLoading] = useState(isAdmin);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{
    variant: 'success' | 'destructive';
    message: string;
  } | null>(null);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedSearch(searchInput);
    }, 250);
    return () => window.clearTimeout(timer);
  }, [searchInput]);

  const loadUsers = useCallback(
    async (signal: AbortSignal) => {
      if (!isAdmin) return;
      setLoading(true);
      setErrorMessage(null);
      try {
        const res = await fetchAdminUsers(
          { search: debouncedSearch, role: roleFilter },
          signal,
        );
        if (signal.aborted) return;
        setUsers(res.items);
        const initialDrafts: Record<number, AssignableRole> = {};
        for (const item of res.items) {
          initialDrafts[item.id] = toAssignableRole(item.role);
        }
        setPendingRoles(initialDrafts);
      } catch (error: unknown) {
        if (signal.aborted) return;
        if (error instanceof ApiError && error.code === 'ABORTED') return;
        setErrorMessage(
          error instanceof Error
            ? error.message
            : 'Không thể tải danh sách người dùng.',
        );
      } finally {
        if (!signal.aborted) {
          setLoading(false);
        }
      }
    },
    [debouncedSearch, isAdmin, roleFilter],
  );

  useEffect(() => {
    if (!isAdmin) {
      setLoading(false);
      return;
    }
    const controller = new AbortController();
    void loadUsers(controller.signal);
    return () => controller.abort();
  }, [isAdmin, loadUsers, refreshNonce]);

  async function handleSaveRole(targetUser: AdminUser) {
    const nextRole =
      pendingRoles[targetUser.id] ?? toAssignableRole(targetUser.role);
    setSavingUserId(targetUser.id);
    setFeedback(null);

    try {
      const updated = await updateAdminUserRole(targetUser.id, nextRole);
      setUsers((prev) =>
        prev.map((item) => (item.id === updated.id ? updated : item)),
      );
      setPendingRoles((prev) => ({
        ...prev,
        [updated.id]: toAssignableRole(updated.role),
      }));
      setFeedback({
        variant: 'success',
        message: `Đã cập nhật vai trò của ${updated.username} thành ${updated.role}.`,
      });
    } catch (error: unknown) {
      let message = 'Không thể cập nhật vai trò người dùng.';
      if (error instanceof ApiError) {
        const detailLower = (error.detail ?? error.message).toLowerCase();
        if (detailLower.includes('own role')) {
          message = 'Không thể tự hạ quyền tài khoản đang đăng nhập.';
        } else if (detailLower.includes('super administrator')) {
          message = 'Không thể chỉnh sửa tài khoản Super Admin.';
        } else if (detailLower.includes('another administrator')) {
          message = 'Chỉ Super Admin mới có thể thay đổi vai trò của Admin khác.';
        } else if (detailLower.includes('last administrator')) {
          message = 'Không thể xóa quyền Admin cuối cùng của hệ thống.';
        } else if (error.status === 403) {
          message = 'Bạn không có đủ quyền để thực hiện thao tác này.';
        } else {
          message = error.message;
        }
      } else if (error instanceof Error) {
        message = error.message;
      }
      setFeedback({ variant: 'destructive', message });
      setPendingRoles((prev) => ({
        ...prev,
        [targetUser.id]: toAssignableRole(targetUser.role),
      }));
    } finally {
      setSavingUserId(null);
    }
  }

  if (!isAdmin) {
    return (
      <main className="mx-auto w-full max-w-4xl flex-1 px-4 py-8 sm:px-6">
        <Alert variant="destructive">
          <ShieldAlert className="h-4 w-4" aria-hidden="true" />
          <AlertTitle>403 · Không đủ quyền truy cập</AlertTitle>
          <AlertDescription className="mt-1 space-y-3">
            <p>
              Trang quản lý tài khoản và phân quyền chỉ dành cho tài khoản có
              vai trò <strong>ADMIN</strong> hoặc <strong>SUPER_ADMIN</strong>.
            </p>
            <Button asChild variant="outline" size="sm">
              <Link to="/problems">Quay lại Danh sách bài tập</Link>
            </Button>
          </AlertDescription>
        </Alert>
      </main>
    );
  }

  const hasFilters = Boolean(debouncedSearch.trim()) || roleFilter !== 'ALL';

  return (
    <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-5 sm:px-6">
      <Card className="border-[#dfe3ea] shadow-none">
        <CardHeader className="flex flex-col gap-3 border-b border-[#dfe3ea] bg-[#f8fafc] px-5 py-3.5 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <CardTitle className="text-lg font-semibold text-slate-900">
              Quản lý tài khoản và phân quyền
            </CardTitle>
            <p className="mt-0.5 text-xs text-slate-500">
              Xem danh sách người dùng và phân quyền giữa Admin, Setter và
              Student.
            </p>
          </div>
          <span className="font-mono text-xs tabular-nums text-slate-500">
            Tổng số: <strong className="text-slate-900">{users.length}</strong>{' '}
            tài khoản
          </span>
        </CardHeader>

        <CardContent className="space-y-4 pt-5">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
            <div className="relative flex-1">
              <Search
                className="pointer-events-none absolute top-2.5 left-3 h-4 w-4 text-slate-400"
                aria-hidden="true"
              />
              <Input
                type="search"
                aria-label="Tìm kiếm người dùng theo username hoặc email"
                placeholder="Tìm theo username hoặc email..."
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                className="pl-9"
              />
            </div>

            <div className="w-full sm:w-48">
              <Select
                value={roleFilter}
                onValueChange={(value) =>
                  setRoleFilter(value as AdminRoleFilter)
                }
              >
                <SelectTrigger aria-label="Lọc theo vai trò">
                  <SelectValue placeholder="Vai trò" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="ALL">Tất cả vai trò</SelectItem>
                  <SelectItem value="SUPER_ADMIN">Super Admin</SelectItem>
                  <SelectItem value="ADMIN">Admin</SelectItem>
                  <SelectItem value="SETTER">Setter</SelectItem>
                  <SelectItem value="STUDENT">Student</SelectItem>
                </SelectContent>
              </Select>
            </div>

            {hasFilters && (
              <Button
                type="button"
                variant="outline"
                onClick={() => {
                  setSearchInput('');
                  setDebouncedSearch('');
                  setRoleFilter('ALL');
                }}
              >
                Đặt lại
              </Button>
            )}
          </div>

          {feedback && (
            <Alert variant={feedback.variant}>
              <AlertDescription>{feedback.message}</AlertDescription>
            </Alert>
          )}

          {errorMessage && (
            <Alert variant="destructive">
              <AlertTitle>Không thể tải danh sách tài khoản</AlertTitle>
              <AlertDescription className="mt-1 flex flex-wrap items-center justify-between gap-2">
                <span>{errorMessage}</span>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setRefreshNonce((n) => n + 1)}
                >
                  <RotateCw className="h-3.5 w-3.5" aria-hidden="true" />
                  Thử lại
                </Button>
              </AlertDescription>
            </Alert>
          )}

          <div className="overflow-hidden rounded-md border border-slate-200">
            <Table>
              <TableHeader>
                <TableRow className="hover:bg-slate-50">
                  <TableHead className="w-16">ID</TableHead>
                  <TableHead>Tên người dùng</TableHead>
                  <TableHead>Email</TableHead>
                  <TableHead className="w-28">Vai trò</TableHead>
                  <TableHead className="w-32">Trạng thái</TableHead>
                  <TableHead className="w-56">Phân quyền</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {loading ? (
                  Array.from({ length: 5 }).map((_, idx) => (
                    <TableRow key={idx} className="hover:bg-transparent">
                      <TableCell>
                        <div className="h-4 w-8 animate-pulse rounded bg-slate-200" />
                      </TableCell>
                      <TableCell>
                        <div className="h-4 w-28 animate-pulse rounded bg-slate-200" />
                      </TableCell>
                      <TableCell>
                        <div className="h-4 w-44 animate-pulse rounded bg-slate-200" />
                      </TableCell>
                      <TableCell>
                        <div className="h-5 w-16 animate-pulse rounded bg-slate-200" />
                      </TableCell>
                      <TableCell>
                        <div className="h-5 w-20 animate-pulse rounded bg-slate-200" />
                      </TableCell>
                      <TableCell>
                        <div className="h-9 w-44 animate-pulse rounded bg-slate-200" />
                      </TableCell>
                    </TableRow>
                  ))
                ) : users.length === 0 ? (
                  <TableRow className="hover:bg-transparent">
                    <TableCell colSpan={6} className="py-10 text-center">
                      <p className="text-sm font-medium text-slate-700">
                        Không có tài khoản nào khớp với điều kiện lọc.
                      </p>
                      {hasFilters && (
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          className="mt-3"
                          onClick={() => {
                            setSearchInput('');
                            setDebouncedSearch('');
                            setRoleFilter('ALL');
                          }}
                        >
                          Xóa bộ lọc
                        </Button>
                      )}
                    </TableCell>
                  </TableRow>
                ) : (
                  users.map((item) => {
                    const currentAssignable = toAssignableRole(item.role);
                    const draftRole =
                      pendingRoles[item.id] ?? currentAssignable;
                    const isSelf = item.id === currentUser?.id;
                    const isTargetSuperAdmin = item.role === 'SUPER_ADMIN';
                    const isBlockedAdminTarget =
                      item.role === 'ADMIN' && !isSuperAdmin;
                    const isProtectedTarget =
                      isSelf || isTargetSuperAdmin || isBlockedAdminTarget;
                    const isSaving = savingUserId === item.id;
                    const isDirty = draftRole !== currentAssignable;

                    return (
                      <TableRow key={item.id}>
                        <TableCell className="font-mono text-xs tabular-nums text-slate-500">
                          #{item.id}
                        </TableCell>
                        <TableCell className="font-mono text-xs font-medium text-slate-900">
                          {item.username}
                          {isSelf && (
                            <span className="ml-1.5 text-[11px] font-sans text-slate-500">
                              (Bạn)
                            </span>
                          )}
                        </TableCell>
                        <TableCell className="text-xs text-slate-600">
                          {item.email}
                        </TableCell>
                        <TableCell>
                          <Badge variant={roleBadgeVariant(item.role)}>
                            {roleDisplayLabel(item.role)}
                          </Badge>
                        </TableCell>
                        <TableCell>
                          <Badge
                            variant={item.is_active ? 'success' : 'secondary'}
                          >
                            {item.is_active ? 'Hoạt động' : 'Vô hiệu'}
                          </Badge>
                        </TableCell>
                        <TableCell>
                          {isTargetSuperAdmin ? (
                            <span className="text-xs font-medium text-slate-500">
                              Toàn quyền (khóa)
                            </span>
                          ) : (
                            <div
                              className="flex items-center gap-2"
                              title={
                                isBlockedAdminTarget
                                  ? 'Chỉ Super Admin mới có thể thay đổi vai trò của Admin khác'
                                  : undefined
                              }
                            >
                              <Select
                                value={draftRole}
                                disabled={isSaving || isProtectedTarget}
                                onValueChange={(value) =>
                                  setPendingRoles((prev) => ({
                                    ...prev,
                                    [item.id]: value as AssignableRole,
                                  }))
                                }
                              >
                                <SelectTrigger
                                  aria-label={`Chọn vai trò cho ${item.username}`}
                                  className="h-8 w-32 text-xs"
                                >
                                  <SelectValue />
                                </SelectTrigger>
                                <SelectContent>
                                  <SelectItem value="ADMIN">Admin</SelectItem>
                                  <SelectItem value="SETTER">Setter</SelectItem>
                                  <SelectItem value="STUDENT">Student</SelectItem>
                                </SelectContent>
                              </Select>

                              <Button
                                type="button"
                                size="sm"
                                disabled={
                                  isSaving || !isDirty || isProtectedTarget
                                }
                                onClick={() => void handleSaveRole(item)}
                              >
                                {isSaving ? 'Đang lưu...' : 'Lưu'}
                              </Button>
                            </div>
                          )}
                        </TableCell>
                      </TableRow>
                    );
                  })
                )}
              </TableBody>
            </Table>
          </div>
        </CardContent>
      </Card>
    </main>
  );
}
