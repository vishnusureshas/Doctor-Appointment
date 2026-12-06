import { formatRating } from '../utils/format';

export default function Rating({ value = 0, count, className = '' }) {
  const rating = Number(value) || 0;
  return (
    <span
      className={`inline-flex items-center gap-1 text-sm text-slate-600 ${className}`}
      aria-label={`Rated ${formatRating(rating)} out of 5${count != null ? ` from ${count} reviews` : ''}`}
    >
      <span aria-hidden="true" className="text-amber-500">
        ★
      </span>
      <span className="font-medium text-slate-800">{formatRating(rating)}</span>
      {count != null ? <span className="text-slate-500">({count})</span> : null}
    </span>
  );
}
