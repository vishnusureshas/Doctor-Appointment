import { Link, NavLink, Outlet, useNavigate } from 'react-router-dom';
import { useDispatch, useSelector } from 'react-redux';
import { useLogoutMutation } from '../api/authApi';
import { clearSession } from '../features/auth/authSlice';
import { ROLE_HOME } from '../features/auth/roleHome';
import { clearSessionHint } from '../utils/sessionHint';

// Public shell (plan §5.2): Home, Doctors, login/register or role home + logout.
export default function PublicLayout() {
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const status = useSelector((s) => s.auth.status);
  const user = useSelector((s) => s.auth.user);
  const [logout] = useLogoutMutation();

  const handleLogout = () => {
    // Local-first: redirect immediately; the cookie revocation is best-effort.
    void logout();
    dispatch(clearSession());
    clearSessionHint();
    navigate('/login', { replace: true });
  };

  return (
    <div className="flex min-h-screen flex-col bg-white">
      <header className="border-b border-surface-border">
        <div className="mx-auto flex max-w-6xl items-center gap-6 px-4 py-3">
          <Link to="/" className="font-semibold text-brand-600">
            DocAppointments
          </Link>
          <nav className="flex items-center gap-4 text-sm">
            <NavLink to="/" end className="text-slate-600 hover:text-brand-600">
              Home
            </NavLink>
            <NavLink to="/doctors" className="text-slate-600 hover:text-brand-600">
              Doctors
            </NavLink>
            <NavLink to="/clinics" className="text-slate-600 hover:text-brand-600">
              Clinics
            </NavLink>
          </nav>
          <div className="ml-auto flex items-center gap-3 text-sm">
            {status === 'authenticated' && user ? (
              <>
                <Link to={ROLE_HOME[user.role] ?? '/'} className="text-brand-600 hover:underline">
                  Dashboard
                </Link>
                <button
                  type="button"
                  onClick={handleLogout}
                  className="rounded-md border border-surface-border px-3 py-1.5 text-slate-700 hover:bg-surface-muted"
                >
                  Logout
                </button>
              </>
            ) : (
              <>
                <NavLink to="/login" className="text-slate-600 hover:text-brand-600">
                  Login
                </NavLink>
                <Link
                  to="/register"
                  className="rounded-md bg-brand-600 px-3 py-1.5 font-medium text-white hover:bg-brand-700"
                >
                  Register
                </Link>
              </>
            )}
          </div>
        </div>
      </header>

      <main className="flex-1">
        <Outlet />
      </main>

      <footer className="border-t border-surface-border py-6 text-center text-sm text-slate-500">
        © {new Date().getFullYear()} Doctor Appointments
      </footer>
    </div>
  );
}
