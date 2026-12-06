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
  `rounded-full px-3.5 py-2 text-sm font-medium transition ${
    isActive ? 'bg-slate-100 text-slate-950' : 'text-slate-600 hover:bg-slate-100 hover:text-slate-950'
  }`;

function FooterColumn({ title, links }) {
  return (
    <div>
      <p className="text-xs font-semibold uppercase tracking-[0.18em] text-slate-400">{title}</p>
      <ul className="mt-4 space-y-2.5 text-sm">
        {links.map((link) => (
          <li key={link.to}>
            <Link to={link.to} className="text-slate-600 transition hover:text-brand-700">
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
    <div className="flex min-h-screen flex-col bg-white">
      <header className="sticky top-0 z-40 border-b border-slate-200/70 bg-white/80 backdrop-blur-xl">
        <div className="mx-auto flex max-w-7xl items-center gap-4 px-4 py-3.5 sm:px-6 lg:px-8">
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
                  className="rounded-full px-3.5 py-2 text-sm font-medium text-brand-700 transition hover:bg-brand-50"
                >
                  Dashboard
                </Link>
                <button
                  type="button"
                  onClick={handleLogout}
                  className="rounded-full border border-slate-200 px-3.5 py-2 text-sm font-medium text-slate-700 transition hover:bg-slate-50"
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
                  className="rounded-full bg-slate-950 px-4 py-2 text-sm font-semibold text-white shadow-sm transition hover:bg-slate-800"
                >
                  Register
                </Link>
              </>
            )}
          </div>
        </div>

        <div className="border-t border-slate-100 md:hidden">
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

      <footer className="border-t border-slate-200 bg-slate-50">
        <div className="mx-auto grid max-w-7xl gap-10 px-4 py-12 sm:px-6 lg:grid-cols-[1.6fr_1fr_1fr_1fr] lg:px-8">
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

        <div className="border-t border-slate-200">
          <div className="mx-auto flex max-w-7xl flex-col gap-2 px-4 py-5 text-xs text-slate-500 sm:flex-row sm:items-center sm:justify-between sm:px-6 lg:px-8">
            <p>© {new Date().getFullYear()} DocAppointments. All rights reserved.</p>
            <p>Care, simplified.</p>
          </div>
        </div>
      </footer>
    </div>
  );
}
