import { useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import Badge from '../../../components/Badge';
import Button from '../../../components/Button';
import ErrorState from '../../../components/ErrorState';
import Input from '../../../components/Input';
import Modal from '../../../components/Modal';
import Pagination from '../../../components/Pagination';
import Select from '../../../components/Select';
import Textarea from '../../../components/Textarea';
import { statusTone } from '../../../components/badgeMap';
import AdminHeader from '../components/AdminHeader';
import AdminTable from '../components/AdminTable';
import { useGetAdminComplaintsQuery, useUpdateAdminComplaintMutation } from '../../../api/adminApi';
import { unwrapList } from '../../../utils/envelope';
import { handleApiError } from '../../../utils/errors';
import { formatDate } from '../../../utils/format';
import { usePermissions } from '../../../utils/permissions';

const STATUSES = ['', 'OPEN', 'IN_PROGRESS', 'RESOLVED', 'REJECTED'];
const PRIORITIES = ['', 'LOW', 'MEDIUM', 'HIGH', 'URGENT'];

export default function AdminComplaints() {
  const { can } = usePermissions();
  const [page, setPage] = useState(1);
  const [filters, setFilters] = useState({ status: '', priority: '' });
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState({ status: 'OPEN', assignedAdmin: '', resolution: '' });
  const { data, isLoading, isFetching, error } = useGetAdminComplaintsQuery({
    page,
    limit: 20,
    ...Object.fromEntries(Object.entries(filters).filter(([, v]) => v)),
  });
  const [updateComplaint, { isLoading: updating }] = useUpdateAdminComplaintMutation();
  const { items, pagination } = unwrapList(data);

  useEffect(() => {
    if (!editing) return;
    setForm({
      status: editing.status,
      assignedAdmin: editing.assignedAdmin ?? '',
      resolution: editing.resolution ?? '',
    });
  }, [editing]);

  const save = async () => {
    const body = {
      status: form.status,
      ...(form.assignedAdmin.trim() ? { assignedAdmin: form.assignedAdmin.trim() } : {}),
      ...(form.resolution.trim() ? { resolution: form.resolution.trim() } : {}),
    };
    try {
      await updateComplaint({ id: editing.id, ...body }).unwrap();
      toast.success('Complaint updated');
      setEditing(null);
    } catch (err) {
      handleApiError(err?.data ?? err);
    }
  };

  const filter = (key) => (event) => {
    setFilters((prev) => ({ ...prev, [key]: event.target.value }));
    setPage(1);
  };

  const columns = [
    {
      key: 'subject',
      label: 'Subject',
      render: (row) => (
        <div>
          <p className="font-medium text-slate-900">{row.subject}</p>
          <p className="text-xs text-slate-500">{row.creator?.email}</p>
        </div>
      ),
    },
    {
      key: 'priority',
      label: 'Priority',
      render: (row) => <Badge tone={row.priority === 'URGENT' ? 'red' : 'amber'}>{row.priority}</Badge>,
    },
    {
      key: 'status',
      label: 'Status',
      render: (row) => <Badge tone={statusTone(row.status)}>{row.status.replaceAll('_', ' ')}</Badge>,
    },
    { key: 'createdAt', label: 'Raised', render: (row) => formatDate(row.createdAt) },
    {
      key: 'actions',
      label: '',
      render: (row) => (
        <Button variant="ghost" onClick={() => setEditing(row)}>
          {can('complaints.manage') ? 'Manage' : 'View'}
        </Button>
      ),
    },
  ];

  return (
    <div className="space-y-5">
      <AdminHeader title="Complaints" description="Triage and resolve user issues." />

      <div className="grid gap-3 sm:grid-cols-2 max-w-xl">
        <Select label="Status" value={filters.status} onChange={filter('status')}>
          {STATUSES.map((value) => (
            <option key={value || 'all'} value={value}>
              {value ? value.replaceAll('_', ' ') : 'All statuses'}
            </option>
          ))}
        </Select>
        <Select label="Priority" value={filters.priority} onChange={filter('priority')}>
          {PRIORITIES.map((value) => (
            <option key={value || 'all'} value={value}>
              {value || 'All priorities'}
            </option>
          ))}
        </Select>
      </div>

      {isLoading ? (
        <p className="text-sm text-slate-500">Loading complaints...</p>
      ) : error ? (
        <ErrorState message={error?.data?.message ?? 'Unable to load complaints.'} />
      ) : (
        <div className={`space-y-3 ${isFetching ? 'opacity-70' : ''}`}>
          <AdminTable columns={columns} rows={items} emptyMessage="No complaints found." />
          <Pagination page={pagination.page} totalPages={pagination.totalPages} onChange={setPage} />
        </div>
      )}

      <Modal
        open={Boolean(editing)}
        title="Complaint"
        onClose={() => setEditing(null)}
        footer={
          can('complaints.manage') ? (
            <>
              <Button variant="secondary" onClick={() => setEditing(null)}>
                Close
              </Button>
              <Button onClick={save} loading={updating}>
                Save
              </Button>
            </>
          ) : (
            <Button variant="secondary" onClick={() => setEditing(null)}>
              Close
            </Button>
          )
        }
      >
        {editing ? (
          <div className="space-y-4">
            <div className="rounded-md bg-surface-muted p-3 text-sm">
              <p className="font-medium text-slate-900">{editing.subject}</p>
              <p className="mt-1 text-slate-600">{editing.description}</p>
            </div>
            <Select
              label="Status"
              value={form.status}
              onChange={(event) => setForm((prev) => ({ ...prev, status: event.target.value }))}
              disabled={!can('complaints.manage')}
            >
              {STATUSES.filter(Boolean).map((value) => (
                <option key={value} value={value}>
                  {value.replaceAll('_', ' ')}
                </option>
              ))}
            </Select>
            <Input
              label="Assigned admin ID"
              value={form.assignedAdmin}
              onChange={(event) => setForm((prev) => ({ ...prev, assignedAdmin: event.target.value }))}
              disabled={!can('complaints.manage')}
              hint="Optional admin user UUID."
            />
            <Textarea
              label="Resolution"
              value={form.resolution}
              onChange={(event) => setForm((prev) => ({ ...prev, resolution: event.target.value }))}
              disabled={!can('complaints.manage')}
            />
          </div>
        ) : null}
      </Modal>
    </div>
  );
}
