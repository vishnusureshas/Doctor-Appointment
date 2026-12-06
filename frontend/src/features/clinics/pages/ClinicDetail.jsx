import { Link, useParams } from 'react-router-dom';
import EmptyState from '../../../components/EmptyState';
import ErrorState from '../../../components/ErrorState';
import DoctorAvatar from '../../doctors/components/DoctorAvatar';
import { useGetClinicQuery } from '../../../api/clinicsApi';
import { unwrap } from '../../../utils/envelope';

export default function ClinicDetail() {
  const { id } = useParams();
  const { data, isLoading, error, refetch } = useGetClinicQuery(id);
  const clinic = unwrap(data);

  if (isLoading) {
    return (
      <div className="mx-auto max-w-4xl px-4 py-8">
        <div className="h-40 animate-pulse rounded-lg border border-surface-border bg-white" />
      </div>
    );
  }

  if (error?.status === 404) {
    return (
      <div className="mx-auto max-w-4xl px-4 py-8">
        <EmptyState
          title="Clinic not found"
          message="This clinic is unavailable or no longer active."
          action={
            <Link to="/clinics" className="text-sm font-medium text-brand-600 hover:underline">
              Back to clinics
            </Link>
          }
        />
      </div>
    );
  }

  if (error || !clinic) {
    return (
      <div className="mx-auto max-w-4xl px-4 py-8">
        <ErrorState
          message={error?.data?.message ?? 'Unable to load this clinic.'}
          onRetry={refetch}
        />
      </div>
    );
  }

  const doctors = (clinic.doctors ?? []).map((entry) => entry.doctor).filter(Boolean);

  return (
    <div className="mx-auto max-w-4xl px-4 py-8">
      <Link to="/clinics" className="text-sm text-brand-600 hover:underline">
        ← Back to clinics
      </Link>

      <div className="mt-3 rounded-lg border border-surface-border bg-white p-6 shadow-card">
        <h1 className="text-2xl font-semibold text-slate-900">{clinic.name}</h1>
        <p className="mt-1 text-sm text-slate-500">
          {[clinic.address, clinic.city].filter(Boolean).join(' · ') || 'Address not provided'}
        </p>
        <p className="mt-1 text-xs text-slate-400">Timezone: {clinic.timezone}</p>
      </div>

      <section className="mt-6">
        <h2 className="text-sm font-semibold uppercase tracking-wide text-slate-500">Doctors</h2>
        {doctors.length === 0 ? (
          <p className="mt-3 text-sm text-slate-500">No doctors are assigned to this clinic yet.</p>
        ) : (
          <ul className="mt-3 grid gap-3 sm:grid-cols-2">
            {doctors.map((doctor) => (
              <li key={doctor.id}>
                <Link
                  to={`/doctors/${doctor.id}`}
                  className="flex items-center gap-3 rounded-lg border border-surface-border bg-white p-4 transition hover:border-brand-300 hover:shadow-md"
                >
                  <DoctorAvatar doctor={doctor} />
                  <span className="text-sm font-medium text-slate-800">{doctor.fullName}</span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
