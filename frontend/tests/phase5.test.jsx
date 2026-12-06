import { describe, it, expect, beforeAll, afterAll, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { Provider } from 'react-redux';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { setupServer } from 'msw/node';
import { http, HttpResponse } from 'msw';
import { makeStore } from '../src/app/store';
import { setSession } from '../src/features/auth/authSlice';
import Appointments from '../src/features/appointments/pages/Appointments';
import AppointmentDetail from '../src/features/appointments/pages/AppointmentDetail';

const BASE = 'http://localhost:4000/api/v1';
const APPT_ID = '11111111-1111-1111-1111-111111111111';
const DOCTOR_ID = 'd1';

const appointment = {
  id: APPT_ID,
  doctorId: DOCTOR_ID,
  appointmentDate: '2026-11-20',
  startTime: '09:00',
  endTime: '09:20',
  timezone: 'Asia/Kolkata',
  consultationType: 'IN_PERSON',
  status: 'CONFIRMED',
  reason: 'Routine check-up',
  fee: 50000,
  discountAmount: 0,
  payableAmount: 50000,
  currency: 'INR',
  doctor: { id: DOCTOR_ID, fullName: 'Dr Jane Smith', clinicName: 'City Clinic' },
  payment: { id: 'p1', status: 'SUCCESS', amount: 50000, currency: 'INR' },
  prescription: null,
  review: null,
  refunds: [],
};

let cancelBody = null;

const server = setupServer(
  http.get(`${BASE}/appointments`, ({ request }) => {
    const url = new URL(request.url);
    const status = url.searchParams.get('status');
    const items = status && status !== appointment.status ? [] : [appointment];
    return HttpResponse.json({
      success: true,
      message: 'Appointments',
      data: items,
      pagination: { page: 1, limit: 10, total: items.length, totalPages: 1 },
    });
  }),
  http.get(`${BASE}/appointments/${APPT_ID}`, () =>
    HttpResponse.json({ success: true, message: 'Appointment', data: appointment }),
  ),
  http.get(`${BASE}/doctors/${DOCTOR_ID}`, () =>
    HttpResponse.json({
      success: true,
      message: 'Doctor',
      data: {
        id: DOCTOR_ID,
        fullName: 'Dr Jane Smith',
        clinicName: 'City Clinic',
        consultationFee: 50000,
        currency: 'INR',
        consultationTypes: ['IN_PERSON'],
      },
    }),
  ),
  http.get(`${BASE}/settings`, () =>
    HttpResponse.json({
      success: true,
      message: 'Settings',
      data: {
        cancellation_window_hours: 12,
        refund_policy: { hours24: 100, hours12: 50 },
        currency: 'INR',
        payment_mode: 'test_sandbox',
      },
    }),
  ),
  http.post(`${BASE}/appointments/${APPT_ID}/cancel`, async ({ request }) => {
    cancelBody = await request.json();
    return HttpResponse.json({
      success: true,
      message: 'Appointment cancelled',
      data: { ...appointment, status: 'CANCELLED_BY_PATIENT' },
    });
  }),
);

beforeAll(() => server.listen({ onUnhandledRequest: 'error' }));
afterEach(() => {
  server.resetHandlers();
  cancelBody = null;
});
afterAll(() => server.close());

function renderAt(path, element, routePath) {
  const store = makeStore();
  store.dispatch(
    setSession({
      accessToken: 'token',
      user: { id: 'u1', email: 'patient@example.com', role: 'PATIENT', status: 'ACTIVE' },
    }),
  );
  render(
    <Provider store={store}>
      <MemoryRouter initialEntries={[path]}>
        <Routes>
          <Route path={routePath} element={element} />
        </Routes>
      </MemoryRouter>
    </Provider>,
  );
}

describe('Patient appointments (plan 10.3 / Phase 5)', () => {
  it('lists appointments and filters by status tab', async () => {
    renderAt('/patient/appointments', <Appointments />, '/patient/appointments');

    expect(await screen.findByRole('heading', { name: 'My Appointments' })).toBeInTheDocument();
    expect(await screen.findByText('Dr Jane Smith')).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: 'All', selected: true })).toBeInTheDocument();
  });

  it('cancels a confirmed appointment with a reason', async () => {
    renderAt(
      `/patient/appointments/${APPT_ID}`,
      <AppointmentDetail />,
      '/patient/appointments/:id',
    );

    expect(await screen.findByRole('button', { name: 'Cancel appointment' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Cancel appointment' }));
    fireEvent.change(screen.getByLabelText('Reason (optional)'), {
      target: { value: 'Feeling better' },
    });
    const confirmButtons = screen.getAllByRole('button', { name: 'Cancel appointment' });
    fireEvent.click(confirmButtons[confirmButtons.length - 1]);

    await waitFor(() => expect(cancelBody).toEqual({ reason: 'Feeling better' }));
  });
});
