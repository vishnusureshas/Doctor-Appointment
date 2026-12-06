import { useState } from 'react';
import EmptyState from '../../../components/EmptyState';
import ErrorState from '../../../components/ErrorState';
import Pagination from '../../../components/Pagination';
import Rating from '../../../components/Rating';
import { useGetDoctorReviewsQuery } from '../../../api/doctorsApi';
import { unwrapList } from '../../../utils/envelope';
import { formatDate } from '../../../utils/format';

export default function ReviewsTab({ doctor }) {
  const [page, setPage] = useState(1);
  const { data, isLoading, error, refetch } = useGetDoctorReviewsQuery({
    doctorId: doctor.id,
    page,
    limit: 10,
  });

  if (error) {
    return (
      <ErrorState message={error?.data?.message ?? 'Unable to load reviews.'} onRetry={refetch} />
    );
  }

  if (isLoading) {
    return <p className="text-sm text-slate-500">Loading reviews…</p>;
  }

  const { items, pagination } = unwrapList(data);

  if (items.length === 0) {
    return <EmptyState title="No reviews yet" message="Be the first to review after a completed visit." />;
  }

  return (
    <div className="space-y-4">
      <ul className="space-y-3">
        {items.map((review) => (
          <li key={review.id} className="rounded-lg border border-surface-border bg-white p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="text-sm font-medium text-slate-800">
                  {review.patient?.fullName ?? 'Patient'}
                </p>
                <p className="text-xs text-slate-400">{formatDate(review.createdAt)}</p>
              </div>
              <Rating value={review.rating} />
            </div>

            {review.comment ? (
              <p className="mt-3 whitespace-pre-line text-sm text-slate-600">{review.comment}</p>
            ) : (
              <p className="mt-3 text-sm italic text-slate-400">No comment left.</p>
            )}

            {review.doctorReply ? (
              <div className="mt-3 rounded-md bg-surface-muted p-3">
                <p className="text-xs font-medium text-slate-500">Doctor&apos;s reply</p>
                <p className="mt-1 whitespace-pre-line text-sm text-slate-600">{review.doctorReply}</p>
              </div>
            ) : null}
          </li>
        ))}
      </ul>

      <Pagination page={pagination.page} totalPages={pagination.totalPages} onChange={setPage} />
    </div>
  );
}
