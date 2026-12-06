import { describe, it, expect, beforeAll, afterAll, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor, within } from '@testing-library/react';
import { Provider } from 'react-redux';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { setupServer } from 'msw/node';
import { http, HttpResponse } from 'msw';
import { makeStore } from '../src/app/store';
import { setSession } from '../src/features/auth/authSlice';
import Availability from '../src/features/doctor/pages/Availability';
import Prescriptions from '../src/features/doctor/pages/Prescriptions';
import Earnings from '../src/features/doctor/pages/Earnings';
import Reviews from '../src/features/doctor/pages/Reviews';

const BASE = 'http://localhost:4000/api/v1';
const DOCTOR_ID = 'd1';
const PRESCRIPTION_ID = 'p1';
const REVIEW_ID = 'r1';

const doctor = {
  id: DOCTOR_ID,
  fullName: 'Dr Jane Smith',
  qualification: 'MBBS',
  registrationNumber: 'REG-123',
  verificationStatus: 'VERIFIED',
  ratingAvg: 4.5,
  ratingCount: 1,
  specializations: [],
  documents: [],
};

const availability = {
  id: 'a1',
  dayOfWeek: 'MONDAY',
  startTime: '09:00',
  endTime: '17:00',
  breakStart: null,
  breakEnd: null,
  slotDuration: 20,
  timezone: 'Asia/Kolkata',
  isActive: true,
};

const prescription = {
  id: PRESCRIPTION_ID,
  appointmentId: 'appt-1',
  isPublished: false,
  diagnosis: 'Seasonal allergy',
  items: [{ id: 'i1', medicineName: 'Cetirizine', dosage: '10mg' }],
  patient: { id: 'pat-1', fullName: 'Alice Patient' },
  appointment: { appointmentDate: '2026-11-20', startTime: '09:00' },
};

const review = {
  id: REVIEW_ID,
  rating: 5,
  comment: 'Very helpful consultation.',
  doctorReply: null,
  createdAt: '2026-11-21T10:00:00.000Z',
  patient: { id: 'pat-1', fullName: 'Alice Patient' },
};

let availabilityPatch = null;
let replyBody = null;
let publishCalls = 0;

const server = setupServer(
  http.get(`${BASE}/doctors/me`, () =>
    HttpResponse.json({ success: true, message: 'Doctor', data: doctor }),
  ),
  http.get(`${BASE}/doctors/me/availability`, () =>
    HttpResponse.json({ success: true, message: 'Availability', data: [availability] }),
  ),
  http.patch(`${BASE}/doctors/me/availability/:id`, async ({ request }) => {
    availabilityPatch = await request.json();
    return HttpResponse.json({
      success: true,
      message: 'Updated',
      data: { ...availability, ...availabilityPatch },
    });
  }),
  http.get(`${BASE}/settings`, () =>
    HttpResponse.json({
      success: true,
      message: 'Settings',
      data: {
        timezone: 'Asia/Kolkata',
        slot_duration_minutes: 20,
        payment_mode: 'test_sandbox',
      },
    }),
  ),
  http.get(`${BASE}/prescriptions`, () =>
    HttpResponse.json({
      success: true,
      message: 'Prescriptions',
      data: [prescription],
      pagination: { page: 1, limit: 20, total: 1, totalPages: 1 },
    }),
  ),
  http.get(`${BASE}/appointments`, () =>
    HttpResponse.json({
      success: true,
      message: 'Appointments',
      data: [
        {
          id: 'appt-1',
          appointmentDate: '2026-11-20',
          startTime: '09:00',
          status: 'COMPLETED',
          patient: { id: 'pat-1', fullName: 'Alice Patient' },
        },
      ],
      pagination: { page: 1, limit: 100, total: 1, totalPages: 1 },
    }),
  ),
  http.post(`${BASE}/prescriptions/:id/publish`, () => {
    publishCalls += 1;
    return HttpResponse.json({
      success: true,
      message: 'Published',
      data: { ...prescription, isPublished: true },
    });
  }),
  http.get(`${BASE}/doctors/me/earnings`, () =>
    HttpResponse.json({
      success: true,
      message: 'Earnings',
      data: { payable: 40000, gross: 50000, platformFee: 10000 },
    }),
  ),
  http.get(`${BASE}/doctors/me/transactions`, () =>
    HttpResponse.json({
      success: true,
      message: 'Transactions',
      data: [
        {
          id: 't1',
          paymentId: 'pay-123456789',
          grossAmount: 50000,
          platformFee: 10000,
          doctorAmount: 40000,
          currency: 'INR',
          payoutStatus: 'PENDING',
          createdAt: '2026-11-20T10:00:00.000Z',
          payment: { transactionId: 'txn-9001' },
        },
      ],
      pagination: { page: 1, limit: 20, total: 1, totalPages: 1 },
    }),
  ),
  http.get(`${BASE}/doctors/${DOCTOR_ID}/reviews`, () =>
    HttpResponse.json({
      success: true,
      message: 'Reviews',
      data: [review],
      pagination: { page: 1, limit: 10, total: 1, totalPages: 1 },
    }),
  ),
  http.post(`${BASE}/reviews/${REVIEW_ID}/reply`, async ({ request }) => {
    replyBody = await request.json();
    return HttpResponse.json({
      success: true,
      message: 'Reply saved',
      data: { ...review, doctorReply: replyBody.reply },
    });
  }),
);

beforeAll(() => server.listen({ onUnhandledRequest: 'error' }));
afterEach(() => {
  server.resetHandlers();
  availabilityPatch = null;
  replyBody = null;
  publishCalls = 0;
});
afterAll(() => server.close());

function renderPage(path, element) {
  const store = makeStore();
  store.dispatch(
    setSession({
      accessToken: 'token',
      user: { id: 'u1', email: 'doctor@example.com', role: 'DOCTOR', status: 'ACTIVE' },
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
}

describe('Doctor modules (plan §11 / Phase 6)', () => {
  it('lists weekly availability and pauses a window', async () => {
    renderPage('/doctor/availability', <Availability />);

    expect(await screen.findByRole('heading', { name: 'Availability' })).toBeInTheDocument();
    expect(await screen.findByText(/09:00/)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Pause' }));

    await waitFor(() => expect(availabilityPatch).toEqual({ isActive: false }));
  });

  it('publishes a prescription draft', async () => {
    renderPage('/doctor/prescriptions', <Prescriptions />);

    expect(await screen.findByText('Alice Patient')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Publish' }));

    const dialog = await screen.findByRole('dialog');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Publish' }));

    await waitFor(() => expect(publishCalls).toBe(1));
  });

  it('shows earnings summary and transaction history', async () => {
    renderPage('/doctor/earnings', <Earnings />);

    expect(await screen.findByRole('heading', { name: 'Earnings' })).toBeInTheDocument();
    expect(await screen.findByText('Payable now')).toBeInTheDocument();
    expect(await screen.findByText('txn-9001')).toBeInTheDocument();
    expect(screen.getByText('PENDING')).toBeInTheDocument();
  });

  it('replies to a patient review', async () => {
    renderPage('/doctor/reviews', <Reviews />);

    expect(await screen.findByText('Very helpful consultation.')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Reply' }));

    fireEvent.change(await screen.findByLabelText('Your reply'), {
      target: { value: 'Thank you for the feedback.' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Publish reply' }));

    await waitFor(() =>
      expect(replyBody).toEqual({ reply: 'Thank you for the feedback.' }),
    );
  });
});
