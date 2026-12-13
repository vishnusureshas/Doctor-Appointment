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
    <section className="relative min-h-[100dvh] bg-white lg:grid lg:h-[100dvh] lg:min-h-0 lg:grid-cols-2 lg:overflow-hidden">
      {/* Left: form */}
      <div className="relative flex min-h-[100dvh] flex-col overflow-hidden bg-gradient-to-b from-white via-white to-slate-50/80 px-5 py-5 sm:px-8 lg:h-full lg:min-h-0 lg:px-10 lg:py-6 xl:px-16">
        <div className="pointer-events-none absolute -left-24 -top-24 h-72 w-72 rounded-full bg-brand-100/70 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-24 -right-20 h-64 w-64 rounded-full bg-accent-100/60 blur-3xl" />

        <header className="relative flex shrink-0 items-center justify-between gap-4">
          <Brand compact />
          <Link
            to="/"
            className="inline-flex items-center gap-1.5 rounded-full px-2 py-1 text-sm font-medium text-slate-500 transition hover:bg-slate-100 hover:text-slate-950 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/40 focus-visible:ring-offset-2"
          >
            <Icon name="arrowLeft" className="h-4 w-4" />
            Home
          </Link>
        </header>

        <div className="relative flex flex-1 items-center py-6 lg:py-2">
          <div className="mx-auto w-full max-w-[27rem] animate-fade-up">
            {eyebrow ? (
              <span className="inline-flex items-center gap-2 rounded-full border border-brand-100 bg-brand-50/80 px-3 py-1 text-[10px] font-semibold uppercase tracking-[0.18em] text-brand-700">
                <Icon name="sparkles" className="h-3.5 w-3.5" />
                {eyebrow}
              </span>
            ) : null}
            <h1 className="mt-3 text-balance text-[1.85rem] font-semibold leading-[1.12] tracking-[-0.03em] text-slate-950 sm:text-[2.15rem]">
              {title}
            </h1>
            {subtitle ? (
              <p className="mt-2 max-w-md text-pretty text-sm leading-5 text-slate-500">{subtitle}</p>
            ) : null}

            <div className="mt-5 rounded-[1.5rem] border border-slate-200/70 bg-white/[0.85] p-4 shadow-soft backdrop-blur sm:p-6">
              {children}
            </div>

            {footer ? <div className="mt-4 text-center text-sm text-slate-500">{footer}</div> : null}

            <div className="mt-4 flex flex-wrap items-center justify-center gap-x-4 gap-y-1.5 text-[10px] font-medium text-slate-400">
              <span className="inline-flex items-center gap-1.5">
                <Icon name="shield" className="h-3 w-3" />
                Verified doctors
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Icon name="lock" className="h-3 w-3" />
                Encrypted sessions
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Icon name="clock" className="h-3 w-3" />
                Same-day care
              </span>
            </div>
          </div>
        </div>

        <p className="relative shrink-0 text-center text-[10px] text-slate-400 lg:text-left">
          © {new Date().getFullYear()} DocAppointments. Care, simplified.
        </p>
      </div>

      {/* Right: branded care panel */}
      <aside className="relative hidden overflow-hidden bg-slate-950 lg:block">
        <div className="absolute inset-0 bg-gradient-to-br from-brand-700 via-brand-900 to-slate-950" />
        <div className="absolute inset-0 bg-auth-aurora" />
        <div className="absolute inset-0 bg-auth-grid opacity-40" />
        <div className="absolute -right-20 top-1/4 h-72 w-72 rounded-full bg-accent-400/20 blur-3xl" />
        <div className="absolute -left-16 -bottom-16 h-72 w-72 rounded-full bg-brand-400/25 blur-3xl" />

        <div className="relative flex h-full flex-col justify-between gap-6 p-8 xl:p-12">
          <div className="flex items-center justify-between gap-4">
            <span className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/10 px-3 py-1 text-xs font-medium text-white/[0.85] backdrop-blur">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
              Verified care network
            </span>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/10 px-3 py-1 text-xs font-medium text-white/[0.85] backdrop-blur">
              <Icon name="lock" className="h-3.5 w-3.5" />
              Private by design
            </span>
          </div>

          <div className="max-w-lg">
            <span className="inline-flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.2em] text-brand-200/80">
              <span className="h-px w-6 bg-brand-200/50" />
              Care, connected
            </span>
            <h2 className="mt-3 text-balance text-3xl font-semibold leading-[1.1] tracking-[-0.03em] text-white xl:text-[2.4rem]">
              {asideTitle}
            </h2>
            <p className="mt-3 max-w-md text-pretty text-sm leading-6 text-slate-300">
              {asideDescription}
            </p>

            <ul className="mt-6 space-y-2">
              {asidePoints.map((point) => (
                <li
                  key={point}
                  className="flex items-center gap-3 rounded-2xl border border-white/10 bg-white/[0.06] px-3.5 py-2.5 backdrop-blur transition hover:border-white/20 hover:bg-white/[0.09]"
                >
                  <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-emerald-400/15 text-emerald-300">
                    <Icon name="check" className="h-3.5 w-3.5" />
                  </span>
                  <span className="text-sm text-slate-100/90">{point}</span>
                  <Icon name="arrowRight" className="ml-auto h-4 w-4 shrink-0 text-white/[0.35]" />
                </li>
              ))}
            </ul>
          </div>

          <div>
            <div className="rounded-3xl border border-white/[0.12] bg-white/[0.07] p-3.5 backdrop-blur">
              <div className="flex items-center justify-between gap-3">
                <span className="inline-flex items-center gap-2 text-xs font-semibold text-white">
                  <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-white/10 text-brand-200">
                    <Icon name="calendar" className="h-4 w-4" />
                  </span>
                  Booking made simple
                </span>
                <span className="rounded-full bg-emerald-400/15 px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wide text-emerald-300">
                  Live
                </span>
              </div>

              <div className="mt-3 flex items-center gap-3 rounded-2xl bg-white/[0.06] p-2.5">
                <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-brand-400 to-accent-400 text-xs font-bold text-slate-950">
                  DR
                </span>
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold text-white">Your care team</p>
                  <p className="truncate text-[11px] text-slate-400">In-person · Video · Phone</p>
                </div>
                <span className="ml-auto flex h-8 w-8 items-center justify-center rounded-lg border border-white/10 bg-white/5 text-brand-200">
                  <Icon name="video" className="h-4 w-4" />
                </span>
              </div>

              <div className="mt-3 flex items-center gap-1.5">
                {['Search', 'Book', 'Consult'].map((step, index) => (
                  <div key={step} className="flex flex-1 items-center gap-1.5">
                    <span className="flex flex-1 items-center gap-1.5 rounded-lg bg-white/[0.06] px-2 py-1.5 text-[10px] font-medium text-white/70">
                      <span className="flex h-4 w-4 items-center justify-center rounded-full bg-emerald-400/20 text-[9px] font-bold text-emerald-300">
                        {index + 1}
                      </span>
                      {step}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            <p className="mt-3 inline-flex items-center gap-2 text-[11px] leading-5 text-slate-400">
              <Icon name="shield" className="h-3.5 w-3.5 text-emerald-300" />
              Encrypted sessions and controlled access keep your health information private.
            </p>
          </div>
        </div>
      </aside>
    </section>
  );
}
