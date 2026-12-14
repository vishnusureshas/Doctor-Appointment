import { useEffect, useMemo } from 'react';
import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import { useDispatch, useSelector } from 'react-redux';
import { useLogoutMutation } from '../api/authApi';
import {
  useListNotificationsQuery,
  useRegisterDeviceTokenMutation,
  useUnregisterDeviceTokenMutation,
} from '../api/notificationsApi';
import { clearSession } from '../features/auth/authSlice';
import { ROLE_HOME } from '../features/auth/roleHome';
import { closeSidebar, toggleSidebar } from '../features/ui/uiSlice';
import { clearSessionHint } from '../utils/sessionHint';
import { getDeviceToken } from '../utils/deviceToken';

// Shared authenticated shell (plan §5): sidebar nav + header + <Outlet/>.
// Nav items mirror doc §43/§44/§45; hidden items are cosmetic only (§111).
export default function AppShell({ title, nav }) {
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const user = useSelector((s) => s.auth.user);
  const sidebarOpen = useSelector((s) => s.ui.sidebarOpen);
  const [logout] = useLogoutMutation();
  const [registerDeviceToken] = useRegisterDeviceTokenMutation();
  const [unregisterDeviceToken] = useUnregisterDeviceTokenMutation();
  const deviceToken = useMemo(() => getDeviceToken(), []);
  const { data: notifications } = useListNotificationsQuery(
    { unread: true, limit: 1 },
    { skip: !user, pollingInterval: 30_000 },
  );
  const unreadCount = notifications?.pagination?.total ?? 0;

  // Register this browser for push delivery once a user is signed in. Best
  // effort: push is optional and must never block the UI.
  useEffect(() => {
    if (!user || !deviceToken) return;
    registerDeviceToken({ token: deviceToken, platform: 'WEB' })
      .unwrap()
      .catch(() => undefined);
  }, [user, deviceToken, registerDeviceToken]);

  const handleLogout = () => {
    if (deviceToken) {
      unregisterDeviceToken({ token: deviceToken })
        .unwrap()
        .catch(() => undefined);
    }
    // Local-first: never let a slow/failed server call keep the user on the
    // dashboard. The request still runs best-effort to revoke the cookie.
    void logout();
    dispatch(clearSession());
    clearSessionHint();
    navigate('/login', { replace: true });
  };

  return (
    <div className="min-h-screen bg-surface-muted">
      <header className="sticky top-0 z-20 flex items-center gap-3 border-b border-surface-border bg-white px-4 py-3">
        <button
          type="button"
          className="rounded p-2 text-slate-600 hover:bg-surface-muted md:hidden"
          onClick={() => dispatch(toggleSidebar())}
          aria-label="Toggle navigation"
        >
          ☰
        </button>
        <NavLink to={ROLE_HOME[user?.role] ?? '/'} className="font-semibold text-brand-600">
          {title}
        </NavLink>
        <div className="ml-auto flex items-center gap-3 text-sm">
          <NavLink
            to={`${ROLE_HOME[user?.role] ?? '/'}/notifications`}
            className="relative text-slate-600 hover:text-brand-600"
          >
            Notifications
            {unreadCount > 0 ? (
              <span className="ml-1 inline-flex min-w-[1.25rem] items-center justify-center rounded-full bg-brand-600 px-1.5 text-xs font-medium text-white">
                {unreadCount > 99 ? '99+' : unreadCount}
              </span>
            ) : null}
          </NavLink>
          <span className="hidden text-slate-500 sm:inline">{user?.email}</span>
          <button
            type="button"
            onClick={handleLogout}
            className="rounded-md border border-surface-border px-3 py-1.5 text-slate-700 hover:bg-surface-muted"
          >
            Logout
          </button>
        </div>
      </header>

      <div className="flex">
        <aside
          className={`${
            sidebarOpen ? 'block' : 'hidden'
          } fixed inset-y-0 left-0 z-10 w-60 border-r border-surface-border bg-white pt-16 md:static md:block md:pt-0`}
          onClick={() => dispatch(closeSidebar())}
        >
          <nav className="flex flex-col gap-1 p-3">
            {nav.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                className={({ isActive }) =>
                  `rounded-md px-3 py-2 text-sm ${
                    isActive ? 'bg-brand-50 font-medium text-brand-700' : 'text-slate-600 hover:bg-surface-muted'
                  }`
                }
              >
                {item.label}
              </NavLink>
            ))}
          </nav>
        </aside>

        <main className="min-w-0 flex-1 p-4 md:p-6">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
