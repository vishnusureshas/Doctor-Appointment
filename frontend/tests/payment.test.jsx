import { describe, it, expect, beforeAll, afterAll, afterEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { Provider } from 'react-redux';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { setupServer } from 'msw/node';
import { http, HttpResponse } from 'msw';
import { makeStore } from '../src/app/store';
import { setSession } from '../src/features/auth/authSlice';
import Payment from '../src/features/booking/pages/Payment';
import BookingSuccess from '../src/features/booking/pages/BookingSuccess';

const BASE = 'http://localhost:4000/api/v1';

let verifyBody = null;

const server = setupServer(
  http.get(`${BASE}/payments/p1`, () =>
    HttpResponse.json({
      success: true,
      message: 'Payment',
      data: {
        id: 'p1',
        orderId: 'ord_h1',
        amount: 45000,
        currency: 'INR',
        status: 'CREATED',
        gateway: 'razorpay',
        createdAt: new Date().toISOString(),
      },
    }),
  ),
  http.get(`${BASE}/settings`, () =>
    HttpResponse.json({
      success: true,
      message: 'Settings',
      data: { cancellation_window_hours: 12, payment_mode: 'test_sandbox' },
    }),
  ),
  http.post(`${BASE}/payments/create-order`, () =>
    HttpResponse.json({
      success: true,
      message: 'Payment order created',
      data: {
        mode: 'test_sandbox',
        gateway: 'razorpay',
        orderId: 'ord_h1',
        amount: 45000,
        currency: 'INR',
        sandbox: { txnId: 'sandbox_p1', signature: 'test-signature' },
      },
    }),
  ),
  http.post(`${BASE}/payments/verify`, async ({ request }) => {
    verifyBody = await request.json();
    return HttpResponse.json({
      success: true,
      message: 'Payment verified',
      data: { appointmentId: 'a1' },
    });
  }),
  http.get(`${BASE}/appointments/a1`, () =>
    HttpResponse.json({
      success: true,
      message: 'Appointment',
      data: {
        id: 'a1',
        appointmentDate: '2026-10-21T00:00:00.000Z',
        startTime: '09:00',
        endTime: '09:20',
        timezone: 'Asia/Kolkata',
        consultationType: 'IN_PERSON',
        status: 'CONFIRMED',
        payableAmount: 45000,
        currency: 'INR',
      },
    }),
  ),
);

beforeAll(() => server.listen({ onUnhandledRequest: 'error' }));
afterEach(() => server.resetHandlers());
afterAll(() => server.close());

describe('Sandbox payment (plan §13 / Phase 4)', () => {
  it('verifies a sandbox payment and shows the confirmed booking', async () => {
    const store = makeStore();
    store.dispatch(
      setSession({
        accessToken: 'token',
        user: { id: 'u1', email: 'patient@example.com', role: 'PATIENT', status: 'ACTIVE' },
      }),
    );

    render(
      <Provider store={store}>
        <MemoryRouter initialEntries={['/patient/payment/p1']}>
          <Routes>
            <Route path="/patient/payment/:paymentId" element={<Payment />} />
            <Route
              path="/patient/booking-success/:appointmentId"
              element={<BookingSuccess />}
            />
          </Routes>
        </MemoryRouter>
      </Provider>,
    );

    fireEvent.click(await screen.findByRole('button', { name: /^Pay / }));

    expect(await screen.findByRole('heading', { name: 'Booking confirmed' })).toBeInTheDocument();
    expect(verifyBody).toMatchObject({
      paymentId: 'p1',
      txnId: 'sandbox_p1',
      signature: 'test-signature',
    });
    expect(store.getState().booking.paymentId).toBeNull();
  });
});
