import { useState } from 'react';
import EmptyState from '../../../components/EmptyState';
import ErrorState from '../../../components/ErrorState';
import Select from '../../../components/Select';
import { useGetAvailabilityQuery } from '../../../api/doctorsApi';
import { nextDays } from '../../../utils/format';
import { consultationLabel } from '../../../utils/labels';

const DATES = nextDays(14);

const chipDate = (value) =>
  new Date(`${value}T12:00:00`).toLocaleDateString(undefined, {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
  });

export default function AvailabilityTab({ doctor }) {
  const consultationTypes = doctor.consultationTypes?.length
    ? doctor.consultationTypes
    : ['IN_PERSON'];
  const clinics = (doctor.clinics ?? []).map((entry) => entry.clinic).filter(Boolean);
  const [date, setDate] = useState(DATES[0]);
  const [consultationType, setConsultationType] = useState(consultationTypes[0]);
  const [clinicId, setClinicId] = useState(clinics[0]?.id ?? '');

  const selectedClinic = clinics.find((clinic) => clinic.id === clinicId);

  const { data, isFetching, error, refetch } = useGetAvailabilityQuery({
    doctorId: doctor.id,
    date,
    consultationType,
    clinicId: clinicId || undefined,
  });

  const slots = data?.data?.slots ?? [];

  return (
    <div className="space-y-5">
      {clinics.length > 0 ? (
        <div className="max-w-xs">
          <Select
            label="Location"
            value={clinicId}
            onChange={(event) => setClinicId(event.target.value)}
          >
            {clinics.map((clinic) => (
              <option key={clinic.id} value={clinic.id}>
                {clinic.name}
                {clinic.city ? ` — ${clinic.city}` : ''}
              </option>
            ))}
          </Select>
        </div>
      ) : null}

      <div className="space-y-2">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <p className="text-sm font-medium text-slate-700">Choose a date</p>
          <p className="text-xs text-slate-400">
            Times are shown in {selectedClinic?.timezone ?? 'the clinic'}&apos;s local time.
          </p>
        </div>
        <div className="flex gap-2 overflow-x-auto pb-1">
          {DATES.map((value) => (
            <button
              key={value}
              type="button"
              aria-pressed={value === date}
              onClick={() => setDate(value)}
              className={`shrink-0 rounded-md border px-3 py-2 text-xs font-medium transition ${
                value === date
                  ? 'border-brand-500 bg-brand-50 text-brand-700'
                  : 'border-surface-border bg-white text-slate-600 hover:bg-surface-muted'
              }`}
            >
              {chipDate(value)}
            </button>
          ))}
        </div>
      </div>

      <div className="max-w-xs">
        <Select
          label="Consultation type"
          value={consultationType}
          onChange={(event) => setConsultationType(event.target.value)}
        >
          {consultationTypes.map((type) => (
            <option key={type} value={type}>
              {consultationLabel(type)}
            </option>
          ))}
        </Select>
      </div>

      {error ? (
        <ErrorState
          message={error?.data?.message ?? 'Unable to load availability.'}
          onRetry={refetch}
        />
      ) : isFetching ? (
        <p className="text-sm text-slate-500">Checking availability…</p>
      ) : slots.length === 0 ? (
        <EmptyState title="No open slots" message="Try another date or consultation type." />
      ) : (
        <div>
          <p className="mb-2 text-sm text-slate-500">{slots.length} open slot(s) on this day</p>
          <div className="flex flex-wrap gap-2">
            {slots.map((slot) => (
              <span
                key={slot}
                className="rounded-md border border-surface-border bg-white px-3 py-1.5 text-sm font-medium text-slate-700"
              >
                {slot}
              </span>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
