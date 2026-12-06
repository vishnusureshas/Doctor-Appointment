import { Link } from 'react-router-dom';
import Card from '../../../components/Card';
import EmptyState from '../../../components/EmptyState';
import ErrorState from '../../../components/ErrorState';
import { useListClinicsQuery } from '../../../api/clinicsApi';
import { unwrap } from '../../../utils/envelope';

export default function ClinicsDirectory() {
  const { data, isLoading, error, refetch } = useListClinicsQuery();
  const clinics = unwrap(data) ?? [];

  return (
    <div className="mx-auto max-w-5xl px-4 py-8">
      <div className="mb-6">
        <h1 className="text-2xl font-semibold text-slate-900">Clinics &amp; locations</h1>
        <p className="mt-1 text-sm text-slate-500">
          Browse active clinics and the doctors who practise there.
        </p>
      </div>

      {isLoading ? (
        <div className="grid gap-4 sm:grid-cols-2">
          {Array.from({ length: 4 }).map((_, index) => (
            <div
              key={index}
              className="h-32 animate-pulse rounded-lg border border-surface-border bg-white"
            />
          ))}
        </div>
      ) : error ? (
        <ErrorState
          message={error?.data?.message ?? 'Unable to load clinics.'}
          onRetry={refetch}
        />
      ) : clinics.length === 0 ? (
        <EmptyState title="No clinics listed" message="Clinics will appear here once added." />
      ) : (
        <div className="grid gap-4 sm:grid-cols-2">
          {clinics.map((clinic) => (
            <Card key={clinic.id} className="p-5 transition hover:border-brand-300 hover:shadow-md">
              <Link to={`/clinics/${clinic.id}`} className="block">
                <h2 className="text-base font-semibold text-slate-900">{clinic.name}</h2>
                <p className="mt-1 text-sm text-slate-500">
                  {[clinic.address, clinic.city].filter(Boolean).join(' · ') || 'Location details coming soon'}
                </p>
                <p className="mt-2 text-xs text-slate-400">{clinic.timezone}</p>
                <p className="mt-3 text-sm font-medium text-brand-600">
                  {clinic._count?.doctors ?? 0} doctor
                  {(clinic._count?.doctors ?? 0) === 1 ? '' : 's'} →
                </p>
              </Link>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
