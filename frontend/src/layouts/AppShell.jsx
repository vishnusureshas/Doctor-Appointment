import { useEffect, useMemo, useRef, useState } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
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
import LoadingScreen from '../components/LoadingScreen';

const ICONS = {
  home: (
    <>
      <path d="M3 11.5 12 4l9 7.5" />
      <path d="M5.5 10v10h13V10" />
    </>
  ),
  users: (
    <>
      <circle cx="9" cy="8" r="3.5" />
      <path d="M2.5 20c0-3.3 2.9-5.5 6.5-5.5s6.5 2.2 6.5 5.5" />
      <path d="M16.5 4.6a3.5 3.5 0 0 1 0 6.8" />
      <path d="M18.5 14.7c2 .8 3 2.3 3 4.3" />
    </>
  ),
  stethoscope: (
    <>
      <path d="M6 3v6a4 4 0 0 0 8 0V3" />
      <path d="M10 13v3a4 4 0 0 0 8 0v-2" />
      <circle cx="18" cy="12" r="2" />
    </>
  ),
  tag: (
    <>
      <path d="M3 12V4h8l9 9-8 8-9-9Z" />
      <circle cx="7.5" cy="7.5" r="1.4" />
    </>
  ),
  building: (
    <>
      <rect x="4" y="3" width="16" height="18" rx="1.5" />
      <path d="M9 7h2M13 7h2M9 11h2M13 11h2M9 15h2M13 15h2" />
    </>
  ),
  calendar: (
    <>
      <rect x="3" y="5" width="18" height="16" rx="2" />
      <path d="M3 10h18M8 3v4M16 3v4" />
    </>
  ),
  card: (
    <>
      <rect x="3" y="5" width="18" height="14" rx="2" />
      <path d="M3 10h18" />
    </>
  ),
  refund: (
    <>
      <path d="M3.5 12a8.5 8.5 0 1 0 2.8-6.3" />
      <path d="M3 4v5h5" />
    </>
  ),
  wallet: (
    <>
      <rect x="3" y="6" width="18" height="12" rx="2" />
      <circle cx="12" cy="12" r="2.4" />
      <path d="M6.5 9v6M17.5 9v6" />
    </>
  ),
  file: (
    <>
      <path d="M6 3h7l5 5v13H6z" />
      <path d="M13 3v5h5" />
    </>
  ),
  star: <path d="m12 3 2.7 5.5 6 .9-4.3 4.2 1 6-5.4-2.8-5.4 2.8 1-6L3.3 9.4l6-.9z" />,
  message: <path d="M4 5h16v11H8l-4 4z" />,
  ticket: (
    <>
      <path d="M3 7h18v4a2 2 0 0 0 0 4v4H3v-4a2 2 0 0 0 0-4z" />
      <path d="M9 7v14" />
    </>
  ),
  chart: (
    <>
      <path d="M4 20V10M10 20V4M16 20v-7" />
      <path d="M2.5 20h19" />
    </>
  ),
  layout: (
    <>
      <rect x="3" y="4" width="18" height="16" rx="2" />
      <path d="M3 9h18M9 9v11" />
    </>
  ),
  cog: (
    <>
      <circle cx="12" cy="12" r="3" />
      <path d="M12 2.5v3M12 18.5v3M4.3 4.3l2.1 2.1M17.6 17.6l2.1 2.1M2.5 12h3M18.5 12h3M4.3 19.7l2.1-2.1M17.6 6.4l2.1-2.1" />
    </>
  ),
  shield: (
    <>
      <path d="M12 3 5 6v5c0 4.5 3 7.5 7 9 4-1.5 7-4.5 7-9V6z" />
      <path d="m9 12 2 2 4-4" />
    </>
  ),
  clock: (
    <>
      <circle cx="12" cy="12" r="8.5" />
      <path d="M12 7v5l3 2" />
    </>
  ),
  bell: (
    <>
      <path d="M6 9a6 6 0 0 1 12 0c0 5 2 6 2 6H4s2-1 2-6" />
      <path d="M10 19a2 2 0 0 0 4 0" />
    </>
  ),
  clipboard: (
    <>
      <rect x="6" y="4" width="12" height="17" rx="2" />
      <path d="M9 4V3h6v1M9 10h6M9 14h6" />
    </>
  ),
  user: (
    <>
      <circle cx="12" cy="8" r="4" />
      <path d="M4 21c0-4 3.6-6 8-6s8 2 8 6" />
    </>
  ),
  plane: <path d="M2 12 22 5l-7 20-3-8z" />,
  ban: (
    <>
      <circle cx="12" cy="12" r="8.5" />
      <path d="m6 6 12 12" />
    </>
  ),
  video: (
    <>
      <rect x="3" y="6" width="12" height="12" rx="2" />
      <path d="m15 10 6-3v10l-6-3" />
    </>
  ),
  dot: <circle cx="12" cy="12" r="3.5" />,
};

