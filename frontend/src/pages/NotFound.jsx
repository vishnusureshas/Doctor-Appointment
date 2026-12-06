import { Link } from 'react-router-dom';

export default function NotFound() {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center gap-3 bg-surface-muted text-center">
      <p className="text-4xl font-bold text-brand-600">404</p>
      <p className="text-slate-600">This page does not exist.</p>
      <Link to="/" className="text-sm text-brand-600 hover:underline">
        Back to home
      </Link>
    </div>
  );
}
