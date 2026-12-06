import { useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import toast from 'react-hot-toast';
import Badge from '../../../components/Badge';
import Button from '../../../components/Button';
import Card from '../../../components/Card';
import ErrorState from '../../../components/ErrorState';
import Modal from '../../../components/Modal';
import Textarea from '../../../components/Textarea';
import { statusTone } from '../../../components/badgeMap';
import {
  useCancelAppointmentMutation,
  useCompleteAppointmentMutation,
  useCreateAppointmentSessionMutation,
  useGetAppointmentQuery,
  useLazyJoinAppointmentQuery,
  useMarkAppointmentNoShowMutation,
} from '../../../api/appointmentsApi';
import { useGetPublicSettingsQuery } from '../../../api/settingsApi';
import { unwrap } from '../../../utils/envelope';
import { handleApiError } from '../../../utils/errors';
import { formatDate, formatMoney } from '../../../utils/format';
import { consultationLabel } from '../../../utils/labels';

const toMillis = (appointment) => {
  const date = String(appointment.appointmentDate).slice(0, 10);
  const [year, month, day] = date.split('-').map(Number);
  const [hour, minute] = String(appointment.startTime).split(':').map(Number);
  const guess = Date.UTC(year, month - 1, day, hour, minute);
  try {
    const formatter = new Intl.DateTimeFormat('en-US', {
      timeZone: appointment.timezone || 'UTC',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: false,
    });
    const parts = Object.fromEntries(
      formatter
        .formatToParts(new Date(guess))
        .filter((part) => part.type !== 'literal')
        .map((part) => [part.type, part.value]),
    );
    const asUtc = Date.UTC(
      Number(parts.year),
      Number(parts.month) - 1,
      Number(parts.day),
      Number(parts.hour),
      Number(parts.minute),
      Number(parts.second),
    );
    return guess - (asUtc - guess);
  } catch {
    return new Date(`${date}T${appointment.startTime}:00`).getTime();
  }
};

const dateLabel = (value) =>
  formatDate(`${String(value).slice(0, 10)}T12:00:00`, {
    weekday: 'long',
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  });

function DetailRow({ label, children }) {
  return (
    <div className="flex justify-between gap-4 py-2 text-sm">
      <dt className="text-slate-500">{label}</dt>
      <dd className="text-right text-slate-800">{children}</dd>
    </div>
  );
}

export default function DoctorAppointmentDetail() {
  const { id } = useParams();
  const { data, isLoading, error, refetch } = useGetAppointmentQuery(id);
  const { data: settingsResponse } = useGetPublicSettingsQuery();
  const [cancelAppointment, { isLoading: cancelling }] = useCancelAppointmentMutation();
  const [completeAppointment, { isLoading: completing }] = useCompleteAppointmentMutation();
  const [markNoShow, { isLoading: markingNoShow }] = useMarkAppointmentNoShowMutation();
  const [createSession, { isLoading: starting }] = useCreateAppointmentSessionMutation();
  const [fetchJoin, { isFetching: joining }] = useLazyJoinAppointmentQuery();

  const appointment = unwrap(data);
  const settings = unwrap(settingsResponse);

  const [cancelOpen, setCancelOpen] = useState(false);
  const [cancelReason, setCancelReason] = useState('');
  const [completeOpen, setCompleteOpen] = useState(false);
  const [notes, setNotes] = useState('');

  const startMs = useMemo(() => (appointment ? toMillis(appointment) : 0), [appointment]);
  const endMs = useMemo(() => {
    if (!appointment) return 0;
    const [hour, minute] = String(appointment.endTime ?? appointment.startTime)
      .split(':')
      .map(Number);
    const [startHour, startMinute] = String(appointment.startTime).split(':').map(Number);
    return startMs + ((hour * 60 + minute - (startHour * 60 + startMinute)) * 60_000);
  }, [appointment, startMs]);
  const joinOpen = Boolean(
    startMs && Date.now() >= startMs - 10 * 60_000 && Date.now() <= startMs + 30 * 60_000,
  );
  const noShowAvailable = Boolean(endMs && Date.now() >= endMs + 15 * 60_000);

  if (isLoading) return <p className="text-sm text-slate-500">Loading appointment...</p>;

  if (error || !appointment) {
    return (
      <ErrorState
        message={error?.data?.message ?? 'Unable to load this appointment.'}
        onRetry={refetch}
      />
    );
  }

  const isConfirmed = appointment.status === 'CONFIRMED';

  const submitCancel = async () => {
    try {
      await cancelAppointment({ id, reason: cancelReason.trim() }).unwrap();
      toast.success('Appointment cancelled');
      setCancelOpen(false);
      setCancelReason('');
      refetch();
    } catch (err) {
      handleApiError(err?.data ?? err);
    }
  };

  const submitComplete = async () => {
    try {
      await completeAppointment({ id, notes: notes.trim() || undefined }).unwrap();
      toast.success('Appointment marked complete');
      setCompleteOpen(false);
      refetch();
    } catch (err) {
      handleApiError(err?.data ?? err);
    }
  };

  const submitNoShow = async () => {
    try {
      await markNoShow(id).unwrap();
      toast.success('Appointment marked as no-show');
      refetch();
    } catch (err) {
      handleApiError(err?.data ?? err);
    }
  };

  const startAndJoin = async () => {
    try {
      const response = await createSession(id).unwrap();
      const info = unwrap(response);
      if (!info?.meetingUrl) {
        toast.error('The video room could not be created.');
        return;
      }
      window.open(info.meetingUrl, '_blank', 'noopener,noreferrer');
      refetch();
    } catch (err) {
      handleApiError(err?.data ?? err);
    }
  };

  const join = async () => {
    try {
      const response = await fetchJoin(id).unwrap();
      const info = unwrap(response);
      if (!info?.meetingUrl) {
        toast.error('Start the session first to create the consultation room.');
        return;
      }
      window.open(info.meetingUrl, '_blank', 'noopener,noreferrer');
    } catch (err) {
      handleApiError(err?.data ?? err);
    }
  };

  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <Link to="/doctor/appointments" className="text-sm text-brand-600 hover:underline">
            Back to appointments
          </Link>
          <h1 className="mt-2 text-xl font-semibold text-slate-900">
            {appointment.patient?.fullName ?? 'Patient'}
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            #{appointment.id.slice(0, 8)} &middot; {consultationLabel(appointment.consultationType)}
          </p>
        </div>
        <Badge tone={statusTone(appointment.status)}>
          {appointment.status.replaceAll('_', ' ')}
        </Badge>
      </div>

      <Card className="p-5">
        <dl className="divide-y divide-surface-border">
          <DetailRow label="Date">{dateLabel(appointment.appointmentDate)}</DetailRow>
          <DetailRow label="Time">
            {appointment.startTime}
            {appointment.endTime ? ` - ${appointment.endTime}` : ''} ({appointment.timezone})
          </DetailRow>
          <DetailRow label="Patient">
            {appointment.patient?.fullName ?? 'Patient'}
          </DetailRow>
          {appointment.clinic ? (
            <DetailRow label="Location">
              {[appointment.clinic.name, appointment.clinic.address, appointment.clinic.city]
                .filter(Boolean)
                .join(' · ')}
            </DetailRow>
          ) : null}
          {appointment.reason ? <DetailRow label="Reason">{appointment.reason}</DetailRow> : null}
          {appointment.notes ? <DetailRow label="Notes">{appointment.notes}</DetailRow> : null}
          <DetailRow label="Fee">{formatMoney(appointment.fee, appointment.currency)}</DetailRow>
          <DetailRow label="Payable">
            <span className="font-semibold">
              {formatMoney(appointment.payableAmount, appointment.currency)}
            </span>
          </DetailRow>
          {appointment.payment ? (
            <DetailRow label="Payment">{appointment.payment.status}</DetailRow>
          ) : null}
          {appointment.cancellationReason ? (
            <DetailRow label="Cancellation reason">{appointment.cancellationReason}</DetailRow>
          ) : null}
        </dl>
      </Card>

      <Card className="p-5">
        <h2 className="text-sm font-semibold uppercase tracking-wide text-slate-500">Actions</h2>
        <div className="mt-3 flex flex-wrap gap-2">
          {isConfirmed ? (
            <>
              {appointment.consultationType === 'VIDEO' ? (
                <>
                  <Button loading={starting} onClick={startAndJoin}>
                    {appointment.meetingUrl ? 'Open consultation room' : 'Start session'}
                  </Button>
                  <Button
                    variant="secondary"
                    loading={joining}
                    disabled={!joinOpen || !appointment.meetingUrl}
                    onClick={join}
                  >
                    {joinOpen ? 'Join consultation' : 'Join opens 10 min before'}
                  </Button>
                </>
              ) : null}
              <Button variant="secondary" onClick={() => setCompleteOpen(true)}>
                Complete visit
              </Button>
              <Button
                variant="secondary"
                loading={markingNoShow}
                disabled={!noShowAvailable}
                title={noShowAvailable ? undefined : 'Available 15 minutes after the slot ends'}
                onClick={submitNoShow}
              >
                Mark no-show
              </Button>
              <Button variant="danger" onClick={() => setCancelOpen(true)}>
                Cancel appointment
              </Button>
            </>
          ) : null}
          {appointment.status === 'COMPLETED' ? (
            <>
              {appointment.prescription ? (
                <Link
                  to={`/doctor/prescriptions?appointmentId=${appointment.id}`}
                  className="inline-flex items-center rounded-md border border-surface-border bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-surface-muted"
                >
                  {appointment.prescription.isPublished ? 'View prescription' : 'Edit prescription'}
                </Link>
              ) : (
                <Link
                  to={`/doctor/prescriptions?appointmentId=${appointment.id}`}
                  className="inline-flex items-center rounded-md bg-brand-600 px-4 py-2 text-sm font-medium text-white hover:bg-brand-700"
                >
                  Write prescription
                </Link>
              )}
            </>
          ) : null}
        </div>
        {isConfirmed && appointment.consultationType === 'VIDEO' ? (
          <p className="mt-3 text-xs text-slate-500">
            The room opens 10 minutes before the appointment and remains open for 30 minutes.
          </p>
        ) : null}
      </Card>

      <Modal
        open={completeOpen}
        title="Complete appointment"
        onClose={() => setCompleteOpen(false)}
        footer={
          <>
            <Button variant="secondary" onClick={() => setCompleteOpen(false)}>
              Cancel
            </Button>
            <Button loading={completing} onClick={submitComplete}>
              Mark complete
            </Button>
          </>
        }
      >
        <div className="space-y-3">
          <p className="rounded-md bg-surface-muted p-3 text-xs text-slate-600">
            Completing unlocks patient reviews. Add visit notes for your records.
          </p>
          <Textarea
            label="Visit notes (optional)"
            rows={4}
            maxLength={2000}
            value={notes}
            onChange={(event) => setNotes(event.target.value)}
          />
        </div>
      </Modal>

      <Modal
        open={cancelOpen}
        title="Cancel appointment"
        onClose={() => setCancelOpen(false)}
        footer={
          <>
            <Button variant="secondary" onClick={() => setCancelOpen(false)}>
              Keep appointment
            </Button>
            <Button variant="danger" loading={cancelling} onClick={submitCancel}>
              Cancel appointment
            </Button>
          </>
        }
      >
        <div className="space-y-3">
          <p className="rounded-md bg-surface-muted p-3 text-xs text-slate-600">
            Cancellation window: {settings?.cancellation_window_hours ?? 12} hours. Refunds follow
            the platform policy and are processed automatically.
          </p>
          <Textarea
            label="Reason (optional)"
            rows={3}
            maxLength={500}
            value={cancelReason}
            onChange={(event) => setCancelReason(event.target.value)}
          />
        </div>
      </Modal>
    </div>
  );
}
