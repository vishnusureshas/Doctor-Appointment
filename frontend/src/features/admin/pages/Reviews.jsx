import { useState } from 'react';
import toast from 'react-hot-toast';
import Badge from '../../../components/Badge';
import Button from '../../../components/Button';
import ErrorState from '../../../components/ErrorState';
import Pagination from '../../../components/Pagination';
import Select from '../../../components/Select';
import Rating from '../../../components/Rating';
import { statusTone } from '../../../components/badgeMap';
import AdminHeader from '../components/AdminHeader';
import AdminTable from '../components/AdminTable';
import { useGetAdminReviewsQuery, useModerateAdminReviewMutation } from '../../../api/adminApi';
import { unwrapList } from '../../../utils/envelope';
import { handleApiError } from '../../../utils/errors';
import { formatDate } from '../../../utils/format';
import { usePermissions } from '../../../utils/permissions';

const STATUSES = ['', 'VISIBLE', 'HIDDEN', 'REMOVED'];

export default function AdminReviews() {
  const { can } = usePermissions();
  const [page, setPage] = useState(1);
  const [status, setStatus] = useState('');
  const { data, isLoading, isFetching, error } = useGetAdminReviewsQuery({
    page,
    limit: 20,
    ...(status ? { status } : {}),
  });
  const [moderateReview, { isLoading: moderating, originalArgs }] = useModerateAdminReviewMutation();
  const { items, pagination } = unwrapList(data);

  const moderate = async (review, nextStatus) => {
    try {
      await moderateReview({ id: review.id, status: nextStatus }).unwrap();
      toast.success(`Review marked ${nextStatus.toLowerCase()}`);
    } catch (err) {
      handleApiError(err?.data ?? err);
    }
  };

  const columns = [
    {
      key: 'doctor',
      label: 'Doctor',
      render: (row) => row.doctor?.fullName ?? '-',
    },
    {
      key: 'patient',
      label: 'Patient',
      render: (row) => row.patient?.fullName ?? '-',
    },
    {
      key: 'rating',
      label: 'Rating',
      render: (row) => <Rating value={row.rating} />,
    },
    {
      key: 'comment',
      label: 'Comment',
      render: (row) => <span className="line-clamp-2 max-w-xs">{row.comment ?? '-'}</span>,
    },
    {
      key: 'status',
      label: 'Status',
      render: (row) => <Badge tone={statusTone(row.status)}>{row.status}</Badge>,
    },
    {
      key: 'createdAt',
      label: 'Created',
      render: (row) => formatDate(row.createdAt),
    },
    {
      key: 'actions',
      label: '',
      render: (row) =>
        can('reviews.moderate') ? (
          <div className="flex gap-1">
            {row.status !== 'VISIBLE' ? (
              <Button
                variant="ghost"
                onClick={() => moderate(row, 'VISIBLE')}
                loading={moderating && originalArgs?.id === row.id}
              >
                Restore
              </Button>
            ) : (
              <Button
                variant="ghost"
                onClick={() => moderate(row, 'HIDDEN')}
                loading={moderating && originalArgs?.id === row.id}
              >
                Hide
              </Button>
            )}
            {row.status !== 'REMOVED' ? (
              <Button variant="ghost" onClick={() => moderate(row, 'REMOVED')}>
                Remove
              </Button>
            ) : null}
          </div>
        ) : null,
    },
  ];

  return (
    <div className="space-y-5">
      <AdminHeader
        title="Reviews"
        description="Moderate patient feedback shown on doctor profiles."
        actions={
          <Select aria-label="Review status" value={status} onChange={(e) => { setStatus(e.target.value); setPage(1); }}>
            {STATUSES.map((value) => (
              <option key={value || 'all'} value={value}>
                {value || 'All statuses'}
              </option>
            ))}
          </Select>
        }
      />

      {isLoading ? (
        <p className="text-sm text-slate-500">Loading reviews...</p>
      ) : error ? (
        <ErrorState message={error?.data?.message ?? 'Unable to load reviews.'} />
      ) : (
        <div className={`space-y-3 ${isFetching ? 'opacity-70' : ''}`}>
          <AdminTable columns={columns} rows={items} emptyMessage="No reviews found." />
          <Pagination page={pagination.page} totalPages={pagination.totalPages} onChange={setPage} />
        </div>
      )}
    </div>
  );
}
