import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useSelector } from 'react-redux';
import Badge from '../../../components/Badge';
import EmptyState from '../../../components/EmptyState';
import ErrorState from '../../../components/ErrorState';
import Rating from '../../../components/Rating';
import DoctorAvatar from '../components/DoctorAvatar';
import DoctorCard from '../components/DoctorCard';
import AvailabilityTab from '../components/AvailabilityTab';
import ReviewsTab from '../components/ReviewsTab';
import { useGetDoctorQuery, useGetSimilarDoctorsQuery } from '../../../api/doctorsApi';
import { useGetPublicSettingsQuery } from '../../../api/settingsApi';
import { unwrap, unwrapList } from '../../../utils/envelope';
import { formatMoney } from '../../../utils/format';
import { consultationLabel } from '../../../utils/labels';

const TABS = [
  { id: 'about', label: 'About' },
  { id: 'availability', label: 'Availability' },
  { id: 'reviews', label: 'Reviews' },
];

function BookingCta({ doctor, settings }) {
  const status = useSelector((state) => state.auth.status);
  const user = useSelector((state) => state.auth.user);
  const authenticated = status === 'authenticated';

  if (authenticated && user?.role !== 'PATIENT') {
    return (
      <div className="space-y-2">
        <button
          type="button"
          disabled
          className="inline-flex w-full cursor-not-allowed items-center justify-center rounded-md bg-slate-200 px-4 py-2 text-sm font-medium text-slate-500"
        >
          Only patients can book
        </button>
        <p className="text-xs text-slate-500">
          Sign in with a patient account to book this doctor.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-2">
      <Link
        to={`/patient/booking/${doctor.id}`}
        className="inline-flex w-full items-center justify-center rounded-md bg-brand-600 px-4 py-2 text-sm font-medium text-white transition hover:bg-brand-700"
      >
        {authenticated ? 'Book appointment' : 'Sign in to book'}
      </Link>
      {settings ? (
        <p className="text-xs text-slate-500">
          Free cancellation up to {settings.cancellation_window_hours} hours before your appointment.
        </p>
      ) : null}
    </div>
  );
}

function AboutTab({ doctor }) {
  const specializations = (doctor.specializations ?? [])
    .map((entry) => entry.specialization?.name)
    .filter(Boolean);

  return (
    <div className="grid gap-6 lg:grid-cols-3">
      <div className="space-y-6 lg:col-span-2">
        <section>
          <h2 className="text-sm font-semibold uppercase tracking-wide text-slate-500">About</h2>
          <p className="mt-2 whitespace-pre-line text-sm leading-6 text-slate-600">
            {doctor.bio || 'This doctor has not added a biography yet.'}
          </p>
        </section>

        {specializations.length ? (
          <section>
            <h2 className="text-sm font-semibold uppercase tracking-wide text-slate-500">
              Specializations
            </h2>
            <div className="mt-2 flex flex-wrap gap-1.5">
              {specializations.map((name) => (
                <Badge key={name} tone="blue">
                  {name}
                </Badge>
              ))}
            </div>
          </section>
        ) : null}

        {(doctor.clinics ?? []).length ? (
          <section>
            <h2 className="text-sm font-semibold uppercase tracking-wide text-slate-500">
              Locations
            </h2>
            <ul className="mt-2 space-y-2">
              {doctor.clinics.map((entry) => {
                const clinic = entry.clinic;
                if (!clinic) return null;
                return (
                  <li
                    key={clinic.id}
                    className="rounded-md border border-surface-border bg-white px-3 py-2 text-sm"
                  >
                    <p className="font-medium text-slate-800">{clinic.name}</p>
                    <p className="text-xs text-slate-500">
                      {[clinic.address, clinic.city, clinic.timezone].filter(Boolean).join(' · ')}
                    </p>
                  </li>
                );
              })}
            </ul>
          </section>
        ) : null}
      </div>

      <aside className="rounded-lg border border-surface-border bg-surface-muted p-4">
        <h2 className="text-sm font-semibold uppercase tracking-wide text-slate-500">Details</h2>
        <dl className="mt-3 space-y-3 text-sm">
          <div>
            <dt className="text-slate-400">Experience</dt>
            <dd className="text-slate-700">{doctor.experienceYears ?? 0} years</dd>
          </div>
          <div>
            <dt className="text-slate-400">Qualification</dt>
            <dd className="text-slate-700">{doctor.qualification || '—'}</dd>
          </div>
          <div>
            <dt className="text-slate-400">Languages</dt>
            <dd className="text-slate-700">{doctor.languages?.length ? doctor.languages.join(', ') : '—'}</dd>
          </div>
          <div>
            <dt className="text-slate-400">Consultation fee</dt>
            <dd className="text-slate-700">
              {formatMoney(doctor.consultationFee, doctor.currency)}
            </dd>
          </div>
          <div>
            <dt className="text-slate-400">Clinic</dt>
            <dd className="text-slate-700">{doctor.clinicName || '—'}</dd>
            <dd className="text-slate-500">{doctor.clinicAddress || ''}</dd>
          </div>
          <div>
            <dt className="text-slate-400">Consultation types</dt>
            <dd className="mt-1 flex flex-wrap gap-1.5">
              {(doctor.consultationTypes ?? []).map((type) => (
                <Badge key={type} tone="slate">
                  {consultationLabel(type)}
                </Badge>
              ))}
            </dd>
          </div>
        </dl>
      </aside>
    </div>
  );
}

export default function DoctorDetail() {
  const { id } = useParams();
  const { data, isLoading, error, refetch } = useGetDoctorQuery(id);
  const { data: settingsResponse } = useGetPublicSettingsQuery();
  const { data: similarResponse } = useGetSimilarDoctorsQuery({ doctorId: id, limit: 4 });
  const [tab, setTab] = useState('about');

  const doctor = unwrap(data);
  const settings = unwrap(settingsResponse);
  const { items: similarDoctors } = unwrapList(similarResponse);

  if (isLoading) {
    return (
      <div className="mx-auto max-w-5xl px-4 py-8">
        <div className="h-48 animate-pulse rounded-lg border border-surface-border bg-white" />
      </div>
    );
  }

  if (error) {
    if (error.status === 404) {
      return (
        <div className="mx-auto max-w-5xl px-4 py-8">
          <EmptyState
            title="Doctor not found"
            message="This profile is unavailable or the doctor is no longer listed."
            action={
              <Link to="/doctors" className="text-sm font-medium text-brand-600 hover:underline">
                Back to doctor search
              </Link>
            }
          />
        </div>
      );
    }

    return (
      <div className="mx-auto max-w-5xl px-4 py-8">
        <ErrorState
          message={error?.data?.message ?? 'Unable to load this doctor.'}
          onRetry={refetch}
        />
      </div>
    );
  }

  if (!doctor) {
    return (
      <div className="mx-auto max-w-5xl px-4 py-8">
        <EmptyState title="Doctor not found" />
      </div>
    );
  }

  const specializations = (doctor.specializations ?? [])
    .map((entry) => entry.specialization?.name)
    .filter(Boolean);

  return (
    <div className="mx-auto max-w-5xl px-4 py-8">
      <div className="rounded-lg border border-surface-border bg-white p-6 shadow-card">
        <div className="flex flex-col gap-5 sm:flex-row sm:items-start">
          <DoctorAvatar doctor={doctor} size="lg" />

          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-2xl font-semibold text-slate-900">{doctor.fullName}</h1>
              <Badge tone="green">Verified</Badge>
            </div>
            <p className="mt-1 text-sm text-slate-500">{doctor.qualification || 'Doctor'}</p>

            <div className="mt-2 flex flex-wrap items-center gap-4 text-sm">
              <Rating value={doctor.ratingAvg} count={doctor.ratingCount} />
              <span className="text-slate-500">{doctor.experienceYears ?? 0} yrs experience</span>
            </div>

            {specializations.length ? (
              <div className="mt-3 flex flex-wrap gap-1.5">
                {specializations.map((name) => (
                  <Badge key={name} tone="blue">
                    {name}
                  </Badge>
                ))}
              </div>
            ) : null}

            {doctor.clinicName || doctor.clinicAddress ? (
              <p className="mt-3 text-sm text-slate-500">
                {[doctor.clinicName, doctor.clinicAddress].filter(Boolean).join(' · ')}
              </p>
            ) : null}
          </div>

          <div className="w-full sm:w-56">
            <p className="mb-2 text-right text-xl font-semibold text-slate-900">
              {formatMoney(doctor.consultationFee, doctor.currency)}
            </p>
            <BookingCta doctor={doctor} settings={settings} />
          </div>
        </div>
      </div>

      <div className="mt-6">
        <div role="tablist" aria-label="Doctor information" className="flex gap-1 border-b border-surface-border">
          {TABS.map((item) => (
            <button
              key={item.id}
              type="button"
              role="tab"
              id={`tab-${item.id}`}
              aria-selected={tab === item.id}
              aria-controls={`panel-${item.id}`}
              tabIndex={tab === item.id ? 0 : -1}
              onClick={() => setTab(item.id)}
              className={`-mb-px border-b-2 px-4 py-2 text-sm font-medium transition ${
                tab === item.id
                  ? 'border-brand-500 text-brand-700'
                  : 'border-transparent text-slate-500 hover:text-slate-700'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>

        <div
          className="py-5"
          role="tabpanel"
          id={`panel-${tab}`}
          aria-labelledby={`tab-${tab}`}
        >
          {tab === 'about' ? <AboutTab doctor={doctor} /> : null}
          {tab === 'availability' ? <AvailabilityTab doctor={doctor} /> : null}
          {tab === 'reviews' ? <ReviewsTab doctor={doctor} /> : null}
        </div>
      </div>

      {similarDoctors.length ? (
        <section className="mt-8" aria-labelledby="similar-doctors-title">
          <h2
            id="similar-doctors-title"
            className="text-lg font-semibold text-slate-900"
          >
            Similar doctors
          </h2>
          <p className="mt-1 text-sm text-slate-500">
            Public profile matches based on specialty, experience, and location.
          </p>
          <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {similarDoctors.map((similar) => (
              <DoctorCard key={similar.id} doctor={similar} />
            ))}
          </div>
        </section>
      ) : null}
    </div>
  );
}
