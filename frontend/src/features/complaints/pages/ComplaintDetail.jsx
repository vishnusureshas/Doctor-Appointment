import { Link, useParams } from 'react-router-dom';
import Badge from '../../../components/Badge';
import Card from '../../../components/Card';
import ErrorState from '../../../components/ErrorState';
import { statusTone } from '../../../components/badgeMap';
import { useGetComplaintQuery } from '../../../api/healthcareApi';
import { unwrap } from '../../../utils/envelope';
import { formatDate } from '../../../utils/format';

const STEPS = ['OPEN', 'IN_PROGRESS', 'RESOLVED'];

export default function ComplaintDetail() {
  const { id } = useParams();
  const { data, isLoading, error, refetch } = useGetComplaintQuery(id);
  const complaint = unwrap(data);

  if (isLoading) return <p className="text-sm text-slate-500">Loading complaint...</p>;

  if (error || !complaint) {
    return (
      <ErrorState
        message={error?.data?.message ?? 'Unable to load this complaint.'}
        onRetry={refetch}
      />
    );
  }

  const rejected = complaint.status === 'REJECTED';
  const activeIndex = rejected ? STEPS.indexOf('OPEN') : STEPS.indexOf(complaint.status);

  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <Link to="/patient/complaints" className="text-sm text-brand-600 hover:underline">
            Back to complaints
          </Link>
          <h1 className="mt-2 text-xl font-semibold text-slate-900">{complaint.subject}</h1>
          <p className="mt-1 text-sm text-slate-500">
            {complaint.priority} priority - raised{' '}
            {formatDate(complaint.createdAt, { dateStyle: 'full', timeStyle: 'short' })}
          </p>
        </div>
        <Badge tone={statusTone(complaint.status)}>{complaint.status.replaceAll('_', ' ')}</Badge>
      </div>

      <Card className="p-5">
        <h2 className="text-sm font-semibold uppercase tracking-wide text-slate-500">Timeline</h2>
        {rejected ? (
          <p className="mt-3 text-sm text-red-700">This complaint was rejected.</p>
        ) : (
          <ol className="mt-4 space-y-3">
            {STEPS.map((step, index) => {
              const done = index <= activeIndex;
              return (
                <li key={step} className="flex items-center gap-3">
                  <span
                    className={`flex h-6 w-6 items-center justify-center rounded-full border text-xs ${
                      done
                        ? 'border-brand-500 bg-brand-600 text-white'
                        : 'border-surface-border bg-white text-slate-400'
                    }`}
                  >
                    {index + 1}
                  </span>
                  <span className={done ? 'text-sm text-slate-800' : 'text-sm text-slate-400'}>
                    {step.replaceAll('_', ' ')}
                  </span>
                </li>
              );
            })}
          </ol>
        )}
      </Card>

      <Card className="p-5">
        <h2 className="text-sm font-semibold uppercase tracking-wide text-slate-500">
          Description
        </h2>
        <p className="mt-2 whitespace-pre-line text-sm text-slate-700">{complaint.description}</p>
      </Card>

      {complaint.resolution ? (
        <Card className="p-5">
          <h2 className="text-sm font-semibold uppercase tracking-wide text-slate-500">
            Resolution
          </h2>
          <p className="mt-2 whitespace-pre-line text-sm text-slate-700">{complaint.resolution}</p>
        </Card>
      ) : null}

      {complaint.appointmentId ? (
        <Link
          to={`/patient/appointments/${complaint.appointmentId}`}
          className="text-sm text-brand-600 hover:underline"
        >
          Related appointment
        </Link>
      ) : null}
    </div>
  );
}
