import { useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import toast from 'react-hot-toast';
import Button from '../../../components/Button';
import Card from '../../../components/Card';
import EmptyState from '../../../components/EmptyState';
import ErrorState from '../../../components/ErrorState';
import Input from '../../../components/Input';
import Modal from '../../../components/Modal';
import Textarea from '../../../components/Textarea';
import {
  useCreateBlockedSlotMutation,
  useDeleteBlockedSlotMutation,
  useListBlockedSlotsQuery,
} from '../../../api/doctorApi';
import { blockedSlotSchema } from '../../../validations/doctor';
import { unwrap } from '../../../utils/envelope';
import { handleApiError } from '../../../utils/errors';
import { formatDate, toDateInputValue } from '../../../utils/format';

const defaults = () => ({
  blockDate: toDateInputValue(new Date()),
  startTime: '12:00',
  endTime: '13:00',
  reason: '',
});

export default function BlockedSlots() {
  const [date, setDate] = useState('');
  const { data, isLoading, error, refetch } = useListBlockedSlotsQuery(
    date ? { date } : undefined,
  );
  const [createBlocked, { isLoading: creating }] = useCreateBlockedSlotMutation();
  const [deleteBlocked, { isLoading: deleting }] = useDeleteBlockedSlotMutation();

  const rows = unwrap(data) ?? [];
  const [open, setOpen] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState(null);

  const {
    register,
    handleSubmit,
    reset,
    setError,
    formState: { errors },
  } = useForm({ resolver: zodResolver(blockedSlotSchema), defaultValues: defaults() });

  useEffect(() => {
    if (open) reset(defaults());
  }, [open, reset]);

  const submit = async (values) => {
    try {
      await createBlocked({ ...values, reason: values.reason?.trim() || undefined }).unwrap();
      toast.success('Blocked slot added');
      setOpen(false);
    } catch (err) {
      handleApiError(err?.data ?? err, {
        setFieldErrors: (path, message) => setError(path, { message }),
      });
    }
  };

  const remove = async () => {
    try {
      await deleteBlocked(deleteTarget.id).unwrap();
      toast.success('Blocked slot removed');
      setDeleteTarget(null);
    } catch (err) {
      handleApiError(err?.data ?? err);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-slate-900">Blocked slots</h1>
          <p className="mt-1 text-sm text-slate-500">
            Hide part of a day without taking a full leave.
          </p>
        </div>
        <Button onClick={() => setOpen(true)}>Block a slot</Button>
      </div>

      <Card className="flex flex-wrap items-end gap-3 p-4">
        <Input
          label="Filter by date"
          type="date"
          value={date}
          onChange={(event) => setDate(event.target.value)}
        />
        <Button variant="secondary" onClick={() => setDate('')} disabled={!date}>
          Clear filter
        </Button>
      </Card>

      {isLoading ? (
        <p className="text-sm text-slate-500">Loading blocked slots...</p>
      ) : error ? (
        <ErrorState
          message={error?.data?.message ?? 'Unable to load blocked slots.'}
          onRetry={refetch}
        />
      ) : rows.length === 0 ? (
        <EmptyState title="No blocked slots" message="Blocked times will disappear from booking." />
      ) : (
        <div className="space-y-3">
          {rows.map((row) => (
            <Card key={row.id} className="flex flex-wrap items-center justify-between gap-3 p-4">
              <div>
                <p className="font-medium text-slate-800">
                  {formatDate(row.blockDate)} &middot; {row.startTime} &ndash; {row.endTime}
                </p>
                <p className="mt-1 text-sm text-slate-600">{row.reason || 'No reason provided'}</p>
              </div>
              <Button variant="danger" onClick={() => setDeleteTarget(row)}>
                Remove
              </Button>
            </Card>
          ))}
        </div>
      )}

      <Modal
        open={open}
        title="Block a slot"
        onClose={() => setOpen(false)}
        footer={
          <>
            <Button variant="secondary" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button loading={creating} onClick={handleSubmit(submit)}>
              Save block
            </Button>
          </>
        }
      >
        <form className="space-y-3" onSubmit={handleSubmit(submit)} noValidate>
          <Input label="Date" type="date" error={errors.blockDate?.message} {...register('blockDate')} />
          <div className="grid gap-3 sm:grid-cols-2">
            <Input label="Start time" type="time" error={errors.startTime?.message} {...register('startTime')} />
            <Input label="End time" type="time" error={errors.endTime?.message} {...register('endTime')} />
          </div>
          <Textarea label="Reason (optional)" rows={3} maxLength={255} {...register('reason')} />
        </form>
      </Modal>

      <Modal
        open={Boolean(deleteTarget)}
        title="Remove blocked slot"
        onClose={() => setDeleteTarget(null)}
        footer={
          <>
            <Button variant="secondary" onClick={() => setDeleteTarget(null)}>
              Keep block
            </Button>
            <Button variant="danger" loading={deleting} onClick={remove}>
              Remove block
            </Button>
          </>
        }
      >
        <p className="text-sm text-slate-600">
          Remove this blocked window and make it bookable again?
        </p>
      </Modal>
    </div>
  );
}
