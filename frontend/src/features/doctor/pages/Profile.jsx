import { Link } from 'react-router-dom';
import toast from 'react-hot-toast';
import Badge from '../../../components/Badge';
import Card from '../../../components/Card';
import ErrorState from '../../../components/ErrorState';
import DoctorAvatar from '../../doctors/components/DoctorAvatar';
import DoctorProfileForm from '../components/DoctorProfileForm';
import { statusTone } from '../../../components/badgeMap';
import { useGetMyDoctorProfileQuery, useUpdateMyDoctorProfileMutation } from '../../../api/doctorApi';
import { useGetMeQuery } from '../../../api/usersApi';
import { unwrap } from '../../../utils/envelope';

export default function Profile() {
  const { data, isLoading, error, refetch } = useGetMyDoctorProfileQuery();
  const { data: meResponse } = useGetMeQuery();
  const [updateProfile, { isLoading: saving }] = useUpdateMyDoctorProfileMutation();

  const doctor = unwrap(data);
  const me = unwrap(meResponse);

  if (isLoading) return <p className="text-sm text-slate-500">Loading profile...</p>;
  if (error || !doctor) {
    return (
      <ErrorState
        message={error?.data?.message ?? 'Unable to load your profile.'}
        onRetry={refetch}
      />
    );
  }

  const save = async (payload) => {
    await updateProfile(payload).unwrap();
    toast.success('Profile updated');
    refetch();
  };

  return (
    <div className="mx-auto max-w-4xl space-y-5">
      <div>
        <h1 className="text-xl font-semibold text-slate-900">Doctor profile</h1>
        <p className="mt-1 text-sm text-slate-500">
          This information appears on your public profile and in booking results.
        </p>
      </div>

      <Card className="flex flex-wrap items-center gap-4 p-5">
        <DoctorAvatar doctor={doctor} size="lg" />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-lg font-semibold text-slate-900">{doctor.fullName}</h2>
            <Badge tone={statusTone(doctor.verificationStatus)}>
              {doctor.verificationStatus}
            </Badge>
          </div>
          <p className="mt-1 text-sm text-slate-600">{doctor.qualification || 'Qualification not added'}</p>
          <p className="text-sm text-slate-500">
            {me?.email ?? 'Email unavailable'} &middot; {doctor.clinicName || 'No clinic added'}
          </p>
        </div>
        <Link to="/doctor/verification" className="text-sm font-medium text-brand-600 hover:underline">
          Verification status
        </Link>
      </Card>

      <DoctorProfileForm doctor={doctor} onSubmit={save} saving={saving} />
    </div>
  );
}