const ICON_BY_SEGMENT = {
  users: 'users',
  doctors: 'stethoscope',
  specializations: 'tag',
  clinics: 'building',
  appointments: 'calendar',
  booking: 'calendar',
  payments: 'card',
  refunds: 'refund',
  payouts: 'wallet',
  'medical-records': 'file',
  records: 'file',
  reviews: 'star',
  complaints: 'message',
  coupons: 'ticket',
  reports: 'chart',
  cms: 'layout',
  settings: 'cog',
  'admin-users': 'shield',
  'audit-logs': 'clock',
  notifications: 'bell',
  prescriptions: 'clipboard',
  profile: 'user',
  availability: 'clock',
  leaves: 'plane',
  'blocked-slots': 'ban',
  consultation: 'video',
  patients: 'users',
  earnings: 'wallet',
  verification: 'shield',
};

const iconFor = (to) => ICON_BY_SEGMENT[to.split('/').filter(Boolean).pop()] ?? 'home';

function NavIcon({ to }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      className="h-[18px] w-[18px]"
      aria-hidden="true"
    >
      {ICONS[iconFor(to)]}
    </svg>
  );
}

const iconButton =
  'grid h-10 w-10 place-items-center rounded-full text-slate-500 transition-colors hover:bg-slate-100 hover:text-brand-600 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-400';

