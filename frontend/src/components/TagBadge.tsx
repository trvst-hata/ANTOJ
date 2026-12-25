import type { Tag } from '../types/tag';

interface TagBadgeProps {
  tag: Tag;
  active?: boolean;
  onClick?: () => void;
}

export function TagBadge({ tag, active = false, onClick }: TagBadgeProps) {
  const baseClass =
    'inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium transition';
  const colorClass = active
    ? 'bg-blue-600 text-white'
    : 'bg-slate-100 text-slate-700 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-200';

  if (onClick) {
    return (
      <button
        type="button"
        onClick={onClick}
        className={`${baseClass} ${colorClass}`}
      >
        {tag.name}
      </button>
    );
  }

  return <span className={`${baseClass} ${colorClass}`}>{tag.name}</span>;
}