import { useEffect, useMemo, useState } from 'react';
import toast from 'react-hot-toast';
import Badge from '../../../components/Badge';
import Button from '../../../components/Button';
import ErrorState from '../../../components/ErrorState';
import Input from '../../../components/Input';
import Modal from '../../../components/Modal';
import Select from '../../../components/Select';
import AdminHeader from '../components/AdminHeader';
import AdminTable from '../components/AdminTable';
import {
  useCreateAdminStaffMutation,
  useGetAdminRolesQuery,
  useGetAdminStaffQuery,
  useUpdateAdminStaffMutation,
} from '../../../api/adminApi';
import { unwrapList } from '../../../utils/envelope';
import { handleApiError } from '../../../utils/errors';
import { formatDate } from '../../../utils/format';
import { usePermissions } from '../../../utils/permissions';

const empty = { email: '', password: '', fullName: '', roleId: '', isActive: true };

export default function AdminUsers() {
  const { can } = usePermissions();
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(empty);
  const { data, isLoading, error } = useGetAdminStaffQuery({ page: 1, limit: 100 });
  const { data: rolesData } = useGetAdminRolesQuery();
  const [createStaff, { isLoading: creating }] = useCreateAdminStaffMutation();
  const [updateStaff, { isLoading: updating }] = useUpdateAdminStaffMutation();
  const { items } = unwrapList(data);
  const roles = useMemo(() => rolesData?.data ?? [], [rolesData]);
  const canWrite = can('admins.write');

  useEffect(() => {
    if (!open) return;
    setForm(
      editing
        ? {
            email: editing.user?.email ?? '',
            password: '',
            fullName: editing.fullName ?? '',
            roleId: editing.role?.id ?? '',
            isActive: editing.isActive ?? true,
          }
        : { ...empty, roleId: roles[0]?.id ?? '' },
    );
  }, [open, editing, roles]);

  const submit = async () => {
    if (!form.fullName.trim() || !form.roleId) {
      toast.error('Full name and role are required');
      return;
    }
    try {
      if (editing) {
        await updateStaff({
          id: editing.id,
          fullName: form.fullName.trim(),
          roleId: form.roleId,
          isActive: form.isActive,
        }).unwrap();
      } else {
        if (!form.email.trim() || form.password.length < 8) {
          toast.error('Email and an 8+ character password are required');
          return;
        }
        await createStaff({
          email: form.email.trim(),
          password: form.password,
          fullName: form.fullName.trim(),
          roleId: form.roleId,
        }).unwrap();
      }
      toast.success(editing ? 'Admin updated' : 'Admin created');
      setOpen(false);
    } catch (err) {
      handleApiError(err?.data ?? err);
    }
  };

  const columns = [
    { key: 'fullName', label: 'Name' },
    { key: 'email', label: 'Email', render: (row) => row.user?.email },
    { key: 'role', label: 'Role', render: (row) => row.role?.name ?? '-' },
    {
      key: 'isActive',
      label: 'Status',
      render: (row) => (
        <Badge tone={row.isActive ? 'green' : 'slate'}>{row.isActive ? 'Active' : 'Disabled'}</Badge>
      ),
    },
    { key: 'lastLogin', label: 'Last login', render: (row) => formatDate(row.user?.lastLoginAt) },
    {
      key: 'actions',
      label: '',
      render: (row) =>
        canWrite ? (
          <Button variant="ghost" onClick={() => { setEditing(row); setOpen(true); }}>
            Edit
          </Button>
        ) : null,
    },
  ];

  return (
    <div className="space-y-5">
      <AdminHeader
        title="Admin users"
        description="Provision staff accounts and assign RBAC roles."
        actions={canWrite ? <Button onClick={() => { setEditing(null); setOpen(true); }}>New admin</Button> : null}
      />

      {isLoading ? (
        <p className="text-sm text-slate-500">Loading admin users...</p>
      ) : error ? (
        <ErrorState message={error?.data?.message ?? 'Unable to load admin users.'} />
      ) : (
        <AdminTable columns={columns} rows={items} emptyMessage="No admin users." />
      )}

      <Modal
        open={open}
        title={editing ? 'Edit admin' : 'New admin'}
        onClose={() => setOpen(false)}
        footer={
          <>
            <Button variant="secondary" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button onClick={submit} loading={creating || updating}>
              {editing ? 'Save changes' : 'Create'}
            </Button>
          </>
        }
      >
        <div className="space-y-3">
          <Input
            label="Full name"
            value={form.fullName}
            onChange={(event) => setForm((prev) => ({ ...prev, fullName: event.target.value }))}
          />
          <Input
            label="Email"
            type="email"
            value={form.email}
            onChange={(event) => setForm((prev) => ({ ...prev, email: event.target.value }))}
            disabled={Boolean(editing)}
          />
          {editing ? null : (
            <Input
              label="Temporary password"
              type="password"
              value={form.password}
              onChange={(event) => setForm((prev) => ({ ...prev, password: event.target.value }))}
              hint="Minimum 8 characters."
            />
          )}
          <Select
            label="Role"
            value={form.roleId}
            onChange={(event) => setForm((prev) => ({ ...prev, roleId: event.target.value }))}
          >
            <option value="">Select a role</option>
            {roles.map((role) => (
              <option key={role.id} value={role.id}>
                {role.name}
              </option>
            ))}
          </Select>
          {editing ? (
            <label className="flex items-center gap-2 text-sm text-slate-700">
              <input
                type="checkbox"
                checked={form.isActive}
                onChange={(event) => setForm((prev) => ({ ...prev, isActive: event.target.checked }))}
              />
              Active
            </label>
          ) : null}
        </div>
      </Modal>
    </div>
  );
}
