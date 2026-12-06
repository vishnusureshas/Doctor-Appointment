import { Link } from 'react-router-dom';
import Brand from './Brand';
import Icon from './icons';

const DEFAULT_POINTS = [
  'Book verified specialists in minutes',
  'Consult in person, by video, or by phone',
  'Keep prescriptions and records in one place',
];

export default function AuthSplitLayout({
  eyebrow,
  title,
  subtitle,
  children,
  footer,
  asideTitle = 'Care that fits your life.',
  asideDescription = 'Everything you need to find the right doctor and manage your care, in one secure place.',
  asidePoints = DEFAULT_POINTS,
}) {
  return (
    <section className="relative overflow-hidden bg-slate-50 px-4 py-8 sm:px-6 lg:px-8 lg:py-12">
      <div className="pointer-events-none absolute -left-28 top-20 h-80 w-80 rounded-full bg-brand-200/40 blur-3xl" />
      <div className="pointer-events-none absolute -right-24 bottom-0 h-96 w-96 rounded-full bg-accent-100/70 blur-3xl" />

      <div className="relative mx-auto grid max-w-6xl overflow-hidden rounded-4xl border border-slate-200/80 bg-white shadow-soft lg:grid-cols-[1.02fr_0.98fr]">
        <div className="flex flex-col justify-center px-5 py-8 sm:px-10 lg:px-12 lg:py-12">
          <div className="flex items-center justify-between gap-4">
            <Brand compact />
            <Link
              to="/"
              className="inline-flex items-center gap-1.5 rounded-full px-2 py-1 text-sm font-medium text-slate-500 transition hover:bg-slate-100 hover:text-slate-950"
            >
              <Icon name="arrowLeft" className="h-4 w-4" />
              Home
            </Link>
          </div>

          <div className="mt-8 max-w-md">
            {eyebrow ? (
              <p className="text-xs font-semibold uppercase tracking-[0.2em] text-brand-600">{eyebrow}</p>
            ) : null}
            <h1 className="mt-3 text-3xl font-semibold tracking-tight text-slate-950 sm:text-4xl">{title}</h1>
            {subtitle ? <p className="mt-3 text-sm leading-6 text-slate-500">{subtitle}</p> : null}
          </div>

          <div className="mt-8 max-w-md">{children}</div>

          {footer ? <div className="mt-6 max-w-md text-sm text-slate-500">{footer}</div> : null}
        </div>

        <aside className="relative hidden overflow-hidden bg-slate-950 p-10 text-white lg:flex lg:flex-col lg:justify-between">
          <div className="absolute inset-0 bg-[radial-gradient(circle_at_top_right,_rgba(47,111,237,0.38),_transparent_55%),radial-gradient(circle_at_bottom_left,_rgba(16,185,129,0.24),_transparent_48%)]" />
          <div className="absolute inset-0 bg-auth-grid opacity-40" />

          <div className="relative">
            <span className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/10 px-3 py-1 text-xs font-medium text-white/80 backdrop-blur">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
              Trusted care
            </span>
            <h2 className="mt-6 max-w-sm text-3xl font-semibold tracking-tight">{asideTitle}</h2>
            <p className="mt-4 max-w-md text-sm leading-7 text-slate-300">{asideDescription}</p>

            <ul className="mt-8 space-y-4">
              {asidePoints.map((point) => (
                <li key={point} className="flex items-start gap-3 text-sm text-slate-200">
                  <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-emerald-400/15 text-emerald-300">
                    <Icon name="check" className="h-3.5 w-3.5" />
                  </span>
                  {point}
                </li>
              ))}
            </ul>
          </div>

          <div className="relative mt-12 rounded-3xl border border-white/10 bg-white/[0.06] p-6 backdrop-blur">
            <div className="flex items-start gap-3">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-white/10 text-emerald-300">
                <Icon name="lock" className="h-5 w-5" />
              </span>
              <div>
                <p className="text-sm font-semibold text-white">Your privacy comes first</p>
                <p className="mt-1 text-xs leading-5 text-slate-400">
                  Encrypted sessions and controlled access keep your health information private.
                </p>
              </div>
            </div>
          </div>
        </aside>
      </div>
    </section>
  );
}
