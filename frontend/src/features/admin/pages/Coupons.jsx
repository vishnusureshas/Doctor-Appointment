import { useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import Badge from '../../../components/Badge';
import Button from '../../../components/Button';
import ErrorState from '../../../components/ErrorState';
import Input from '../../../components/Input';
import Modal from '../../../components/Modal';
import Pagination from '../../../components/Pagination';
import Select from '../../../components/Select';
import AdminHeader from '../components/AdminHeader';
import AdminTable from '../components/AdminTable';
import ConfirmDialog from '../components/ConfirmDialog';
import {
  useCreateAdminCouponMutation,
  useDeleteAdminCouponMutation,
  useGetAdminCouponsQuery,
  useUpdateAdminCouponMutation,
} from '../../../api/adminApi';
import { unwrapList } from '../../../utils/envelope';
import { handleApiError } from '../../../utils/errors';
import { formatDate, formatMoney } from '../../../utils/format';
import { usePermissions } from '../../../utils/permissions';

const empty = {
  code: '',
  discountType: 'PERCENT',
  discountValue: '',
  minimumOrder: '',
  maximumDiscount: '',
  usageLimit: '',
  perUserLimit: '1',
  startAt: '',
  expiresAt: '',
  specializationId: '',
  isActive: true,
};

const toLocal = (value) => (value ? String(value).slice(0, 16) : '');

export default function AdminCoupons() {
  const { can } = usePermissions();
  const [page, setPage] = useState(1);
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(empty);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const { data, isLoading, isFetching, error } = useGetAdminCouponsQuery({ page, limit: 20 });
  const [createCoupon, { isLoading: creating }] = useCreateAdminCouponMutation();
  const [updateCoupon, { isLoading: updating }] = useUpdateAdminCouponMutation();
  const [deleteCoupon, { isLoading: deleting }] = useDeleteAdminCouponMutation();
  const { items, pagination } = unwrapList(data);
  const canWrite = can('coupons.write');

  useEffect(() => {
    if (!open) return;
    setForm(
      editing
        ? {
            code: editing.code ?? '',
            discountType: editing.discountType ?? 'PERCENT',
            discountValue: String(editing.discountValue ?? ''),
            minimumOrder: editing.minimumOrder != null ? String(editing.minimumOrder) : '',
            maximumDiscount: editing.maximumDiscount != null ? String(editing.maximumDiscount) : '',
            usageLimit: editing.usageLimit != null ? String(editing.usageLimit) : '',
            perUserLimit: String(editing.perUserLimit ?? 1),
            startAt: toLocal(editing.startAt),
            expiresAt: toLocal(editing.expiresAt),
            specializationId: editing.specializationId ?? '',
            isActive: editing.isActive ?? true,
          }
        : empty,
    );
  }, [open, editing]);

  const set = (key) => (event) => setForm((prev) => ({ ...prev, [key]: event.target.value }));

  const submit = async () => {
    if (!form.code.trim() || !form.discountValue || !form.startAt || !form.expiresAt) {
      toast.error('Code, discount value, start and expiry are required');
      return;
    }
    const body = {
      code: form.code.trim().toUpperCase(),
      discountType: form.discountType,
      discountValue: Number(form.discountValue),
      ...(form.minimumOrder ? { minimumOrder: Number(form.minimumOrder) } : {}),
      ...(form.maximumDiscount ? { maximumDiscount: Number(form.maximumDiscount) } : {}),
      ...(form.usageLimit ? { usageLimit: Number(form.usageLimit) } : {}),
      ...(form.perUserLimit ? { perUserLimit: Number(form.perUserLimit) } : {}),
      startAt: new Date(form.startAt).toISOString(),
      expiresAt: new Date(form.expiresAt).toISOString(),
      ...(form.specializationId.trim() ? { specializationId: form.specializationId.trim() } : {}),
      ...(editing ? { isActive: form.isActive } : {}),
    };
    try {
      if (editing) await updateCoupon({ id: editing.id, ...body }).unwrap();
      else await createCoupon(body).unwrap();
      toast.success(editing ? 'Coupon updated' : 'Coupon created');
      setOpen(false);
    } catch (err) {
      handleApiError(err?.data ?? err);
    }
  };

  const remove = async () => {
    try {
      await deleteCoupon(deleteTarget.id).unwrap();
      toast.success('Coupon deleted');
      setDeleteTarget(null);
    } catch (err) {
      handleApiError(err?.data ?? err);
    }
  };

  const columns = [
    { key: 'code', label: 'Code', render: (row) => <span className="font-mono">{row.code}</span> },
    {
      key: 'discount',
      label: 'Discount',
      render: (row) =>
        row.discountType === 'PERCENT'
          ? `${row.discountValue}%`
          : formatMoney(row.discountValue, row.currency ?? 'INR'),
    },
    {
      key: 'usage',
      label: 'Usage',
      render: (row) => `${row.usedCount}/${row.usageLimit ?? '∞'}`,
    },
    {
      key: 'window',
      label: 'Window',
      render: (row) => `${formatDate(row.startAt)} → ${formatDate(row.expiresAt)}`,
    },
    {
      key: 'isActive',
      label: 'Status',
      render: (row) => (
        <Badge tone={row.isActive ? 'green' : 'slate'}>{row.isActive ? 'Active' : 'Inactive'}</Badge>
      ),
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
        title="Coupons"
        description="Create discount codes and monitor redemptions."
        actions={canWrite ? <Button onClick={() => { setEditing(null); setOpen(true); }}>New coupon</Button> : null}
      />

      {isLoading ? (
        <p className="text-sm text-slate-500">Loading coupons...</p>
      ) : error ? (
        <ErrorState message={error?.data?.message ?? 'Unable to load coupons.'} />
      ) : (
        <div className={`space-y-3 ${isFetching ? 'opacity-70' : ''}`}>
          <AdminTable columns={columns} rows={items} emptyMessage="No coupons yet." />
          <Pagination page={pagination.page} totalPages={pagination.totalPages} onChange={setPage} />
        </div>
      )}

      <Modal
        open={open}
        title={editing ? 'Edit coupon' : 'New coupon'}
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
        <div className="grid gap-3 sm:grid-cols-2">
          <Input label="Code" value={form.code} onChange={set('code')} />
          <Select label="Type" value={form.discountType} onChange={set('discountType')}>
            <option value="PERCENT">Percent</option>
            <option value="FLAT">Flat (minor units)</option>
          </Select>
          <Input
            label="Discount value"
            type="number"
            value={form.discountValue}
            onChange={set('discountValue')}
          />
          <Input label="Min order" type="number" value={form.minimumOrder} onChange={set('minimumOrder')} />
          <Input
            label="Max discount"
            type="number"
            value={form.maximumDiscount}
            onChange={set('maximumDiscount')}
          />
          <Input label="Usage limit" type="number" value={form.usageLimit} onChange={set('usageLimit')} />
          <Input label="Per-user limit" type="number" value={form.perUserLimit} onChange={set('perUserLimit')} />
          <Input
            label="Specialization ID"
            value={form.specializationId}
            onChange={set('specializationId')}
          />
          <Input label="Starts at" type="datetime-local" value={form.startAt} onChange={set('startAt')} />
          <Input label="Expires at" type="datetime-local" value={form.expiresAt} onChange={set('expiresAt')} />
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
        title="Delete coupon"
        message={`"${deleteTarget?.code ?? ''}" will be disabled and removed from listings.`}
        confirmLabel="Delete"
        tone="danger"
        loading={deleting}
        onConfirm={remove}
        onClose={() => setDeleteTarget(null)}
      />
    </div>
  );
}
