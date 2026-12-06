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

export default function SlotPicker({
  doctor,
  date,
  consultationType,
  selectedSlot,
  clinicId,
  lockClinic = false,
  onClinicChange,
  onDateChange,
  onTypeChange,
  onSelect,
}) {
  const consultationTypes = doctor?.consultationTypes?.length
    ? doctor.consultationTypes
    : ['IN_PERSON'];
  const clinics = (doctor?.clinics ?? []).map((entry) => entry.clinic).filter(Boolean);
  const selectedClinic = clinics.find((clinic) => clinic.id === clinicId);
  const needsClinic = clinics.length > 0 && !clinicId && !lockClinic;

  const { data, isFetching, error, refetch } = useGetAvailabilityQuery(
    {
      doctorId: doctor?.id,
      date,
      consultationType,
      clinicId: clinicId || undefined,
    },
    { skip: !doctor?.id || needsClinic },
  );

  const slots = data?.data?.slots ?? [];

  return (
    <div className="space-y-5">
      {clinics.length > 0 && (!lockClinic || selectedClinic) ? (
        <Select
          label="Location"
          value={clinicId ?? ''}
          disabled={lockClinic}
          onChange={(event) => onClinicChange?.(event.target.value)}
          hint={lockClinic ? 'The clinic cannot be changed when rescheduling.' : undefined}
        >
          {clinics.map((clinic) => (
            <option key={clinic.id} value={clinic.id}>
              {clinic.name}
              {clinic.city ? ` — ${clinic.city}` : ''}
            </option>
          ))}
        </Select>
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
              onClick={() => onDateChange(value)}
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
          onChange={(event) => onTypeChange(event.target.value)}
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
            {slots.map((slot) => {
              const active = selectedSlot === slot;
              return (
                <button
                  key={slot}
                  type="button"
                  aria-pressed={active}
                  onClick={() => onSelect(slot)}
                  className={`rounded-md border px-3 py-1.5 text-sm font-medium transition ${
                    active
                      ? 'border-brand-500 bg-brand-600 text-white'
                      : 'border-surface-border bg-white text-slate-700 hover:border-brand-300 hover:bg-brand-50'
                  }`}
                >
                  {slot}
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
