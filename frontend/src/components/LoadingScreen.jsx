import Icon from './icons';

// Branded full-screen loader used for boot, auth (sign in/out) and module
// transitions. Decorative layers are aria-hidden; the status text is announced
// politely so screen readers know work is in progress.
export default function LoadingScreen({
  title = 'Preparing your workspace',
  subtitle = 'Restoring your secure session…',
  eyebrow = 'DocAppointments',
}) {
  return (
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center overflow-hidden bg-slate-950 text-white"
      role="status"
      aria-live="polite"
      aria-busy="true"
    >
      <div className="absolute inset-0 bg-gradient-to-br from-brand-700 via-brand-900 to-slate-950" aria-hidden="true" />
      <div className="absolute inset-0 bg-auth-aurora opacity-80" aria-hidden="true" />
      <div className="absolute inset-0 bg-auth-grid opacity-30" aria-hidden="true" />
      <div
        className="pointer-events-none absolute -left-24 top-1/3 h-80 w-80 animate-float rounded-full bg-brand-400/20 blur-3xl motion-reduce:animate-none"
        aria-hidden="true"
      />
      <div
        className="pointer-events-none absolute -right-20 bottom-1/4 h-72 w-72 animate-float rounded-full bg-accent-400/20 blur-3xl [animation-delay:1.6s] motion-reduce:animate-none"
        aria-hidden="true"
      />

      <div className="relative flex w-full max-w-sm animate-fade-up flex-col items-center px-6 text-center motion-reduce:animate-none">
        <div className="relative">
          <span className="absolute inset-0 rounded-[1.4rem] bg-brand-400/30 blur-xl" aria-hidden="true" />
          <span
            className="absolute inset-0 animate-pulse-ring rounded-[1.4rem] border border-white/25 motion-reduce:animate-none"
            aria-hidden="true"
          />
          <span className="relative flex h-16 w-16 items-center justify-center rounded-[1.4rem] bg-gradient-to-br from-brand-400 to-accent-400 text-slate-950 shadow-2xl">
            <svg
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.4"
              strokeLinecap="round"
              className="h-8 w-8"
              aria-hidden="true"
            >
              <path d="M12 4v16M4 12h16" />
            </svg>
          </span>
        </div>

        <p className="mt-6 text-lg font-semibold tracking-tight text-white">{eyebrow}</p>
        <p className="mt-1 text-[11px] font-semibold uppercase tracking-[0.24em] text-brand-200/80">
          {title}
        </p>
        {subtitle ? (
          <p className="mt-3 max-w-xs text-sm leading-6 text-slate-300">{subtitle}</p>
        ) : null}

        <div className="mt-7 h-1.5 w-48 overflow-hidden rounded-full bg-white/10" aria-hidden="true">
          <div className="h-full w-1/2 animate-progress-slide rounded-full bg-gradient-to-r from-brand-400 to-accent-400 motion-reduce:animate-none" />
        </div>

        <div className="mt-4 flex items-center gap-1.5" aria-hidden="true">
          {[0, 1, 2].map((dot) => (
            <span
              key={dot}
              className="h-1.5 w-1.5 animate-bounce rounded-full bg-white/60 motion-reduce:animate-none"
              style={{ animationDelay: `${dot * 0.15}s` }}
            />
          ))}
        </div>

        <div className="mt-7 inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/5 px-3 py-1 text-[10px] font-medium text-slate-300">
          <Icon name="shield" className="h-3 w-3 text-emerald-300" />
          Encrypted session · Private by design
        </div>
      </div>
    </div>
  );
}
