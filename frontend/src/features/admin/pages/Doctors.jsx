import { useState } from 'react';
import toast from 'react-hot-toast';
import Badge from '../../../components/Badge';
import Button from '../../../components/Button';
import ErrorState from '../../../components/ErrorState';
import Modal from '../../../components/Modal';
import Select from '../../../components/Select';
import Textarea from '../../../components/Textarea';
import { statusTone } from '../../../components/badgeMap';
import AdminHeader from '../components/AdminHeader';
import AdminTable from '../components/AdminTable';
import ConfirmDialog from '../components/ConfirmDialog';
import {
  useApproveAdminDoctorMutation,
  useGetAdminDoctorsQuery,
  useRejectAdminDoctorMutation,
  useSuspendAdminDoctorMutation,
} from '../../../api/adminApi';
import { useLazyGetFileSignedUrlQuery } from '../../../api/healthcareApi';
import { handleApiError } from '../../../utils/errors';
import { formatDate, formatMoney } from '../../../utils/format';
import { usePermissions } from '../../../utils/permissions';

const STATUSES = ['', 'PENDING', 'VERIFIED', 'REJECTED', 'SUSPENDED'];

export default function AdminDoctors() {
  const { can } = usePermissions();
  const [verificationStatus, setVerificationStatus] = useState('');
  const [selected, setSelected] = useState(null);
  const [confirm, setConfirm] = useState(null);
  const [rejectTarget, setRejectTarget] = useState(null);
  const [reason, setReason] = useState('');

  const { data, isLoading, error } = useGetAdminDoctorsQuery(
    verificationStatus ? { verificationStatus } : {},
  );
  const [approveDoctor, { isLoading: approving }] = useApproveAdminDoctorMutation();
  const [rejectDoctor, { isLoading: rejecting }] = useRejectAdminDoctorMutation();
  const [suspendDoctor, { isLoading: suspending }] = useSuspendAdminDoctorMutation();
  const [getSignedUrl] = useLazyGetFileSignedUrlQuery();

  const doctors = data?.data ?? [];

  const openDocument = async (fileKey) => {
    try {
      const result = await getSignedUrl(fileKey).unwrap();
      const url = result?.data?.url;
      if (url) window.open(url, '_blank', 'noopener');
      else toast.error('Signed URL unavailable');
    } catch (err) {
      handleApiError(err?.data ?? err);
    }
  };

  const runConfirm = async () => {
    if (!confirm) return;
    try {
      if (confirm.type === 'approve') await approveDoctor(confirm.doctor.id).unwrap();
      else await suspendDoctor(confirm.doctor.id).unwrap();
      toast.success(confirm.type === 'approve' ? 'Doctor approved' : 'Doctor suspended');
      setConfirm(null);
      setSelected(null);
    } catch (err) {
      handleApiError(err?.data ?? err);
    }
  };

  const submitReject = async () => {
    if (!reason.trim()) {
      toast.error('A rejection reason is required');
      return;
    }
    try {
      await rejectDoctor({ id: rejectTarget.id, reason: reason.trim() }).unwrap();
      toast.success('Doctor rejected');
      setRejectTarget(null);
      setReason('');
      setSelected(null);
    } catch (err) {
      handleApiError(err?.data ?? err);
    }
  };

  const columns = [
    {
      key: 'doctor',
      label: 'Doctor',
      render: (row) => (
        <div>
          <p className="font-medium text-slate-900">{row.fullName}</p>
          <p className="text-xs text-slate-500">{row.user?.email}</p>
        </div>
      ),
    },
    {
      key: 'qualification',
      label: 'Qualification',
      render: (row) => row.qualification || '-',
    },
    {
      key: 'specializations',
      label: 'Specializations',
      render: (row) =>
        row.specializations?.map((item) => item.specialization?.name).filter(Boolean).join(', ') || '-',
    },
    {
      key: 'consultationFee',
      label: 'Fee',
      render: (row) => formatMoney(row.consultationFee, row.currency ?? 'USD'),
    },
    {
      key: 'verificationStatus',
      label: 'Verification',
      render: (row) => (
        <Badge tone={statusTone(row.verificationStatus)}>{row.verificationStatus}</Badge>
      ),
    },
    {
      key: 'createdAt',
      label: 'Registered',
      render: (row) => formatDate(row.createdAt),
    },
    {
      key: 'actions',
      label: '',
      render: (row) => (
        <Button variant="ghost" onClick={() => setSelected(row)}>
          Review
        </Button>
      ),
    },
  ];

  return (
    <div className="space-y-5">
      <AdminHeader
        title="Doctors"
        description="Review registration documents and manage verification status."
        actions={
          <Select
            aria-label="Verification status"
            value={verificationStatus}
            onChange={(event) => setVerificationStatus(event.target.value)}
          >
            {STATUSES.map((value) => (
              <option key={value || 'all'} value={value}>
                {value || 'All statuses'}
              </option>
            ))}
          </Select>
        }
      />

      {isLoading ? (
        <p className="text-sm text-slate-500">Loading doctors...</p>
      ) : error ? (
        <ErrorState message={error?.data?.message ?? 'Unable to load doctors.'} />
      ) : (
        <AdminTable
          columns={columns}
          rows={doctors}
          emptyMessage="No doctors match this filter."
        />
      )}

      <Modal
        open={Boolean(selected)}
        title="Doctor verification"
        onClose={() => setSelected(null)}
        footer={
          selected ? (
            <>
              <Button variant="secondary" onClick={() => setSelected(null)}>
                Close
              </Button>
              {selected.verificationStatus !== 'VERIFIED' && can('doctors.verify') ? (
                <Button
                  onClick={() => setConfirm({ type: 'approve', doctor: selected })}
                  loading={approving}
                >
                  Approve
                </Button>
              ) : null}
              {selected.verificationStatus === 'PENDING' && can('doctors.reject') ? (
                <Button variant="danger" onClick={() => setRejectTarget(selected)}>
                  Reject
                </Button>
              ) : null}
              {selected.verificationStatus === 'VERIFIED' && can('doctors.suspend') ? (
                <Button
                  variant="danger"
                  onClick={() => setConfirm({ type: 'suspend', doctor: selected })}
                  loading={suspending}
                >
                  Suspend
                </Button>
              ) : null}
            </>
          ) : null
        }
      >
        {selected ? (
          <div className="space-y-4 text-sm">
            <div className="rounded-md bg-surface-muted p-3">
              <p className="font-medium text-slate-900">{selected.fullName}</p>
              <p className="mt-0.5 text-slate-600">{selected.user?.email}</p>
              <p className="mt-1">
                <Badge tone={statusTone(selected.verificationStatus)}>
                  {selected.verificationStatus}
                </Badge>
              </p>
            </div>
            <dl className="grid grid-cols-2 gap-2">
              <dt className="text-slate-500">Registration #</dt>
              <dd className="text-slate-800">{selected.registrationNumber || '-'}</dd>
              <dt className="text-slate-500">Qualification</dt>
              <dd className="text-slate-800">{selected.qualification || '-'}</dd>
              <dt className="text-slate-500">Experience</dt>
              <dd className="text-slate-800">{selected.experienceYears ?? 0} years</dd>
              <dt className="text-slate-500">Languages</dt>
              <dd className="text-slate-800">{selected.languages?.join(', ') || '-'}</dd>
            </dl>
            {selected.bio ? <p className="text-slate-600">{selected.bio}</p> : null}
            {selected.rejectionReason ? (
              <p className="rounded-md bg-red-50 p-2 text-red-700">{selected.rejectionReason}</p>
            ) : null}

            <div>
              <p className="mb-2 font-medium text-slate-800">Documents</p>
              {selected.documents?.length ? (
                <ul className="space-y-2">
                  {selected.documents.map((doc) => (
                    <li
                      key={doc.id}
                      className="flex items-center justify-between rounded-md border border-surface-border px-3 py-2"
                    >
                      <span>
                        {doc.type}
                        <Badge tone={statusTone(doc.status)} className="ml-2">
                          {doc.status}
                        </Badge>
                      </span>
                      <Button variant="ghost" onClick={() => openDocument(doc.fileKey)}>
                        Open
                      </Button>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-slate-500">No documents uploaded.</p>
              )}
            </div>
          </div>
        ) : null}
      </Modal>

      <ConfirmDialog
        open={Boolean(confirm)}
        title={confirm?.type === 'approve' ? 'Approve doctor' : 'Suspend doctor'}
        message={
          confirm?.type === 'approve'
            ? 'The doctor will become visible to patients and can accept appointments.'
            : 'The doctor will be hidden from search and cannot accept new appointments.'
        }
        confirmLabel={confirm?.type === 'approve' ? 'Approve' : 'Suspend'}
        tone={confirm?.type === 'approve' ? 'primary' : 'danger'}
        loading={approving || suspending}
        onConfirm={runConfirm}
        onClose={() => setConfirm(null)}
      />

      <Modal
        open={Boolean(rejectTarget)}
        title="Reject verification"
        onClose={() => setRejectTarget(null)}
        footer={
          <>
            <Button variant="secondary" onClick={() => setRejectTarget(null)}>
              Cancel
            </Button>
            <Button variant="danger" onClick={submitReject} loading={rejecting}>
              Reject
            </Button>
          </>
        }
      >
        <Textarea
          label="Reason"
          value={reason}
          onChange={(event) => setReason(event.target.value)}
          rows={4}
          hint="Shared with the doctor so they can correct their submission."
        />
      </Modal>
    </div>
  );
}
