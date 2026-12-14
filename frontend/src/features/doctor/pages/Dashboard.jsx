import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import Card from '../../../components/Card';
import ErrorState from '../../../components/ErrorState';
import Rating from '../../../components/Rating';
import StatCard from '../components/StatCard';
import VerificationBanner from '../components/VerificationBanner';
import {
  useGetDoctorChartsQuery,
  useGetDoctorDashboardQuery,
  useGetMyDoctorProfileQuery,
} from '../../../api/doctorApi';
import { unwrap } from '../../../utils/envelope';
import { formatDate, formatMoney } from '../../../utils/format';

const STATUS_KEYS = [
  'CONFIRMED',
  'COMPLETED',
  'CANCELLED_BY_PATIENT',
  'CANCELLED_BY_DOCTOR',
  'CANCELLED_BY_ADMIN',
];
const STATUS_LABELS = {
  CONFIRMED: 'Confirmed',
  COMPLETED: 'Completed',
  CANCELLED_BY_PATIENT: 'Cancelled by patient',
  CANCELLED_BY_DOCTOR: 'Cancelled by doctor',
  CANCELLED_BY_ADMIN: 'Cancelled by support',
};
const COLORS = {
  CONFIRMED: '#2563eb',
  COMPLETED: '#16a34a',
  CANCELLED_BY_PATIENT: '#dc2626',
  CANCELLED_BY_DOCTOR: '#f59e0b',
  CANCELLED_BY_ADMIN: '#7c3aed',
};

const dayLabel = (bucket) =>
  new Date(bucket).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });

