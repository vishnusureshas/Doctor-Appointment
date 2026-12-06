import { Link } from 'react-router-dom';
import Card from '../../../components/Card';
import Badge from '../../../components/Badge';
import Rating from '../../../components/Rating';
import DoctorAvatar from './DoctorAvatar';
import { formatMoney } from '../../../utils/format';
import { consultationLabel } from '../../../utils/labels';

export default function DoctorCard({ doctor }) {
  const specializations = (doctor.specializations ?? [])
    .map((entry) => entry.specialization?.name)
    .filter(Boolean);
  const consultationTypes = doctor.consultationTypes ?? [];

  return (
    <Card className="h-full transition hover:border-brand-300 hover:shadow-md">
      <Link to={`/doctors/${doctor.id}`} className="flex h-full flex-col gap-4 p-5">
        <div className="flex items-start gap-4">
          <DoctorAvatar doctor={doctor} />

          <div className="min-w-0 flex-1">
            <h3 className="truncate text-base font-semibold text-slate-900">{doctor.fullName}</h3>
            <p className="truncate text-sm text-slate-500">{doctor.qualification || 'Doctor'}</p>
            <Rating className="mt-1" value={doctor.ratingAvg} count={doctor.ratingCount} />
          </div>

          <div className="text-right">
            <p className="text-base font-semibold text-slate-900">
              {formatMoney(doctor.consultationFee, doctor.currency)}
            </p>
            <p className="text-xs text-slate-500">per visit</p>
          </div>
        </div>

        {specializations.length ? (
          <div className="flex flex-wrap gap-1.5">
            {specializations.map((name) => (
              <Badge key={name} tone="blue">
                {name}
              </Badge>
            ))}
          </div>
        ) : null}

        <dl className="grid grid-cols-2 gap-2 text-xs">
          <div>
            <dt className="text-slate-400">Experience</dt>
            <dd className="text-slate-700">{doctor.experienceYears ?? 0} yrs</dd>
          </div>
          <div className="min-w-0">
            <dt className="text-slate-400">Clinic</dt>
            <dd className="truncate text-slate-700">{doctor.clinicName || doctor.clinicAddress || '—'}</dd>
          </div>
        </dl>

        {consultationTypes.length ? (
          <div className="mt-auto flex flex-wrap gap-1.5">
            {consultationTypes.slice(0, 3).map((type) => (
              <Badge key={type} tone="slate">
                {consultationLabel(type)}
              </Badge>
            ))}
          </div>
        ) : null}
      </Link>
    </Card>
  );
}
