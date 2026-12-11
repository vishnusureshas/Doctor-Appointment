import { Link } from 'react-router-dom';
import Brand from './Brand';
import Icon from './icons';
import careTeam from '../assets/care-team.jpeg';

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
    <section className="min-h-screen bg-white lg:grid lg:h-screen lg:grid-cols-2 lg:overflow-hidden">
      {/* Left: form */}
      <div className="flex min-h-screen flex-col bg-gradient-to-b from-white to-slate-50/60 px-5 py-6 sm:px-8 lg:h-full lg:min-h-0 lg:overflow-y-auto lg:px-12 xl:px-16">
        <header className="flex shrink-0 items-center justify-between gap-4">
          <Brand compact />
          <Link
            to="/"
            className="inline-flex items-center gap-1.5 rounded-full px-2 py-1 text-sm font-medium text-slate-500 transition hover:bg-slate-100 hover:text-slate-950 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/40 focus-visible:ring-offset-2"
          >
            <Icon name="arrowLeft" className="h-4 w-4" />
            Home
          </Link>
        </header>

        <div className="flex flex-1 items-center py-6 sm:py-8">
          <div className="mx-auto w-full max-w-md">
            {eyebrow ? (
              <p className="text-xs font-semibold uppercase tracking-[0.2em] text-brand-600">{eyebrow}</p>
            ) : null}
            <h1 className="mt-2 text-balance text-3xl font-semibold tracking-tight text-slate-950 sm:text-4xl">
              {title}
            </h1>
            {subtitle ? <p className="mt-2 text-pretty text-sm leading-6 text-slate-500">{subtitle}</p> : null}

            <div className="mt-6">{children}</div>

            {footer ? <div className="mt-5 text-sm text-slate-500">{footer}</div> : null}
          </div>
        </div>

        <p className="shrink-0 text-center text-[11px] text-slate-400 lg:text-left">
          © {new Date().getFullYear()} DocAppointments. Care, simplified.
        </p>
      </div>

      {/* Right: visual */}
      <aside className="relative hidden overflow-hidden bg-slate-950 lg:block">
        <img
          src={careTeam}
          alt="Two verified doctors smiling"
          className="absolute inset-0 h-full w-full object-cover object-[50%_28%]"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-slate-950 via-slate-950/60 to-slate-950/10" />
        <div className="absolute inset-0 bg-auth-grid opacity-20" />

        <div className="relative flex h-full flex-col justify-between p-10 xl:p-12">
          <div className="flex items-center justify-between gap-4">
            <span className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/10 px-3 py-1 text-xs font-medium text-white/85 backdrop-blur">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
              Trusted care
            </span>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/10 px-3 py-1 text-xs font-medium text-white/85 backdrop-blur">
              <Icon name="shield" className="h-3.5 w-3.5" />
              Verified doctors
            </span>
          </div>

          <div>
            <h2 className="max-w-sm text-balance text-3xl font-semibold tracking-tight text-white xl:text-4xl">
              {asideTitle}
            </h2>
            <p className="mt-4 max-w-md text-pretty text-sm leading-7 text-slate-300">{asideDescription}</p>

            <ul className="mt-6 space-y-3.5">
              {asidePoints.map((point) => (
                <li key={point} className="flex items-start gap-3 text-sm text-slate-200">
                  <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-emerald-400/15 text-emerald-300">
                    <Icon name="check" className="h-3.5 w-3.5" />
                  </span>
                  {point}
                </li>
              ))}
            </ul>

            <div className="mt-7 rounded-3xl border border-white/10 bg-white/[0.07] p-5 backdrop-blur">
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
          </div>
        </div>
      </aside>
    </section>
  );
}
