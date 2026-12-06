import { useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import Button from '../../../components/Button';
import Input from '../../../components/Input';
import Textarea from '../../../components/Textarea';
import { useGetSpecializationsQuery } from '../../../api/specializationsApi';
import { useGetPublicSettingsQuery } from '../../../api/settingsApi';
import { doctorProfileSchema } from '../../../validations/doctor';
import { handleApiError } from '../../../utils/errors';
import { unwrap } from '../../../utils/envelope';
import { consultationLabel } from '../../../utils/labels';

const CONSULTATION_TYPES = [
  'IN_PERSON',
  'VIDEO',
  'PHONE',
  'HOME_VISIT',
  'EMERGENCY',
  'FOLLOW_UP',
];

const toDefaults = (doctor) => ({
  fullName: doctor?.fullName ?? '',
  registrationNumber: doctor?.registrationNumber ?? '',
  qualification: doctor?.qualification ?? '',
  experienceYears: doctor?.experienceYears ?? 0,
  consultationFee: doctor?.consultationFee ?? 0,
  currency: doctor?.currency ?? 'INR',
  bio: doctor?.bio ?? '',
  languages: (doctor?.languages ?? []).join(', '),
  clinicName: doctor?.clinicName ?? '',
  clinicAddress: doctor?.clinicAddress ?? '',
  profilePhoto: doctor?.profilePhoto ?? '',
});

const selectedIds = (doctor) =>
  (doctor?.specializations ?? [])
    .map((entry) => entry.specialization?.id ?? entry.specializationId)
    .filter(Boolean);

export default function DoctorProfileForm({
  doctor,
  onSubmit,
  saving = false,
  submitLabel = 'Save profile',
  extraActions,
}) {
  const { data: specializationsResponse } = useGetSpecializationsQuery();
  const { data: settingsResponse } = useGetPublicSettingsQuery();
  const specializations = unwrap(specializationsResponse) ?? [];
  const settings = unwrap(settingsResponse);

  const [specializationIds, setSpecializationIds] = useState(selectedIds(doctor));
  const [consultationTypes, setConsultationTypes] = useState(
    doctor?.consultationTypes?.length ? doctor.consultationTypes : ['IN_PERSON'],
  );

  const {
    register,
    handleSubmit,
    reset,
    setError,
    formState: { errors },
  } = useForm({
    resolver: zodResolver(doctorProfileSchema),
    defaultValues: toDefaults(doctor),
  });

  useEffect(() => {
    reset(toDefaults(doctor));
    setSpecializationIds(selectedIds(doctor));
    setConsultationTypes(
      doctor?.consultationTypes?.length ? doctor.consultationTypes : ['IN_PERSON'],
    );
  }, [doctor, reset]);

  const toggle = (list, setList, value) => {
    setList(list.includes(value) ? list.filter((item) => item !== value) : [...list, value]);
  };

  const submit = async (values) => {
    if (!specializationIds.length) {
      setError('root', { message: 'Select at least one specialization.' });
      return;
    }
    if (!consultationTypes.length) {
      setError('root', { message: 'Select at least one consultation type.' });
      return;
    }

    const languages = String(values.languages ?? '')
      .split(',')
      .map((item) => item.trim())
      .filter(Boolean);

    const payload = {
      fullName: values.fullName.trim(),
      experienceYears: Number(values.experienceYears),
      consultationFee: Number(values.consultationFee),
      currency: values.currency.toUpperCase(),
      consultationTypes,
      specializationIds,
      ...(values.qualification?.trim() ? { qualification: values.qualification.trim() } : {}),
      ...(doctor?.verificationStatus !== 'VERIFIED' && values.registrationNumber?.trim()
        ? { registrationNumber: values.registrationNumber.trim() }
        : {}),
      ...(values.bio?.trim() ? { bio: values.bio.trim() } : {}),
      ...(languages.length ? { languages } : {}),
      ...(values.clinicName?.trim() ? { clinicName: values.clinicName.trim() } : {}),
      ...(values.clinicAddress?.trim() ? { clinicAddress: values.clinicAddress.trim() } : {}),
      ...(values.profilePhoto?.trim() ? { profilePhoto: values.profilePhoto.trim() } : {}),
    };

    try {
      await onSubmit(payload);
    } catch (error) {
      handleApiError(error?.data ?? error, {
        setFieldErrors: (path, message) => {
          if (path === '_') setError('root', { message });
          else setError(path, { message });
        },
      });
    }
  };

  return (
    <form className="space-y-6" onSubmit={handleSubmit(submit)} noValidate>
      <section className="rounded-lg border border-surface-border bg-white p-5">
        <h2 className="mb-4 text-sm font-semibold uppercase tracking-wide text-slate-500">
          Professional details
        </h2>
        <div className="grid gap-4 sm:grid-cols-2">
          <Input label="Full name" error={errors.fullName?.message} {...register('fullName')} />
          <Input
            label="Registration number"
            disabled={doctor?.verificationStatus === 'VERIFIED'}
            hint={
              doctor?.verificationStatus === 'VERIFIED'
                ? 'Locked after verification.'
                : 'Required before submitting for verification.'
            }
            error={errors.registrationNumber?.message}
            {...register('registrationNumber')}
          />
          <Input
            label="Qualification"
            error={errors.qualification?.message}
            {...register('qualification')}
          />
          <Input
            label="Experience (years)"
            type="number"
            min="0"
            max="80"
            error={errors.experienceYears?.message}
            {...register('experienceYears')}
          />
          <Input
            label={`Consultation fee (${settings?.currency ?? doctor?.currency ?? 'INR'})`}
            type="number"
            min="0"
            error={errors.consultationFee?.message}
            {...register('consultationFee')}
          />
          <Input
            label="Currency"
            maxLength={3}
            error={errors.currency?.message}
            {...register('currency')}
          />
          <Input
            label="Languages"
            hint="Comma separated, e.g. English, Hindi"
            error={errors.languages?.message}
            {...register('languages')}
          />
          <Input
            label="Profile photo URL"
            error={errors.profilePhoto?.message}
            {...register('profilePhoto')}
          />
        </div>
        <div className="mt-4 space-y-1">
          <Textarea label="Biography" rows={4} error={errors.bio?.message} {...register('bio')} />
        </div>
      </section>

      <section className="rounded-lg border border-surface-border bg-white p-5">
        <h2 className="mb-4 text-sm font-semibold uppercase tracking-wide text-slate-500">
          Clinic
        </h2>
        <div className="grid gap-4 sm:grid-cols-2">
          <Input label="Clinic name" error={errors.clinicName?.message} {...register('clinicName')} />
          <Input
            label="Clinic address"
            error={errors.clinicAddress?.message}
            {...register('clinicAddress')}
          />
        </div>
      </section>

      <section className="rounded-lg border border-surface-border bg-white p-5">
        <h2 className="text-sm font-semibold uppercase tracking-wide text-slate-500">
          Specializations
        </h2>
        <p className="mt-1 text-xs text-slate-500">Choose every area you practise in.</p>
        <div className="mt-3 flex flex-wrap gap-2">
          {specializations.map((specialization) => {
            const checked = specializationIds.includes(specialization.id);
            return (
              <button
                key={specialization.id}
                type="button"
                aria-pressed={checked}
                onClick={() => toggle(specializationIds, setSpecializationIds, specialization.id)}
                className={`rounded-full border px-3 py-1.5 text-xs font-medium ${
                  checked
                    ? 'border-brand-500 bg-brand-50 text-brand-700'
                    : 'border-surface-border bg-white text-slate-600 hover:bg-surface-muted'
                }`}
              >
                {specialization.name}
              </button>
            );
          })}
        </div>
      </section>

      <section className="rounded-lg border border-surface-border bg-white p-5">
        <h2 className="text-sm font-semibold uppercase tracking-wide text-slate-500">
          Consultation types
        </h2>
        <div className="mt-3 flex flex-wrap gap-2">
          {CONSULTATION_TYPES.map((type) => {
            const checked = consultationTypes.includes(type);
            return (
              <button
                key={type}
                type="button"
                aria-pressed={checked}
                onClick={() => toggle(consultationTypes, setConsultationTypes, type)}
                className={`rounded-full border px-3 py-1.5 text-xs font-medium ${
                  checked
                    ? 'border-brand-500 bg-brand-50 text-brand-700'
                    : 'border-surface-border bg-white text-slate-600 hover:bg-surface-muted'
                }`}
              >
                {consultationLabel(type)}
              </button>
            );
          })}
        </div>
      </section>

      {errors.root?.message ? (
        <p role="alert" className="text-sm text-red-600">
          {errors.root.message}
        </p>
      ) : null}

      <div className="flex flex-wrap justify-end gap-2">
        {extraActions}
        <Button type="submit" loading={saving}>
          {submitLabel}
        </Button>
      </div>
    </form>
  );
}

export { CONSULTATION_TYPES };
