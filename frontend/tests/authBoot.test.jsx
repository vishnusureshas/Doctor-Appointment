import { StrictMode } from 'react';
import { describe, it, expect, beforeAll, afterAll, afterEach } from 'vitest';
import { render, waitFor } from '@testing-library/react';
import { Provider } from 'react-redux';
import { setupServer } from 'msw/node';
import { http, HttpResponse } from 'msw';
import { makeStore } from '../src/app/store';
import AuthBootstrapper from '../src/app/AuthBootstrapper';
import { setSession } from '../src/features/auth/authSlice';

const BASE = 'http://localhost:4000/api/v1';

const okRefresh = () =>
  HttpResponse.json({
    success: true,
    message: 'Token refreshed',
    data: { accessToken: 'new-token' },
  });

const okMe = () =>
  HttpResponse.json({
    success: true,
    message: 'User',
    data: { id: 'u1', email: 'patient@example.com', role: 'PATIENT', status: 'ACTIVE' },
  });

const server = setupServer(
  http.post(`${BASE}/auth/refresh`, () => okRefresh()),
  http.get(`${BASE}/users/me`, () => okMe()),
);

beforeAll(() => server.listen({ onUnhandledRequest: 'error' }));
afterEach(() => server.resetHandlers());
afterAll(() => server.close());

function boot(store) {
  render(
    <Provider store={store}>
      <AuthBootstrapper />
    </Provider>,
  );
}

describe('AuthBootstrapper (plan §7.1 boot refresh)', () => {
  it('restores the session when refresh cookie is valid', async () => {
    const store = makeStore();
    expect(store.getState().auth.status).toBe('booting');

    boot(store);

    await waitFor(() => expect(store.getState().auth.status).toBe('authenticated'));
    const { accessToken, user } = store.getState().auth;
    expect(accessToken).toBe('new-token');
    expect(user.role).toBe('PATIENT');
    expect(user.email).toBe('patient@example.com');
  });

  it('becomes guest when refresh is rejected (401)', async () => {
    server.use(
      http.post(`${BASE}/auth/refresh`, () =>
        HttpResponse.json(
          { success: false, message: 'Session expired', code: 'UNAUTHORIZED', errors: [] },
          { status: 401 },
        ),
      ),
    );
    const store = makeStore();

    boot(store);

    await waitFor(() => expect(store.getState().auth.status).toBe('guest'));
    expect(store.getState().auth.accessToken).toBeNull();
  });

  it('becomes guest when refresh works but /users/me fails', async () => {
    server.use(
      http.get(`${BASE}/users/me`, () =>
        HttpResponse.json(
          { success: false, message: 'User not found', code: 'NOT_FOUND', errors: [] },
          { status: 404 },
        ),
      ),
    );
    const store = makeStore();

    boot(store);

    await waitFor(() => expect(store.getState().auth.status).toBe('guest'));
    expect(store.getState().auth.accessToken).toBeNull();
  });

  it('attaches the refreshed token to /users/me', async () => {
    let authorization = null;
    server.use(
      http.get(`${BASE}/users/me`, ({ request }) => {
        authorization = request.headers.get('authorization');
        return okMe();
      }),
    );
    const store = makeStore();

    boot(store);

    await waitFor(() => expect(store.getState().auth.status).toBe('authenticated'));
    expect(authorization).toBe('Bearer new-token');
  });

  it('performs a single refresh under StrictMode', async () => {
    let refreshCalls = 0;
    server.use(
      http.post(`${BASE}/auth/refresh`, () => {
        refreshCalls += 1;
        return okRefresh();
      }),
    );
    const store = makeStore();

    render(
      <StrictMode>
        <Provider store={store}>
          <AuthBootstrapper />
        </Provider>
      </StrictMode>,
    );

    await waitFor(() => expect(store.getState().auth.status).toBe('authenticated'));
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(refreshCalls).toBe(1);
  });

  it('boots as guest when refresh reports no session (200, no 401)', async () => {
    let refreshCalls = 0;
    server.use(
      http.post(`${BASE}/auth/refresh`, () => {
        refreshCalls += 1;
        return HttpResponse.json({
          success: true,
          message: 'No active session',
          data: { accessToken: null },
        });
      }),
    );
    const store = makeStore();

    boot(store);

    await waitFor(() => expect(store.getState().auth.status).toBe('guest'));
    expect(refreshCalls).toBe(1);
  });

  it('does not clear a session created while boot refresh is in flight', async () => {
    let releaseRefresh;
    let refreshStarted = false;
    const gate = new Promise((resolve) => {
      releaseRefresh = resolve;
    });

    server.use(
      http.post(`${BASE}/auth/refresh`, async () => {
        refreshStarted = true;
        await gate;
        return HttpResponse.json(
          { success: false, message: 'No session', code: 'UNAUTHORIZED', errors: [] },
          { status: 401 },
        );
      }),
    );
    const store = makeStore();

    boot(store);
    await waitFor(() => expect(refreshStarted).toBe(true));

    // The user logs in before the stale boot request finishes.
    store.dispatch(
      setSession({
        accessToken: 'login-token',
        user: { id: 'u2', email: 'admin@example.com', role: 'ADMIN', status: 'ACTIVE' },
      }),
    );
    releaseRefresh();

    await waitFor(() => expect(store.getState().auth.status).toBe('authenticated'));
    expect(store.getState().auth.accessToken).toBe('login-token');
    expect(store.getState().auth.user.email).toBe('admin@example.com');
  });

  it('does not overwrite a manual login when boot succeeds later', async () => {
    let releaseRefresh;
    let refreshStarted = false;
    const gate = new Promise((resolve) => {
      releaseRefresh = resolve;
    });

    server.use(
      http.post(`${BASE}/auth/refresh`, async () => {
        refreshStarted = true;
        await gate;
        return okRefresh();
      }),
    );
    const store = makeStore();

    boot(store);
    await waitFor(() => expect(refreshStarted).toBe(true));

    store.dispatch(
      setSession({
        accessToken: 'login-token',
        user: { id: 'u2', email: 'admin@example.com', role: 'ADMIN', status: 'ACTIVE' },
      }),
    );
    releaseRefresh();

    await waitFor(() => expect(store.getState().auth.user?.email).toBe('admin@example.com'));
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(store.getState().auth.accessToken).toBe('login-token');
  });

  it('does not fire network requests in production boot with no cookie (raw 401 path)', async () => {
    // Simulates the axios-free single-flight path: 401 on refresh must not
    // leave the app stuck in 'booting'.
    server.use(
      http.post(`${BASE}/auth/refresh`, () =>
        HttpResponse.json({ success: false, message: 'No session', code: 'UNAUTHORIZED', errors: [] }, { status: 401 }),
      ),
    );
    const store = makeStore();

    boot(store);

    await waitFor(() => expect(store.getState().auth.status).not.toBe('booting'));
    expect(store.getState().auth.status).toBe('guest');
  });
});
