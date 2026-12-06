import { describe, it, expect, beforeAll, afterAll, afterEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import { Provider } from 'react-redux';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { setupServer } from 'msw/node';
import { http, HttpResponse } from 'msw';
import { makeStore } from '../src/app/store';
import { setSession } from '../src/features/auth/authSlice';
import DoctorDetail from '../src/features/doctors/pages/DoctorDetail';

const BASE = 'http://localhost:4000/api/v1';

const DOCTOR = {
  id: 'd1',
  fullName: 'Dr. Alice Heart',
  profilePhoto: null,
  qualification: 'MD, Cardiology',
  bio: 'Experienced cardiologist.',
  experienceYears: 12,
  consultationFee: 15000,
  currency: 'USD',
  ratingAvg: 4.8,
  ratingCount: 32,
  languages: ['English'],
  clinicName: 'Heart Clinic',
  clinicAddress: '1 Main Street',
  consultationTypes: ['IN_PERSON', 'VIDEO'],
  specializations: [{ specialization: { name: 'Cardiology', slug: 'cardiology' } }],
};

const server = setupServer(
  http.get(`${BASE}/doctors/d1`, () =>
    HttpResponse.json({ success: true, message: 'Doctor', data: DOCTOR }),
  ),
  http.get(`${BASE}/settings`, () =>
    HttpResponse.json({
      success: true,
      message: 'Settings',
      data: {
        cancellation_window_hours: 12,
        refund_policy: { hours24: 100, hours12: 50 },
        leave_policy: null,
        timezone: 'UTC',
        currency: 'USD',
        slot_duration_minutes: 30,
      },
    }),
  ),
);

beforeAll(() => server.listen({ onUnhandledRequest: 'error' }));
afterEach(() => server.resetHandlers());
afterAll(() => server.close());

function renderDetail(role) {
  const store = makeStore();
  if (role) {
    store.dispatch(setSession({ accessToken: 'token', user: { id: 'u1', role } }));
  }

  render(
    <Provider store={store}>
      <MemoryRouter initialEntries={['/doctors/d1']}>
        <Routes>
          <Route path="/doctors/:id" element={<DoctorDetail />} />
        </Routes>
      </MemoryRouter>
    </Provider>,
  );
}

describe('Doctor detail RBAC CTA (plan A9.1 / A111)', () => {
  it('shows a sign-in link to guests', async () => {
    renderDetail();

    expect(await screen.findByRole('heading', { name: 'Dr. Alice Heart' })).toBeInTheDocument();
    expect(screen.getAllByText(/150\.00/).length).toBeGreaterThan(0);
    expect(screen.getByRole('link', { name: 'Sign in to book' })).toHaveAttribute(
      'href',
      '/patient/booking/d1',
    );
  });

  it('shows the booking link to patients', async () => {
    renderDetail('PATIENT');

    expect(await screen.findByRole('link', { name: 'Book appointment' })).toHaveAttribute(
      'href',
      '/patient/booking/d1',
    );
  });

  it('blocks booking UI for non-patient roles (server still enforces)', async () => {
    renderDetail('DOCTOR');

    const blocked = await screen.findByRole('button', { name: 'Only patients can book' });
    expect(blocked).toBeDisabled();
    expect(screen.queryByRole('link', { name: 'Book appointment' })).not.toBeInTheDocument();
  });
});
