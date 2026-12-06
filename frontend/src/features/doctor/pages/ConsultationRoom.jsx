import { useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import toast from 'react-hot-toast';
import Badge from '../../../components/Badge';
import Button from '../../../components/Button';
import Card from '../../../components/Card';
import ErrorState from '../../../components/ErrorState';
import { statusTone } from '../../../components/badgeMap';
import {
  useCreateAppointmentSessionMutation,
  useGetAppointmentQuery,
  useLazyJoinAppointmentQuery,
} from '../../../api/appointmentsApi';
import { unwrap } from '../../../utils/envelope';
import { handleApiError } from '../../../utils/errors';
import { formatDate } from '../../../utils/format';

const startMillis = (appointment) => {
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
    );
    return guess - (asUtc - guess);
  } catch {
    return new Date(`${date}T${appointment.startTime}:00`).getTime();
  }
};

const relative = (milliseconds) => {
  const minutes = Math.ceil(Math.abs(milliseconds) / 60_000);
  if (minutes < 60) return `${minutes} min`;
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return rest ? `${hours}h ${rest}m` : `${hours}h`;
};

export default function ConsultationRoom() {
  const { id } = useParams();
  const { data, isLoading, error, refetch } = useGetAppointmentQuery(id);
  const [createSession, { isLoading: starting }] = useCreateAppointmentSessionMutation();
  const [fetchJoin, { isFetching: joining }] = useLazyJoinAppointmentQuery();
  const [now, setNow] = useState(Date.now());

  const appointment = unwrap(data);

  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 30_000);
    return () => clearInterval(timer);
  }, []);

  const startAt = useMemo(
    () => (appointment ? startMillis(appointment) : 0),
    [appointment],
  );
  const joinFrom = startAt - 10 * 60_000;
  const joinUntil = startAt + 30 * 60_000;
  const joinOpen = Boolean(startAt && now >= joinFrom && now <= joinUntil);
  const opensIn = joinFrom - now;
  const closesIn = joinUntil - now;

  if (isLoading) return <p className="text-sm text-slate-500">Loading consultation...</p>;
  if (error || !appointment) {
    return (
      <ErrorState
        message={error?.data?.message ?? 'Unable to load this consultation.'}
        onRetry={refetch}
      />
    );
  }

  const isVideo = appointment.consultationType === 'VIDEO';
  const isConfirmed = appointment.status === 'CONFIRMED';

  const startAndJoin = async () => {
    try {
      const response = await createSession(id).unwrap();
      const info = unwrap(response);
      if (!info?.meetingUrl) {
        toast.error('The consultation room could not be created.');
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
        toast.error('Start the session first to create the room link.');
        return;
      }
      window.open(info.meetingUrl, '_blank', 'noopener,noreferrer');
    } catch (err) {
      handleApiError(err?.data ?? err);
    }
  };

  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <div>
        <Link to="/doctor/consultation" className="text-sm text-brand-600 hover:underline">
          Back to consultations
        </Link>
        <h1 className="mt-2 text-xl font-semibold text-slate-900">Consultation room</h1>
      </div>

      <Card className="p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-lg font-semibold text-slate-900">
              {appointment.patient?.fullName ?? 'Patient'}
            </p>
            <p className="mt-1 text-sm text-slate-600">
              {formatDate(`${String(appointment.appointmentDate).slice(0, 10)}T12:00:00`, {
                dateStyle: 'full',
              })}{' '}
              at {appointment.startTime} ({appointment.timezone})
            </p>
          </div>
          <Badge tone={statusTone(appointment.status)}>
            {appointment.status.replaceAll('_', ' ')}
          </Badge>
        </div>

        {appointment.reason ? (
          <p className="mt-3 rounded-md bg-surface-muted p-3 text-sm text-slate-600">
            Reason: {appointment.reason}
          </p>
        ) : null}

        <div className="mt-5 space-y-3">
          {!isVideo ? (
            <p className="text-sm text-slate-600">
              This is an {appointment.consultationType.replaceAll('_', ' ').toLowerCase()} visit,
              so there is no video room.
            </p>
          ) : !isConfirmed ? (
            <p className="text-sm text-slate-600">
              The room is available only for confirmed visits.
            </p>
          ) : (
            <>
              {!appointment.meetingUrl ? (
                <Button loading={starting} onClick={startAndJoin}>
                  Start session &amp; open room
                </Button>
              ) : (
                <Button loading={joining} disabled={!joinOpen} onClick={join}>
                  {joinOpen ? 'Join consultation' : 'Join window closed'}
                </Button>
              )}

              <p className="text-xs text-slate-500">
                {now < joinFrom
                  ? `The room opens in ${relative(opensIn)}.`
                  : now <= joinUntil
                    ? `The room closes in ${relative(closesIn)}.`
                    : 'The join window has closed.'}
              </p>
              {appointment.meetingUrl ? (
                <p className="text-xs text-slate-400">
                  A room link is ready. Use “Join consultation” inside the window.
                </p>
              ) : null}
            </>
          )}
        </div>
      </Card>
    </div>
  );
}
