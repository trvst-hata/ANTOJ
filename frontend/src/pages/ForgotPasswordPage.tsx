import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { authService } from '../services/authService';

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState('');
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setMessage(null);
    setLoading(true);

    try {
      const res = await authService.forgotPassword(email.trim());
      setMessage(res.message);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Đã xảy ra lỗi, vui lòng thử lại.',
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="max-w-md mx-auto mt-16 p-6 bg-white rounded-lg shadow">
      <h1 className="text-2xl font-semibold mb-2">Quên mật khẩu</h1>
      <p className="text-sm text-gray-600 mb-6">
        Nhập email đã đăng ký tài khoản ANTOJ. Chúng tôi sẽ gửi liên kết đặt lại mật khẩu cho bạn.
      </p>

      {message && (
        <div className="mb-4 p-3 rounded bg-green-50 text-green-700 text-sm">
          {message}
        </div>
      )}

      {error && (
        <div className="mb-4 p-3 rounded bg-red-50 text-red-700 text-sm">
          {error}
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label className="block text-sm font-medium mb-1">Email</label>
          <input
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="w-full border rounded px-3 py-2 text-sm"
            placeholder="you@example.com"
          />
        </div>

        <button
          type="submit"
          disabled={loading}
          className="w-full py-2 px-4 rounded bg-blue-600 text-white hover:bg-blue-700 disabled:opacity-50"
        >
          {loading ? 'Đang gửi...' : 'Gửi liên kết đặt lại mật khẩu'}
        </button>

        <div className="text-center pt-2">
          <Link to="/login" className="text-sm text-blue-600 hover:underline">
            Quay lại Đăng nhập
          </Link>
        </div>
      </form>
    </div>
  );
}