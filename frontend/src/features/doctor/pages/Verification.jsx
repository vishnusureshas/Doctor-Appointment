import { Link } from 'react-router-dom';
import toast from 'react-hot-toast';
import Button from '../../../components/Button';
import ErrorState from '../../../components/ErrorState';
import DocumentUploader from '../components/DocumentUploader';
import DoctorProfileForm from '../components/DoctorProfileForm';
import VerificationBanner from '../components/VerificationBanner';
import {
  useGetMyDoctorProfileQuery,
  useSubmitVerificationMutation,
  useUpdateMyDoctorProfileMutation,
} from '../../../api/doctorApi';
import { unwrap } from '../../../utils/envelope';
import { handleApiError } from '../../../utils/errors';

export default function Verification() {
  const { data, isLoading, error, refetch } = useGetMyDoctorProfileQuery();
  const [updateProfile, { isLoading: saving }] = useUpdateMyDoctorProfileMutation();
  const [submit, { isLoading: submitting }] = useSubmitVerificationMutation();

  const doctor = unwrap(data);

  if (isLoading) return <p className="text-sm text-slate-500">Loading verification...</p>;
  if (error || !doctor) {
    return (
      <ErrorState
        message={error?.data?.message ?? 'Unable to load your verification profile.'}
        onRetry={refetch}
      />
    );
  }

  const hasRegistration =
    doctor.registrationNumber && !doctor.registrationNumber.startsWith('PENDING-');
  const hasRequiredDocument = (doctor.documents ?? []).some((document) =>
    ['CERTIFICATE', 'LICENSE'].includes(document.type),
  );
  const hasSpecialization = (doctor.specializations ?? []).length > 0;
  const ready = Boolean(
    hasRegistration && doctor.qualification && hasSpecialization && hasRequiredDocument,
  );

  const save = async (payload) => {
    await updateProfile(payload).unwrap();
    toast.success('Profile saved');
    refetch();
  };

  const submitProfile = async () => {
    try {
      await submit().unwrap();
      toast.success('Profile submitted for verification');
      refetch();
    } catch (err) {
      handleApiError(err?.data ?? err);
    }
  };

  return (
    <div className="mx-auto max-w-4xl space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-slate-900">Verification</h1>
          <p className="mt-1 text-sm text-slate-500">
            Complete your professional profile and upload the documents patients and admins rely on.
          </p>
        </div>
        <Link to="/doctor/profile" className="text-sm font-medium text-brand-600 hover:underline">
          Open profile
        </Link>
      </div>

      <VerificationBanner doctor={doctor} />

      <div className="rounded-lg border border-surface-border bg-white p-5">
        <h2 className="text-sm font-semibold uppercase tracking-wide text-slate-500">
          Submission checklist
        </h2>
        <ul className="mt-3 space-y-2 text-sm">
          <ChecklistItem checked={Boolean(hasRegistration)} label="Registration number" />
          <ChecklistItem checked={Boolean(doctor.qualification)} label="Qualification" />
          <ChecklistItem checked={hasSpecialization} label="At least one specialization" />
          <ChecklistItem checked={hasRequiredDocument} label="Certificate or licence document" />
        </ul>
        {doctor.verificationStatus !== 'VERIFIED' ? (
          <div className="mt-4 flex flex-wrap items-center gap-3">
            <Button loading={submitting} disabled={!ready} onClick={submitProfile}>
              {doctor.verificationStatus === 'REJECTED' ? 'Re-submit for verification' : 'Submit for verification'}
            </Button>
            {!ready ? (
              <p className="text-xs text-slate-500">
                Complete every checklist item to enable submission.
              </p>
            ) : null}
          </div>
        ) : null}
      </div>

      <DocumentUploader doctor={doctor} onChanged={refetch} />

      <DoctorProfileForm
        doctor={doctor}
        onSubmit={save}
        saving={saving}
        submitLabel="Save verification details"
      />
    </div>
  );
}

function ChecklistItem({ checked, label }) {
  return (
    <li className="flex items-center gap-2">
      <span
        aria-hidden="true"
        className={`flex h-5 w-5 items-center justify-center rounded-full text-xs ${
          checked ? 'bg-green-100 text-green-700' : 'bg-slate-100 text-slate-400'
        }`}
      >
        {checked ? '✓' : '•'}
      </span>
      <span className={checked ? 'text-slate-700' : 'text-slate-500'}>{label}</span>
    </li>
  );
}
