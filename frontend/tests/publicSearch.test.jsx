import { describe, it, expect, beforeAll, afterAll, afterEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import { Provider } from 'react-redux';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { setupServer } from 'msw/node';
import { http, HttpResponse } from 'msw';
import { makeStore } from '../src/app/store';
import DoctorsSearch from '../src/features/doctors/pages/DoctorsSearch';

const BASE = 'http://localhost:4000/api/v1';

const DOCTOR = {
  id: 'd1',
  fullName: 'Dr. Alice Heart',
  profilePhoto: null,
  qualification: 'MD, Cardiology',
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

let requestedUrl = null;

const server = setupServer(
  http.get(`${BASE}/specializations`, () =>
    HttpResponse.json({
      success: true,
      message: 'Specializations',
      data: [{ id: 's1', name: 'Cardiology', slug: 'cardiology', icon: null, sortOrder: 1 }],
    }),
  ),
  http.get(`${BASE}/clinics`, () =>
    HttpResponse.json({
      success: true,
      message: 'Clinics',
      data: [
        { id: 'c1', name: 'Heart Clinic', city: 'Boston', _count: { doctors: 1 } },
      ],
    }),
  ),
  http.get(`${BASE}/doctors`, ({ request }) => {
    requestedUrl = new URL(request.url);
    return HttpResponse.json({
      success: true,
      message: 'Doctors',
      data: [DOCTOR],
      pagination: { page: 2, limit: 12, total: 1, totalPages: 1 },
    });
  }),
);

beforeAll(() => server.listen({ onUnhandledRequest: 'error' }));
afterEach(() => {
  server.resetHandlers();
  requestedUrl = null;
});
afterAll(() => server.close());

function renderSearch(entry = '/doctors?specialization=cardiology&page=2') {
  render(
    <Provider store={makeStore()}>
      <MemoryRouter initialEntries={[entry]}>
        <Routes>
          <Route path="/doctors" element={<DoctorsSearch />} />
        </Routes>
      </MemoryRouter>
    </Provider>,
  );
}

describe('Public doctor search (plan A9.1 / Phase 3)', () => {
  it('renders results and forwards URL filters to the API', async () => {
    renderSearch();

    expect(await screen.findByText('Dr. Alice Heart')).toBeInTheDocument();
    expect(screen.getByText(/150\.00/)).toBeInTheDocument();
    expect(screen.getByText('1 doctor available')).toBeInTheDocument();
    expect(screen.getAllByText('Cardiology').length).toBeGreaterThan(0);

    await waitFor(() => expect(requestedUrl).not.toBeNull());
    expect(requestedUrl.searchParams.get('specialization')).toBe('cardiology');
    expect(requestedUrl.searchParams.get('page')).toBe('2');
    expect(requestedUrl.searchParams.get('limit')).toBe('12');
  });

  it('shows the empty state when no doctors match', async () => {
    server.use(
      http.get(`${BASE}/doctors`, () =>
        HttpResponse.json({
          success: true,
          message: 'Doctors',
          data: [],
          pagination: { page: 1, limit: 12, total: 0, totalPages: 0 },
        }),
      ),
    );

    renderSearch('/doctors');

    expect(await screen.findByText('No doctors found')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Clear filters' })).toBeInTheDocument();
  });
});
