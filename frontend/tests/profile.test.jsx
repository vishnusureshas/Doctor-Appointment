import { describe, it, expect, beforeAll, afterAll, afterEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import { Provider } from 'react-redux';
import { MemoryRouter } from 'react-router-dom';
import { setupServer } from 'msw/node';
import { http, HttpResponse } from 'msw';
import { makeStore } from '../src/app/store';
import Profile from '../src/features/patient/pages/Profile';

const BASE = 'http://localhost:4000/api/v1';

const server = setupServer(
  http.get(`${BASE}/users/me`, () =>
    HttpResponse.json({
      success: true,
      message: 'User',
      data: {
        id: 'u1',
        email: 'jane@example.com',
        phone: '5551234567',
        role: 'PATIENT',
        status: 'ACTIVE',
      },
    }),
  ),
  http.get(`${BASE}/patients/me`, () =>
    HttpResponse.json({
      success: true,
      message: 'Patient profile',
      data: {
        id: 'p1',
        fullName: 'Jane Doe',
        dateOfBirth: '1990-05-10',
        gender: 'FEMALE',
        address: '1 Main Street',
        city: 'Springfield',
        state: 'IL',
        country: 'US',
        emergencyContact: '5559876543',
        preferredLanguage: 'English',
      },
    }),
  ),
);

beforeAll(() => server.listen({ onUnhandledRequest: 'error' }));
afterEach(() => server.resetHandlers());
afterAll(() => server.close());

describe('Patient profile fetch (plan A9.2 / Phase 2)', () => {
  it('hydrates the form from /users/me and /patients/me', async () => {
    render(
      <Provider store={makeStore()}>
        <MemoryRouter>
          <Profile />
        </MemoryRouter>
      </Provider>,
    );

    expect(await screen.findByDisplayValue('Jane Doe')).toBeInTheDocument();
    expect(screen.getByDisplayValue('jane@example.com')).toBeInTheDocument();
    expect(screen.getByDisplayValue('1990-05-10')).toBeInTheDocument();
    expect(screen.getByDisplayValue('Springfield')).toBeInTheDocument();
  });
});
