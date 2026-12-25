import React, { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { authService } from '../services/authService';

export default function ResetPasswordPage() {
  const [searchParams] = useSearchParams();
  const token = searchParams.get('token')?.trim() || '';

  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (newPassword !== confirmPassword) {
      setError('Mật khẩu xác nhận không khớp.');
      return;
    }

    setLoading(true);
    try {
      const res = await authService.resetPassword(token, newPassword);
      setSuccessMessage(res.message);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Liên kết đặt lại mật khẩu không hợp lệ hoặc đã hết hạn.',
      );
    } finally {
      setLoading(false);
    }
  };

  if (!token) {
    return (
      <div className="max-w-md mx-auto mt-16 p-6 bg-white rounded-lg shadow">
        <h1 className="text-xl font-semibold mb-3">Liên kết không hợp lệ</h1>
        <p className="text-sm text-gray-600 mb-4">
          Thiếu mã xác thực đặt lại mật khẩu. Vui lòng yêu cầu gửi lại email mới.
        </p>
        <Link to="/forgot-password" className="text-blue-600 hover:underline text-sm">
          Quay lại trang Quên mật khẩu
        </Link>
      </div>
    );
  }

  return (
    <div className="max-w-md mx-auto mt-16 p-6 bg-white rounded-lg shadow">
      <h1 className="text-2xl font-semibold mb-2">Đặt lại mật khẩu</h1>
      <p className="text-sm text-gray-600 mb-6">
        Nhập mật khẩu mới (tối thiểu 8 ký tự, gồm chữ hoa, chữ thường, số và ký tự đặc biệt).
      </p>

      {successMessage ? (
        <div className="space-y-4">
          <div className="p-3 rounded bg-green-50 text-green-700 text-sm">
            {successMessage}
          </div>
          <Link
            to="/login"
            className="inline-block w-full text-center py-2 px-4 rounded bg-blue-600 text-white hover:bg-blue-700"
          >
            Đăng nhập ngay
          </Link>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-4">
          {error && (
            <div className="p-3 rounded bg-red-50 text-red-700 text-sm">
              {error}
            </div>
          )}

          <div>
            <label className="block text-sm font-medium mb-1">Mật khẩu mới</label>
            <input
              type="password"
              required
              minLength={8}
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              className="w-full border rounded px-3 py-2 text-sm"
              placeholder="Ví dụ: MatKhau@123"
            />
          </div>

          <div>
            <label className="block text-sm font-medium mb-1">
              Xác nhận mật khẩu mới
            </label>
            <input
              type="password"
              required
              minLength={8}
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              className="w-full border rounded px-3 py-2 text-sm"
              placeholder="Nhập lại mật khẩu mới"
            />
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full py-2 px-4 rounded bg-blue-600 text-white hover:bg-blue-700 disabled:opacity-50"
          >
            {loading ? 'Đang xử lý...' : 'Xác nhận đặt lại mật khẩu'}
          </button>

          <div className="text-center pt-2">
            <Link to="/login" className="text-sm text-blue-600 hover:underline">
              Quay lại Đăng nhập
            </Link>
          </div>
        </form>
      )}
    </div>
  );
}