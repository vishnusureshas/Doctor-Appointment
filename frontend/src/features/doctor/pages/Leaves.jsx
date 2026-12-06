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
import Textarea from '../../../components/Textarea';
import {
  useCreateLeaveMutation,
  useDeleteLeaveMutation,
  useListLeavesQuery,
} from '../../../api/doctorApi';
import { useGetPublicSettingsQuery } from '../../../api/settingsApi';
import { leaveSchema } from '../../../validations/doctor';
import { unwrap } from '../../../utils/envelope';
import { handleApiError } from '../../../utils/errors';
import { formatDate } from '../../../utils/format';

const toLocalInput = (date) => {
  const offset = date.getTimezoneOffset();
  return new Date(date.getTime() - offset * 60_000).toISOString().slice(0, 16);
};

const defaultValues = () => {
  const start = new Date();
  start.setDate(start.getDate() + 1);
  start.setHours(0, 0, 0, 0);
  const end = new Date(start);
  end.setHours(23, 59, 0, 0);
  return {
    leaveStart: toLocalInput(start),
    leaveEnd: toLocalInput(end),
    reason: '',
  };
};

export default function Leaves() {
  const { data, isLoading, error, refetch } = useListLeavesQuery();
  const { data: settingsResponse } = useGetPublicSettingsQuery();
  const [createLeave, { isLoading: creating }] = useCreateLeaveMutation();
  const [deleteLeave, { isLoading: deleting }] = useDeleteLeaveMutation();

  const leaves = unwrap(data) ?? [];
  const settings = unwrap(settingsResponse);
  const [open, setOpen] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState(null);

  const {
    register,
    handleSubmit,
    reset,
    setError,
    formState: { errors },
  } = useForm({ resolver: zodResolver(leaveSchema), defaultValues: defaultValues() });

  useEffect(() => {
    if (open) reset(defaultValues());
  }, [open, reset]);

  const submit = async (values) => {
    try {
      const response = await createLeave({
        leaveStart: new Date(values.leaveStart).toISOString(),
        leaveEnd: new Date(values.leaveEnd).toISOString(),
        reason: values.reason?.trim() || undefined,
      }).unwrap();
      const leave = unwrap(response);
      if (leave?.affectsBooked) {
        toast(
          'Leave saved with AUTO_FLAG: affected patients and admins were notified. Existing appointments were left unchanged.',
          { duration: 7000, icon: '!' },
        );
      } else {
        toast.success('Leave added');
      }
      setOpen(false);
    } catch (err) {
      const payload = err?.data ?? err;
      if (payload?.code === 'LEAVE_CONFLICT') {
        toast.error('Existing appointments overlap this period. Reschedule them first.');
        return;
      }
      handleApiError(payload, {
        setFieldErrors: (path, message) => setError(path, { message }),
      });
    }
  };

  const remove = async () => {
    try {
      await deleteLeave(deleteTarget.id).unwrap();
      toast.success('Leave deleted');
      setDeleteTarget(null);
    } catch (err) {
      handleApiError(err?.data ?? err);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-slate-900">Leaves</h1>
          <p className="mt-1 text-sm text-slate-500">
            Block whole days off. Policy: {settings?.leave_policy ?? 'PREVENT'}.
          </p>
        </div>
        <Button onClick={() => setOpen(true)}>Add leave</Button>
      </div>

      {isLoading ? (
        <p className="text-sm text-slate-500">Loading leaves...</p>
      ) : error ? (
        <ErrorState message={error?.data?.message ?? 'Unable to load leaves.'} onRetry={refetch} />
      ) : leaves.length === 0 ? (
        <EmptyState title="No leaves" message="Add time off and it will be removed from booking availability." />
      ) : (
        <div className="space-y-3">
          {leaves.map((leave) => (
            <Card key={leave.id} className="p-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <p className="font-medium text-slate-800">
                    {formatDate(leave.leaveStart, { dateStyle: 'medium', timeStyle: 'short' })} &ndash;{' '}
                    {formatDate(leave.leaveEnd, { dateStyle: 'medium', timeStyle: 'short' })}
                  </p>
                  <p className="mt-1 text-sm text-slate-600">{leave.reason || 'No reason provided'}</p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {leave.affectsBooked ? <Badge tone="amber">Affects booked</Badge> : null}
                  <Badge tone="green">{leave.status}</Badge>
                  <Button variant="danger" onClick={() => setDeleteTarget(leave)}>
                    Delete
                  </Button>
                </div>
              </div>
            </Card>
          ))}
        </div>
      )}

      <Modal
        open={open}
        title="Add leave"
        onClose={() => setOpen(false)}
        footer={
          <>
            <Button variant="secondary" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button loading={creating} onClick={handleSubmit(submit)}>
              Save leave
            </Button>
          </>
        }
      >
        <form className="space-y-3" onSubmit={handleSubmit(submit)} noValidate>
          <Input
            label="Leave starts"
            type="datetime-local"
            error={errors.leaveStart?.message}
            {...register('leaveStart')}
          />
          <Input
            label="Leave ends"
            type="datetime-local"
            error={errors.leaveEnd?.message}
            {...register('leaveEnd')}
          />
          <Textarea label="Reason (optional)" rows={3} maxLength={500} {...register('reason')} />
        </form>
      </Modal>

      <Modal
        open={Boolean(deleteTarget)}
        title="Delete leave"
        onClose={() => setDeleteTarget(null)}
        footer={
          <>
            <Button variant="secondary" onClick={() => setDeleteTarget(null)}>
              Keep leave
            </Button>
            <Button variant="danger" loading={deleting} onClick={remove}>
              Delete leave
            </Button>
          </>
        }
      >
        <p className="text-sm text-slate-600">Remove this leave period from your schedule?</p>
      </Modal>
    </div>
  );
}
