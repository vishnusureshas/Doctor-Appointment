import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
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
  useGetAppointmentQuery,
  useLazyJoinAppointmentQuery,
  useRescheduleAppointmentMutation,
} from '../../../api/appointmentsApi';
import { useGetDoctorQuery } from '../../../api/doctorsApi';
import { useCreateReviewMutation, useRequestRefundMutation } from '../../../api/healthcareApi';
import { useGetPublicSettingsQuery } from '../../../api/settingsApi';
import { api } from '../../../api/baseQuery';
import SlotPicker from '../../booking/components/SlotPicker';
import { unwrap } from '../../../utils/envelope';
import { handleApiError } from '../../../utils/errors';
import { formatDate, formatMoney, nextDays } from '../../../utils/format';
import { consultationLabel } from '../../../utils/labels';

const DATES = nextDays(14);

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

export default function AppointmentDetail() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { data, isLoading, error, refetch } = useGetAppointmentQuery(id);
  const { data: settingsResponse } = useGetPublicSettingsQuery();
  const [cancelAppointment, { isLoading: cancelling }] = useCancelAppointmentMutation();
  const [rescheduleAppointment, { isLoading: rescheduling }] = useRescheduleAppointmentMutation();
  const [fetchJoin, { isFetching: joining }] = useLazyJoinAppointmentQuery();
  const [createReview, { isLoading: savingReview }] = useCreateReviewMutation();
  const [requestRefund, { isLoading: requestingRefund }] = useRequestRefundMutation();

  const appointment = unwrap(data);
  const settings = unwrap(settingsResponse);
  const { data: doctorResponse } = useGetDoctorQuery(appointment?.doctorId, {
    skip: !appointment?.doctorId,
  });
  const doctor = unwrap(doctorResponse);

  const [cancelOpen, setCancelOpen] = useState(false);
  const [cancelReason, setCancelReason] = useState('');
  const [rescheduleOpen, setRescheduleOpen] = useState(false);
  const [rescheduleDate, setRescheduleDate] = useState(DATES[0]);
  const [rescheduleType, setRescheduleType] = useState(
    appointment?.consultationType ?? 'IN_PERSON',
  );
  const [rescheduleClinicId, setRescheduleClinicId] = useState(appointment?.clinicId ?? '');
  const [rescheduleSlot, setRescheduleSlot] = useState(null);
  const [rating, setRating] = useState(5);
  const [comment, setComment] = useState('');
  const [refundOpen, setRefundOpen] = useState(false);
  const [refundReason, setRefundReason] = useState('');

  useEffect(() => {
    if (appointment?.consultationType) setRescheduleType(appointment.consultationType);
  }, [appointment?.consultationType]);

  useEffect(() => {
    setRescheduleClinicId(appointment?.clinicId ?? '');
  }, [appointment?.clinicId]);

  const startMs = useMemo(() => (appointment ? toMillis(appointment) : 0), [appointment]);
  const joinOpen = useMemo(
    () => Boolean(startMs && Date.now() >= startMs - 10 * 60_000 && Date.now() <= startMs + 30 * 60_000),
    [startMs],
  );

  if (isLoading) return <p className="text-sm text-slate-500">Loading appointment...</p>;

  if (error || !appointment) {
    return (
      <ErrorState
        message={error?.data?.message ?? 'Unable to load this appointment.'}
        onRetry={refetch}
      />
    );
  }

  const canCancel = appointment.status === 'CONFIRMED';
  const canReschedule = appointment.status === 'CONFIRMED';
  const canPay = appointment.status === 'PENDING_PAYMENT' && appointment.payment?.id;
  const canReview = appointment.status === 'COMPLETED' && !appointment.review;
  const canRequestRefund =
    appointment.status.startsWith('CANCELLED_') &&
    appointment.payment?.status === 'SUCCESS' &&
    !appointment.refunds?.length;
  const policy = settings?.refund_policy;
  const windowHours = settings?.cancellation_window_hours;

  const submitCancel = async () => {
    try {
      await cancelAppointment({ id, reason: cancelReason.trim() }).unwrap();
      toast.success('Appointment cancelled');
      setCancelOpen(false);
      setCancelReason('');
    } catch (err) {
      handleApiError(err?.data ?? err);
    }
  };

  const submitReschedule = async () => {
    if (!rescheduleSlot) {
      toast.error('Pick a new time slot first.');
      return;
    }
    try {
      const response = await rescheduleAppointment({
        id,
        appointmentDate: rescheduleDate,
        startTime: rescheduleSlot,
      }).unwrap();
      const created = unwrap(response);
      toast.success('Appointment rescheduled');
      setRescheduleOpen(false);
      navigate(`/patient/appointments/${created.id}`, { replace: true });
    } catch (err) {
      const payload = err?.data ?? err;
      if (payload?.code === 'SLOT_UNAVAILABLE') {
        api.util.invalidateTags(['Slot']);
        setRescheduleSlot(null);
      }
      handleApiError(payload);
    }
  };

  const join = async () => {
    try {
      const response = await fetchJoin(id).unwrap();
      const info = unwrap(response);
      if (!info?.meetingUrl) {
        toast.error('The consultation link is not ready yet.');
        return;
      }
      window.open(info.meetingUrl, '_blank', 'noopener,noreferrer');
    } catch (err) {
      handleApiError(err?.data ?? err);
    }
  };

  const submitRefund = async () => {
    try {
      await requestRefund({
        appointmentId: id,
        reason: refundReason.trim() || undefined,
      }).unwrap();
      toast.success('Refund requested');
      setRefundOpen(false);
      setRefundReason('');
    } catch (err) {
      handleApiError(err?.data ?? err);
    }
  };

  const submitReview = async (event) => {
    event.preventDefault();
    try {
      await createReview({
        appointmentId: id,
        rating,
        comment: comment.trim() || undefined,
      }).unwrap();
      toast.success('Thanks for your review');
      setComment('');
    } catch (err) {
      handleApiError(err?.data ?? err);
    }
  };

  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <Link to="/patient/appointments" className="text-sm text-brand-600 hover:underline">
            Back to appointments
          </Link>
          <h1 className="mt-2 text-xl font-semibold text-slate-900">Appointment details</h1>
          <p className="mt-1 text-sm text-slate-500">
            #{appointment.id.slice(0, 8)} - {appointment.doctor?.fullName ?? doctor?.fullName ?? 'Doctor'}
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
          <DetailRow label="Consultation">{consultationLabel(appointment.consultationType)}</DetailRow>
          <DetailRow label="Doctor">
            {appointment.doctor?.clinicName ?? doctor?.clinicName ?? 'Clinic details unavailable'}
          </DetailRow>
          {appointment.clinic ? (
            <DetailRow label="Location">
              {[appointment.clinic.name, appointment.clinic.address, appointment.clinic.city]
                .filter(Boolean)
                .join(' · ')}
            </DetailRow>
          ) : null}
          {appointment.reason ? <DetailRow label="Reason">{appointment.reason}</DetailRow> : null}
          {appointment.notes ? <DetailRow label="Doctor notes">{appointment.notes}</DetailRow> : null}
          <DetailRow label="Fee">{formatMoney(appointment.fee, appointment.currency)}</DetailRow>
          {appointment.discountAmount ? (
            <DetailRow label="Discount">
              -{formatMoney(appointment.discountAmount, appointment.currency)}
            </DetailRow>
          ) : null}
          <DetailRow label="Payable">
            <span className="font-semibold">
              {formatMoney(appointment.payableAmount, appointment.currency)}
            </span>
          </DetailRow>
          {appointment.cancellationReason ? (
            <DetailRow label="Cancellation reason">{appointment.cancellationReason}</DetailRow>
          ) : null}
        </dl>
      </Card>

      {appointment.refunds?.length ? (
        <Card className="p-5">
          <h2 className="text-sm font-semibold uppercase tracking-wide text-slate-500">Refunds</h2>
          <ul className="mt-3 space-y-2 text-sm">
            {appointment.refunds.map((refund) => (
              <li key={refund.id} className="flex items-center justify-between gap-3">
                <span className="text-slate-600">
                  {formatMoney(refund.amount, refund.currency)} - {refund.status.replaceAll('_', ' ')}
                </span>
                <span className="text-xs text-slate-400">
                  {formatDate(refund.requestedAt, { dateStyle: 'medium' })}
                </span>
              </li>
            ))}
          </ul>
        </Card>
      ) : null}

      <Card className="p-5">
        <h2 className="text-sm font-semibold uppercase tracking-wide text-slate-500">Actions</h2>
        <div className="mt-3 flex flex-wrap gap-2">
          {canPay ? (
            <Link
              to={`/patient/payment/${appointment.payment.id}`}
              className="inline-flex items-center rounded-md bg-brand-600 px-4 py-2 text-sm font-medium text-white hover:bg-brand-700"
            >
              Pay now
            </Link>
          ) : null}
          {appointment.status === 'CONFIRMED' ? (
            <Button onClick={join} loading={joining} disabled={!joinOpen}>
              {joinOpen ? 'Join consultation' : 'Join opens 10 min before'}
            </Button>
          ) : null}
          {canReschedule ? (
            <Button variant="secondary" onClick={() => setRescheduleOpen(true)}>
              Reschedule
            </Button>
          ) : null}
          {canCancel ? (
            <Button variant="danger" onClick={() => setCancelOpen(true)}>
              Cancel appointment
            </Button>
          ) : null}
          {canRequestRefund ? (
            <Button variant="secondary" onClick={() => setRefundOpen(true)}>
              Request refund
            </Button>
          ) : null}
          {appointment.prescription?.isPublished ? (
            <Link
              to={`/patient/prescriptions/${appointment.prescription.id}`}
              className="inline-flex items-center rounded-md border border-surface-border bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-surface-muted"
            >
              View prescription
            </Link>
          ) : null}
          <Link
            to={`/patient/complaints?appointmentId=${appointment.id}`}
            className="inline-flex items-center rounded-md border border-surface-border bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-surface-muted"
          >
            Report an issue
          </Link>
        </div>
        {appointment.status === 'CONFIRMED' && !joinOpen ? (
          <p className="mt-3 text-xs text-slate-500">
            The video room opens 10 minutes before the appointment and stays open for 30 minutes.
          </p>
        ) : null}
      </Card>

      {canReview ? (
        <Card className="p-5">
          <h2 className="text-sm font-semibold uppercase tracking-wide text-slate-500">
            Rate your visit
          </h2>
          <form className="mt-3 space-y-3" onSubmit={submitReview}>
            <div className="flex items-center gap-2">
              {[1, 2, 3, 4, 5].map((value) => (
                <button
                  key={value}
                  type="button"
                  aria-pressed={rating === value}
                  aria-label={`${value} star${value === 1 ? '' : 's'}`}
                  onClick={() => setRating(value)}
                  className={`rounded-md border px-3 py-1.5 text-sm ${
                    rating >= value
                      ? 'border-amber-300 bg-amber-50 text-amber-700'
                      : 'border-surface-border bg-white text-slate-500'
                  }`}
                >
                  {value}
                </button>
              ))}
            </div>
            <Textarea
              label="Comment (optional)"
              rows={3}
              maxLength={1000}
              value={comment}
              onChange={(event) => setComment(event.target.value)}
            />
            <Button type="submit" loading={savingReview}>
              Submit review
            </Button>
          </form>
        </Card>
      ) : null}

      {appointment.review ? (
        <Card className="p-5">
          <h2 className="text-sm font-semibold uppercase tracking-wide text-slate-500">Your review</h2>
          <p className="mt-2 text-sm text-slate-700">{appointment.review.rating} / 5</p>
          {appointment.review.comment ? (
            <p className="mt-1 text-sm text-slate-600">{appointment.review.comment}</p>
          ) : null}
        </Card>
      ) : null}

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
          {policy ? (
            <p className="rounded-md bg-surface-muted p-3 text-xs text-slate-600">
              Cancellation is allowed up to {windowHours ?? 0} hours before the appointment. Refund:
              {' '}{policy.hours24}% with 24+ hours notice, {policy.hours12}% with 12+ hours notice.
            </p>
          ) : null}
          <Textarea
            label="Reason (optional)"
            rows={3}
            maxLength={500}
            value={cancelReason}
            onChange={(event) => setCancelReason(event.target.value)}
          />
        </div>
      </Modal>

      <Modal
        open={refundOpen}
        title="Request refund"
        onClose={() => setRefundOpen(false)}
        footer={
          <>
            <Button variant="secondary" onClick={() => setRefundOpen(false)}>
              Close
            </Button>
            <Button loading={requestingRefund} onClick={submitRefund}>
              Request refund
            </Button>
          </>
        }
      >
        <div className="space-y-3">
          <p className="rounded-md bg-surface-muted p-3 text-xs text-slate-600">
            Refunds are calculated from the cancellation policy
            {policy
              ? `: ${policy.hours24}% with 24+ hours notice, ${policy.hours12}% with 12+ hours notice`
              : ''}
            .
          </p>
          <Textarea
            label="Reason (optional)"
            rows={3}
            maxLength={500}
            value={refundReason}
            onChange={(event) => setRefundReason(event.target.value)}
          />
        </div>
      </Modal>

      <Modal
        open={rescheduleOpen}
        title="Reschedule appointment"
        onClose={() => setRescheduleOpen(false)}
        footer={
          <>
            <Button variant="secondary" onClick={() => setRescheduleOpen(false)}>
              Close
            </Button>
            <Button loading={rescheduling} onClick={submitReschedule}>
              Confirm new time
            </Button>
          </>
        }
      >
        {doctor ? (
          <SlotPicker
            doctor={doctor}
            date={rescheduleDate}
            consultationType={rescheduleType}
            selectedSlot={rescheduleSlot}
            clinicId={rescheduleClinicId}
            lockClinic
            onDateChange={(value) => {
              setRescheduleDate(value);
              setRescheduleSlot(null);
            }}
            onTypeChange={(value) => {
              setRescheduleType(value);
              setRescheduleSlot(null);
            }}
            onSelect={setRescheduleSlot}
          />
        ) : (
          <p className="text-sm text-slate-500">Loading available slots...</p>
        )}
      </Modal>
    </div>
  );
}
