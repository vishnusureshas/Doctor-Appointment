import { useEffect, useMemo, useState } from 'react';
import toast from 'react-hot-toast';
import Badge from '../../../components/Badge';
import Button from '../../../components/Button';
import ErrorState from '../../../components/ErrorState';
import Input from '../../../components/Input';
import Modal from '../../../components/Modal';
import Select from '../../../components/Select';
import { statusTone } from '../../../components/badgeMap';
import AdminHeader from '../components/AdminHeader';
import AdminTable from '../components/AdminTable';
import ConfirmDialog from '../components/ConfirmDialog';
import { useGetAdminDoctorsQuery } from '../../../api/adminApi';
import {
  useAdminAssignClinicDoctorMutation,
  useAdminCreateClinicMutation,
  useAdminDeactivateClinicMutation,
  useAdminListClinicsQuery,
  useAdminUnassignClinicDoctorMutation,
  useAdminUpdateClinicMutation,
} from '../../../api/clinicsApi';
import { handleApiError } from '../../../utils/errors';
import { usePermissions } from '../../../utils/permissions';

const emptyClinic = {
  name: '',
  address: '',
  city: '',
  timezone: 'Asia/Kolkata',
  isActive: true,
};

export default function AdminClinics() {
  const { can } = usePermissions();
  const canWrite = can('clinics.write');

  const { data, isLoading, error, refetch } = useAdminListClinicsQuery();
  const { data: doctorsData } = useGetAdminDoctorsQuery({});
  const [createClinic, { isLoading: creating }] = useAdminCreateClinicMutation();
  const [updateClinic, { isLoading: updating }] = useAdminUpdateClinicMutation();
  const [deactivateClinic, { isLoading: deactivating }] = useAdminDeactivateClinicMutation();
  const [assignDoctor, { isLoading: assigning }] = useAdminAssignClinicDoctorMutation();
  const [unassignDoctor, { isLoading: unassigning }] = useAdminUnassignClinicDoctorMutation();

  const rows = data?.data ?? [];
  const allDoctors = doctorsData?.data ?? [];

  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(emptyClinic);
  const [deactivateTarget, setDeactivateTarget] = useState(null);
  const [manageId, setManageId] = useState(null);
  const [doctorToAdd, setDoctorToAdd] = useState('');

  const managedClinic = rows.find((row) => row.id === manageId) ?? null;
  const assignedDoctors = (managedClinic?.doctors ?? [])
    .map((entry) => entry.doctor)
    .filter(Boolean);
  const assignedIds = useMemo(
    () => new Set(assignedDoctors.map((doctor) => doctor.id)),
    [assignedDoctors],
  );
  const availableDoctors = allDoctors.filter((doctor) => !assignedIds.has(doctor.id));

  useEffect(() => {
    if (!doctorToAdd && availableDoctors.length) setDoctorToAdd(availableDoctors[0].id);
    else if (doctorToAdd && !availableDoctors.some((doctor) => doctor.id === doctorToAdd)) {
      setDoctorToAdd(availableDoctors[0]?.id ?? '');
    }
  }, [availableDoctors, doctorToAdd]);

  const openCreate = () => {
    setEditing(null);
    setForm(emptyClinic);
    setFormOpen(true);
  };

  const openEdit = (row) => {
    setEditing(row);
    setForm({
      name: row.name ?? '',
      address: row.address ?? '',
      city: row.city ?? '',
      timezone: row.timezone ?? 'Asia/Kolkata',
      isActive: row.isActive ?? true,
    });
    setFormOpen(true);
  };

  const submit = async () => {
    if (!form.name.trim()) {
      toast.error('Clinic name is required');
      return;
    }
    const body = {
      name: form.name.trim(),
      ...(form.address.trim() ? { address: form.address.trim() } : {}),
      ...(form.city.trim() ? { city: form.city.trim() } : {}),
      ...(form.timezone.trim() ? { timezone: form.timezone.trim() } : {}),
      ...(editing ? { isActive: form.isActive } : {}),
    };
    try {
      if (editing) await updateClinic({ id: editing.id, ...body }).unwrap();
      else await createClinic(body).unwrap();
      toast.success(editing ? 'Clinic updated' : 'Clinic created');
      setFormOpen(false);
    } catch (err) {
      handleApiError(err?.data ?? err);
    }
  };

  const deactivate = async () => {
    if (!deactivateTarget) return;
    try {
      await deactivateClinic(deactivateTarget.id).unwrap();
      toast.success('Clinic deactivated');
      setDeactivateTarget(null);
    } catch (err) {
      handleApiError(err?.data ?? err);
    }
  };

  const addDoctor = async () => {
    if (!managedClinic || !doctorToAdd) return;
    try {
      await assignDoctor({ clinicId: managedClinic.id, doctorId: doctorToAdd }).unwrap();
      toast.success('Doctor assigned');
    } catch (err) {
      handleApiError(err?.data ?? err);
    }
  };

  const removeDoctor = async (doctorId) => {
    if (!managedClinic) return;
    try {
      await unassignDoctor({ clinicId: managedClinic.id, doctorId }).unwrap();
      toast.success('Doctor removed from clinic');
    } catch (err) {
      handleApiError(err?.data ?? err);
    }
  };

  const columns = [
    {
      key: 'name',
      label: 'Clinic',
      render: (row) => (
        <div>
          <p className="font-medium text-slate-900">{row.name}</p>
          <p className="text-xs text-slate-500">{row.address || '—'}</p>
        </div>
      ),
    },
    { key: 'city', label: 'City', render: (row) => row.city || '—' },
    { key: 'timezone', label: 'Timezone' },
    {
      key: 'doctors',
      label: 'Doctors',
      render: (row) => row._count?.doctors ?? 0,
    },
    {
      key: 'schedules',
      label: 'Schedules',
      render: (row) => row._count?.schedules ?? 0,
    },
    {
      key: 'appointments',
      label: 'Appointments',
      render: (row) => row._count?.appointments ?? 0,
    },
    {
      key: 'isActive',
      label: 'Status',
      render: (row) => (
        <Badge tone={row.isActive ? 'green' : 'slate'}>
          {row.isActive ? 'Active' : 'Inactive'}
        </Badge>
      ),
    },
    {
      key: 'actions',
      label: '',
      render: (row) =>
        canWrite ? (
          <div className="flex flex-wrap justify-end gap-1">
            <Button variant="ghost" onClick={() => { setManageId(row.id); setDoctorToAdd(''); }}>
              Doctors
            </Button>
            <Button variant="ghost" onClick={() => openEdit(row)}>
              Edit
            </Button>
            {row.isActive ? (
              <Button variant="ghost" onClick={() => setDeactivateTarget(row)}>
                Deactivate
              </Button>
            ) : null}
          </div>
        ) : (
          <Button variant="ghost" onClick={() => setManageId(row.id)}>
            View doctors
          </Button>
        ),
    },
  ];

  return (
    <div className="space-y-5">
      <AdminHeader
        title="Clinics"
        description="Manage clinic locations and which doctors practise at each one."
        actions={canWrite ? <Button onClick={openCreate}>New clinic</Button> : null}
      />

      {isLoading ? (
        <p className="text-sm text-slate-500">Loading clinics...</p>
      ) : error ? (
        <ErrorState
          message={error?.data?.message ?? 'Unable to load clinics.'}
          onRetry={refetch}
        />
      ) : (
        <AdminTable columns={columns} rows={rows} emptyMessage="No clinics yet." />
      )}

      <Modal
        open={formOpen}
        title={editing ? 'Edit clinic' : 'New clinic'}
        onClose={() => setFormOpen(false)}
        footer={
          <>
            <Button variant="secondary" onClick={() => setFormOpen(false)}>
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
            label="Address"
            value={form.address}
            onChange={(event) => setForm((prev) => ({ ...prev, address: event.target.value }))}
          />
          <Input
            label="City"
            value={form.city}
            onChange={(event) => setForm((prev) => ({ ...prev, city: event.target.value }))}
          />
          <Input
            label="Timezone"
            value={form.timezone}
            onChange={(event) => setForm((prev) => ({ ...prev, timezone: event.target.value }))}
            hint="IANA name, e.g. Asia/Kolkata."
          />
          {editing ? (
            <label className="flex items-center gap-2 text-sm text-slate-700">
              <input
                type="checkbox"
                checked={form.isActive}
                onChange={(event) =>
                  setForm((prev) => ({ ...prev, isActive: event.target.checked }))
                }
              />
              Active
            </label>
          ) : null}
        </div>
      </Modal>

      <Modal
        open={Boolean(manageId)}
        title={`Doctors — ${managedClinic?.name ?? 'Clinic'}`}
        onClose={() => setManageId(null)}
        footer={
          <Button variant="secondary" onClick={() => setManageId(null)}>
            Close
          </Button>
        }
      >
        <div className="space-y-4 text-sm">
          {!managedClinic ? (
            <p className="text-slate-500">This clinic no longer exists.</p>
          ) : (
            <>
              <div>
                <p className="mb-2 font-medium text-slate-800">Assigned doctors</p>
                {assignedDoctors.length === 0 ? (
                  <p className="text-slate-500">No doctors assigned yet.</p>
                ) : (
                  <ul className="divide-y divide-surface-border rounded-md border border-surface-border">
                    {assignedDoctors.map((doctor) => (
                      <li
                        key={doctor.id}
                        className="flex flex-wrap items-center justify-between gap-2 px-3 py-2"
                      >
                        <div>
                          <p className="font-medium text-slate-800">{doctor.fullName}</p>
                          <Badge tone={statusTone(doctor.verificationStatus)}>
                            {doctor.verificationStatus}
                          </Badge>
                        </div>
                        {canWrite ? (
                          <Button
                            variant="danger"
                            loading={unassigning}
                            onClick={() => removeDoctor(doctor.id)}
                          >
                            Remove
                          </Button>
                        ) : null}
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              {canWrite ? (
                <div className="flex flex-wrap items-end gap-2 border-t border-surface-border pt-4">
                  <div className="min-w-[200px] flex-1">
                    <Select
                      label="Add doctor"
                      value={doctorToAdd}
                      onChange={(event) => setDoctorToAdd(event.target.value)}
                      disabled={availableDoctors.length === 0}
                    >
                      {availableDoctors.length === 0 ? (
                        <option value="">All doctors assigned</option>
                      ) : (
                        availableDoctors.map((doctor) => (
                          <option key={doctor.id} value={doctor.id}>
                            {doctor.fullName} ({doctor.verificationStatus})
                          </option>
                        ))
                      )}
                    </Select>
                  </div>
                  <Button loading={assigning} onClick={addDoctor} disabled={!doctorToAdd}>
                    Assign
                  </Button>
                </div>
              ) : null}
            </>
          )}
        </div>
      </Modal>

      <ConfirmDialog
        open={Boolean(deactivateTarget)}
        title="Deactivate clinic"
        message={`"${deactivateTarget?.name ?? ''}" will be hidden from patients and can no longer be selected for new bookings. Existing appointments and history are kept.`}
        confirmLabel="Deactivate"
        tone="danger"
        loading={deactivating}
        onConfirm={deactivate}
        onClose={() => setDeactivateTarget(null)}
      />
    </div>
  );
}
