import { useState } from 'react';
import ErrorState from '../../../components/ErrorState';
import Input from '../../../components/Input';
import Pagination from '../../../components/Pagination';
import AdminHeader from '../components/AdminHeader';
import AdminTable from '../components/AdminTable';
import { useGetAuditLogsQuery } from '../../../api/adminApi';
import { unwrapList } from '../../../utils/envelope';

export default function AdminAuditLogs() {
  const [page, setPage] = useState(1);
  const [action, setAction] = useState('');
  const { data, isLoading, isFetching, error } = useGetAuditLogsQuery({
    page,
    limit: 20,
    ...(action.trim() ? { action: action.trim() } : {}),
  });
  const { items, pagination } = unwrapList(data);

  const columns = [
    { key: 'action', label: 'Action', render: (row) => <span className="font-medium">{row.action}</span> },
    { key: 'resource', label: 'Resource', render: (row) => row.resource ?? '-' },
    { key: 'resourceId', label: 'Resource ID', render: (row) => <span className="font-mono text-xs">{row.resourceId ?? '-'}</span> },
    { key: 'actorId', label: 'Actor', render: (row) => <span className="font-mono text-xs">{row.actorId ?? 'system'}</span> },
    { key: 'createdAt', label: 'When', render: (row) => new Date(row.createdAt).toLocaleString() },
  ];

  return (
    <div className="space-y-5">
      <AdminHeader title="Audit logs" description="Immutable trail of privileged actions." />

      <div className="max-w-sm">
        <Input
          label="Filter by action"
          value={action}
          onChange={(event) => {
            setAction(event.target.value);
            setPage(1);
          }}
          placeholder="e.g. DOCTOR_APPROVED"
        />
      </div>

      {isLoading ? (
        <p className="text-sm text-slate-500">Loading audit logs...</p>
      ) : error ? (
        <ErrorState message={error?.data?.message ?? 'Unable to load audit logs.'} />
      ) : (
        <div className={`space-y-3 ${isFetching ? 'opacity-70' : ''}`}>
          <AdminTable columns={columns} rows={items} emptyMessage="No audit entries." />
          <Pagination page={pagination.page} totalPages={pagination.totalPages} onChange={setPage} />
        </div>
      )}
    </div>
  );
}
