import { useEffect, useState } from 'react';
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
  useCreateAvailabilityMutation,
  useDeleteAvailabilityMutation,
  useGetMyAvailabilityQuery,
  useUpdateAvailabilityMutation,
} from '../../../api/doctorApi';
import { useGetPublicSettingsQuery } from '../../../api/settingsApi';
import { availabilitySchema } from '../../../validations/doctor';
import { unwrap } from '../../../utils/envelope';
import { handleApiError } from '../../../utils/errors';

const DAYS = ['MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY', 'SATURDAY', 'SUNDAY'];

const dayLabel = (day) => day.charAt(0) + day.slice(1).toLowerCase();

const emptyValues = (day, settings) => ({
  dayOfWeek: day ?? 'MONDAY',
  startTime: '09:00',
  endTime: '17:00',
  breakStart: '',
  breakEnd: '',
  slotDuration: settings?.slot_duration_minutes ?? 20,
  timezone: settings?.timezone ?? 'Asia/Kolkata',
  isActive: true,
});

const toValues = (row) => ({
  dayOfWeek: row.dayOfWeek,
  startTime: row.startTime,
  endTime: row.endTime,
  breakStart: row.breakStart ?? '',
  breakEnd: row.breakEnd ?? '',
  slotDuration: row.slotDuration,
  timezone: row.timezone,
  isActive: row.isActive,
});

