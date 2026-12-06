import { Link } from 'react-router-dom';
import Badge from '../../../components/Badge';
import Card from '../../../components/Card';
import EmptyState from '../../../components/EmptyState';
import ErrorState from '../../../components/ErrorState';
import { useListAppointmentsQuery } from '../../../api/appointmentsApi';
import { unwrapList } from '../../../utils/envelope';
import { formatDate } from '../../../utils/format';

const dateLabel = (value) => formatDate(`${String(value).slice(0, 10)}T12:00:00`);

export default function Consultations() {
  const { data, isLoading, isFetching, error, refetch } = useListAppointmentsQuery(
    { page: 1, limit: 50, status: 'CONFIRMED' },
    { pollingInterval: 30_000 },
  );
  const { items } = unwrapList(data);
  const videoVisits = items.filter((appointment) => appointment.consultationType === 'VIDEO');

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-xl font-semibold text-slate-900">Consultation rooms</h1>
        <p className="mt-1 text-sm text-slate-500">
          Confirmed video visits. The join button activates 10 minutes before the slot.
        </p>
      </div>

      {isLoading ? (
        <p className="text-sm text-slate-500">Loading consultations...</p>
      ) : error ? (
        <ErrorState
          message={error?.data?.message ?? 'Unable to load consultations.'}
          onRetry={refetch}
        />
      ) : videoVisits.length === 0 ? (
        <EmptyState
          title="No video consultations"
          message="Confirmed video appointments will appear here."
        />
      ) : (
        <div className={`space-y-3 ${isFetching ? 'opacity-70' : ''}`}>
          {videoVisits.map((appointment) => (
            <Card key={appointment.id} className="flex flex-wrap items-center justify-between gap-3 p-4">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <p className="font-medium text-slate-800">
                    {appointment.patient?.fullName ?? 'Patient'}
                  </p>
                  <Badge tone="green">Confirmed</Badge>
                  {appointment.meetingUrl ? <Badge tone="blue">Room ready</Badge> : null}
                </div>
                <p className="mt-1 text-sm text-slate-600">
                  {dateLabel(appointment.appointmentDate)} at {appointment.startTime}
                </p>
                {appointment.reason ? (
                  <p className="mt-0.5 text-xs text-slate-500">Reason: {appointment.reason}</p>
                ) : null}
              </div>
              <Link
                to={`/doctor/consultation/${appointment.id}`}
                className="inline-flex items-center rounded-md bg-brand-600 px-4 py-2 text-sm font-medium text-white hover:bg-brand-700"
              >
                Open room
              </Link>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
