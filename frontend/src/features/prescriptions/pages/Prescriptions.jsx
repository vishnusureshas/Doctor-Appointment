import { Link } from 'react-router-dom';
import Badge from '../../../components/Badge';
import Card from '../../../components/Card';
import EmptyState from '../../../components/EmptyState';
import ErrorState from '../../../components/ErrorState';
import { useListPrescriptionsQuery } from '../../../api/healthcareApi';
import { unwrapList } from '../../../utils/envelope';
import { formatDate } from '../../../utils/format';

export default function Prescriptions() {
  const { data, isLoading, error, refetch } = useListPrescriptionsQuery({ page: 1, limit: 20 });
  const { items } = unwrapList(data);

  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <div>
        <h1 className="text-xl font-semibold text-slate-900">Prescriptions</h1>
        <p className="mt-1 text-sm text-slate-500">
          Prescriptions published by your doctors.
        </p>
      </div>

      {isLoading ? (
        <p className="text-sm text-slate-500">Loading prescriptions...</p>
      ) : error ? (
        <ErrorState
          message={error?.data?.message ?? 'Unable to load prescriptions.'}
          onRetry={refetch}
        />
      ) : items.length === 0 ? (
        <EmptyState
          title="No prescriptions yet"
          message="Prescriptions appear here after your doctor publishes them."
        />
      ) : (
        <div className="space-y-3">
          {items.map((prescription) => (
            <Link key={prescription.id} to={`/patient/prescriptions/${prescription.id}`}>
              <Card className="p-4 transition hover:border-brand-300">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="font-medium text-slate-800">
                    {prescription.diagnosis || 'Prescription'}
                  </p>
                  <Badge tone="green">Published</Badge>
                </div>
                <p className="mt-1 text-sm text-slate-600">
                  {prescription.items?.length ?? 0} medicine(s)
                  {prescription.appointment?.appointmentDate
                    ? ` - visit ${formatDate(
                        `${String(prescription.appointment.appointmentDate).slice(0, 10)}T12:00:00`,
                      )}`
                    : ''}
                </p>
                <p className="mt-1 text-xs text-slate-400">
                  Issued {formatDate(prescription.createdAt, { dateStyle: 'medium' })}
                </p>
              </Card>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
