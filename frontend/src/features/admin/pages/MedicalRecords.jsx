import { useState } from 'react';
import toast from 'react-hot-toast';
import Badge from '../../../components/Badge';
import Button from '../../../components/Button';
import ErrorState from '../../../components/ErrorState';
import Input from '../../../components/Input';
import Pagination from '../../../components/Pagination';
import Select from '../../../components/Select';
import AdminHeader from '../components/AdminHeader';
import AdminTable from '../components/AdminTable';
import { useGetAdminMedicalRecordsQuery } from '../../../api/adminApi';
import { useLazyGetFileSignedUrlQuery } from '../../../api/healthcareApi';
import { unwrap, unwrapList } from '../../../utils/envelope';
import { formatDate } from '../../../utils/format';
import { toApiAbsoluteUrl } from '../../../utils/url';

const RECORD_TYPES = [
  { value: '', label: 'All types' },
  { value: 'CONSULTATION', label: 'Consultation' },
  { value: 'PRESCRIPTION', label: 'Prescription' },
  { value: 'LAB_REPORT', label: 'Lab report' },
  { value: 'MEDICAL_DOCUMENT', label: 'Medical document' },
  { value: 'DIAGNOSIS', label: 'Diagnosis' },
];

const TONE = {
  CONSULTATION: 'blue',
  PRESCRIPTION: 'green',
  LAB_REPORT: 'amber',
  MEDICAL_DOCUMENT: 'slate',
  DIAGNOSIS: 'red',
};

const typeLabel = (value) =>
  RECORD_TYPES.find((option) => option.value === value)?.label ?? value ?? 'Record';

const shortId = (value) => (value ? `${value.slice(0, 8)}...` : '-');

export default function AdminMedicalRecords() {
  const [page, setPage] = useState(1);
  const [filters, setFilters] = useState({ type: '', patientId: '', doctorId: '' });

  const params = {
    page,
    limit: 20,
    ...Object.fromEntries(Object.entries(filters).filter(([, value]) => value)),
  };
  const { data, isLoading, isFetching, error, refetch } =
    useGetAdminMedicalRecordsQuery(params);
  const [fetchSignedUrl, { isFetching: resolving }] = useLazyGetFileSignedUrlQuery();
  const { items, pagination } = unwrapList(data);

  const update = (key) => (event) => {
    setFilters((prev) => ({ ...prev, [key]: event.target.value }));
    setPage(1);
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
      toast.error(err?.data?.message ?? 'You cannot open this file.');
    }
  };

  const columns = [
    {
      key: 'title',
      label: 'Record',
      render: (row) => (
        <div>
          <p className="font-medium text-slate-900">{row.title}</p>
          {row.notes ? (
            <p className="mt-0.5 max-w-xs truncate text-xs text-slate-500">{row.notes}</p>
          ) : null}
        </div>
      ),
    },
    {
      key: 'type',
      label: 'Type',
      render: (row) => <Badge tone={TONE[row.type] ?? 'slate'}>{typeLabel(row.type)}</Badge>,
    },
    {
      key: 'patientId',
      label: 'Patient',
      render: (row) => <span className="font-mono text-xs">{shortId(row.patientId)}</span>,
    },
    {
      key: 'doctorId',
      label: 'Doctor',
      render: (row) => <span className="font-mono text-xs">{shortId(row.doctorId)}</span>,
    },
    {
      key: 'createdAt',
      label: 'Created',
      render: (row) => formatDate(row.createdAt),
    },
    {
      key: 'file',
      label: '',
      render: (row) =>
        row.fileKey ? (
          <Button
            variant="ghost"
            loading={resolving}
            onClick={() => openFile(row)}
            className="whitespace-nowrap"
          >
            View file
          </Button>
        ) : (
          <span className="text-xs text-slate-400">No file</span>
        ),
    },
  ];

  return (
    <div className="space-y-5">
      <AdminHeader
        title="Medical records"
        description="Read-only access to patient records. Every view is written to the audit log."
      />

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        <Select label="Type" value={filters.type} onChange={update('type')}>
          {RECORD_TYPES.map((option) => (
            <option key={option.value || 'all'} value={option.value}>
              {option.label}
            </option>
          ))}
        </Select>
        <Input
          label="Patient ID"
          placeholder="UUID"
          value={filters.patientId}
          onChange={update('patientId')}
        />
        <Input
          label="Doctor ID"
          placeholder="UUID"
          value={filters.doctorId}
          onChange={update('doctorId')}
        />
      </div>

      {isLoading ? (
        <p className="text-sm text-slate-500">Loading medical records...</p>
      ) : error ? (
        <ErrorState
          message={error?.data?.message ?? 'Unable to load medical records.'}
          onRetry={refetch}
        />
      ) : (
        <div className={`space-y-3 ${isFetching ? 'opacity-70' : ''}`}>
          <AdminTable columns={columns} rows={items} emptyMessage="No medical records match." />
          <Pagination page={pagination.page} totalPages={pagination.totalPages} onChange={setPage} />
        </div>
      )}
    </div>
  );
}
