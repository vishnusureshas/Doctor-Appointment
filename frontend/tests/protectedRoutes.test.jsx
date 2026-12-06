import { describe, it, expect, beforeAll, afterAll, afterEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import { Provider } from 'react-redux';
import { createMemoryRouter, RouterProvider, useLocation } from 'react-router-dom';
import { setupServer } from 'msw/node';
import { http, HttpResponse } from 'msw';
import { makeStore } from '../src/app/store';
import AuthBootstrapper from '../src/app/AuthBootstrapper';
import RequireAuth from '../src/guards/RequireAuth';
import { clearSession, setSession } from '../src/features/auth/authSlice';
import { clearSessionHint, markSessionHint } from '../src/utils/sessionHint';

const BASE = 'http://localhost:4000/api/v1';

const server = setupServer();

beforeAll(() => server.listen({ onUnhandledRequest: 'error' }));
afterEach(() => {
  clearSessionHint();
  server.resetHandlers();
});
afterAll(() => server.close());

function LoginProbe() {
  const location = useLocation();
  return <div>Login Page {location.state?.from?.pathname ?? ''}</div>;
}

const routes = [
  { path: '/login', element: <LoginProbe /> },
  { path: '/403', element: <div>Forbidden Page</div> },
  {
    element: <RequireAuth roles={['PATIENT']} />,
    children: [{ path: '/patient', element: <div>Patient Page</div> }],
  },
  {
    element: <RequireAuth roles={['ADMIN', 'SUPER_ADMIN']} />,
    children: [{ path: '/admin', element: <div>Admin Page</div> }],
  },
];

function renderAt(store, path) {
  const router = createMemoryRouter(routes, { initialEntries: [path] });
  render(
    <Provider store={store}>
      <RouterProvider router={router} />
    </Provider>,
  );
  return router;
}

describe('Protected routes (plan A5.1)', () => {
  it('redirects a guest to /login and remembers the origin', async () => {
    const store = makeStore();
    store.dispatch(clearSession());

    renderAt(store, '/patient');

    expect(await screen.findByText(/Login Page/)).toHaveTextContent('/patient');
  });

  it('sends a patient away from an admin route', async () => {
    const store = makeStore();
    store.dispatch(setSession({ accessToken: 't', user: { role: 'PATIENT' } }));

    renderAt(store, '/admin');

    expect(await screen.findByText('Forbidden Page')).toBeInTheDocument();
  });

  it('allows an admin through the admin guard', async () => {
    const store = makeStore();
    store.dispatch(setSession({ accessToken: 't', user: { role: 'ADMIN' } }));

    renderAt(store, '/admin');

    expect(await screen.findByText('Admin Page')).toBeInTheDocument();
  });

  it('does not treat an authenticated session without a user as a valid role', async () => {
    const store = makeStore();
    store.dispatch(setSession({ accessToken: 't' }));

    renderAt(store, '/patient');

    expect(await screen.findByText(/Login Page/)).toHaveTextContent('/patient');
  });

  it('resets to guest (not booting) after logout', () => {
    const store = makeStore();
    store.dispatch(setSession({ accessToken: 't', user: { role: 'PATIENT' } }));
    store.dispatch(clearSession());

    expect(store.getState().auth.status).toBe('guest');
    expect(store.getState().auth.accessToken).toBeNull();
  });

  it('restores the session on boot before rendering the protected page', async () => {
    let refreshCalls = 0;
    let authorization = null;

    server.use(
      http.post(`${BASE}/auth/refresh`, () => {
        refreshCalls += 1;
        return HttpResponse.json({
          success: true,
          message: 'Token refreshed',
          data: { accessToken: 'boot-token' },
        });
      }),
      http.get(`${BASE}/users/me`, ({ request }) => {
        authorization = request.headers.get('authorization');
        if (authorization !== 'Bearer boot-token') {
          return HttpResponse.json(
            { success: false, message: 'Unauthorized', code: 'UNAUTHORIZED', errors: [] },
            { status: 401 },
          );
        }
        return HttpResponse.json({
          success: true,
          message: 'User',
          data: { id: 'u1', email: 'patient@example.com', role: 'PATIENT', status: 'ACTIVE' },
        });
      }),
    );

    markSessionHint();
    const store = makeStore();
    const router = createMemoryRouter(routes, { initialEntries: ['/patient'] });
    render(
      <Provider store={store}>
        <AuthBootstrapper />
        <RouterProvider router={router} />
      </Provider>,
    );

    expect(await screen.findByText('Patient Page')).toBeInTheDocument();
    expect(screen.queryByText('Forbidden Page')).not.toBeInTheDocument();
    expect(screen.queryByText(/Login Page/)).not.toBeInTheDocument();
    expect(authorization).toBe('Bearer boot-token');
    expect(refreshCalls).toBe(1);
  });
});
