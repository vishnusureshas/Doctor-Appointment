import { describe, it, expect, beforeAll, afterAll, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { Provider } from 'react-redux';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { setupServer } from 'msw/node';
import { http, HttpResponse } from 'msw';
import { makeStore } from '../src/app/store';
import { setSession } from '../src/features/auth/authSlice';
import BookAppointment from '../src/features/booking/pages/BookAppointment';

const BASE = 'http://localhost:4000/api/v1';
const DOCTOR_ID = 'd1';

const doctor = {
  id: DOCTOR_ID,
  fullName: 'Dr Jane Smith',
  qualification: 'MBBS',
  clinicName: 'City Clinic',
  consultationFee: 50000,
  currency: 'INR',
  consultationTypes: ['IN_PERSON', 'VIDEO'],
};

let createBody = null;

const server = setupServer(
  http.get(`${BASE}/doctors/${DOCTOR_ID}`, () =>
    HttpResponse.json({ success: true, message: 'Doctor', data: doctor }),
  ),
  http.get(`${BASE}/doctors/${DOCTOR_ID}/availability`, () =>
    HttpResponse.json({
      success: true,
      message: 'Availability',
      data: { date: '2026-10-21', slots: ['09:00', '09:20'] },
    }),
  ),
  http.get(`${BASE}/settings`, () =>
    HttpResponse.json({
      success: true,
      message: 'Settings',
      data: {
        cancellation_window_hours: 12,
        currency: 'INR',
        payment_mode: 'test_sandbox',
      },
    }),
  ),
  http.post(`${BASE}/coupons/validate`, () =>
    HttpResponse.json({ success: true, message: 'Coupon applies', data: { discount: 5000 } }),
  ),
  http.post(`${BASE}/appointments`, async ({ request }) => {
    createBody = await request.json();
    return HttpResponse.json(
      {
        success: true,
        message: 'Slot held',
        data: {
          holdId: 'h1',
          holdExpiresAt: new Date(Date.now() + 600000).toISOString(),
          paymentId: 'p1',
          orderId: 'ord_h1',
          payable: 45000,
          currency: 'INR',
          discount: 5000,
        },
      },
      { status: 201 },
    );
  }),
);

beforeAll(() => server.listen({ onUnhandledRequest: 'error' }));
afterEach(() => server.resetHandlers());
afterAll(() => server.close());

function renderBooking() {
  const store = makeStore();
  store.dispatch(
    setSession({
      accessToken: 'token',
      user: { id: 'u1', email: 'patient@example.com', role: 'PATIENT', status: 'ACTIVE' },
    }),
  );
  render(
    <Provider store={store}>
      <MemoryRouter initialEntries={[`/patient/booking/${DOCTOR_ID}`]}>
        <Routes>
          <Route path="/patient/booking/:doctorId" element={<BookAppointment />} />
          <Route path="/patient/payment/:paymentId" element={<div>Payment step</div>} />
        </Routes>
      </MemoryRouter>
    </Provider>,
  );
  return store;
}

describe('Booking flow (plan §10.2 / Phase 4)', () => {
  it('holds the selected slot and moves to the payment step', async () => {
    const store = renderBooking();

    expect(await screen.findByRole('heading', { name: 'Dr Jane Smith' })).toBeInTheDocument();
    fireEvent.click(await screen.findByRole('button', { name: '09:00' }));
    fireEvent.click(screen.getByRole('button', { name: 'Hold slot & continue' }));

    expect(await screen.findByText('Payment step')).toBeInTheDocument();
    expect(createBody).toMatchObject({
      doctorId: DOCTOR_ID,
      startTime: '09:00',
      consultationType: 'IN_PERSON',
    });
    await waitFor(() => {
      expect(store.getState().booking.paymentId).toBe('p1');
      expect(store.getState().booking.holdId).toBe('h1');
    });
    expect(store.getState().booking.selectedSlot).toBe('09:00');
    expect(store.getState().booking.payable).toBe(45000);
  });

  it('applies a coupon to the preview', async () => {
    renderBooking();
    await screen.findByRole('heading', { name: 'Dr Jane Smith' });

    fireEvent.change(screen.getByLabelText('Coupon code'), { target: { value: 'SAVE10' } });
    fireEvent.click(screen.getByRole('button', { name: 'Apply' }));

    expect(await screen.findByText(/SAVE10 applied/)).toBeInTheDocument();
  });
});
