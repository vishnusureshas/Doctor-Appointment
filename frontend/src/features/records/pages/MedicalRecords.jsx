import { useRef, useState } from 'react';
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
import {
  useCreateMedicalRecordMutation,
  useLazyGetFileSignedUrlQuery,
  useListMedicalRecordsQuery,
} from '../../../api/healthcareApi';
import { unwrap, unwrapList } from '../../../utils/envelope';
import { handleApiError } from '../../../utils/errors';
import { formatDate } from '../../../utils/format';
import { toApiAbsoluteUrl } from '../../../utils/url';

export const RECORD_TYPES = [
  { value: '', label: 'All types' },
  { value: 'CONSULTATION', label: 'Consultation' },
  { value: 'PRESCRIPTION', label: 'Prescription' },
  { value: 'LAB_REPORT', label: 'Lab report' },
  { value: 'MEDICAL_DOCUMENT', label: 'Medical document' },
  { value: 'DIAGNOSIS', label: 'Diagnosis' },
];

const typeLabel = (value) =>
  RECORD_TYPES.find((option) => option.value === value)?.label ?? value ?? 'Record';

export default function MedicalRecords() {
  const fileRef = useRef(null);
  const [type, setType] = useState('');
  const [page, setPage] = useState(1);
  const [form, setForm] = useState({ type: 'LAB_REPORT', title: '', notes: '' });

  const { data, isLoading, isFetching, error, refetch } = useListMedicalRecordsQuery({
    page,
    limit: 10,
    ...(type ? { type } : {}),
  });
  const { items, pagination } = unwrapList(data);

  const [createRecord, { isLoading: uploading }] = useCreateMedicalRecordMutation();
  const [fetchSignedUrl, { isFetching: resolving }] = useLazyGetFileSignedUrlQuery();

  const submit = async (event) => {
    event.preventDefault();
    if (!form.title.trim()) {
      toast.error('Give the record a title.');
      return;
    }
    const file = fileRef.current?.files?.[0];
    if (!file) {
      toast.error('Attach a file to upload.');
      return;
    }
    const formData = new FormData();
    formData.append('type', form.type);
    formData.append('title', form.title.trim());
    if (form.notes.trim()) formData.append('notes', form.notes.trim());
    formData.append('file', file);

    try {
      await createRecord(formData).unwrap();
      toast.success('Record uploaded');
      setForm({ type: 'LAB_REPORT', title: '', notes: '' });
      if (fileRef.current) fileRef.current.value = '';
    } catch (err) {
      handleApiError(err?.data ?? err);
    }
  };

  const openFile = async (record) => {
    if (!record.fileKey) {
      toast.error('This record has no attached file.');
      return;
    }
    try {
      const response = await fetchSignedUrl(record.fileKey).unwrap();
      const info = unwrap(response);
      if (!info?.url) {
        toast.error('File not available.');
        return;
      }
      window.open(toApiAbsoluteUrl(info.url), '_blank', 'noopener,noreferrer');
    } catch (err) {
      // 404/403 means "no access" - show a single soft message, never retry.
      const message = err?.data?.message ?? 'You cannot open this file.';
      toast.error(message);
    }
  };

  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <div>
        <h1 className="text-xl font-semibold text-slate-900">Medical records</h1>
        <p className="mt-1 text-sm text-slate-500">
          Upload lab reports and documents, and view files shared by your doctors.
        </p>
      </div>

      <Card className="p-5">
        <h2 className="text-sm font-semibold uppercase tracking-wide text-slate-500">Upload record</h2>
        <form className="mt-3 space-y-3" onSubmit={submit}>
          <div className="grid gap-3 sm:grid-cols-2">
            <Select
              label="Type"
              value={form.type}
              onChange={(event) => setForm((prev) => ({ ...prev, type: event.target.value }))}
            >
              {RECORD_TYPES.filter((option) => option.value).map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </Select>
            <Input
              label="Title"
              maxLength={255}
              value={form.title}
              onChange={(event) => setForm((prev) => ({ ...prev, title: event.target.value }))}
            />
          </div>
          <Textarea
            label="Notes (optional)"
            rows={3}
            maxLength={2000}
            value={form.notes}
            onChange={(event) => setForm((prev) => ({ ...prev, notes: event.target.value }))}
          />
          <Input label="File (JPG, PNG or PDF; max 5MB)" type="file" accept="image/jpeg,image/png,application/pdf" ref={fileRef} />
          <div className="flex justify-end">
            <Button type="submit" loading={uploading}>
              Upload
            </Button>
          </div>
        </form>
      </Card>

      <div className="flex items-center justify-between gap-3">
        <h2 className="text-sm font-semibold uppercase tracking-wide text-slate-500">Your records</h2>
        <div className="w-48">
          <Select
            value={type}
            onChange={(event) => {
              setType(event.target.value);
              setPage(1);
            }}
          >
            {RECORD_TYPES.map((option) => (
              <option key={option.value || 'all'} value={option.value}>
                {option.label}
              </option>
            ))}
          </Select>
        </div>
      </div>

      {isLoading ? (
        <p className="text-sm text-slate-500">Loading records...</p>
      ) : error ? (
        <ErrorState message={error?.data?.message ?? 'Unable to load records.'} onRetry={refetch} />
      ) : items.length === 0 ? (
        <EmptyState title="No records" message="Upload a document to keep it with your account." />
      ) : (
        <div className={`space-y-3 ${isFetching ? 'opacity-70' : ''}`}>
          {items.map((record) => (
            <Card key={record.id} className="flex flex-wrap items-start justify-between gap-3 p-4">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <p className="font-medium text-slate-800">{record.title}</p>
                  <Badge tone="blue">{typeLabel(record.type)}</Badge>
                </div>
                {record.notes ? (
                  <p className="mt-1 text-sm text-slate-600">{record.notes}</p>
                ) : null}
                <p className="mt-1 text-xs text-slate-400">
                  {formatDate(record.createdAt, { dateStyle: 'medium' })}
                </p>
              </div>
              {record.fileKey ? (
                <Button
                  variant="secondary"
                  loading={resolving}
                  onClick={() => openFile(record)}
                >
                  View file
                </Button>
              ) : null}
            </Card>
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
