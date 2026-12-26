import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import rehypeSanitize from 'rehype-sanitize';

import {
  createComment,
  deleteComment,
  fetchComments,
  updateComment,
} from '../services/commentService';
import type { CommentItem } from '../types/comment';

interface Props {
  problemRef: string | number;
  isAuthenticated: boolean;
}

function getErrorMessage(err: unknown, fallback: string): string {
  if (err instanceof Error && err.message.trim()) return err.message;
  return fallback;
}

function formatDateTime(iso: string): string {
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) ? iso : date.toLocaleString('vi-VN');
}

function CommentMarkdown({ content }: { content: string }) {
  return (
    <div className="space-y-2 text-sm leading-relaxed text-zinc-800 dark:text-zinc-100">
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        // Không dùng rehype-raw + bật rehypeSanitize để chặn hoàn toàn XSS
        rehypePlugins={[rehypeSanitize]}
        components={{
          a: ({ href, children }) => (
            <a
              href={href}
              target="_blank"
              rel="noopener noreferrer"
              className="text-blue-600 underline dark:text-blue-400"
            >
              {children}
            </a>
          ),
          pre: ({ children }) => (
            <pre className="overflow-x-auto rounded bg-zinc-900 p-2.5 text-xs text-zinc-100 [&_code]:bg-transparent [&_code]:p-0 [&_code]:text-inherit">
              {children}
            </pre>
          ),
          code: ({ children }) => (
            <code className="rounded bg-zinc-100 px-1 py-0.5 font-mono text-xs text-zinc-800 dark:bg-zinc-800 dark:text-zinc-100">
              {children}
            </code>
          ),
        }}
      >
        {content}
      </ReactMarkdown>
    </div>
  );
}

