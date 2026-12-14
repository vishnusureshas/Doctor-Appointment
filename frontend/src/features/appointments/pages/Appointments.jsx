import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import Badge from '../../../components/Badge';
import Card from '../../../components/Card';
import EmptyState from '../../../components/EmptyState';
import ErrorState from '../../../components/ErrorState';
import Pagination from '../../../components/Pagination';
import { statusTone } from '../../../components/badgeMap';
import { useListAppointmentsQuery } from '../../../api/appointmentsApi';
import { unwrapList } from '../../../utils/envelope';
import { formatDate, formatMoney } from '../../../utils/format';
import { consultationLabel } from '../../../utils/labels';

const TABS = [
  { value: '', label: 'All' },
  { value: 'PENDING_PAYMENT', label: 'Pending payment' },
  { value: 'CONFIRMED', label: 'Confirmed' },
  { value: 'COMPLETED', label: 'Completed' },
  { value: 'CANCELLED_BY_PATIENT', label: 'Cancelled by me' },
  { value: 'CANCELLED_BY_DOCTOR', label: 'Cancelled by doctor' },
  { value: 'CANCELLED_BY_ADMIN', label: 'Cancelled by support' },
];

const dateLabel = (value) => formatDate(`${String(value).slice(0, 10)}T12:00:00`);

export default function Appointments() {
  const [params, setParams] = useSearchParams();
  const status = params.get('status') ?? '';
  const [page, setPage] = useState(1);

  const { data, isLoading, isFetching, error, refetch } = useListAppointmentsQuery({
    page,
    limit: 10,
    ...(status ? { status } : {}),
  });
  const { items, pagination } = unwrapList(data);

  const selectTab = (value) => {
    setPage(1);
    const next = new URLSearchParams(params);
    if (value) next.set('status', value);
    else next.delete('status');
    setParams(next, { replace: true });
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-slate-900">My Appointments</h1>
          <p className="mt-1 text-sm text-slate-500">
            Manage upcoming visits, payments and follow-ups.
          </p>
        </div>
        <Link
          to="/doctors"
          className="inline-flex rounded-md bg-brand-600 px-4 py-2 text-sm font-medium text-white hover:bg-brand-700"
        >
          Book appointment
        </Link>
      </div>

      <div className="flex flex-wrap gap-2" role="tablist" aria-label="Appointment status">
        {TABS.map((tab) => (
          <button
            key={tab.value || 'all'}
            type="button"
            role="tab"
            aria-selected={status === tab.value}
            onClick={() => selectTab(tab.value)}
            className={`rounded-full border px-3 py-1.5 text-xs font-medium ${
              status === tab.value
                ? 'border-brand-500 bg-brand-50 text-brand-700'
                : 'border-surface-border bg-white text-slate-600 hover:bg-surface-muted'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {isLoading ? (
        <p className="text-sm text-slate-500">Loading appointments...</p>
      ) : error ? (
        <ErrorState message={error?.data?.message ?? 'Unable to load appointments.'} onRetry={refetch} />
      ) : items.length === 0 ? (
        <EmptyState
          title="No appointments"
          message={
            status
              ? 'No appointments match this status.'
              : 'Book a consultation and it will show up here.'
          }
          action={
            <Link to="/doctors" className="text-sm font-medium text-brand-600 hover:underline">
              Find a doctor
            </Link>
          }
        />
      ) : (
        <div className={`space-y-3 ${isFetching ? 'opacity-70' : ''}`}>
          {items.map((appointment) => {
            const doctorName = appointment.doctor?.fullName ?? 'Doctor';
            return (
              <Card key={appointment.id} className="p-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="text-base font-semibold text-slate-900">{doctorName}</h2>
                      <Badge tone={statusTone(appointment.status)}>
                        {appointment.status.replaceAll('_', ' ')}
                      </Badge>
                    </div>
                    <p className="mt-1 text-sm text-slate-600">
                      {dateLabel(appointment.appointmentDate)} at {appointment.startTime}
                      {appointment.consultationType
                        ? ` - ${consultationLabel(appointment.consultationType)}`
                        : ''}
                    </p>
                    {appointment.doctor?.clinicName ? (
                      <p className="mt-0.5 text-xs text-slate-500">{appointment.doctor.clinicName}</p>
                    ) : null}
                  </div>
                  <div className="text-right">
                    <p className="text-sm font-semibold text-slate-800">
                      {formatMoney(appointment.payableAmount, appointment.currency)}
                    </p>
                    {appointment.payment ? (
                      <p className="mt-0.5 text-xs text-slate-500">
                        Payment: {appointment.payment.status.replaceAll('_', ' ')}
                      </p>
                    ) : null}
                  </div>
                </div>

                <div className="mt-4 flex flex-wrap gap-2">
                  <Link
                    to={`/patient/appointments/${appointment.id}`}
                    className="inline-flex items-center rounded-md border border-surface-border bg-white px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-surface-muted"
                  >
                    View details
                  </Link>
                  {appointment.status === 'PENDING_PAYMENT' && appointment.payment?.id ? (
                    <Link
                      to={`/patient/payment/${appointment.payment.id}`}
                      className="inline-flex items-center rounded-md bg-brand-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-brand-700"
                    >
                      Pay now
                    </Link>
                  ) : null}
                  {appointment.status === 'COMPLETED' ? (
                    <Link
                      to={`/patient/booking/${appointment.doctorId}`}
                      className="inline-flex items-center rounded-md border border-surface-border bg-white px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-surface-muted"
                    >
                      Book again
                    </Link>
                  ) : null}
                </div>
              </Card>
            );
          })}

          <Pagination
            page={pagination.page}
            totalPages={pagination.totalPages}
            onChange={setPage}
            className="pt-2"
          />
        </div>
      )}
    </div>
  );
}
