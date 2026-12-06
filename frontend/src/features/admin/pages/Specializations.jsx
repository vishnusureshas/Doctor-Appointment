import { useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import Badge from '../../../components/Badge';
import Button from '../../../components/Button';
import ErrorState from '../../../components/ErrorState';
import Input from '../../../components/Input';
import Modal from '../../../components/Modal';
import AdminHeader from '../components/AdminHeader';
import AdminTable from '../components/AdminTable';
import ConfirmDialog from '../components/ConfirmDialog';
import {
  useCreateAdminSpecializationMutation,
  useDeleteAdminSpecializationMutation,
  useGetAdminSpecializationsQuery,
  useUpdateAdminSpecializationMutation,
} from '../../../api/adminApi';
import { handleApiError } from '../../../utils/errors';
import { usePermissions } from '../../../utils/permissions';

const empty = { name: '', icon: '', sortOrder: 0, isActive: true };

export default function AdminSpecializations() {
  const { can } = usePermissions();
  const [editing, setEditing] = useState(null);
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState(empty);
  const [deleteTarget, setDeleteTarget] = useState(null);

  const { data, isLoading, error } = useGetAdminSpecializationsQuery();
  const [createSpecialization, { isLoading: creating }] = useCreateAdminSpecializationMutation();
  const [updateSpecialization, { isLoading: updating }] = useUpdateAdminSpecializationMutation();
  const [deleteSpecialization, { isLoading: deleting }] = useDeleteAdminSpecializationMutation();

  const rows = data?.data ?? [];
  const canWrite = can('specializations.write');

  useEffect(() => {
    if (!open) return;
    setForm(
      editing
        ? {
            name: editing.name ?? '',
            icon: editing.icon ?? '',
            sortOrder: editing.sortOrder ?? 0,
            isActive: editing.isActive ?? true,
          }
        : empty,
    );
  }, [open, editing]);

  const openCreate = () => {
    setEditing(null);
    setOpen(true);
  };

  const submit = async () => {
    if (!form.name.trim()) {
      toast.error('Name is required');
      return;
    }
    const body = {
      name: form.name.trim(),
      ...(form.icon.trim() ? { icon: form.icon.trim() } : {}),
      sortOrder: Number(form.sortOrder) || 0,
      ...(editing ? { isActive: form.isActive } : {}),
    };
    try {
      if (editing) await updateSpecialization({ id: editing.id, ...body }).unwrap();
      else await createSpecialization(body).unwrap();
      toast.success(editing ? 'Specialization updated' : 'Specialization created');
      setOpen(false);
    } catch (err) {
      handleApiError(err?.data ?? err);
    }
  };

  const remove = async () => {
    try {
      await deleteSpecialization(deleteTarget.id).unwrap();
      toast.success('Specialization deleted');
      setDeleteTarget(null);
    } catch (err) {
      handleApiError(err?.data ?? err);
    }
  };

  const columns = [
    { key: 'name', label: 'Name' },
    { key: 'slug', label: 'Slug' },
    {
      key: 'isActive',
      label: 'Status',
      render: (row) => (
        <Badge tone={row.isActive ? 'green' : 'slate'}>{row.isActive ? 'Active' : 'Inactive'}</Badge>
      ),
    },
    { key: 'sortOrder', label: 'Order' },
    {
      key: 'doctorCount',
      label: 'Doctors',
      render: (row) => row._count?.doctors ?? '-',
    },
    {
      key: 'actions',
      label: '',
      render: (row) =>
        canWrite ? (
          <div className="flex gap-1">
            <Button variant="ghost" onClick={() => { setEditing(row); setOpen(true); }}>
              Edit
            </Button>
            <Button variant="ghost" onClick={() => setDeleteTarget(row)}>
              Delete
            </Button>
          </div>
        ) : null,
    },
  ];

  return (
    <div className="space-y-5">
      <AdminHeader
        title="Specializations"
        description="Manage the catalog patients browse and doctors belong to."
        actions={canWrite ? <Button onClick={openCreate}>New specialization</Button> : null}
      />

      {isLoading ? (
        <p className="text-sm text-slate-500">Loading specializations...</p>
      ) : error ? (
        <ErrorState message={error?.data?.message ?? 'Unable to load specializations.'} />
      ) : (
        <AdminTable columns={columns} rows={rows} emptyMessage="No specializations yet." />
      )}

      <Modal
        open={open}
        title={editing ? 'Edit specialization' : 'New specialization'}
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
        <div className="space-y-4">
          <Input
            label="Name"
            value={form.name}
            onChange={(event) => setForm((prev) => ({ ...prev, name: event.target.value }))}
          />
          <Input
            label="Icon"
            value={form.icon}
            onChange={(event) => setForm((prev) => ({ ...prev, icon: event.target.value }))}
            hint="Optional icon name or URL."
          />
          <Input
            label="Sort order"
            type="number"
            value={form.sortOrder}
            onChange={(event) => setForm((prev) => ({ ...prev, sortOrder: event.target.value }))}
          />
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

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete specialization"
        message={`"${deleteTarget?.name ?? ''}" will be hidden from the catalog. Existing doctors keep their link.`}
        confirmLabel="Delete"
        tone="danger"
        loading={deleting}
        onConfirm={remove}
        onClose={() => setDeleteTarget(null)}
      />
    </div>
  );
}
