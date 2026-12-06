import { Link } from 'react-router-dom';

// 403 page (guards redirect here — plan §5.2) and 404 fallback.
export default function Forbidden() {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center gap-3 bg-surface-muted text-center">
      <p className="text-4xl font-bold text-brand-600">403</p>
      <p className="text-slate-600">You don&apos;t have permission to view this page.</p>
      <Link to="/" className="text-sm text-brand-600 hover:underline">
        Back to home
      </Link>
    </div>
  );
}
