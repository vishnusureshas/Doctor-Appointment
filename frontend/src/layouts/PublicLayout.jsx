import { Link, NavLink, Outlet, useNavigate } from 'react-router-dom';
import { useDispatch, useSelector } from 'react-redux';
import Brand from '../components/Brand';
import { useLogoutMutation } from '../api/authApi';
import { clearSession } from '../features/auth/authSlice';
import { ROLE_HOME } from '../features/auth/roleHome';
import { clearSessionHint } from '../utils/sessionHint';

const NAV_LINKS = [
  { to: '/', label: 'Home', end: true },
  { to: '/doctors', label: 'Doctors' },
  { to: '/clinics', label: 'Clinics' },
];

const navClasses = ({ isActive }) =>
  `rounded-full px-4 py-2 text-sm font-semibold transition duration-300 ${
    isActive
      ? 'bg-gradient-to-r from-brand-50 via-sky-50 to-teal-50 text-brand-700 shadow-[inset_0_1px_0_rgba(255,255,255,0.9),0_10px_24px_-18px_rgba(37,99,235,0.55)] ring-1 ring-brand-100/80'
      : 'text-slate-600 hover:bg-white/80 hover:text-slate-950'
  }`;

function FooterColumn({ title, links }) {
  return (
    <div>
      <p className="text-xs font-semibold uppercase tracking-[0.18em] text-slate-400">{title}</p>
      <ul className="mt-4 space-y-2.5 text-sm">
        {links.map((link) => (
          <li key={link.to}>
            <Link
              to={link.to}
              className="inline-flex items-center text-slate-600 transition duration-300 hover:translate-x-0.5 hover:text-brand-700"
            >
              {link.label}
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}

export default function PublicLayout() {
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const status = useSelector((s) => s.auth.status);
  const user = useSelector((s) => s.auth.user);
  const [logout] = useLogoutMutation();

  const handleLogout = () => {
    void logout();
    dispatch(clearSession());
    clearSessionHint();
    navigate('/login', { replace: true });
  };

  return (
    <div className="flex min-h-screen flex-col bg-[#f7fbff] font-sans">
      <header className="sticky top-0 z-40 border-b border-white/80 bg-white/70 shadow-[0_18px_50px_-36px_rgba(30,64,175,0.45)] backdrop-blur-2xl">
        <div className="pointer-events-none absolute inset-x-0 bottom-0 h-px bg-gradient-to-r from-transparent via-brand-300/60 to-transparent" />
        <div className="relative mx-auto flex max-w-7xl items-center gap-4 px-4 py-3 sm:px-6 lg:px-8">
          <Brand compact />

          <nav className="hidden items-center gap-1 md:flex">
            {NAV_LINKS.map((link) => (
              <NavLink key={link.to} to={link.to} end={link.end} className={navClasses}>
                {link.label}
              </NavLink>
            ))}
          </nav>

          <div className="ml-auto flex items-center gap-1.5 sm:gap-2">
            {status === 'authenticated' && user ? (
              <>
                <Link
                  to={ROLE_HOME[user.role] ?? '/'}
                  className="rounded-full px-4 py-2 text-sm font-semibold text-brand-700 transition duration-300 hover:bg-white/80 hover:shadow-sm"
                >
                  Dashboard
                </Link>
                <button
                  type="button"
                  onClick={handleLogout}
                  className="rounded-full border border-white/90 bg-white/60 px-4 py-2 text-sm font-semibold text-slate-700 shadow-sm backdrop-blur transition duration-300 hover:-translate-y-0.5 hover:bg-white hover:text-slate-950"
                >
                  Logout
                </button>
              </>
            ) : (
              <>
                <NavLink to="/login" className={navClasses}>
                  Login
                </NavLink>
                <Link
                  to="/register"
                  className="rounded-full bg-gradient-to-r from-brand-600 via-brand-500 to-teal-500 px-5 py-2 text-sm font-bold text-white shadow-[0_16px_34px_-16px_rgba(37,99,235,0.7)] ring-1 ring-white/40 transition duration-300 hover:-translate-y-0.5 hover:shadow-[0_20px_40px_-16px_rgba(37,99,235,0.75)]"
                >
                  Register
                </Link>
              </>
            )}
          </div>
        </div>

        <div className="relative border-t border-white/70 md:hidden">
          <nav className="mx-auto flex max-w-7xl items-center gap-1 overflow-x-auto px-4 py-2">
            {NAV_LINKS.map((link) => (
              <NavLink key={link.to} to={link.to} end={link.end} className={navClasses}>
                {link.label}
              </NavLink>
            ))}
          </nav>
        </div>
      </header>

      <main className="flex-1">
        <Outlet />
      </main>

      <footer className="relative border-t border-white/80 bg-gradient-to-b from-white via-[#f7fbff] to-[#eef8ff]">
        <div className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-brand-300/50 to-transparent" />
        <div className="mx-auto grid max-w-7xl gap-12 px-4 py-16 sm:px-6 lg:grid-cols-[1.6fr_1fr_1fr_1fr] lg:px-8">
          <div>
            <Brand compact />
            <p className="mt-4 max-w-xs text-sm leading-6 text-slate-500">
              Verified specialists, simple booking, and care that fits your life.
            </p>
          </div>

          <FooterColumn title="Explore" links={NAV_LINKS} />
          <FooterColumn
            title="Account"
            links={[
              { to: '/login', label: 'Sign in' },
              { to: '/register', label: 'Create account' },
              { to: '/forgot-password', label: 'Reset password' },
            ]}
          />
          <FooterColumn
            title="Support"
            links={[
              { to: '/doctors', label: 'Find a doctor' },
              { to: '/clinics', label: 'Find a clinic' },
              { to: '/register', label: 'Join as a doctor' },
            ]}
          />
        </div>

        <div className="border-t border-white/80 bg-white/40">
          <div className="mx-auto flex max-w-7xl flex-col gap-2 px-4 py-5 text-xs text-slate-500 sm:flex-row sm:items-center sm:justify-between sm:px-6 lg:px-8">
            <p>© {new Date().getFullYear()} DocAppointments. All rights reserved.</p>
            <p>Care, simplified.</p>
          </div>
        </div>
      </footer>
    </div>
  );
}
