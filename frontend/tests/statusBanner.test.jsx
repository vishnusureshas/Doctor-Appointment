import { describe, it, expect, beforeAll, afterAll, afterEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import { Provider } from 'react-redux';
import { setupServer } from 'msw/node';
import { http, HttpResponse } from 'msw';
import { makeStore } from '../src/app/store';
import MaintenanceBanner from '../src/components/MaintenanceBanner';

const BASE = 'http://localhost:4000/api/v1';

const server = setupServer(
  http.get(`${BASE}/status`, () =>
    HttpResponse.json({ success: true, data: { maintenance: true } }),
  ),
);

beforeAll(() => server.listen({ onUnhandledRequest: 'error' }));
afterEach(() => server.resetHandlers());
afterAll(() => server.close());

describe('Maintenance banner (plan A8/Phase 3)', () => {
  it('renders when the public status flag is on', async () => {
    render(
      <Provider store={makeStore()}>
        <MaintenanceBanner />
      </Provider>,
    );

    expect(await screen.findByRole('status')).toHaveTextContent('under maintenance');
  });
});
