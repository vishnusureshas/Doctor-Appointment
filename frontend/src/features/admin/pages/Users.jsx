import { useEffect, useState } from 'react';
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
import ConfirmDialog from '../components/ConfirmDialog';
import {
  useDeleteAdminUserMutation,
  useGetAdminUsersQuery,
  useRestoreAdminUserMutation,
  useSetAdminUserStatusMutation,
  useUpdateAdminUserMutation,
} from '../../../api/adminApi';
import { unwrapList } from '../../../utils/envelope';
import { handleApiError } from '../../../utils/errors';
import { formatDate } from '../../../utils/format';
import { usePermissions } from '../../../utils/permissions';

const ROLES = ['', 'PATIENT', 'DOCTOR', 'ADMIN', 'SUPER_ADMIN'];
const STATUSES = [
  '',
  'ACTIVE',
  'PENDING_VERIFICATION',
  'INACTIVE',
  'SUSPENDED',
  'DELETED',
];

const ACTIONS = {
  suspend: { label: 'Suspend user', tone: 'danger', text: 'Suspending revokes active sessions immediately.' },
  deactivate: { label: 'Deactivate user', tone: 'danger', text: 'The user will no longer be able to sign in.' },
  activate: { label: 'Activate user', tone: 'primary', text: 'The account will be able to sign in again.' },
  restore: { label: 'Restore user', tone: 'primary', text: 'Restores a soft-deleted account as active.' },
  delete: { label: 'Delete user', tone: 'danger', text: 'This soft-deletes the account and revokes sessions.' },
};

