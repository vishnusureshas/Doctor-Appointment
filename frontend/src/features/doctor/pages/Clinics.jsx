import { useEffect, useMemo, useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import toast from 'react-hot-toast';
import Badge from '../../../components/Badge';
import Button from '../../../components/Button';
import Card from '../../../components/Card';
import EmptyState from '../../../components/EmptyState';
import ErrorState from '../../../components/ErrorState';
import Input from '../../../components/Input';
import Modal from '../../../components/Modal';
import Select from '../../../components/Select';
import {
  useAssignMyClinicMutation,
  useCreateMyClinicScheduleMutation,
  useDeleteMyClinicScheduleMutation,
  useListClinicsQuery,
  useListMyClinicSchedulesQuery,
  useListMyClinicsQuery,
  useUnassignMyClinicMutation,
  useUpdateMyClinicScheduleMutation,
} from '../../../api/clinicsApi';
import { clinicScheduleSchema } from '../../../validations/doctor';
import { unwrap } from '../../../utils/envelope';
import { handleApiError } from '../../../utils/errors';

const DAYS = ['MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY', 'SATURDAY', 'SUNDAY'];

const dayLabel = (day) => day.charAt(0) + day.slice(1).toLowerCase();

const emptySchedule = (clinicId = '') => ({
  clinicId,
  dayOfWeek: 'MONDAY',
  startTime: '09:00',
  endTime: '17:00',
  slotDuration: 20,
});

export default function DoctorClinics() {
  const { data: mineData, isLoading: mineLoading, error: mineError, refetch: refetchMine } =
    useListMyClinicsQuery();
  const { data: allData } = useListClinicsQuery();
  const {
    data: schedulesData,
    isLoading: schedulesLoading,
    error: schedulesError,
    refetch: refetchSchedules,
  } = useListMyClinicSchedulesQuery();

  const [assignClinic, { isLoading: assigning }] = useAssignMyClinicMutation();
  const [unassignClinic, { isLoading: unassigning }] = useUnassignMyClinicMutation();
  const [createSchedule, { isLoading: creating }] = useCreateMyClinicScheduleMutation();
  const [updateSchedule, { isLoading: updating }] = useUpdateMyClinicScheduleMutation();
  const [deleteSchedule, { isLoading: deleting }] = useDeleteMyClinicScheduleMutation();

  const mine = useMemo(() => unwrap(mineData) ?? [], [mineData]);
  const allClinics = unwrap(allData) ?? [];
  const schedules = unwrap(schedulesData) ?? [];

  const assignedIds = useMemo(
    () => new Set(mine.map((entry) => entry.clinicId ?? entry.clinic?.id).filter(Boolean)),
    [mine],
  );
  const availableClinics = allClinics.filter((clinic) => !assignedIds.has(clinic.id));

  const [selectedClinicId, setSelectedClinicId] = useState('');
  const [detachTarget, setDetachTarget] = useState(null);
  const [scheduleModal, setScheduleModal] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null);

  useEffect(() => {
    if (!selectedClinicId && availableClinics.length) {
      setSelectedClinicId(availableClinics[0].id);
    } else if (
      selectedClinicId &&
      !availableClinics.some((clinic) => clinic.id === selectedClinicId)
    ) {
      setSelectedClinicId(availableClinics[0]?.id ?? '');
    }
  }, [availableClinics, selectedClinicId]);

  const {
    register,
    handleSubmit,
    reset,
    setError,
    watch,
    formState: { errors },
  } = useForm({ resolver: zodResolver(clinicScheduleSchema), defaultValues: emptySchedule() });

  const watchedClinicId = watch('clinicId');

  useEffect(() => {
    if (!scheduleModal) return;
    reset(
      scheduleModal.id
        ? {
            clinicId: scheduleModal.clinicId,
            dayOfWeek: scheduleModal.dayOfWeek,
            startTime: scheduleModal.startTime,
            endTime: scheduleModal.endTime,
            slotDuration: scheduleModal.slotDuration,
          }
        : emptySchedule(scheduleModal.clinicId ?? mine[0]?.clinic?.id ?? ''),
    );
  }, [scheduleModal, reset, mine]);

  const attach = async () => {
    if (!selectedClinicId) return;
    try {
      await assignClinic({ clinicId: selectedClinicId }).unwrap();
      toast.success('Clinic added');
    } catch (err) {
      handleApiError(err?.data ?? err);
    }
  };

  const detach = async () => {
    if (!detachTarget) return;
    try {
      await unassignClinic(detachTarget.id).unwrap();
      toast.success('Clinic removed');
      setDetachTarget(null);
    } catch (err) {
      handleApiError(err?.data ?? err);
    }
  };

  const submitSchedule = async (values) => {
    const isEdit = Boolean(scheduleModal?.id);
    const payload = {
      dayOfWeek: values.dayOfWeek,
      startTime: values.startTime,
      endTime: values.endTime,
      slotDuration: Number(values.slotDuration),
    };
    try {
      if (isEdit) await updateSchedule({ id: scheduleModal.id, ...payload }).unwrap();
      else await createSchedule({ ...payload, clinicId: values.clinicId }).unwrap();
      toast.success(isEdit ? 'Clinic schedule updated' : 'Clinic schedule added');
      setScheduleModal(null);
    } catch (err) {
      handleApiError(err?.data ?? err, {
        setFieldErrors: (path, message) => setError(path, { message }),
      });
    }
  };

  const removeSchedule = async () => {
    if (!deleteTarget) return;
    try {
      await deleteSchedule(deleteTarget.id).unwrap();
      toast.success('Clinic schedule deleted');
      setDeleteTarget(null);
    } catch (err) {
      handleApiError(err?.data ?? err);
    }
  };

  if (mineLoading) return <p className="text-sm text-slate-500">Loading clinics...</p>;
  if (mineError) {
    return (
      <ErrorState
        message={mineError?.data?.message ?? 'Unable to load clinics.'}
        onRetry={refetchMine}
      />
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-semibold text-slate-900">Clinics &amp; locations</h1>
        <p className="mt-1 text-sm text-slate-500">
          Attach yourself to clinics and define a separate weekly schedule for each location.
          Patients choose the location when booking.
        </p>
      </div>

      <Card className="p-5">
        <h2 className="text-sm font-semibold uppercase tracking-wide text-slate-500">
          My clinics
        </h2>

        {mine.length === 0 ? (
          <p className="mt-3 text-sm text-slate-500">
            You are not attached to any clinic yet. Add one below to offer in-person slots there.
          </p>
        ) : (
          <ul className="mt-3 divide-y divide-surface-border">
            {mine.map((entry) => {
              const clinic = entry.clinic;
              if (!clinic) return null;
              return (
                <li key={entry.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                  <div>
                    <p className="text-sm font-medium text-slate-800">{clinic.name}</p>
                    <p className="text-xs text-slate-500">
                      {[clinic.address, clinic.city, clinic.timezone].filter(Boolean).join(' · ')}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge tone={clinic.isActive ? 'green' : 'slate'}>
                      {clinic.isActive ? 'Active' : 'Inactive'}
                    </Badge>
                    <Button
                      variant="secondary"
                      onClick={() =>
                        setScheduleModal({ clinicId: clinic.id, clinicName: clinic.name })
                      }
                    >
                      Add schedule
                    </Button>
                    <Button variant="danger" onClick={() => setDetachTarget(clinic)}>
                      Remove
                    </Button>
                  </div>
                </li>
              );
            })}
          </ul>
        )}

        {availableClinics.length ? (
          <div className="mt-4 flex flex-wrap items-end gap-3 border-t border-surface-border pt-4">
            <div className="min-w-[220px] flex-1">
              <Select
                label="Add a clinic"
                value={selectedClinicId}
                onChange={(event) => setSelectedClinicId(event.target.value)}
              >
                {availableClinics.map((clinic) => (
                  <option key={clinic.id} value={clinic.id}>
                    {clinic.name}
                    {clinic.city ? ` — ${clinic.city}` : ''}
                  </option>
                ))}
              </Select>
            </div>
            <Button loading={assigning} onClick={attach} disabled={!selectedClinicId}>
              Attach clinic
            </Button>
          </div>
        ) : (
          <p className="mt-4 border-t border-surface-border pt-4 text-xs text-slate-400">
            {allClinics.length
              ? 'You are already attached to every active clinic.'
              : 'No active clinics are available yet.'}
          </p>
        )}
      </Card>

      <Card className="p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="text-sm font-semibold uppercase tracking-wide text-slate-500">
              Per-clinic schedules
            </h2>
            <p className="mt-1 text-xs text-slate-400">
              These windows drive availability when patients select a clinic.
            </p>
          </div>
          <Button
            onClick={() => setScheduleModal(emptySchedule(mine[0]?.clinic?.id ?? ''))}
            disabled={mine.length === 0}
          >
            Add schedule
          </Button>
        </div>

        {schedulesLoading ? (
          <p className="mt-4 text-sm text-slate-500">Loading schedules...</p>
        ) : schedulesError ? (
          <ErrorState
            message={schedulesError?.data?.message ?? 'Unable to load clinic schedules.'}
            onRetry={refetchSchedules}
          />
        ) : schedules.length === 0 ? (
          <div className="mt-4">
            <EmptyState
              title="No clinic schedules yet"
              message="Add a weekly window for a clinic so patients can book there."
            />
          </div>
        ) : (
          <div className="mt-4 overflow-x-auto rounded-lg border border-surface-border">
            <table className="min-w-full divide-y divide-surface-border text-sm">
              <thead className="bg-surface-muted text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="px-4 py-3">Clinic</th>
                  <th className="px-4 py-3">Day</th>
                  <th className="px-4 py-3">Window</th>
                  <th className="px-4 py-3">Slot</th>
                  <th className="px-4 py-3" />
                </tr>
              </thead>
              <tbody className="divide-y divide-surface-border">
                {schedules.map((row) => (
                  <tr key={row.id}>
                    <td className="px-4 py-3 text-slate-700">
                      {row.clinic?.name ?? 'Clinic'}
                      <span className="block text-xs text-slate-400">{row.clinic?.timezone}</span>
                    </td>
                    <td className="px-4 py-3 text-slate-700">{dayLabel(row.dayOfWeek)}</td>
                    <td className="px-4 py-3 text-slate-700">
                      {row.startTime} – {row.endTime}
                    </td>
                    <td className="px-4 py-3 text-slate-600">{row.slotDuration} min</td>
                    <td className="px-4 py-3">
                      <div className="flex justify-end gap-1">
                        <Button
                          variant="ghost"
                          onClick={() =>
                            setScheduleModal({
                              ...row,
                              clinicName: row.clinic?.name ?? 'Clinic',
                            })
                          }
                        >
                          Edit
                        </Button>
                        <Button variant="danger" onClick={() => setDeleteTarget(row)}>
                          Delete
                        </Button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <Modal
        open={Boolean(scheduleModal)}
        title={scheduleModal?.id ? 'Edit clinic schedule' : 'Add clinic schedule'}
        onClose={() => setScheduleModal(null)}
        footer={
          <>
            <Button variant="secondary" onClick={() => setScheduleModal(null)}>
              Cancel
            </Button>
            <Button loading={creating || updating} onClick={handleSubmit(submitSchedule)}>
              Save window
            </Button>
          </>
        }
      >
        <form className="grid gap-3 sm:grid-cols-2" onSubmit={handleSubmit(submitSchedule)} noValidate>
          <div className="sm:col-span-2">
            <Select
              label="Clinic"
              error={errors.clinicId?.message}
              disabled={Boolean(scheduleModal?.id)}
              {...register('clinicId')}
            >
              {mine.map((entry) =>
                entry.clinic ? (
                  <option key={entry.clinic.id} value={entry.clinic.id}>
                    {entry.clinic.name}
                  </option>
                ) : null,
              )}
            </Select>
            {scheduleModal?.id ? (
              <p className="mt-1 text-xs text-slate-400">
                Clinic is fixed after creation. Delete and recreate to move this window.
              </p>
            ) : null}
          </div>
          <Select label="Day" error={errors.dayOfWeek?.message} {...register('dayOfWeek')}>
            {DAYS.map((day) => (
              <option key={day} value={day}>
                {dayLabel(day)}
              </option>
            ))}
          </Select>
          <Input
            label="Slot duration (minutes)"
            type="number"
            min="5"
            max="240"
            error={errors.slotDuration?.message}
            {...register('slotDuration')}
          />
          <Input label="Start time" type="time" error={errors.startTime?.message} {...register('startTime')} />
          <Input label="End time" type="time" error={errors.endTime?.message} {...register('endTime')} />
          {watchedClinicId ? (
            <p className="text-xs text-slate-400 sm:col-span-2">
              Times use the clinic&apos;s own timezone.
            </p>
          ) : null}
        </form>
      </Modal>

      <Modal
        open={Boolean(detachTarget)}
        title="Remove clinic"
        onClose={() => setDetachTarget(null)}
        footer={
          <>
            <Button variant="secondary" onClick={() => setDetachTarget(null)}>
              Keep clinic
            </Button>
            <Button variant="danger" loading={unassigning} onClick={detach}>
              Remove clinic
            </Button>
          </>
        }
      >
        <p className="text-sm text-slate-600">
          Remove <strong>{detachTarget?.name}</strong> from your profile? Its per-clinic schedules
          will also be deleted. Existing appointments are not cancelled.
        </p>
      </Modal>

      <Modal
        open={Boolean(deleteTarget)}
        title="Delete clinic schedule"
        onClose={() => setDeleteTarget(null)}
        footer={
          <>
            <Button variant="secondary" onClick={() => setDeleteTarget(null)}>
              Keep window
            </Button>
            <Button variant="danger" loading={deleting} onClick={removeSchedule}>
              Delete window
            </Button>
          </>
        }
      >
        <p className="text-sm text-slate-600">
          Delete {deleteTarget ? dayLabel(deleteTarget.dayOfWeek) : ''} {deleteTarget?.startTime}–{deleteTarget?.endTime} for{' '}
          {deleteTarget?.clinic?.name ?? 'this clinic'}? Existing appointments are not cancelled.
        </p>
      </Modal>
    </div>
  );
}
