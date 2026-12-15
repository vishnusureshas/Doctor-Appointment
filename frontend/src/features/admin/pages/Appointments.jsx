import { useState } from 'react';
import toast from 'react-hot-toast';
import Badge from '../../../components/Badge';
import Button from '../../../components/Button';
import ErrorState from '../../../components/ErrorState';
import Input from '../../../components/Input';
import Modal from '../../../components/Modal';
import Pagination from '../../../components/Pagination';
import Select from '../../../components/Select';
import Textarea from '../../../components/Textarea';
import { statusTone } from '../../../components/badgeMap';
import AdminHeader from '../components/AdminHeader';
import AdminTable from '../components/AdminTable';
import {
  useCancelAdminAppointmentMutation,
  useGetAdminAppointmentsQuery,
  useRescheduleAdminAppointmentMutation,
} from '../../../api/adminApi';
import { unwrapList } from '../../../utils/envelope';
import { handleApiError } from '../../../utils/errors';
import { formatMoney } from '../../../utils/format';
import { usePermissions } from '../../../utils/permissions';

const STATUSES = [
  '',
  'PENDING_PAYMENT',
  'CONFIRMED',
  'COMPLETED',
  'NO_SHOW',
  'CANCELLED_BY_PATIENT',
  'CANCELLED_BY_DOCTOR',
  'CANCELLED_BY_ADMIN',
  'EXPIRED',
];

export default function AdminAppointments() {
  const { can } = usePermissions();
  const canManageAppointments = can('appointments.manage');
  const [page, setPage] = useState(1);
  const [filters, setFilters] = useState({ status: '', from: '', to: '', doctorId: '', patientId: '' });
  const [cancelTarget, setCancelTarget] = useState(null);
  const [reason, setReason] = useState('');
  const [rescheduleTarget, setRescheduleTarget] = useState(null);
  const [slot, setSlot] = useState({ appointmentDate: '', startTime: '' });

  const params = { page, limit: 20, ...Object.fromEntries(Object.entries(filters).filter(([, v]) => v)) };
  const { data, isLoading, isFetching, error, refetch } = useGetAdminAppointmentsQuery(params);
  const [cancelAppointment, { isLoading: cancelling }] = useCancelAdminAppointmentMutation();
  const [rescheduleAppointment, { isLoading: rescheduling }] = useRescheduleAdminAppointmentMutation();

  const { items, pagination } = unwrapList(data);
  const update = (key) => (event) => {
    setFilters((prev) => ({ ...prev, [key]: event.target.value }));
    setPage(1);
  };

  const submitCancel = async () => {
    try {
      await cancelAppointment({ id: cancelTarget.id, reason }).unwrap();
      toast.success('Appointment cancelled');
      setCancelTarget(null);
      setReason('');
    } catch (err) {
      handleApiError(err?.data ?? err);
    }
  };

  const submitReschedule = async () => {
    if (!slot.appointmentDate || !slot.startTime) {
      toast.error('Date and time are required');
      return;
    }
    try {
      await rescheduleAppointment({ id: rescheduleTarget.id, ...slot }).unwrap();
      toast.success('Appointment rescheduled');
      setRescheduleTarget(null);
      setSlot({ appointmentDate: '', startTime: '' });
    } catch (err) {
      handleApiError(err?.data ?? err);
    }
  };

  const columns = [
    {
      key: 'patient',
      label: 'Patient',
      render: (row) => row.patient?.fullName ?? '-',
    },
    {
      key: 'doctor',
      label: 'Doctor',
      render: (row) => row.doctor?.fullName ?? '-',
    },
    {
      key: 'schedule',
      label: 'Schedule',
      render: (row) => (
        <span>
          {String(row.appointmentDate).slice(0, 10)}
          <span className="text-slate-500"> at {row.startTime}</span>
        </span>
      ),
    },
    {
      key: 'status',
      label: 'Status',
      render: (row) => <Badge tone={statusTone(row.status)}>{row.status.replaceAll('_', ' ')}</Badge>,
    },
    {
      key: 'amount',
      label: 'Amount',
      render: (row) => formatMoney(row.payableAmount, row.currency),
    },
    {
      key: 'actions',
      label: '',
      render: (row) =>
        ['PENDING_PAYMENT', 'CONFIRMED'].includes(row.status) ? (
          <div className="flex gap-1">
            {canManageAppointments || can('appointments.reschedule') ? (
              <Button variant="ghost" onClick={() => setRescheduleTarget(row)}>
                Reschedule
              </Button>
            ) : null}
            {canManageAppointments || can('appointments.cancel') ? (
              <Button variant="ghost" onClick={() => setCancelTarget(row)}>
                Cancel
              </Button>
            ) : null}
          </div>
        ) : null,
    },
  ];

  return (
    <div className="space-y-5">
      <AdminHeader
        title="Appointments"
        description="Search bookings and resolve scheduling issues on behalf of users."
      />

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
        <Select label="Status" value={filters.status} onChange={update('status')}>
          {STATUSES.map((value) => (
            <option key={value || 'all'} value={value}>
              {value ? value.replaceAll('_', ' ') : 'All statuses'}
            </option>
          ))}
        </Select>
        <Input label="From" type="date" value={filters.from} onChange={update('from')} />
        <Input label="To" type="date" value={filters.to} onChange={update('to')} />
        <Input
          label="Doctor ID"
          placeholder="UUID"
          value={filters.doctorId}
          onChange={update('doctorId')}
        />
        <Input
          label="Patient ID"
          placeholder="UUID"
          value={filters.patientId}
          onChange={update('patientId')}
        />
      </div>

      {isLoading ? (
        <p className="text-sm text-slate-500">Loading appointments...</p>
      ) : error ? (
        <ErrorState message={error?.data?.message ?? 'Unable to load appointments.'} onRetry={refetch} />
      ) : (
        <div className={`space-y-3 ${isFetching ? 'opacity-70' : ''}`}>
          <AdminTable columns={columns} rows={items} emptyMessage="No appointments match." />
          <Pagination page={pagination.page} totalPages={pagination.totalPages} onChange={setPage} />
        </div>
      )}

      <Modal
        open={Boolean(cancelTarget)}
        title="Cancel appointment"
        onClose={() => setCancelTarget(null)}
        footer={
          <>
            <Button variant="secondary" onClick={() => setCancelTarget(null)}>
              Keep appointment
            </Button>
            <Button variant="danger" onClick={submitCancel} loading={cancelling}>
              Cancel appointment
            </Button>
          </>
        }
      >
        <Textarea
          label="Reason"
          value={reason}
          onChange={(event) => setReason(event.target.value)}
          hint="Sent to both patient and doctor notifications."
        />
      </Modal>

      <Modal
        open={Boolean(rescheduleTarget)}
        title="Reschedule appointment"
        onClose={() => setRescheduleTarget(null)}
        footer={
          <>
            <Button variant="secondary" onClick={() => setRescheduleTarget(null)}>
              Cancel
            </Button>
            <Button onClick={submitReschedule} loading={rescheduling}>
              Reschedule
            </Button>
          </>
        }
      >
        <div className="grid gap-3 sm:grid-cols-2">
          <Input
            label="New date"
            type="date"
            value={slot.appointmentDate}
            onChange={(event) => setSlot((prev) => ({ ...prev, appointmentDate: event.target.value }))}
          />
          <Input
            label="Start time"
            type="time"
            value={slot.startTime}
            onChange={(event) => setSlot((prev) => ({ ...prev, startTime: event.target.value }))}
          />
        </div>
      </Modal>
    </div>
  );
}
