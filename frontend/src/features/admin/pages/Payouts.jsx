import { useMemo, useState } from 'react';
import toast from 'react-hot-toast';
import Button from '../../../components/Button';
import ErrorState from '../../../components/ErrorState';
import Pagination from '../../../components/Pagination';
import AdminHeader from '../components/AdminHeader';
import AdminTable from '../components/AdminTable';
import ConfirmDialog from '../components/ConfirmDialog';
import {
  useGetAdminPayoutsQuery,
  useRetryAdminPayoutMutation,
  useRunAdminPayoutMutation,
  useSyncAdminPayoutMutation,
} from '../../../api/adminApi';
import { unwrapList } from '../../../utils/envelope';
import { handleApiError } from '../../../utils/errors';
import { formatMoney } from '../../../utils/format';
import { usePermissions } from '../../../utils/permissions';

export default function AdminPayouts() {
  const { can } = usePermissions();
  const [page, setPage] = useState(1);
  const [target, setTarget] = useState(null);
  const { data, isLoading, isFetching, error } = useGetAdminPayoutsQuery({ page, limit: 50 });
  const [runPayout, { isLoading: running, originalArgs: runningDoctorId }] =
    useRunAdminPayoutMutation();
  const [retryPayout, { isLoading: retrying, originalArgs: retryingDoctorId }] =
    useRetryAdminPayoutMutation();
  const [syncPayout, { isLoading: syncing, originalArgs: syncingDoctorId }] =
    useSyncAdminPayoutMutation();
  const { items, pagination } = unwrapList(data);

  const groups = useMemo(() => {
    const map = new Map();
    for (const earning of items) {
      const key = earning.doctorId;
      const current = map.get(key) ?? {
        doctorId: key,
        doctorName: earning.doctor?.fullName ?? key,
        gross: 0,
        platformFee: 0,
        net: 0,
        count: 0,
        currency: earning.currency,
        statuses: {},
      };
      current.gross += earning.grossAmount ?? 0;
      current.platformFee += earning.platformFee ?? 0;
      current.net += earning.doctorAmount ?? 0;
      current.count += 1;
      current.statuses[earning.payoutStatus] =
        (current.statuses[earning.payoutStatus] ?? 0) + 1;
      map.set(key, current);
    }
    return [...map.values()];
  }, [items]);

  const run = async () => {
    try {
      const result = await runPayout(target.doctorId).unwrap();
      toast.success(`Payout complete for ${result?.data?.paid ?? 0} earning(s)`);
      setTarget(null);
    } catch (err) {
      handleApiError(err?.data ?? err);
    }
  };

  const retry = async (doctorId) => {
    try {
      const result = await retryPayout(doctorId).unwrap();
      toast.success(`Retried ${result?.data?.count ?? 0} failed earning(s)`);
    } catch (err) {
      handleApiError(err?.data ?? err);
    }
  };

  const sync = async (doctorId) => {
    try {
      await syncPayout(doctorId).unwrap();
      toast.success('Payout status synced');
    } catch (err) {
      handleApiError(err?.data ?? err);
    }
  };

  const columns = [
    { key: 'doctorName', label: 'Doctor' },
    { key: 'count', label: 'Earnings' },
    { key: 'gross', label: 'Gross', render: (row) => formatMoney(row.gross, row.currency) },
    {
      key: 'platformFee',
      label: 'Platform fee',
      render: (row) => formatMoney(row.platformFee, row.currency),
    },
    { key: 'net', label: 'Doctor share', render: (row) => formatMoney(row.net, row.currency) },
    {
      key: 'actions',
      label: '',
      render: (row) => {
        if (!can('payments.refund')) return null;
        const hasPending = Boolean(row.statuses.PENDING);
        const hasFailed = Boolean(row.statuses.FAILED);
        const hasProcessing = Boolean(row.statuses.PROCESSING);
        if (!hasPending && !hasFailed && !hasProcessing) return null;
        return (
          <div className="flex flex-wrap justify-end gap-1">
            {hasPending ? (
              <Button
                variant="ghost"
                loading={running && runningDoctorId === row.doctorId}
                onClick={() => setTarget(row)}
              >
                Run payout
              </Button>
            ) : null}
            {hasFailed ? (
              <Button
                variant="ghost"
                loading={retrying && retryingDoctorId === row.doctorId}
                onClick={() => retry(row.doctorId)}
              >
                Retry
              </Button>
            ) : null}
            {hasProcessing ? (
              <Button
                variant="ghost"
                loading={syncing && syncingDoctorId === row.doctorId}
                onClick={() => sync(row.doctorId)}
              >
                Sync status
              </Button>
            ) : null}
          </div>
        );
      },
    },
  ];

  return (
    <div className="space-y-5">
      <AdminHeader
        title="Payouts"
        description="Pending doctor earnings awaiting settlement."
      />

      {isLoading ? (
        <p className="text-sm text-slate-500">Loading payouts...</p>
      ) : error ? (
        <ErrorState message={error?.data?.message ?? 'Unable to load payouts.'} />
      ) : (
        <div className={`space-y-3 ${isFetching ? 'opacity-70' : ''}`}>
          <AdminTable
            columns={columns}
            rows={groups}
            rowKey="doctorId"
            emptyMessage="No pending payouts."
          />
          <Pagination page={pagination.page} totalPages={pagination.totalPages} onChange={setPage} />
        </div>
      )}

      <ConfirmDialog
        open={Boolean(target)}
        title="Run payout"
        message={`Settle ${formatMoney(target?.net ?? 0, target?.currency)} to ${target?.doctorName ?? ''}?`}
        confirmLabel="Run payout"
        loading={running}
        onConfirm={run}
        onClose={() => setTarget(null)}
      />
    </div>
  );
}