// Shared authenticated shell (plan §5): sidebar nav + header + <Outlet/>.
// Nav items mirror doc §43/§44/§45; hidden items are cosmetic only (§111).
export default function AppShell({ title, nav }) {
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const { pathname } = useLocation();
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
  const [signingOut, setSigningOut] = useState(false);
  const logoutTimer = useRef(null);

  useEffect(
    () => () => {
      if (logoutTimer.current) clearTimeout(logoutTimer.current);
    },
    [],
  );

  const activeItem = useMemo(
    () =>
      nav
        .filter((item) =>
          item.end
            ? pathname === item.to
            : pathname === item.to || pathname.startsWith(`${item.to}/`),
        )
        .sort((a, b) => b.to.length - a.to.length)[0],
    [nav, pathname],
  );

  const displayName = user?.fullName || user?.email || 'Account';
  const roleLabel = user?.role ? user.role.replaceAll('_', ' ') : '';
  const initials = (
    user?.fullName
      ? user.fullName.trim().split(/\s+/).slice(0, 2).map((part) => part[0]).join('')
      : (user?.email ?? 'U').slice(0, 2)
  ).toUpperCase();

  // Register this browser for push delivery once a user is signed in. Best
  // effort: push is optional and must never block the UI.
  useEffect(() => {
    if (!user || !deviceToken) return;
    registerDeviceToken({ token: deviceToken, platform: 'WEB' })
      .unwrap()
      .catch(() => undefined);
  }, [user, deviceToken, registerDeviceToken]);

  const handleLogout = () => {
    if (signingOut) return;
    setSigningOut(true);
    if (deviceToken) {
      unregisterDeviceToken({ token: deviceToken })
        .unwrap()
        .catch(() => undefined);
    }
    // Best-effort server revoke runs immediately; the session is cleared and
    // the redirect happens after a short branded "signing out" transition.
    void logout();
    logoutTimer.current = setTimeout(() => {
      // Local-first: never let a slow/failed server call keep the user signed
      // in. Clear the in-memory session before navigating to /login.
      dispatch(clearSession());
      clearSessionHint();
      navigate('/login', { replace: true });
    }, 450);
  };

  return (
    <div className="flex min-h-screen bg-surface-muted">
      {sidebarOpen ? (
        <div
          className="fixed inset-0 z-30 bg-slate-900/40 backdrop-blur-sm md:hidden"
          onClick={() => dispatch(closeSidebar())}
          aria-hidden="true"
        />
      ) : null}

      <aside
        className={`fixed inset-y-0 left-0 z-40 flex w-72 max-w-[85vw] flex-col border-r border-slate-200 bg-white shadow-2xl transition-transform duration-300 ease-out md:sticky md:top-0 md:z-30 md:h-screen md:w-64 md:max-w-none md:translate-x-0 md:shadow-none ${
          sidebarOpen ? 'translate-x-0' : '-translate-x-full invisible md:visible'
        }`}
        aria-label={`${title} navigation`}
      >
        <div className="flex h-16 shrink-0 items-center gap-3 border-b border-slate-100 px-4">
          <NavLink
            to={ROLE_HOME[user?.role] ?? '/'}
            className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-gradient-to-br from-brand-500 to-accent-500 text-white shadow-lift"
            aria-label={`${title} home`}
          >
            <svg
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.2"
              strokeLinecap="round"
              className="h-5 w-5"
              aria-hidden="true"
            >
              <path d="M12 4v16M4 12h16" />
            </svg>
          </NavLink>
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-semibold text-slate-900">{title}</p>
            <p className="text-[11px] font-medium uppercase tracking-[0.16em] text-slate-400">
              Workspace
            </p>
          </div>
          <button
            type="button"
            className="grid h-8 w-8 place-items-center rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-700 md:hidden"
            onClick={() => dispatch(closeSidebar())}
            aria-label="Close navigation"
          >
            <svg
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              className="h-5 w-5"
              aria-hidden="true"
            >
              <path d="m6 6 12 12M18 6 6 18" />
            </svg>
          </button>
        </div>

        <div className="scrollbar-slim flex-1 overflow-y-auto overscroll-contain px-3 py-4">
          <p className="px-3 pb-2 text-[11px] font-semibold uppercase tracking-[0.16em] text-slate-400">
            Menu
          </p>
          <nav className="flex flex-col gap-1">
            {nav.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                onClick={() => dispatch(closeSidebar())}
                className={({ isActive }) =>
                  `group relative flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-colors ${
                    isActive
                      ? 'bg-brand-50 text-brand-700'
                      : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                  }`
                }
              >
                {({ isActive }) => (
                  <>
                    <span
                      className={`transition-colors ${
                        isActive
                          ? 'text-brand-600'
                          : 'text-slate-400 group-hover:text-slate-600'
                      }`}
                    >
                      <NavIcon to={item.to} />
                    </span>
                    <span className="truncate">{item.label}</span>
                    {isActive ? (
                      <span className="absolute inset-y-2 left-0 w-1 rounded-full bg-brand-500" />
                    ) : null}
                  </>
                )}
              </NavLink>
            ))}
          </nav>
        </div>

        <div className="shrink-0 border-t border-slate-100 p-3">
          <div className="flex items-center gap-3 rounded-xl bg-slate-50 px-3 py-2.5">
            <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-brand-100 text-xs font-semibold text-brand-700">
              {initials}
            </span>
            <div className="min-w-0">
              <p className="truncate text-xs font-semibold text-slate-800">{displayName}</p>
              <p className="truncate text-[11px] capitalize text-slate-500">{roleLabel}</p>
            </div>
          </div>
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-20 border-b border-slate-200/80 bg-white/80 backdrop-blur-md">
          <div className="flex h-16 items-center gap-3 px-4 md:px-6 lg:px-8">
            <button
              type="button"
              className="grid h-10 w-10 place-items-center rounded-full text-slate-500 transition-colors hover:bg-slate-100 hover:text-brand-600 md:hidden"
              onClick={() => dispatch(toggleSidebar())}
              aria-label="Toggle navigation"
            >
              <svg
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                className="h-5 w-5"
                aria-hidden="true"
              >
                <path d="M4 6h16M4 12h16M4 18h16" />
              </svg>
            </button>

            <div className="min-w-0">
              <div className="flex items-center gap-1.5 text-[11px] font-medium uppercase tracking-[0.14em] text-slate-400">
                <span>{title}</span>
                <svg
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  className="h-3 w-3"
                  aria-hidden="true"
                >
                  <path d="m9 6 6 6-6 6" />
                </svg>
                <span className="truncate text-slate-500">{activeItem?.label ?? 'Overview'}</span>
              </div>
              <p className="truncate text-sm font-semibold text-slate-900">
                {activeItem?.label ?? 'Overview'}
              </p>
            </div>

            <div className="ml-auto flex items-center gap-1.5 sm:gap-2">
              <NavLink
                to={`${ROLE_HOME[user?.role] ?? '/'}/notifications`}
                className={`${iconButton} relative`}
                aria-label="Notifications"
              >
                <svg
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.8"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  className="h-5 w-5"
                  aria-hidden="true"
                >
                  {ICONS.bell}
                </svg>
                {unreadCount > 0 ? (
                  <span className="absolute right-1 top-1 inline-flex min-w-[1.1rem] items-center justify-center rounded-full bg-brand-600 px-1 text-[10px] font-semibold leading-[1.1rem] text-white ring-2 ring-white">
                    {unreadCount > 99 ? '99+' : unreadCount}
                  </span>
                ) : null}
                <span className="sr-only">Notifications</span>
              </NavLink>

              <span className="mx-1 hidden h-6 w-px bg-slate-200 sm:block" />

              <div className="hidden items-center gap-2 sm:flex">
                <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-brand-100 text-xs font-semibold text-brand-700">
                  {initials}
                </span>
                <div className="hidden max-w-[12rem] lg:block">
                  <p className="truncate text-xs font-semibold text-slate-700">{displayName}</p>
                  <p className="truncate text-[11px] capitalize text-slate-400">{roleLabel}</p>
                </div>
              </div>

              <button
                type="button"
                onClick={handleLogout}
                aria-label="Logout"
                className="ml-1 inline-flex items-center gap-2 rounded-full border border-slate-200 bg-white px-3 py-1.5 text-sm font-medium text-slate-700 shadow-sm transition-colors hover:border-slate-300 hover:bg-slate-50 hover:text-slate-900 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-400"
              >
                <svg
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.8"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  className="h-4 w-4"
                  aria-hidden="true"
                >
                  <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
                  <path d="M16 17l5-5-5-5" />
                  <path d="M21 12H9" />
                </svg>
                <span className="hidden sm:inline">Logout</span>
              </button>
            </div>
          </div>
        </header>

        <main className="flex-1 px-4 py-6 md:px-6 lg:px-8">
          <div className="mx-auto w-full max-w-7xl">
            <Outlet />
          </div>
        </main>
      </div>

      {signingOut ? (
        <LoadingScreen
          title="Signing you out"
          subtitle="Safely closing your secure session and clearing local data."
        />
      ) : null}
    </div>
  );
}
