import { useEffect } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import toast from 'react-hot-toast';
import Button from '../../../components/Button';
import Input from '../../../components/Input';
import Select from '../../../components/Select';
import { useGetMeQuery, useUpdateMeMutation } from '../../../api/usersApi';
import {
  useGetMyPatientProfileQuery,
  useUpdateMyPatientProfileMutation,
} from '../../../api/patientsApi';
import { GENDER_OPTIONS, patientProfileSchema } from '../../../validations/patient';
import { handleApiError } from '../../../utils/errors';
import { unwrap } from '../../../utils/envelope';

const toDefaults = (user, patient) => ({
  fullName: patient?.fullName ?? '',
  phone: user?.phone ?? '',
  dateOfBirth: patient?.dateOfBirth?.slice(0, 10) ?? '',
  gender: patient?.gender ?? '',
  address: patient?.address ?? '',
  city: patient?.city ?? '',
  state: patient?.state ?? '',
  country: patient?.country ?? '',
  emergencyContact: patient?.emergencyContact ?? '',
  preferredLanguage: patient?.preferredLanguage ?? '',
});

export default function Profile() {
  const { data: userResponse, isLoading: userLoading, error: userError } = useGetMeQuery();
  const { data: patientResponse, isLoading: patientLoading } = useGetMyPatientProfileQuery();
  const [updateMe, { isLoading: savingUser }] = useUpdateMeMutation();
  const [updatePatient, { isLoading: savingPatient }] = useUpdateMyPatientProfileMutation();

  const {
    register,
    handleSubmit,
    reset,
    setError,
    formState: { errors },
  } = useForm({
    resolver: zodResolver(patientProfileSchema),
    defaultValues: toDefaults(),
  });

  const user = unwrap(userResponse);
  const patient = unwrap(patientResponse);

  useEffect(() => {
    if (user || patient) reset(toDefaults(user, patient));
  }, [user, patient, reset]);

  const onSubmit = async (values) => {
    const { phone, ...patientFields } = values;
    const profileData = Object.fromEntries(
      Object.entries(patientFields).filter(([, value]) => value !== '' && value != null),
    );

    try {
      await updatePatient(profileData).unwrap();
      await updateMe({ phone: phone || undefined }).unwrap();
      toast.success('Profile updated');
    } catch (error) {
      handleApiError(error?.data ?? error, {
        setFieldErrors: (path, message) => setError(path, { message }),
      });
    }
  };

  const loading = userLoading || patientLoading;
  const saving = savingUser || savingPatient;

  if (loading) {
    return <p className="text-sm text-slate-500">Loading profile…</p>;
  }

  if (userError) {
    return (
      <div role="alert" className="rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-700">
        {userError?.data?.message ?? 'Unable to load your profile.'}
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div>
        <h1 className="text-xl font-semibold text-slate-900">Profile &amp; settings</h1>
        <p className="mt-1 text-sm text-slate-500">Keep your account and medical details up to date.</p>
      </div>

      <form className="space-y-6" onSubmit={handleSubmit(onSubmit)} noValidate>
        <section className="rounded-lg border border-surface-border bg-white p-5">
          <h2 className="mb-4 text-sm font-semibold uppercase tracking-wide text-slate-500">Account</h2>
          <div className="grid gap-4 sm:grid-cols-2">
            <Input label="Email" value={user?.email ?? ''} readOnly />
            <Input label="Phone" type="tel" autoComplete="tel" error={errors.phone?.message} {...register('phone')} />
          </div>
        </section>

        <section className="rounded-lg border border-surface-border bg-white p-5">
          <h2 className="mb-4 text-sm font-semibold uppercase tracking-wide text-slate-500">Personal details</h2>
          <div className="grid gap-4 sm:grid-cols-2">
            <Input
              label="Full name"
              autoComplete="name"
              error={errors.fullName?.message}
              {...register('fullName')}
            />
            <Input label="Date of birth" type="date" error={errors.dateOfBirth?.message} {...register('dateOfBirth')} />
            <Select label="Gender" error={errors.gender?.message} {...register('gender')}>
              {GENDER_OPTIONS.map((option) => (
                <option key={option.value || 'none'} value={option.value}>
                  {option.label}
                </option>
              ))}
            </Select>
            <Input
              label="Preferred language"
              error={errors.preferredLanguage?.message}
              {...register('preferredLanguage')}
            />
          </div>
        </section>

        <section className="rounded-lg border border-surface-border bg-white p-5">
          <h2 className="mb-4 text-sm font-semibold uppercase tracking-wide text-slate-500">Address</h2>
          <div className="grid gap-4 sm:grid-cols-2">
            <Input label="Address" autoComplete="street-address" error={errors.address?.message} {...register('address')} />
            <Input label="City" autoComplete="address-level2" error={errors.city?.message} {...register('city')} />
            <Input label="State" autoComplete="address-level1" error={errors.state?.message} {...register('state')} />
            <Input label="Country" autoComplete="country-name" error={errors.country?.message} {...register('country')} />
          </div>
        </section>

        <section className="rounded-lg border border-surface-border bg-white p-5">
          <h2 className="mb-4 text-sm font-semibold uppercase tracking-wide text-slate-500">Safety</h2>
          <div className="grid gap-4 sm:grid-cols-2">
            <Input
              label="Emergency contact"
              type="tel"
              error={errors.emergencyContact?.message}
              {...register('emergencyContact')}
            />
          </div>
        </section>

        <div className="flex justify-end">
          <Button type="submit" loading={saving}>
            Save changes
          </Button>
        </div>
      </form>
    </div>
  );
}
