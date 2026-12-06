import { describe, it, expect, beforeAll, afterAll, afterEach, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { Provider } from 'react-redux';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { setupServer } from 'msw/node';
import { http, HttpResponse } from 'msw';
import { makeStore } from '../src/app/store';
import Login from '../src/features/auth/pages/Login';
import ResetPassword from '../src/features/auth/pages/ResetPassword';

vi.mock('react-hot-toast', () => ({
  default: { success: vi.fn(), error: vi.fn() },
}));

const BASE = 'http://localhost:4000/api/v1';

const server = setupServer();

beforeAll(() => server.listen({ onUnhandledRequest: 'error' }));
afterEach(() => server.resetHandlers());
afterAll(() => server.close());

function renderLogin(initialEntry = '/login') {
  const store = makeStore();
  render(
    <Provider store={store}>
      <MemoryRouter initialEntries={[initialEntry]}>
        <Routes>
          <Route path="/login" element={<Login />} />
          <Route path="/patient" element={<div>Patient Home</div>} />
          <Route path="/doctor" element={<div>Doctor Home</div>} />
          <Route path="/admin" element={<div>Admin Home</div>} />
        </Routes>
      </MemoryRouter>
    </Provider>,
  );
  return store;
}

function respondWithRole(role, email = 'user@example.com') {
  server.use(
    http.post(`${BASE}/auth/login`, () =>
      HttpResponse.json({
        success: true,
        message: 'Login successful',
        data: {
          accessToken: 'access-token',
          user: { id: 'u1', email, role, status: 'ACTIVE' },
        },
      }),
    ),
  );
}

async function submitLogin(email = 'user@example.com', password = 'secret123') {
  fireEvent.change(screen.getByLabelText('Email'), { target: { value: email } });
  fireEvent.change(screen.getByLabelText('Password'), { target: { value: password } });
  fireEvent.click(screen.getByRole('button', { name: 'Sign in' }));
}

describe('Login role routing (plan A7.1 / Phase 2)', () => {
  it('routes a patient to /patient and stores the session in memory', async () => {
    respondWithRole('PATIENT', 'patient@example.com');
    const store = renderLogin();

    await submitLogin('patient@example.com');

    expect(await screen.findByText('Patient Home')).toBeInTheDocument();
    expect(store.getState().auth.status).toBe('authenticated');
    expect(store.getState().auth.accessToken).toBe('access-token');
    expect(store.getState().auth.user.role).toBe('PATIENT');
  });

  it('routes a doctor to /doctor', async () => {
    respondWithRole('DOCTOR');
    renderLogin();

    await submitLogin();

    expect(await screen.findByText('Doctor Home')).toBeInTheDocument();
  });

  it('routes an admin to /admin', async () => {
    respondWithRole('SUPER_ADMIN');
    renderLogin();

    await submitLogin();

    expect(await screen.findByText('Admin Home')).toBeInTheDocument();
  });

  it('redirects a doctor away from a patient-only return path', async () => {
    respondWithRole('DOCTOR');
    renderLogin({ pathname: '/login', state: { from: { pathname: '/patient/booking/d1' } } });

    await submitLogin();

    expect(await screen.findByText('Doctor Home')).toBeInTheDocument();
    expect(screen.queryByText('Forbidden')).not.toBeInTheDocument();
  });

  it('shows a blocking banner for a suspended account and does not navigate', async () => {
    server.use(
      http.post(`${BASE}/auth/login`, () =>
        HttpResponse.json(
          { success: false, message: 'Account is suspended', code: 'ACCOUNT_SUSPENDED', errors: [] },
          { status: 403 },
        ),
      ),
    );
    const store = renderLogin();

    await submitLogin();

    expect(await screen.findByRole('alert')).toHaveTextContent('suspended');
    expect(screen.queryByText('Patient Home')).not.toBeInTheDocument();
    expect(store.getState().auth.status).toBe('booting');
  });
});

describe('Session recovery links (plan A10.1)', () => {
  it('shows an invalid-link state when the reset token is missing', () => {
    render(
      <Provider store={makeStore()}>
        <MemoryRouter initialEntries={['/reset-password']}>
          <Routes>
            <Route path="/reset-password" element={<ResetPassword />} />
          </Routes>
        </MemoryRouter>
      </Provider>,
    );

    expect(screen.getByRole('alert')).toHaveTextContent('missing its token');
  });
});
