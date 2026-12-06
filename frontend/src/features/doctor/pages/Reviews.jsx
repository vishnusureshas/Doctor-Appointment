import { useState } from 'react';
import toast from 'react-hot-toast';
import Button from '../../../components/Button';
import Card from '../../../components/Card';
import EmptyState from '../../../components/EmptyState';
import ErrorState from '../../../components/ErrorState';
import Pagination from '../../../components/Pagination';
import Rating from '../../../components/Rating';
import Textarea from '../../../components/Textarea';
import { useGetDoctorReviewsQuery } from '../../../api/doctorsApi';
import { useGetMyDoctorProfileQuery, useReplyToReviewMutation } from '../../../api/doctorApi';
import { unwrap, unwrapList } from '../../../utils/envelope';
import { formatDate } from '../../../utils/format';
import { handleApiError } from '../../../utils/errors';

export default function DoctorReviews() {
  const [page, setPage] = useState(1);
  const { data: profileResponse, isLoading: loadingProfile } = useGetMyDoctorProfileQuery();
  const doctor = unwrap(profileResponse);
  const { data, isLoading, error, refetch } = useGetDoctorReviewsQuery(
    { doctorId: doctor?.id, page, limit: 10 },
    { skip: !doctor?.id },
  );
  const [replyToReview, { isLoading: replying }] = useReplyToReviewMutation();
  const [drafts, setDrafts] = useState({});
  const [activeId, setActiveId] = useState(null);

  const { items, pagination } = unwrapList(data);

  const submitReply = async (id) => {
    const reply = (drafts[id] ?? '').trim();
    if (!reply) {
      toast.error('Write a reply first.');
      return;
    }
    try {
      await replyToReview({ id, reply }).unwrap();
      toast.success('Reply published');
      setDrafts((current) => ({ ...current, [id]: '' }));
      setActiveId(null);
      refetch();
    } catch (err) {
      handleApiError(err?.data ?? err);
    }
  };

  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-slate-900">Reviews</h1>
          <p className="mt-1 text-sm text-slate-500">
            Patient feedback after completed visits. Replies are public.
          </p>
        </div>
        {doctor ? <Rating value={doctor.ratingAvg} count={doctor.ratingCount} /> : null}
      </div>

      {loadingProfile || isLoading ? (
        <p className="text-sm text-slate-500">Loading reviews...</p>
      ) : error ? (
        <ErrorState message={error?.data?.message ?? 'Unable to load reviews.'} onRetry={refetch} />
      ) : items.length === 0 ? (
        <EmptyState
          title="No reviews yet"
          message="Reviews appear after patients complete a consultation."
        />
      ) : (
        <div className="space-y-3">
          {items.map((review) => (
            <Card key={review.id} className="p-4">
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
                  <p className="text-xs font-medium text-slate-500">Your reply</p>
                  <p className="mt-1 whitespace-pre-line text-sm text-slate-600">
                    {review.doctorReply}
                  </p>
                </div>
              ) : activeId === review.id ? (
                <div className="mt-3 space-y-2">
                  <Textarea
                    label="Your reply"
                    rows={3}
                    maxLength={1000}
                    value={drafts[review.id] ?? ''}
                    onChange={(event) =>
                      setDrafts((current) => ({ ...current, [review.id]: event.target.value }))
                    }
                  />
                  <div className="flex justify-end gap-2">
                    <Button variant="secondary" onClick={() => setActiveId(null)}>
                      Cancel
                    </Button>
                    <Button loading={replying} onClick={() => submitReply(review.id)}>
                      Publish reply
                    </Button>
                  </div>
                </div>
              ) : (
                <div className="mt-3">
                  <Button variant="secondary" onClick={() => setActiveId(review.id)}>
                    Reply
                  </Button>
                </div>
              )}
            </Card>
          ))}

          <Pagination page={pagination.page} totalPages={pagination.totalPages} onChange={setPage} />
        </div>
      )}
    </div>
  );
}