export default function AdminUsers() {
  const { can } = usePermissions();
  const [page, setPage] = useState(1);
  const [searchInput, setSearchInput] = useState('');
  const [search, setSearch] = useState('');
  const [role, setRole] = useState('');
  const [status, setStatus] = useState('');
  const [selected, setSelected] = useState(null);
  const [pendingAction, setPendingAction] = useState(null);
  const [phone, setPhone] = useState('');
  const [emailVerified, setEmailVerified] = useState(false);

  // Debounce the search box so typing sends one request per pause instead of
  // one request per keystroke (which also exhausted the admin rate limiter).
  useEffect(() => {
    const timer = setTimeout(() => setSearch(searchInput.trim()), 350);
    return () => clearTimeout(timer);
  }, [searchInput]);

  const { data, isLoading, isFetching, error, refetch } = useGetAdminUsersQuery({
    page,
    limit: 20,
    ...(search ? { search } : {}),
    ...(role ? { role } : {}),
    ...(status ? { status } : {}),
  });
  const [setUserStatus, { isLoading: changingStatus }] = useSetAdminUserStatusMutation();
  const [restoreUser, { isLoading: restoring }] = useRestoreAdminUserMutation();
  const [deleteUser, { isLoading: deleting }] = useDeleteAdminUserMutation();
  const [updateUser, { isLoading: updating }] = useUpdateAdminUserMutation();

  const { items, pagination } = unwrapList(data);

  useEffect(() => {
    if (!selected) return;
    setPhone(selected.phone ?? '');
    setEmailVerified(Boolean(selected.emailVerified));
  }, [selected]);

  const resetFilters = (setter) => (event) => {
    setter(event.target.value);
    setPage(1);
  };

  const runAction = async () => {
    if (!pendingAction) return;
    const { type, user } = pendingAction;
    try {
      if (type === 'restore') await restoreUser(user.id).unwrap();
      else if (type === 'delete') await deleteUser(user.id).unwrap();
      else await setUserStatus({ id: user.id, action: type }).unwrap();
      toast.success(ACTIONS[type].label.replace(' user', '') + ' complete');
      setPendingAction(null);
      setSelected(null);
      setPage(1);
    } catch (err) {
      handleApiError(err?.data ?? err);
    }
  };

  const saveProfile = async () => {
    if (!selected) return;
    try {
      await updateUser({
        id: selected.id,
        phone: phone.trim() || undefined,
        emailVerified,
      }).unwrap();
      toast.success('User updated');
      setSelected(null);
    } catch (err) {
      handleApiError(err?.data ?? err);
    }
  };

  const columns = [
    {
      key: 'user',
      label: 'User',
      render: (row) => (
        <div>
          <p className="font-medium text-slate-900">
            {row.patient?.fullName ?? row.doctor?.fullName ?? row.email}
          </p>
          <p className="text-xs text-slate-500">{row.email}</p>
        </div>
      ),
    },
    { key: 'role', label: 'Role' },
    {
      key: 'status',
      label: 'Status',
      render: (row) => <Badge tone={statusTone(row.status)}>{row.status.replaceAll('_', ' ')}</Badge>,
    },
    {
      key: 'lastLoginAt',
      label: 'Last login',
      render: (row) => formatDate(row.lastLoginAt),
    },
    {
      key: 'createdAt',
      label: 'Joined',
      render: (row) => formatDate(row.createdAt),
    },
    {
      key: 'actions',
      label: '',
      render: (row) => (
        <Button variant="ghost" onClick={() => setSelected(row)}>
          Manage
        </Button>
      ),
    },
  ];

  return (
    <div className="space-y-5">
      <AdminHeader
        title="Users"
        description="Search accounts, inspect profiles and enforce platform access."
      />

      <div className="grid gap-3 sm:grid-cols-[1fr_180px_190px]">
        <Input
          label="Search"
          placeholder="Email or phone"
          value={searchInput}
          onChange={resetFilters(setSearchInput)}
        />
        <Select label="Role" value={role} onChange={resetFilters(setRole)}>
          {ROLES.map((value) => (
            <option key={value || 'all'} value={value}>
              {value || 'All roles'}
            </option>
          ))}
        </Select>
        <Select label="Status" value={status} onChange={resetFilters(setStatus)}>
          {STATUSES.map((value) => (
            <option key={value || 'all'} value={value}>
              {value ? value.replaceAll('_', ' ') : 'All statuses'}
            </option>
          ))}
        </Select>
      </div>

      {isLoading ? (
        <p className="text-sm text-slate-500">Loading users...</p>
      ) : error ? (
        <ErrorState message={error?.data?.message ?? 'Unable to load users.'} onRetry={refetch} />
      ) : (
        <div className={`space-y-3 ${isFetching ? 'opacity-70' : ''}`}>
          <AdminTable columns={columns} rows={items} emptyMessage="No users match these filters." />
          <Pagination page={pagination.page} totalPages={pagination.totalPages} onChange={setPage} />
        </div>
      )}

      <Modal
        open={Boolean(selected)}
        title="User details"
        onClose={() => setSelected(null)}
        footer={
          <>
            <Button variant="secondary" onClick={() => setSelected(null)}>
              Close
            </Button>
            {can('users.write') ? (
              <Button onClick={saveProfile} loading={updating}>
                Save changes
              </Button>
            ) : null}
          </>
        }
      >
        {selected ? (
          <div className="space-y-4">
            <div className="rounded-md bg-surface-muted p-3 text-sm">
              <p className="font-medium text-slate-900">{selected.email}</p>
              <p className="mt-1 text-slate-600">
                {selected.role} · <Badge tone={statusTone(selected.status)}>{selected.status}</Badge>
              </p>
              {selected.adminUser ? (
                <p className="mt-1 text-xs text-slate-500">
                  Admin role: {selected.adminUser.role?.name ?? '-'}
                </p>
              ) : null}
            </div>
            <Input
              label="Phone"
              value={phone}
              onChange={(event) => setPhone(event.target.value)}
              disabled={!can('users.write')}
            />
            <label className="flex items-center gap-2 text-sm text-slate-700">
              <input
                type="checkbox"
                checked={emailVerified}
                onChange={(event) => setEmailVerified(event.target.checked)}
                disabled={!can('users.write')}
              />
              Email verified
            </label>

            <div className="flex flex-wrap gap-2 border-t border-surface-border pt-3">
              {selected.status !== 'ACTIVE' && selected.status !== 'DELETED' && can('users.write') ? (
                <Button variant="secondary" onClick={() => setPendingAction({ type: 'activate', user: selected })}>
                  Activate
                </Button>
              ) : null}
              {selected.status === 'ACTIVE' && can('users.write') ? (
                <Button variant="secondary" onClick={() => setPendingAction({ type: 'deactivate', user: selected })}>
                  Deactivate
                </Button>
              ) : null}
              {selected.status !== 'DELETED' && can('users.suspend') && selected.role !== 'SUPER_ADMIN' ? (
                <Button variant="danger" onClick={() => setPendingAction({ type: 'suspend', user: selected })}>
                  Suspend
                </Button>
              ) : null}
              {selected.status === 'DELETED' && can('users.write') ? (
                <Button variant="secondary" onClick={() => setPendingAction({ type: 'restore', user: selected })}>
                  Restore
                </Button>
              ) : null}
              {selected.status !== 'DELETED' && selected.role !== 'SUPER_ADMIN' && can('users.suspend') ? (
                <Button variant="ghost" onClick={() => setPendingAction({ type: 'delete', user: selected })}>
                  Delete
                </Button>
              ) : null}
            </div>
          </div>
        ) : null}
      </Modal>

      <ConfirmDialog
        open={Boolean(pendingAction)}
        title={pendingAction ? ACTIONS[pendingAction.type].label : ''}
        message={pendingAction ? ACTIONS[pendingAction.type].text : ''}
        confirmLabel={pendingAction ? ACTIONS[pendingAction.type].label : 'Confirm'}
        tone={pendingAction ? ACTIONS[pendingAction.type].tone : 'primary'}
        loading={changingStatus || restoring || deleting}
        onConfirm={runAction}
        onClose={() => setPendingAction(null)}
      />
    </div>
  );
}
