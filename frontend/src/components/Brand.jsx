import { Link } from 'react-router-dom';
import Icon from './icons';

export default function Brand({ className = '', compact = false }) {
  return (
    <Link to="/" className={`group inline-flex items-center gap-2.5 ${className}`}>
      <span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-gradient-to-br from-brand-500 to-accent-500 text-white shadow-lg shadow-brand-500/20 transition group-hover:scale-105">
        <Icon name="plus" className="h-5 w-5" />
      </span>
      <span className="flex flex-col leading-none">
        <span className="text-base font-semibold tracking-tight text-slate-950">DocAppointments</span>
        {compact ? null : (
          <span className="mt-1 text-[10px] font-medium uppercase tracking-[0.2em] text-slate-400">
            Care, simplified
          </span>
        )}
      </span>
    </Link>
  );
}
