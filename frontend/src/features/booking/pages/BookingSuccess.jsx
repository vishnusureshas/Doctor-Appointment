import { Link, useLocation, useParams } from 'react-router-dom';
import Badge from '../../../components/Badge';
import Button from '../../../components/Button';
import Card from '../../../components/Card';
import ErrorState from '../../../components/ErrorState';
import { statusTone } from '../../../components/badgeMap';
import { useGetAppointmentQuery } from '../../../api/appointmentsApi';
import { useGetDoctorQuery } from '../../../api/doctorsApi';
import { unwrap } from '../../../utils/envelope';
import { formatDate, formatMoney } from '../../../utils/format';
import { consultationLabel } from '../../../utils/labels';
import { downloadAppointmentIcs } from '../../../utils/calendar';

export default function BookingSuccess() {
  const { appointmentId } = useParams();
  const location = useLocation();
  const doctorId = location.state?.doctorId;

  const { data, isLoading, error, refetch } = useGetAppointmentQuery(appointmentId);
  const { data: doctorResponse } = useGetDoctorQuery(doctorId, { skip: !doctorId });

  const appointment = unwrap(data);
  const doctor = unwrap(doctorResponse);

  if (isLoading) return <p className="text-sm text-slate-500">Loading booking…</p>;

  if (error || !appointment) {
    return (
      <ErrorState
        message={error?.data?.message ?? 'Unable to load this booking.'}
        onRetry={refetch}
      />
    );
  }

  const dateLabel = formatDate(appointment.appointmentDate, {
    weekday: 'long',
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  });

  return (
    <div className="mx-auto max-w-xl">
      <Card className="p-6 text-center">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-emerald-100 text-2xl text-emerald-700">
          ✓
        </div>
        <h1 className="mt-4 text-xl font-semibold text-slate-900">Booking confirmed</h1>
        <p className="mt-1 text-sm text-slate-500">
          Your appointment is confirmed. A confirmation has been added to your account.
        </p>

        <dl className="mt-6 space-y-3 rounded-lg border border-surface-border bg-surface-muted p-4 text-left text-sm">
          <div className="flex justify-between gap-3">
            <dt className="text-slate-500">Appointment</dt>
            <dd className="break-all text-right font-medium text-slate-800">#{appointment.id.slice(0, 8)}</dd>
          </div>
          {doctor ? (
            <div className="flex justify-between gap-3">
              <dt className="text-slate-500">Doctor</dt>
              <dd className="text-right text-slate-800">{doctor.fullName}</dd>
            </div>
          ) : null}
          <div className="flex justify-between gap-3">
            <dt className="text-slate-500">Date</dt>
            <dd className="text-right text-slate-800">{dateLabel}</dd>
          </div>
          <div className="flex justify-between gap-3">
            <dt className="text-slate-500">Time</dt>
            <dd className="text-right text-slate-800">
              {appointment.startTime}
              {appointment.endTime ? ` – ${appointment.endTime}` : ''}
            </dd>
          </div>
          <div className="flex justify-between gap-3">
            <dt className="text-slate-500">Type</dt>
            <dd className="text-right text-slate-800">
              {consultationLabel(appointment.consultationType)}
            </dd>
          </div>
          <div className="flex justify-between gap-3">
            <dt className="text-slate-500">Status</dt>
            <dd>
              <Badge tone={statusTone(appointment.status)}>{appointment.status.replaceAll('_', ' ')}</Badge>
            </dd>
          </div>
          <div className="flex justify-between gap-3">
            <dt className="text-slate-500">Paid</dt>
            <dd className="text-right font-medium text-slate-800">
              {formatMoney(appointment.payableAmount, appointment.currency)}
            </dd>
          </div>
        </dl>

        <div className="mt-5 flex flex-col gap-2 sm:flex-row">
          <Button className="flex-1" onClick={() => downloadAppointmentIcs(appointment)}>
            Add to calendar
          </Button>
          <Link
            to={`/patient/appointments/${appointment.id}`}
            className="inline-flex flex-1 items-center justify-center rounded-md border border-surface-border bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-surface-muted"
          >
            View appointment
          </Link>
        </div>

        <div className="mt-3 flex justify-center gap-4 text-sm">
          <Link to="/doctors" className="text-brand-600 hover:underline">
            Book another doctor
          </Link>
          <Link to="/patient/appointments" className="text-brand-600 hover:underline">
            My appointments
          </Link>
        </div>
      </Card>
    </div>
  );
}