export default function ProblemCommentsSection({
  problemRef,
  isAuthenticated,
}: Props) {
  const [comments, setComments] = useState<CommentItem[]>([]);
  const [isLocked, setIsLocked] = useState(false);
  const [lockReason, setLockReason] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const [newContent, setNewContent] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const [replyingToId, setReplyingToId] = useState<number | null>(null);
  const [replyContent, setReplyContent] = useState('');

  const [editingId, setEditingId] = useState<number | null>(null);
  const [editContent, setEditContent] = useState('');

  const loadComments = useCallback(
    async (signal?: AbortSignal) => {
      setLoading(true);
      setError(null);
      try {
        const data = await fetchComments(problemRef, signal);
        if (signal?.aborted) return;
        setIsLocked(data.is_locked);
        setLockReason(data.lock_reason);
        setComments(data.comments);
      } catch (err) {
        if (signal?.aborted) return;
        setError(getErrorMessage(err, 'Không thể tải bình luận.'));
      } finally {
        if (!signal?.aborted) setLoading(false);
      }
    },
    [problemRef],
  );

  useEffect(() => {
    const controller = new AbortController();
    loadComments(controller.signal);
    return () => controller.abort();
  }, [loadComments]);

  const handleCreateRoot = async (e: FormEvent) => {
    e.preventDefault();
    const cleaned = newContent.trim();
    if (!cleaned) {
      setActionError('Nội dung bình luận không được để trống.');
      return;
    }
    setSubmitting(true);
    setActionError(null);
    try {
      await createComment(problemRef, { content: cleaned });
      setNewContent('');
      await loadComments();
    } catch (err) {
      setActionError(getErrorMessage(err, 'Đăng bình luận thất bại.'));
    } finally {
      setSubmitting(false);
    }
  };

  const handleCreateReply = async (parentId: number) => {
    const cleaned = replyContent.trim();
    if (!cleaned) {
      setActionError('Nội dung phản hồi không được để trống.');
      return;
    }
    setSubmitting(true);
    setActionError(null);
    try {
      await createComment(problemRef, { content: cleaned, parent_id: parentId });
      setReplyContent('');
      setReplyingToId(null);
      await loadComments();
    } catch (err) {
      setActionError(getErrorMessage(err, 'Gửi phản hồi thất bại.'));
    } finally {
      setSubmitting(false);
    }
  };

  const handleSaveEdit = async (commentId: number) => {
    const cleaned = editContent.trim();
    if (!cleaned) {
      setActionError('Nội dung bình luận không được để trống.');
      return;
    }
    setSubmitting(true);
    setActionError(null);
    try {
      await updateComment(problemRef, commentId, { content: cleaned });
      setEditingId(null);
      setEditContent('');
      await loadComments();
    } catch (err) {
      setActionError(getErrorMessage(err, 'Cập nhật bình luận thất bại.'));
    } finally {
      setSubmitting(false);
    }
  };

  const handleTogglePin = async (comment: CommentItem) => {
    setSubmitting(true);
    setActionError(null);
    try {
      await updateComment(problemRef, comment.id, {
        is_pinned: !comment.is_pinned,
      });
      await loadComments();
    } catch (err) {
      setActionError(getErrorMessage(err, 'Không thể thay đổi trạng thái ghim.'));
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async (comment: CommentItem) => {
    const msg =
      comment.parent_id === null && comment.replies.length > 0
        ? 'Xóa bình luận này sẽ xóa luôn tất cả phản hồi bên dưới. Bạn chắc chắn muốn xóa?'
        : 'Bạn chắc chắn muốn xóa bình luận này?';
    if (!window.confirm(msg)) return;

    setSubmitting(true);
    setActionError(null);
    try {
      await deleteComment(problemRef, comment.id);
      await loadComments();
    } catch (err) {
      setActionError(getErrorMessage(err, 'Xóa bình luận thất bại.'));
    } finally {
      setSubmitting(false);
    }
  };

  const renderCommentCard = (item: CommentItem, isReply = false) => {
    const isEditing = editingId === item.id;
    const isRoleMod = ['admin', 'setter', 'super_admin'].includes(
      item.author.role.toLowerCase(),
    );

    return (
      <div
        key={item.id}
        className={`rounded-lg border p-3.5 ${
          item.is_pinned
            ? 'border-amber-400 bg-amber-50/60 dark:border-amber-600 dark:bg-amber-950/25'
            : 'border-zinc-200 bg-white dark:border-zinc-700 dark:bg-zinc-900'
        }`}
      >
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-semibold text-zinc-900 dark:text-zinc-100">
              {item.author.username}
            </span>
            {isRoleMod && (
              <span className="rounded bg-blue-100 px-1.5 py-0.5 text-[11px] font-medium text-blue-700 dark:bg-blue-900/40 dark:text-blue-300">
                {item.author.role}
              </span>
            )}
            {item.is_pinned && (
              <span className="rounded bg-amber-200 px-1.5 py-0.5 text-[11px] font-semibold text-amber-900 dark:bg-amber-800 dark:text-amber-100">
                Đã ghim
              </span>
            )}
            <span className="text-zinc-500 dark:text-zinc-400">
              {formatDateTime(item.created_at)}
            </span>
            {item.updated_at !== item.created_at && (
              <span className="italic text-zinc-400">(đã chỉnh sửa)</span>
            )}
          </div>

          <div className="flex items-center gap-2">
            {!isReply && isAuthenticated && (
              <button
                type="button"
                onClick={() => {
                  setReplyingToId(replyingToId === item.id ? null : item.id);
                  setReplyContent('');
                }}
                className="text-blue-600 hover:underline dark:text-blue-400"
              >
                Trả lời
              </button>
            )}
            {item.can_pin && (
              <button
                type="button"
                disabled={submitting}
                onClick={() => handleTogglePin(item)}
                className="text-amber-700 hover:underline dark:text-amber-400"
              >
                {item.is_pinned ? 'Bỏ ghim' : 'Ghim'}
              </button>
            )}
            {item.can_edit && !isEditing && (
              <button
                type="button"
                onClick={() => {
                  setEditingId(item.id);
                  setEditContent(item.content);
                }}
                className="text-zinc-600 hover:underline dark:text-zinc-300"
              >
                Sửa
              </button>
            )}
            {item.can_delete && (
              <button
                type="button"
                disabled={submitting}
                onClick={() => handleDelete(item)}
                className="text-red-600 hover:underline dark:text-red-400"
              >
                Xóa
              </button>
            )}
          </div>
        </div>

        {isEditing ? (
          <div className="space-y-2">
            <textarea
              value={editContent}
              onChange={(e) => setEditContent(e.target.value)}
              rows={3}
              className="w-full rounded-md border border-zinc-300 bg-transparent p-2 text-sm dark:border-zinc-600"
            />
            <div className="flex gap-2">
              <button
                type="button"
                disabled={submitting}
                onClick={() => handleSaveEdit(item.id)}
                className="rounded-md bg-blue-600 px-3 py-1 text-xs font-medium text-white hover:bg-blue-700 disabled:opacity-60"
              >
                Lưu
              </button>
              <button
                type="button"
                onClick={() => {
                  setEditingId(null);
                  setEditContent('');
                }}
                className="rounded-md border border-zinc-300 px-3 py-1 text-xs dark:border-zinc-600"
              >
                Hủy
              </button>
            </div>
          </div>
        ) : (
          <CommentMarkdown content={item.content} />
        )}

        {!isReply && replyingToId === item.id && (
          <div className="mt-3 space-y-2 border-t border-zinc-200 pt-3 dark:border-zinc-700">
            <textarea
              value={replyContent}
              onChange={(e) => setReplyContent(e.target.value)}
              rows={2}
              placeholder={`Trả lời ${item.author.username}... (hỗ trợ Markdown cơ bản)`}
              className="w-full rounded-md border border-zinc-300 bg-transparent p-2 text-sm dark:border-zinc-600"
            />
            <div className="flex gap-2">
              <button
                type="button"
                disabled={submitting}
                onClick={() => handleCreateReply(item.id)}
                className="rounded-md bg-blue-600 px-3 py-1 text-xs font-medium text-white hover:bg-blue-700 disabled:opacity-60"
              >
                Gửi trả lời
              </button>
              <button
                type="button"
                onClick={() => setReplyingToId(null)}
                className="rounded-md border border-zinc-300 px-3 py-1 text-xs dark:border-zinc-600"
              >
                Hủy
              </button>
            </div>
          </div>
        )}

        {!isReply && item.replies.length > 0 && (
          <div className="mt-3 space-y-2 border-l-2 border-zinc-200 pl-4 dark:border-zinc-700">
            {item.replies.map((reply) => renderCommentCard(reply, true))}
          </div>
        )}
      </div>
    );
  };

  return (
    <section className="mt-8 space-y-4">
      <h2 className="text-lg font-semibold text-zinc-900 dark:text-zinc-100">
        Thảo luận &amp; Bình luận
      </h2>

      {loading ? (
        <p className="py-4 text-sm text-zinc-500">Đang tải bình luận...</p>
      ) : error ? (
        <p className="rounded-md border border-red-300 bg-red-50 p-3 text-sm text-red-700 dark:border-red-800 dark:bg-red-950/40 dark:text-red-300">
          {error}
        </p>
      ) : isLocked ? (
        <div className="rounded-lg border border-amber-300 bg-amber-50 p-4 text-sm text-amber-800 dark:border-amber-700 dark:bg-amber-950/30 dark:text-amber-200">
          {lockReason ||
            'Khu vực bình luận đang tạm khóa vì bài tập thuộc kỳ thi đang diễn ra.'}
        </div>
      ) : (
        <>
          {actionError && (
            <p className="rounded-md border border-red-300 bg-red-50 p-2.5 text-xs text-red-700 dark:border-red-800 dark:bg-red-950/40 dark:text-red-300">
              {actionError}
            </p>
          )}

          {isAuthenticated ? (
            <form onSubmit={handleCreateRoot} className="space-y-2">
              <textarea
                value={newContent}
                onChange={(e) => setNewContent(e.target.value)}
                rows={3}
                placeholder="Đặt câu hỏi hoặc chia sẻ gợi ý... (hỗ trợ **in đậm**, `code`, danh sách)"
                className="w-full rounded-md border border-zinc-300 bg-white p-3 text-sm dark:border-zinc-600 dark:bg-zinc-900"
              />
              <button
                type="submit"
                disabled={submitting}
                className="rounded-md bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-60"
              >
                {submitting ? 'Đang gửi...' : 'Đăng bình luận'}
              </button>
            </form>
          ) : (
            <div className="rounded-md border border-zinc-200 bg-zinc-50 p-3 text-sm text-zinc-600 dark:border-zinc-700 dark:bg-zinc-800/50 dark:text-zinc-300">
              Vui lòng{' '}
              <Link
                to="/login"
                className="font-medium text-blue-600 underline dark:text-blue-400"
              >
                đăng nhập
              </Link>{' '}
              để đặt câu hỏi hoặc trả lời bình luận.
            </div>
          )}

          {comments.length === 0 ? (
            <p className="py-4 text-sm text-zinc-500">
              Chưa có bình luận nào. Hãy là người đầu tiên đặt câu hỏi!
            </p>
          ) : (
            <div className="space-y-3">
              {comments.map((comment) => renderCommentCard(comment))}
            </div>
          )}
        </>
      )}
    </section>
  );
}