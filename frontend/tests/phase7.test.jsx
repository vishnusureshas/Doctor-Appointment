import { describe, it, expect, beforeAll, afterAll, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor, within } from '@testing-library/react';
import { Provider } from 'react-redux';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { setupServer } from 'msw/node';
import { http, HttpResponse } from 'msw';
import { makeStore } from '../src/app/store';
import { setSession } from '../src/features/auth/authSlice';
import AdminLayout from '../src/layouts/AdminLayout';
import AdminUsers from '../src/features/admin/pages/Users';
import AdminCoupons from '../src/features/admin/pages/Coupons';

const BASE = 'http://localhost:4000/api/v1';
const USER_ID = 'user-1';

let suspendedId = null;
let createdCoupon = null;

const adminUser = {
  id: USER_ID,
  email: 'patient@example.com',
  role: 'PATIENT',
  status: 'ACTIVE',
  emailVerified: true,
  phone: '9999999999',
  patient: { id: 'pat-1', fullName: 'Alice Patient' },
  createdAt: '2026-10-01T10:00:00.000Z',
  lastLoginAt: '2026-10-10T10:00:00.000Z',
};

const server = setupServer(
  http.get(`${BASE}/notifications`, () =>
    HttpResponse.json({
      success: true,
      message: 'Notifications',
      data: [],
      pagination: { page: 1, limit: 1, total: 0, totalPages: 0 },
    }),
  ),
  http.post(`${BASE}/notifications/device-tokens`, () =>
    HttpResponse.json({ success: true, message: 'Registered', data: null }),
  ),
  http.delete(`${BASE}/notifications/device-tokens/:token`, () =>
    HttpResponse.json({ success: true, message: 'Removed', data: null }),
  ),
  http.get(`${BASE}/admin/users`, () =>
    HttpResponse.json({
      success: true,
      message: 'Users',
      data: [adminUser],
      pagination: { page: 1, limit: 20, total: 1, totalPages: 1 },
    }),
  ),
  http.post(`${BASE}/admin/users/:id/suspend`, ({ params }) => {
    suspendedId = params.id;
    return HttpResponse.json({ success: true, message: 'Suspended', data: { id: params.id, status: 'SUSPENDED' } });
  }),
  http.get(`${BASE}/admin/coupons`, () =>
    HttpResponse.json({
      success: true,
      message: 'Coupons',
      data: [],
      pagination: { page: 1, limit: 20, total: 0, totalPages: 0 },
    }),
  ),
  http.post(`${BASE}/admin/coupons`, async ({ request }) => {
    createdCoupon = await request.json();
    return HttpResponse.json({ success: true, message: 'Created', data: { id: 'c1', ...createdCoupon } }, { status: 201 });
  }),
);

beforeAll(() => server.listen({ onUnhandledRequest: 'error' }));
afterEach(() => {
  server.resetHandlers();
  suspendedId = null;
  createdCoupon = null;
});
afterAll(() => server.close());

function renderWithSession(element, { permissions = [], path = '/' } = {}) {
  const store = makeStore();
  store.dispatch(
    setSession({
      accessToken: 'token',
      user: {
        id: 'admin-1',
        email: 'admin@example.com',
        role: 'ADMIN',
        status: 'ACTIVE',
        permissions,
      },
    }),
  );
  render(
    <Provider store={store}>
      <MemoryRouter initialEntries={[path]}>
        <Routes>
          <Route path={path} element={element} />
        </Routes>
      </MemoryRouter>
    </Provider>,
  );
  return store;
}

describe('Admin modules (plan A11 / Phase 7)', () => {
  it('shows only nav items permitted by the admin role', async () => {
    const store = makeStore();
    store.dispatch(
      setSession({
        accessToken: 'token',
        user: {
          id: 'admin-1',
          email: 'admin@example.com',
          role: 'ADMIN',
          status: 'ACTIVE',
          permissions: ['dashboard.read'],
        },
      }),
    );
    render(
      <Provider store={store}>
        <MemoryRouter initialEntries={['/admin']}>
          <Routes>
            <Route path="/admin" element={<AdminLayout />}>
              <Route index element={<div>Dashboard content</div>} />
            </Route>
          </Routes>
        </MemoryRouter>
      </Provider>,
    );

    expect(await screen.findByRole('link', { name: 'Dashboard' })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Users' })).not.toBeInTheDocument();
    expect(screen.getAllByRole('link', { name: 'Notifications' }).length).toBeGreaterThan(0);
  });

  it('suspends a user from the manage dialog', async () => {
    renderWithSession(<AdminUsers />, {
      permissions: ['users.read', 'users.write', 'users.suspend'],
    });

    expect(await screen.findByText('Alice Patient')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Manage' }));

    const detail = await screen.findByRole('dialog');
    fireEvent.click(within(detail).getByRole('button', { name: 'Suspend' }));

    const confirm = await screen.findByRole('dialog', { name: 'Suspend user' });
    fireEvent.click(within(confirm).getByRole('button', { name: 'Suspend user' }));

    await waitFor(() => expect(suspendedId).toBe(USER_ID));
  });

  it('creates a coupon from the admin form', async () => {
    renderWithSession(<AdminCoupons />, { permissions: ['coupons.read', 'coupons.write'] });

    fireEvent.click(await screen.findByRole('button', { name: 'New coupon' }));

    fireEvent.change(screen.getByLabelText('Code'), { target: { value: 'WELCOME10' } });
    fireEvent.change(screen.getByLabelText('Discount value'), { target: { value: '10' } });
    fireEvent.change(screen.getByLabelText('Starts at'), { target: { value: '2029-01-01T00:00' } });
    fireEvent.change(screen.getByLabelText('Expires at'), { target: { value: '2030-01-01T00:00' } });

    fireEvent.click(screen.getByRole('button', { name: 'Create' }));

    await waitFor(() => expect(createdCoupon).not.toBeNull());
    expect(createdCoupon.code).toBe('WELCOME10');
    expect(createdCoupon.discountType).toBe('PERCENT');
    expect(createdCoupon.discountValue).toBe(10);
  });
});
