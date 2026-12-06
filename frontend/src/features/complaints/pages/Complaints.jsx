import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import toast from 'react-hot-toast';
import Badge from '../../../components/Badge';
import Button from '../../../components/Button';
import Card from '../../../components/Card';
import EmptyState from '../../../components/EmptyState';
import ErrorState from '../../../components/ErrorState';
import Input from '../../../components/Input';
import Pagination from '../../../components/Pagination';
import Select from '../../../components/Select';
import Textarea from '../../../components/Textarea';
import { statusTone } from '../../../components/badgeMap';
import { useCreateComplaintMutation, useListComplaintsQuery } from '../../../api/healthcareApi';
import { unwrapList } from '../../../utils/envelope';
import { handleApiError } from '../../../utils/errors';
import { formatDate } from '../../../utils/format';

const PRIORITIES = [
  { value: 'LOW', label: 'Low' },
  { value: 'MEDIUM', label: 'Medium' },
  { value: 'HIGH', label: 'High' },
  { value: 'URGENT', label: 'Urgent' },
];

export default function Complaints() {
  const [params] = useSearchParams();
  const appointmentId = params.get('appointmentId') ?? '';
  const [page, setPage] = useState(1);
  const [form, setForm] = useState({
    subject: '',
    description: '',
    priority: 'MEDIUM',
    appointmentId,
  });

  const { data, isLoading, error, refetch } = useListComplaintsQuery({ page, limit: 10 });
  const [createComplaint, { isLoading: creating }] = useCreateComplaintMutation();
  const { items, pagination } = unwrapList(data);

  const submit = async (event) => {
    event.preventDefault();
    if (form.subject.trim().length < 3) {
      toast.error('Subject must be at least 3 characters.');
      return;
    }
    if (form.description.trim().length < 10) {
      toast.error('Please describe the issue in at least 10 characters.');
      return;
    }
    try {
      await createComplaint({
        subject: form.subject.trim(),
        description: form.description.trim(),
        priority: form.priority,
        ...(form.appointmentId ? { appointmentId: form.appointmentId } : {}),
      }).unwrap();
      toast.success('Complaint submitted');
      setForm({ subject: '', description: '', priority: 'MEDIUM', appointmentId: '' });
    } catch (err) {
      handleApiError(err?.data ?? err);
    }
  };

  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <div>
        <h1 className="text-xl font-semibold text-slate-900">Complaints</h1>
        <p className="mt-1 text-sm text-slate-500">
          Raise an issue and track its resolution.
        </p>
      </div>

      <Card className="p-5">
        <h2 className="text-sm font-semibold uppercase tracking-wide text-slate-500">
          New complaint
        </h2>
        <form className="mt-3 space-y-3" onSubmit={submit}>
          <Input
            label="Subject"
            maxLength={200}
            value={form.subject}
            onChange={(event) => setForm((prev) => ({ ...prev, subject: event.target.value }))}
          />
          <Textarea
            label="Description"
            rows={4}
            maxLength={4000}
            value={form.description}
            onChange={(event) => setForm((prev) => ({ ...prev, description: event.target.value }))}
          />
          <div className="grid gap-3 sm:grid-cols-2">
            <Select
              label="Priority"
              value={form.priority}
              onChange={(event) => setForm((prev) => ({ ...prev, priority: event.target.value }))}
            >
              {PRIORITIES.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </Select>
            <Input
              label="Appointment id (optional)"
              value={form.appointmentId}
              onChange={(event) =>
                setForm((prev) => ({ ...prev, appointmentId: event.target.value }))
              }
            />
          </div>
          <div className="flex justify-end">
            <Button type="submit" loading={creating}>
              Submit complaint
            </Button>
          </div>
        </form>
      </Card>

      <h2 className="text-sm font-semibold uppercase tracking-wide text-slate-500">Your complaints</h2>

      {isLoading ? (
        <p className="text-sm text-slate-500">Loading complaints...</p>
      ) : error ? (
        <ErrorState
          message={error?.data?.message ?? 'Unable to load complaints.'}
          onRetry={refetch}
        />
      ) : items.length === 0 ? (
        <EmptyState title="No complaints" message="You have not raised any issues." />
      ) : (
        <div className="space-y-3">
          {items.map((complaint) => (
            <Link key={complaint.id} to={`/patient/complaints/${complaint.id}`}>
              <Card className="p-4 transition hover:border-brand-300">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="font-medium text-slate-800">{complaint.subject}</p>
                  <Badge tone={statusTone(complaint.status)}>
                    {complaint.status.replaceAll('_', ' ')}
                  </Badge>
                </div>
                <p className="mt-1 line-clamp-2 text-sm text-slate-600">
                  {complaint.description}
                </p>
                <p className="mt-1 text-xs text-slate-400">
                  {complaint.priority} priority -{' '}
                  {formatDate(complaint.createdAt, { dateStyle: 'medium' })}
                </p>
              </Card>
            </Link>
          ))}
          <Pagination
            page={pagination.page}
            totalPages={pagination.totalPages}
            onChange={setPage}
          />
        </div>
      )}
    </div>
  );
}
