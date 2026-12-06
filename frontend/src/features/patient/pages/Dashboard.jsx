import { Link } from 'react-router-dom';
import Card from '../../../components/Card';
import ErrorState from '../../../components/ErrorState';
import { useGetPatientDashboardQuery } from '../../../api/patientsApi';
import { unwrap } from '../../../utils/envelope';
import { formatDate } from '../../../utils/format';

function StatCard({ label, value, to }) {
  const body = (
    <Card className="h-full p-5 transition hover:border-brand-300">
      <p className="text-sm text-slate-500">{label}</p>
      <p className="mt-2 text-2xl font-semibold text-slate-900">{value}</p>
    </Card>
  );
  return to ? <Link to={to}>{body}</Link> : body;
}

export default function Dashboard() {
  const { data, isLoading, error, refetch } = useGetPatientDashboardQuery();
  const dashboard = unwrap(data);
  const cards = dashboard?.cards ?? {};
  const upcoming = cards.upcoming;

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-xl font-semibold text-slate-900">Patient dashboard</h1>
        <p className="mt-1 text-sm text-slate-500">
          Your next appointment, records and notifications at a glance.
        </p>
      </div>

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
            <StatCard
              label="Upcoming appointment"
              value={upcoming ? formatDate(`${String(upcoming.appointmentDate).slice(0, 10)}T12:00:00`) : 'None'}
              to="/patient/appointments?status=CONFIRMED"
            />
            <StatCard
              label="Completed visits"
              value={cards.completed ?? 0}
              to="/patient/appointments?status=COMPLETED"
            />
            <StatCard
              label="Prescriptions"
              value={cards.prescriptions ?? 0}
              to="/patient/prescriptions"
            />
            <StatCard
              label="Unread notifications"
              value={cards.unread ?? 0}
              to="/patient/notifications"
            />
          </div>

          {upcoming ? (
            <Card className="p-5">
              <h2 className="text-sm font-semibold uppercase tracking-wide text-slate-500">
                Next visit
              </h2>
              <p className="mt-2 text-base font-medium text-slate-800">
                {upcoming.doctor?.fullName ?? 'Doctor'}
              </p>
              <p className="mt-1 text-sm text-slate-600">
                {formatDate(`${String(upcoming.appointmentDate).slice(0, 10)}T12:00:00`, {
                  dateStyle: 'full',
                })}{' '}
                at {upcoming.startTime}
              </p>
              <Link
                to={`/patient/appointments/${upcoming.id}`}
                className="mt-3 inline-flex rounded-md bg-brand-600 px-4 py-2 text-sm font-medium text-white hover:bg-brand-700"
              >
                View appointment
              </Link>
            </Card>
          ) : (
            <Card className="p-5 text-center">
              <p className="text-sm text-slate-500">No upcoming appointments.</p>
              <Link
                to="/doctors"
                className="mt-3 inline-flex rounded-md bg-brand-600 px-4 py-2 text-sm font-medium text-white hover:bg-brand-700"
              >
                Book appointment
              </Link>
            </Card>
          )}
        </>
      )}
    </div>
  );
}