export default function Availability() {
  const { data, isLoading, error, refetch } = useGetMyAvailabilityQuery();
  const { data: settingsResponse } = useGetPublicSettingsQuery();
  const [createAvailability, { isLoading: creating }] = useCreateAvailabilityMutation();
  const [updateAvailability, { isLoading: updating }] = useUpdateAvailabilityMutation();
  const [deleteAvailability, { isLoading: deleting }] = useDeleteAvailabilityMutation();

  const settings = unwrap(settingsResponse);
  const rows = unwrap(data) ?? [];

  const [editing, setEditing] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null);

  const {
    register,
    handleSubmit,
    reset,
    setError,
    formState: { errors },
  } = useForm({ resolver: zodResolver(availabilitySchema), defaultValues: emptyValues(null, settings) });

  useEffect(() => {
    if (editing) reset(editing.id ? toValues(editing) : emptyValues(editing.dayOfWeek, settings));
  }, [editing, reset, settings]);

  const openCreate = (day) => setEditing({ dayOfWeek: day });
  const openEdit = (row) => setEditing(row);

  const submit = async (values) => {
    const isEdit = Boolean(editing?.id);
    const payload = {
      dayOfWeek: values.dayOfWeek,
      startTime: values.startTime,
      endTime: values.endTime,
      slotDuration: Number(values.slotDuration),
      timezone: values.timezone,
      isActive: values.isActive,
      ...(values.breakStart
        ? { breakStart: values.breakStart, breakEnd: values.breakEnd }
        : isEdit
          ? { breakStart: null, breakEnd: null }
          : {}),
    };

    try {
      if (isEdit) await updateAvailability({ id: editing.id, ...payload }).unwrap();
      else await createAvailability(payload).unwrap();
      toast.success(isEdit ? 'Availability updated' : 'Availability added');
      setEditing(null);
    } catch (err) {
      handleApiError(err?.data ?? err, {
        setFieldErrors: (path, message) => setError(path, { message }),
      });
    }
  };

  const toggleActive = async (row) => {
    try {
      await updateAvailability({ id: row.id, isActive: !row.isActive }).unwrap();
      toast.success(row.isActive ? 'Window paused' : 'Window activated');
    } catch (err) {
      handleApiError(err?.data ?? err);
    }
  };

  const remove = async () => {
    try {
      await deleteAvailability(deleteTarget.id).unwrap();
      toast.success('Availability deleted');
      setDeleteTarget(null);
    } catch (err) {
      handleApiError(err?.data ?? err);
    }
  };

  if (isLoading) return <p className="text-sm text-slate-500">Loading availability...</p>;
  if (error) {
    return (
      <ErrorState
        message={error?.data?.message ?? 'Unable to load availability.'}
        onRetry={refetch}
      />
    );
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-slate-900">Availability</h1>
          <p className="mt-1 text-sm text-slate-500">
            Patients can only book slots inside these windows. Changes refresh the public slot grid.
          </p>
        </div>
        <Button onClick={() => openCreate('MONDAY')}>Add window</Button>
      </div>

      <div className="grid gap-3">
        {DAYS.map((day) => {
          const dayRows = rows.filter((row) => row.dayOfWeek === day);
          return (
            <Card key={day} className="p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-sm font-semibold text-slate-800">{dayLabel(day)}</h2>
                <Button variant="ghost" onClick={() => openCreate(day)}>
                  Add window
                </Button>
              </div>

              {dayRows.length === 0 ? (
                <p className="mt-2 text-sm text-slate-500">No availability.</p>
              ) : (
                <ul className="mt-2 divide-y divide-surface-border">
                  {dayRows.map((row) => (
                    <li
                      key={row.id}
                      className="flex flex-wrap items-center justify-between gap-2 py-2"
                    >
                      <div>
                        <p className="text-sm font-medium text-slate-700">
                          {row.startTime} &ndash; {row.endTime}
                          {row.breakStart ? (
                            <span className="text-slate-500">
                              {' '}
                              (break {row.breakStart}&ndash;{row.breakEnd})
                            </span>
                          ) : null}
                        </p>
                        <p className="text-xs text-slate-400">
                          {row.slotDuration} min slots &middot; {row.timezone}
                        </p>
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        <Badge tone={row.isActive ? 'green' : 'slate'}>
                          {row.isActive ? 'Active' : 'Paused'}
                        </Badge>
                        <Button variant="ghost" onClick={() => toggleActive(row)}>
                          {row.isActive ? 'Pause' : 'Activate'}
                        </Button>
                        <Button variant="secondary" onClick={() => openEdit(row)}>
                          Edit
                        </Button>
                        <Button variant="danger" onClick={() => setDeleteTarget(row)}>
                          Delete
                        </Button>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </Card>
          );
        })}
      </div>

      {rows.length === 0 ? (
        <EmptyState
          title="No availability yet"
          message="Add your first weekly window so patients can book appointments."
        />
      ) : null}

      <Modal
        open={Boolean(editing)}
        title={editing?.id ? 'Edit availability' : 'Add availability'}
        onClose={() => setEditing(null)}
        footer={
          <>
            <Button variant="secondary" onClick={() => setEditing(null)}>
              Cancel
            </Button>
            <Button loading={creating || updating} onClick={handleSubmit(submit)}>
              Save window
            </Button>
          </>
        }
      >
        <form className="grid gap-3 sm:grid-cols-2" onSubmit={handleSubmit(submit)} noValidate>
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
          <Input
            label="Break start (optional)"
            type="time"
            error={errors.breakStart?.message}
            {...register('breakStart')}
          />
          <Input
            label="Break end (optional)"
            type="time"
            error={errors.breakEnd?.message}
            {...register('breakEnd')}
          />
          <Input label="Timezone" error={errors.timezone?.message} {...register('timezone')} />
          <label className="flex items-center gap-2 self-end text-sm text-slate-700">
            <input type="checkbox" className="h-4 w-4" {...register('isActive')} />
            Active
          </label>
          {errors.root?.message ? (
            <p role="alert" className="text-sm text-red-600 sm:col-span-2">
              {errors.root.message}
            </p>
          ) : null}
        </form>
      </Modal>

      <Modal
        open={Boolean(deleteTarget)}
        title="Delete availability"
        onClose={() => setDeleteTarget(null)}
        footer={
          <>
            <Button variant="secondary" onClick={() => setDeleteTarget(null)}>
              Keep window
            </Button>
            <Button variant="danger" loading={deleting} onClick={remove}>
              Delete window
            </Button>
          </>
        }
      >
        <p className="text-sm text-slate-600">
          Delete {deleteTarget?.startTime}&ndash;{deleteTarget?.endTime} on{' '}
          {deleteTarget ? dayLabel(deleteTarget.dayOfWeek) : ''}? Existing appointments are not
          cancelled automatically.
        </p>
      </Modal>
    </div>
  );
}
