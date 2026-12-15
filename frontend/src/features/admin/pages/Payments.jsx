import { useState } from 'react';
import toast from 'react-hot-toast';
import Badge from '../../../components/Badge';
import Button from '../../../components/Button';
import ErrorState from '../../../components/ErrorState';
import Input from '../../../components/Input';
import Modal from '../../../components/Modal';
import Pagination from '../../../components/Pagination';
import Select from '../../../components/Select';
import { statusTone } from '../../../components/badgeMap';
import AdminHeader from '../components/AdminHeader';
import AdminTable from '../components/AdminTable';
import { useGetAdminPaymentsQuery, useRefundAdminPaymentMutation } from '../../../api/adminApi';
import { unwrapList } from '../../../utils/envelope';
import { handleApiError } from '../../../utils/errors';
import { formatMoney } from '../../../utils/format';
import { usePermissions } from '../../../utils/permissions';

const STATUSES = [
  '',
  'CREATED',
  'PENDING',
  'SUCCESS',
  'FAILED',
  'REFUND_PENDING',
  'REFUNDED',
  'PARTIALLY_REFUNDED',
];

export default function AdminPayments() {
  const { can } = usePermissions();
  const [page, setPage] = useState(1);
  const [status, setStatus] = useState('');
  const [refundTarget, setRefundTarget] = useState(null);
  const [refundForm, setRefundForm] = useState({ amount: '', reason: '' });

  const { data, isLoading, isFetching, error } = useGetAdminPaymentsQuery({
    page,
    limit: 20,
    ...(status ? { status } : {}),
  });
  const [refundPayment, { isLoading: refunding }] = useRefundAdminPaymentMutation();
  const { items, pagination } = unwrapList(data);

  const openRefund = (payment) => {
    setRefundTarget(payment);
    setRefundForm({ amount: (payment.amount / 100).toString(), reason: '' });
  };

  const submitRefund = async () => {
    try {
      await refundPayment({
        id: refundTarget.id,
        ...(refundForm.amount ? { amount: Math.round(Number(refundForm.amount) * 100) } : {}),
        ...(refundForm.reason.trim() ? { reason: refundForm.reason.trim() } : {}),
      }).unwrap();
      toast.success('Refund processed');
      setRefundTarget(null);
    } catch (err) {
      handleApiError(err?.data ?? err);
    }
  };

  const columns = [
    {
      key: 'patient',
      label: 'Patient',
      render: (row) => row.patient?.fullName ?? '-',
    },
    {
      key: 'doctor',
      label: 'Doctor',
      render: (row) => row.doctor?.fullName ?? '-',
    },
    {
      key: 'amount',
      label: 'Amount',
      render: (row) => formatMoney(row.amount, row.currency),
    },
    {
      key: 'status',
      label: 'Status',
      render: (row) => <Badge tone={statusTone(row.status)}>{row.status.replaceAll('_', ' ')}</Badge>,
    },
    {
      key: 'createdAt',
      label: 'Created',
      render: (row) => new Date(row.createdAt).toLocaleString(),
    },
    {
      key: 'actions',
      label: '',
      render: (row) =>
        row.status === 'SUCCESS' && can('payments.refund') ? (
          <Button variant="ghost" onClick={() => openRefund(row)}>
            Refund
          </Button>
        ) : null,
    },
  ];

  return (
    <div className="space-y-5">
      <AdminHeader
        title="Payments"
        description="Inspect transactions and issue refunds."
        actions={
          <Select aria-label="Payment status" value={status} onChange={(e) => { setStatus(e.target.value); setPage(1); }}>
            {STATUSES.map((value) => (
              <option key={value || 'all'} value={value}>
                {value ? value.replaceAll('_', ' ') : 'All statuses'}
              </option>
            ))}
          </Select>
        }
      />

      {isLoading ? (
        <p className="text-sm text-slate-500">Loading payments...</p>
      ) : error ? (
        <ErrorState message={error?.data?.message ?? 'Unable to load payments.'} />
      ) : (
        <div className={`space-y-3 ${isFetching ? 'opacity-70' : ''}`}>
          <AdminTable columns={columns} rows={items} emptyMessage="No payments found." />
          <Pagination page={pagination.page} totalPages={pagination.totalPages} onChange={setPage} />
        </div>
      )}

      <Modal
        open={Boolean(refundTarget)}
        title="Refund payment"
        onClose={() => setRefundTarget(null)}
        footer={
          <>
            <Button variant="secondary" onClick={() => setRefundTarget(null)}>
              Cancel
            </Button>
            <Button variant="danger" onClick={submitRefund} loading={refunding}>
              Refund
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          <p className="text-sm text-slate-600">
            Original amount: {refundTarget ? formatMoney(refundTarget.amount, refundTarget.currency) : '-'}
          </p>
          <Input
            label="Refund amount"
            type="number"
            min="0"
            step="0.01"
            value={refundForm.amount}
            onChange={(event) => setRefundForm((prev) => ({ ...prev, amount: event.target.value }))}
            hint="Leave as-is for a full refund."
          />
          <Input
            label="Reason"
            value={refundForm.reason}
            onChange={(event) => setRefundForm((prev) => ({ ...prev, reason: event.target.value }))}
          />
        </div>
      </Modal>
    </div>
  );
}