export default function Dashboard() {
  const [range, setRange] = useState('7d');
  const { data: profileResponse } = useGetMyDoctorProfileQuery();
  const { data, isLoading, error, refetch } = useGetDoctorDashboardQuery();
  const {
    data: chartsResponse,
    isLoading: chartsLoading,
    error: chartsError,
    refetch: refetchCharts,
  } = useGetDoctorChartsQuery(range);

  const doctor = unwrap(profileResponse);
  const dashboard = unwrap(data);
  const charts = unwrap(chartsResponse);
  const cards = dashboard?.cards ?? {};
  const currency = doctor?.currency ?? 'INR';

  const appointmentSeries = useMemo(() => {
    const map = new Map();
    for (const row of charts?.appointments ?? []) {
      const key = String(row.bucket).slice(0, 10);
      if (!map.has(key)) map.set(key, { date: key });
      const entry = map.get(key);
      entry[row.status] = (entry[row.status] ?? 0) + Number(row.count ?? 0);
    }
    return [...map.values()].sort((a, b) => a.date.localeCompare(b.date));
  }, [charts]);

  const revenueSeries = useMemo(
    () =>
      (charts?.revenue ?? []).map((row) => ({
        date: String(row.bucket).slice(0, 10),
        revenue: Number(row.revenue ?? 0) / 100,
      })),
    [charts],
  );

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-slate-900">Doctor dashboard</h1>
          <p className="mt-1 text-sm text-slate-500">
            {doctor?.fullName ? `Welcome back, ${doctor.fullName}.` : 'Your practice at a glance.'}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link
            to="/doctor/appointments"
            className="inline-flex rounded-md bg-brand-600 px-4 py-2 text-sm font-medium text-white hover:bg-brand-700"
          >
            Today&apos;s appointments
          </Link>
          <Link
            to="/doctor/availability"
            className="inline-flex rounded-md border border-surface-border bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-surface-muted"
          >
            Manage availability
          </Link>
        </div>
      </div>

      {doctor ? <VerificationBanner doctor={doctor} /> : null}

      {isLoading ? (
        <p className="text-sm text-slate-500">Loading dashboard...</p>
      ) : error ? (
        <ErrorState
          message={error?.data?.message ?? 'Unable to load your dashboard.'}
          onRetry={refetch}
        />
      ) : (
        <>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <StatCard label="Today" value={cards.todays ?? 0} hint="Confirmed or awaiting payment" />
            <StatCard label="Upcoming" value={cards.upcoming ?? 0} hint="Confirmed visits" />
            <StatCard label="Completed" value={cards.completed ?? 0} hint="All time" />
            <StatCard label="Patients" value={cards.patients ?? 0} hint="Unique patients" />
            <StatCard
              label="Net revenue"
              value={formatMoney(cards.revenue ?? 0, currency)}
              hint="After platform fees"
            />
            <StatCard label="Cancelled" value={cards.cancelled ?? 0} hint="All time" />
          </div>

          <Card className="p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-sm font-semibold uppercase tracking-wide text-slate-500">
                Activity
              </h2>
              <div className="flex gap-2">
                {['7d', '30d'].map((option) => (
                  <button
                    key={option}
                    type="button"
                    aria-pressed={range === option}
                    onClick={() => setRange(option)}
                    className={`rounded-full border px-3 py-1 text-xs font-medium ${
                      range === option
                        ? 'border-brand-500 bg-brand-50 text-brand-700'
                        : 'border-surface-border bg-white text-slate-600'
                    }`}
                  >
                    {option === '7d' ? '7 days' : '30 days'}
                  </button>
                ))}
              </div>
            </div>

            {chartsLoading ? (
              <p className="mt-4 text-sm text-slate-500">Loading charts...</p>
            ) : chartsError ? (
              <div className="mt-4">
                <ErrorState
                  message={chartsError?.data?.message ?? 'Unable to load charts.'}
                  onRetry={refetchCharts}
                />
              </div>
            ) : (
              <div className="mt-4 grid gap-6 lg:grid-cols-2">
                <div>
                  <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-400">
                    Appointments by status
                  </h3>
                  <div className="mt-2 h-64">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={appointmentSeries}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                        <XAxis dataKey="date" tickFormatter={dayLabel} fontSize={11} />
                        <YAxis allowDecimals={false} fontSize={11} />
                        <Tooltip labelFormatter={dayLabel} />
                        <Legend />
                        {STATUS_KEYS.map((key) => (
                          <Bar
                            key={key}
                            dataKey={key}
                            name={STATUS_LABELS[key]}
                            fill={COLORS[key]}
                            stackId="status"
                          />
                        ))}
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </div>

                <div>
                  <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-400">
                    Net earnings
                  </h3>
                  <div className="mt-2 h-64">
                    <ResponsiveContainer width="100%" height="100%">
                      <LineChart data={revenueSeries}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                        <XAxis dataKey="date" tickFormatter={dayLabel} fontSize={11} />
                        <YAxis fontSize={11} />
                        <Tooltip
                          labelFormatter={dayLabel}
                          formatter={(value) => formatMoney(Number(value) * 100, currency)}
                        />
                        <Line
                          type="monotone"
                          dataKey="revenue"
                          name="Net revenue"
                          stroke="#2563eb"
                          strokeWidth={2}
                          dot={false}
                        />
                      </LineChart>
                    </ResponsiveContainer>
                  </div>
                </div>
              </div>
            )}
          </Card>
        </>
      )}

      <Card className="p-5">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-sm font-semibold uppercase tracking-wide text-slate-500">
            Recent reviews
          </h2>
          <Link to="/doctor/reviews" className="text-sm font-medium text-brand-600 hover:underline">
            All reviews
          </Link>
        </div>
        {dashboard?.recentReviews?.length ? (
          <ul className="mt-3 divide-y divide-surface-border">
            {dashboard.recentReviews.map((review) => (
              <li key={review.id} className="py-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <Rating value={review.rating} />
                  <span className="text-xs text-slate-400">
                    {formatDate(review.createdAt, { dateStyle: 'medium' })}
                  </span>
                </div>
                {review.comment ? (
                  <p className="mt-1 text-sm text-slate-600">{review.comment}</p>
                ) : (
                  <p className="mt-1 text-sm italic text-slate-400">No comment left.</p>
                )}
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-3 text-sm text-slate-500">No reviews yet.</p>
        )}
      </Card>
    </div>
  );
}
