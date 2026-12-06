import Button from '../../../components/Button';
import Input from '../../../components/Input';
import Select from '../../../components/Select';
import { consultationLabel } from '../../../utils/labels';

const CONSULTATION_TYPES = ['IN_PERSON', 'VIDEO', 'PHONE', 'HOME_VISIT', 'EMERGENCY', 'FOLLOW_UP'];

const SORTS = [
  { value: 'rating_desc', label: 'Top rated' },
  { value: 'fee_asc', label: 'Fee: low to high' },
  { value: 'fee_desc', label: 'Fee: high to low' },
  { value: 'experience_desc', label: 'Most experienced' },
  { value: 'newest', label: 'Newest' },
];

export default function DoctorFilters({ specializations = [], clinics = [], initial = {}, onApply, onClear }) {
  const handleSubmit = (event) => {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    onApply({
      search: String(data.get('search') ?? '').trim(),
      specialization: String(data.get('specialization') ?? ''),
      clinicId: String(data.get('clinicId') ?? ''),
      location: String(data.get('location') ?? '').trim(),
      language: String(data.get('language') ?? '').trim(),
      minExperience: String(data.get('minExperience') ?? ''),
      maxFee: String(data.get('maxFee') ?? ''),
      minRating: String(data.get('minRating') ?? ''),
      consultationType: String(data.get('consultationType') ?? ''),
      date: String(data.get('date') ?? ''),
      availableOnly: data.get('availableOnly') === 'on',
      sort: String(data.get('sort') ?? 'rating_desc'),
    });
  };

  return (
    <form className="space-y-4" onSubmit={handleSubmit} noValidate>
      <Input label="Search" name="search" placeholder="Name, clinic or keyword" defaultValue={initial.search ?? ''} />

      <Select label="Specialization" name="specialization" defaultValue={initial.specialization ?? ''}>
        <option value="">All specializations</option>
        {specializations.map((item) => (
          <option key={item.id} value={item.slug}>
            {item.name}
          </option>
        ))}
      </Select>

      <Input label="Location" name="location" placeholder="City or clinic" defaultValue={initial.location ?? ''} />
      {clinics.length ? (
        <Select label="Clinic" name="clinicId" defaultValue={initial.clinicId ?? ''}>
          <option value="">All clinics</option>
          {clinics.map((clinic) => (
            <option key={clinic.id} value={clinic.id}>
              {clinic.name}
              {clinic.city ? ` — ${clinic.city}` : ''}
            </option>
          ))}
        </Select>
      ) : null}
      <Input label="Language" name="language" placeholder="e.g. English" defaultValue={initial.language ?? ''} />

      <div className="grid grid-cols-2 gap-3">
        <Input
          label="Min experience"
          name="minExperience"
          type="number"
          min="0"
          defaultValue={initial.minExperience ?? ''}
        />
        <Input label="Max fee" name="maxFee" type="number" min="0" step="0.01" defaultValue={initial.maxFee ?? ''} />
      </div>

      <Select label="Minimum rating" name="minRating" defaultValue={initial.minRating ?? ''}>
        <option value="">Any rating</option>
        <option value="3">3+ stars</option>
        <option value="3.5">3.5+ stars</option>
        <option value="4">4+ stars</option>
        <option value="4.5">4.5+ stars</option>
      </Select>

      <Select label="Consultation type" name="consultationType" defaultValue={initial.consultationType ?? ''}>
        <option value="">Any type</option>
        {CONSULTATION_TYPES.map((type) => (
          <option key={type} value={type}>
            {consultationLabel(type)}
          </option>
        ))}
      </Select>

      <Input label="Available on" name="date" type="date" defaultValue={initial.date ?? ''} />

      <label className="flex items-start gap-2 text-sm text-slate-600">
        <input
          type="checkbox"
          name="availableOnly"
          defaultChecked={Boolean(initial.availableOnly)}
          className="mt-0.5 h-4 w-4 rounded border-surface-border text-brand-600"
        />
        <span>
          Only show doctors with open slots
          <span className="block text-xs text-slate-400">Requires an availability date.</span>
        </span>
      </label>

      <Select label="Sort by" name="sort" defaultValue={initial.sort ?? 'rating_desc'}>
        {SORTS.map((sort) => (
          <option key={sort.value} value={sort.value}>
            {sort.label}
          </option>
        ))}
      </Select>

      <div className="flex flex-col gap-2 pt-1">
        <Button type="submit" className="w-full">
          Apply filters
        </Button>
        <Button type="button" variant="ghost" onClick={onClear} className="w-full">
          Clear all
        </Button>
      </div>
    </form>
  );
}
