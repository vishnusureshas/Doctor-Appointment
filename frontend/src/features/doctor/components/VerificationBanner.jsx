import Badge from '../../../components/Badge';
import { statusTone } from '../../../components/badgeMap';

const COPY = {
  PENDING: {
    title: 'Verification pending',
    message: 'Your profile is waiting for an administrator to review it.',
  },
  VERIFIED: {
    title: 'Profile verified',
    message: 'Patients can find and book appointments with you.',
  },
  REJECTED: {
    title: 'Verification needs attention',
    message: 'Review the feedback, update your profile and submit again.',
  },
  SUSPENDED: {
    title: 'Profile suspended',
    message: 'Bookings are paused. Contact support if you think this is a mistake.',
  },
};

export default function VerificationBanner({ doctor }) {
  const status = doctor?.verificationStatus ?? 'PENDING';
  const copy = COPY[status] ?? COPY.PENDING;

  return (
    <div className="rounded-lg border border-surface-border bg-white p-5">
      <div className="flex flex-wrap items-center gap-2">
        <h2 className="text-base font-semibold text-slate-900">{copy.title}</h2>
        <Badge tone={statusTone(status)}>{status.replaceAll('_', ' ')}</Badge>
      </div>
      <p className="mt-1 text-sm text-slate-600">{copy.message}</p>
      {status === 'REJECTED' && doctor?.rejectionReason ? (
        <p className="mt-3 rounded-md bg-red-50 p-3 text-sm text-red-700">
          Reason: {doctor.rejectionReason}
        </p>
      ) : null}
      {doctor?.reviewedAt ? (
        <p className="mt-2 text-xs text-slate-400">
          Last reviewed {new Date(doctor.reviewedAt).toLocaleDateString(undefined, { dateStyle: 'medium' })}
        </p>
      ) : null}
    </div>
  );
}
