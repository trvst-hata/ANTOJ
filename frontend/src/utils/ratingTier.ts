import type { RatingTierName } from '@/types/rating';

export interface RatingTierMeta {
  name: RatingTierName;
  range: string;
  hex: string;
  textClass: string;
  badgeClass: string;
}

export const RATING_TIERS: RatingTierMeta[] = [
  {
    name: 'Unrated',
    range: '0 (Chưa thi)',
    hex: '#94a3b8',
    textClass: 'text-slate-500',
    badgeClass: 'border-slate-200 bg-slate-50 text-slate-500',
  },
  {
    name: 'Newbie',
    range: '1 – 1199',
    hex: '#64748b',
    textClass: 'text-slate-500',
    badgeClass: 'border-slate-200 bg-slate-100 text-slate-600',
  },
  {
    name: 'Pupil',
    range: '1200 – 1399',
    hex: '#16a34a',
    textClass: 'text-green-600',
    badgeClass: 'border-green-200 bg-green-50 text-green-700',
  },
  {
    name: 'Specialist',
    range: '1400 – 1599',
    hex: '#0891b2',
    textClass: 'text-cyan-600',
    badgeClass: 'border-cyan-200 bg-cyan-50 text-cyan-700',
  },
  {
    name: 'Expert',
    range: '1600 – 1899',
    hex: '#2563eb',
    textClass: 'text-blue-600',
    badgeClass: 'border-blue-200 bg-blue-50 text-blue-700',
  },
  {
    name: 'Candidate Master',
    range: '1900 – 2099',
    hex: '#9333ea',
    textClass: 'text-purple-600',
    badgeClass: 'border-purple-200 bg-purple-50 text-purple-700',
  },
  {
    name: 'Master',
    range: '2100 – 2399',
    hex: '#ea580c',
    textClass: 'text-orange-600',
    badgeClass: 'border-orange-200 bg-orange-50 text-orange-700',
  },
  {
    name: 'Grandmaster',
    range: '≥ 2400',
    hex: '#dc2626',
    textClass: 'text-red-600',
    badgeClass: 'border-red-200 bg-red-50 text-red-700',
  },
];

const DEFAULT_TIER: RatingTierMeta = RATING_TIERS[0]!;

export function getRatingTierMeta(rating: number): RatingTierMeta {
  if (rating <= 0) return RATING_TIERS[0]!;
  if (rating < 1200) return RATING_TIERS[1]!;
  if (rating < 1400) return RATING_TIERS[2]!;
  if (rating < 1600) return RATING_TIERS[3]!;
  if (rating < 1900) return RATING_TIERS[4]!;
  if (rating < 2100) return RATING_TIERS[5]!;
  if (rating < 2400) return RATING_TIERS[6]!;
  return RATING_TIERS[7] ?? DEFAULT_TIER;
}
