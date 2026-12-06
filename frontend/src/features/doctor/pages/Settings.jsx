import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import toast from 'react-hot-toast';
import Button from '../../../components/Button';
import Card from '../../../components/Card';
import ErrorState from '../../../components/ErrorState';
import Input from '../../../components/Input';
import { useGetMyDoctorProfileQuery, useUpdateMyDoctorProfileMutation } from '../../../api/doctorApi';
import { useGetMeQuery } from '../../../api/usersApi';
import { unwrap } from '../../../utils/envelope';
import { handleApiError } from '../../../utils/errors';
import { consultationLabel } from '../../../utils/labels';

const CONSULTATION_TYPES = ['IN_PERSON', 'VIDEO', 'PHONE', 'HOME_VISIT', 'EMERGENCY', 'FOLLOW_UP'];

export default function DoctorSettings() {
  const { data, isLoading, error, refetch } = useGetMyDoctorProfileQuery();
  const { data: meResponse } = useGetMeQuery();
  const [updateProfile, { isLoading: saving }] = useUpdateMyDoctorProfileMutation();

  const doctor = unwrap(data);
  const me = unwrap(meResponse);
  const [languages, setLanguages] = useState('');
  const [consultationTypes, setConsultationTypes] = useState([]);

  useEffect(() => {
    if (!doctor) return;
    setLanguages((doctor.languages ?? []).join(', '));
    setConsultationTypes(doctor.consultationTypes ?? []);
  }, [doctor]);

  if (isLoading) return <p className="text-sm text-slate-500">Loading settings...</p>;
  if (error || !doctor) {
    return (
      <ErrorState
        message={error?.data?.message ?? 'Unable to load settings.'}
        onRetry={refetch}
      />
    );
  }

  const toggleType = (type) => {
    setConsultationTypes((current) =>
      current.includes(type) ? current.filter((item) => item !== type) : [...current, type],
    );
  };

  const save = async () => {
    if (!consultationTypes.length) {
      toast.error('Keep at least one consultation type.');
      return;
    }
    const parsedLanguages = languages
      .split(',')
      .map((item) => item.trim())
      .filter(Boolean);

    try {
      await updateProfile({
        languages: parsedLanguages,
        consultationTypes,
      }).unwrap();
      toast.success('Preferences saved');
    } catch (err) {
      handleApiError(err?.data ?? err);
    }
  };

  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <div>
        <h1 className="text-xl font-semibold text-slate-900">Settings</h1>
        <p className="mt-1 text-sm text-slate-500">
          Account, notification and booking preferences.
        </p>
      </div>

      <Card className="p-5">
        <h2 className="text-sm font-semibold uppercase tracking-wide text-slate-500">Account</h2>
        <dl className="mt-3 space-y-2 text-sm">
          <div className="flex justify-between gap-4">
            <dt className="text-slate-500">Email</dt>
            <dd className="text-slate-800">{me?.email ?? 'Unavailable'}</dd>
          </div>
          <div className="flex justify-between gap-4">
            <dt className="text-slate-500">Phone</dt>
            <dd className="text-slate-800">{me?.phone || 'Not added'}</dd>
          </div>
          <div className="flex justify-between gap-4">
            <dt className="text-slate-500">Verification</dt>
            <dd className="text-slate-800">{doctor.verificationStatus}</dd>
          </div>
        </dl>
        <div className="mt-4 flex flex-wrap gap-3 text-sm">
          <Link to="/doctor/profile" className="font-medium text-brand-600 hover:underline">
            Edit profile
          </Link>
          <Link to="/doctor/notifications" className="font-medium text-brand-600 hover:underline">
            Notifications
          </Link>
          <Link to="/doctor/availability" className="font-medium text-brand-600 hover:underline">
            Weekly availability
          </Link>
        </div>
      </Card>

      <Card className="p-5">
        <h2 className="text-sm font-semibold uppercase tracking-wide text-slate-500">
          Booking preferences
        </h2>
        <div className="mt-3 space-y-4">
          <Input
            label="Languages you consult in"
            hint="Comma separated, e.g. English, Hindi"
            value={languages}
            onChange={(event) => setLanguages(event.target.value)}
          />
          <div>
            <p className="text-sm font-medium text-slate-700">Consultation types</p>
            <div className="mt-2 flex flex-wrap gap-2">
              {CONSULTATION_TYPES.map((type) => {
                const active = consultationTypes.includes(type);
                return (
                  <button
                    key={type}
                    type="button"
                    aria-pressed={active}
                    onClick={() => toggleType(type)}
                    className={`rounded-full border px-3 py-1.5 text-xs font-medium ${
                      active
                        ? 'border-brand-500 bg-brand-50 text-brand-700'
                        : 'border-surface-border bg-white text-slate-600 hover:bg-surface-muted'
                    }`}
                  >
                    {consultationLabel(type)}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
        <div className="mt-5 flex justify-end">
          <Button loading={saving} onClick={save}>
            Save preferences
          </Button>
        </div>
      </Card>

      <Card className="p-5">
        <h2 className="text-sm font-semibold uppercase tracking-wide text-slate-500">
          Notifications
        </h2>
        <p className="mt-2 text-sm text-slate-600">
          In-app notifications are always enabled and refresh automatically every 30 seconds. Use the
          bell in the header for unread updates.
        </p>
      </Card>
    </div>
  );
}
