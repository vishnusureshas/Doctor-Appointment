import { useState } from 'react';
import toast from 'react-hot-toast';
import Badge from '../../../components/Badge';
import Button from '../../../components/Button';
import ErrorState from '../../../components/ErrorState';
import Pagination from '../../../components/Pagination';
import { statusTone } from '../../../components/badgeMap';
import AdminHeader from '../components/AdminHeader';
import AdminTable from '../components/AdminTable';
import { useGetAdminRefundsQuery, useRetryAdminRefundMutation } from '../../../api/adminApi';
import { unwrapList } from '../../../utils/envelope';
import { handleApiError } from '../../../utils/errors';
import { formatMoney } from '../../../utils/format';
import { usePermissions } from '../../../utils/permissions';

const RETRYABLE = ['PENDING', 'PROCESSING', 'FAILED'];

export default function AdminRefunds() {
  const { can } = usePermissions();
  const [page, setPage] = useState(1);
  const { data, isLoading, isFetching, error } = useGetAdminRefundsQuery({ page, limit: 20 });
  const [retryRefund, { isLoading: retrying, originalArgs }] = useRetryAdminRefundMutation();
  const { items, pagination } = unwrapList(data);

  const retry = async (id) => {
    try {
      await retryRefund(id).unwrap();
      toast.success('Refund retried');
    } catch (err) {
      handleApiError(err?.data ?? err);
    }
  };

  const columns = [
    {
      key: 'paymentId',
      label: 'Payment',
      render: (row) => <span className="font-mono text-xs">{row.paymentId.slice(0, 8)}</span>,
    },
    { key: 'amount', label: 'Amount', render: (row) => formatMoney(row.amount, row.currency) },
    {
      key: 'status',
      label: 'Status',
      render: (row) => <Badge tone={statusTone(row.status)}>{row.status.replaceAll('_', ' ')}</Badge>,
    },
    { key: 'reason', label: 'Reason', render: (row) => row.reason ?? '-' },
    {
      key: 'requestedAt',
      label: 'Requested',
      render: (row) => new Date(row.requestedAt).toLocaleString(),
    },
    {
      key: 'actions',
      label: '',
      render: (row) =>
        RETRYABLE.includes(row.status) && can('payments.refund') ? (
          <Button
            variant="ghost"
            onClick={() => retry(row.id)}
            loading={retrying && originalArgs === row.id}
          >
            Retry
          </Button>
        ) : null,
    },
  ];

  return (
    <div className="space-y-5">
      <AdminHeader
        title="Refunds"
        description="Track refund lifecycle and retry stuck payouts."
      />

      {isLoading ? (
        <p className="text-sm text-slate-500">Loading refunds...</p>
      ) : error ? (
        <ErrorState message={error?.data?.message ?? 'Unable to load refunds.'} />
      ) : (
        <div className={`space-y-3 ${isFetching ? 'opacity-70' : ''}`}>
          <AdminTable columns={columns} rows={items} emptyMessage="No refunds found." />
          <Pagination page={pagination.page} totalPages={pagination.totalPages} onChange={setPage} />
        </div>
      )}
    </div>
  );
}
