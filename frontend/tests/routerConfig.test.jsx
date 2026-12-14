import { describe, it, expect, beforeAll, afterAll, afterEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { Provider } from 'react-redux';
import { createMemoryRouter, RouterProvider } from 'react-router-dom';
import { setupServer } from 'msw/node';
import { http, HttpResponse } from 'msw';
import { makeStore } from '../src/app/store';
import { routes } from '../src/app/router';
import { setSession } from '../src/features/auth/authSlice';

const BASE = 'http://localhost:4000/api/v1';

const server = setupServer(
  http.get(`${BASE}/status`, () =>
    HttpResponse.json({ success: true, message: 'ok', data: { maintenance: false } }),
  ),
  http.post(`${BASE}/auth/logout`, () =>
    HttpResponse.json({ success: true, message: 'Logged out' }),
  ),
  // Every app mount now probes the refresh cookie; tests pre-authenticate, so
  // the 401 must be ignored (a stale probe must not clear a live session).
  http.post(`${BASE}/auth/refresh`, () =>
    HttpResponse.json(
      { success: false, message: 'No session', code: 'UNAUTHORIZED', errors: [] },
      { status: 401 },
    ),
  ),
  http.get(`${BASE}/doctors/me/availability`, () =>
    HttpResponse.json({ success: true, message: 'ok', data: [] }),
  ),
  http.get(`${BASE}/settings`, () =>
    HttpResponse.json({
      success: true,
      message: 'ok',
      data: {
        timezone: 'Asia/Kolkata',
        slot_duration_minutes: 20,
        payment_mode: 'test_sandbox',
        maintenance_mode: false,
      },
    }),
  ),
  http.get(`${BASE}/notifications`, () =>
    HttpResponse.json({ success: true, message: 'ok', data: [] }),
  ),
  http.post(`${BASE}/notifications/device-tokens`, () =>
    HttpResponse.json({ success: true, message: 'ok', data: null }),
  ),
  http.delete(`${BASE}/notifications/device-tokens/:token`, () =>
    HttpResponse.json({ success: true, message: 'ok', data: null }),
  ),
  http.get(`${BASE}/appointments`, () =>
    HttpResponse.json({
      success: true,
      message: 'ok',
      data: [],
      pagination: { page: 1, limit: 10, total: 0, totalPages: 0 },
    }),
  ),
  http.get(`${BASE}/admin/dashboard`, () =>
    HttpResponse.json({
      success: true,
      message: 'ok',
      data: {
        range: 'today',
        patients: 0,
        doctors: 0,
        verified: 0,
        pending: 0,
        todayAppts: 0,
        completed: 0,
        cancelled: 0,
        revenue: 0,
        platformCommission: 0,
        refunds: 0,
        openComplaints: 0,
      },
    }),
  ),
  http.get(`${BASE}/admin/users`, () =>
    HttpResponse.json({
      success: true,
      message: 'ok',
      data: [],
      pagination: { page: 1, limit: 20, total: 0, totalPages: 0 },
    }),
  ),
);

beforeAll(() => server.listen({ onUnhandledRequest: 'error' }));
afterEach(() => {
  document.cookie = 'session_hint=; Max-Age=0; path=/';
  server.resetHandlers();
});
afterAll(() => server.close());

function renderAt(path, { role, authenticated = true } = {}) {
  const store = makeStore();
  if (authenticated) {
    store.dispatch(
      setSession({
        accessToken: 'access-token',
        user: {
          id: 'u1',
          email: `${String(role).toLowerCase()}@example.com`,
          role,
          status: 'ACTIVE',
        },
      }),
    );
  }
  const router = createMemoryRouter(routes, { initialEntries: [path] });
  render(
    <Provider store={store}>
      <RouterProvider router={router} />
    </Provider>,
  );
  return { store, router };
}

describe('Real router protected-route configuration', () => {
  it('renders the admin branch for an admin', async () => {
    renderAt('/admin', { role: 'ADMIN' });
    expect(await screen.findByRole('heading', { name: 'Admin dashboard' })).toBeInTheDocument();
  });

  it('renders a nested admin page for an admin', async () => {
    const { router } = renderAt('/admin/users', { role: 'ADMIN' });
    expect(await screen.findByRole('heading', { name: 'Users' })).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/admin/users');
  });

  it('allows a super admin through the admin branch', async () => {
    renderAt('/admin', { role: 'SUPER_ADMIN' });
    expect(await screen.findByRole('heading', { name: 'Admin dashboard' })).toBeInTheDocument();
  });

  it('renders a nested patient page for a patient', async () => {
    renderAt('/patient/appointments', { role: 'PATIENT' });
    expect(await screen.findByRole('heading', { name: 'My Appointments' })).toBeInTheDocument();
  });

  it('renders a nested doctor page for a doctor', async () => {
    renderAt('/doctor/availability', { role: 'DOCTOR' });
    expect(await screen.findByRole('heading', { name: 'Availability' })).toBeInTheDocument();
  });

  it('sends a guest from a nested protected page to /login with the origin', async () => {
    const { router } = renderAt('/doctor/availability', { authenticated: false });

    expect(await screen.findByRole('heading', { name: 'Welcome back' })).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/login');
    expect(router.state.location.state?.from?.pathname).toBe('/doctor/availability');
  });

  it('sends a doctor to /403 on the patient booking page', async () => {
    const { router } = renderAt('/patient/booking/doctor-1', { role: 'DOCTOR' });

    expect(await screen.findByText('403')).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/403');
  });

  it('sends a guest from the payment page to /login with the origin', async () => {
    const { router } = renderAt('/patient/payment/payment-1', { authenticated: false });

    expect(await screen.findByRole('heading', { name: 'Welcome back' })).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/login');
    expect(router.state.location.state?.from?.pathname).toBe('/patient/payment/payment-1');
  });

  it('sends a patient to /403 on an admin nested page', async () => {
    const { router } = renderAt('/admin/users', { role: 'PATIENT' });

    expect(await screen.findByText('403')).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/403');
  });

  it('logs out from the dashboard and lands on the login page', async () => {
    const { store, router } = renderAt('/admin', { role: 'ADMIN' });
    expect(await screen.findByRole('heading', { name: 'Admin dashboard' })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Logout' }));

    expect(await screen.findByRole('heading', { name: 'Welcome back' })).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/login');
    expect(store.getState().auth.status).toBe('guest');
    expect(store.getState().auth.accessToken).toBeNull();
    expect(store.getState().auth.user).toBeNull();
  });
});
