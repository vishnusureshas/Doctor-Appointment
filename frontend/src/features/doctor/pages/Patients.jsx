import { useMemo } from 'react';
import { Link } from 'react-router-dom';
import toast from 'react-hot-toast';
import Badge from '../../../components/Badge';
import Button from '../../../components/Button';
import Card from '../../../components/Card';
import EmptyState from '../../../components/EmptyState';
import ErrorState from '../../../components/ErrorState';
import { useListAppointmentsQuery } from '../../../api/appointmentsApi';
import {
  useLazyGetFileSignedUrlQuery,
  useListMedicalRecordsQuery,
  useListPrescriptionsQuery,
} from '../../../api/healthcareApi';
import { unwrapList, unwrap } from '../../../utils/envelope';
import { handleApiError } from '../../../utils/errors';
import { formatDate } from '../../../utils/format';
import { consultationLabel } from '../../../utils/labels';
import { toApiAbsoluteUrl } from '../../../utils/url';

const dateLabel = (value) => formatDate(`${String(value).slice(0, 10)}T12:00:00`);

export default function DoctorPatients() {
  const {
    data: appointmentsResponse,
    isLoading: loadingAppointments,
    error: appointmentsError,
    refetch: refetchAppointments,
  } = useListAppointmentsQuery({ page: 1, limit: 100 });
  const {
    data: prescriptionsResponse,
    isLoading: loadingPrescriptions,
    error: prescriptionsError,
    refetch: refetchPrescriptions,
  } = useListPrescriptionsQuery({ page: 1, limit: 100 });
  const {
    data: recordsResponse,
    isLoading: loadingRecords,
    error: recordsError,
    refetch: refetchRecords,
  } = useListMedicalRecordsQuery({ page: 1, limit: 100 });
  const [fetchSignedUrl, { isFetching: opening }] = useLazyGetFileSignedUrlQuery();

  const appointments = unwrapList(appointmentsResponse).items;
  const prescriptions = unwrapList(prescriptionsResponse).items;
  const records = unwrapList(recordsResponse).items;

  const patients = useMemo(() => {
    const map = new Map();
    for (const appointment of appointments) {
      const patient = appointment.patient;
      if (!patient?.id) continue;
      if (!map.has(patient.id)) {
        map.set(patient.id, {
          id: patient.id,
          fullName: patient.fullName ?? 'Patient',
          appointments: [],
          prescriptions: [],
          records: [],
        });
      }
      map.get(patient.id).appointments.push(appointment);
    }
    for (const prescription of prescriptions) {
      if (map.has(prescription.patientId)) {
        map.get(prescription.patientId).prescriptions.push(prescription);
      }
    }
    for (const record of records) {
      if (map.has(record.patientId)) {
        map.get(record.patientId).records.push(record);
      }
    }
    return [...map.values()]
      .map((patient) => {
        const now = Date.now();
        const upcoming = patient.appointments
          .filter(
            (appointment) =>
              ['CONFIRMED', 'PENDING_PAYMENT'].includes(appointment.status) &&
              new Date(`${String(appointment.appointmentDate).slice(0, 10)}T${appointment.startTime}:00`).getTime() >
                now,
          )
          .sort((a, b) =>
            `${a.appointmentDate}${a.startTime}`.localeCompare(`${b.appointmentDate}${b.startTime}`),
          )[0];
        const lastVisit = patient.appointments.find((appointment) => appointment.status === 'COMPLETED');
        return { ...patient, upcoming, lastVisit };
      })
      .sort((a, b) => a.fullName.localeCompare(b.fullName));
  }, [appointments, prescriptions, records]);

  const loading = loadingAppointments || loadingPrescriptions || loadingRecords;
  const error = appointmentsError || prescriptionsError || recordsError;

  const retry = () => {
    refetchAppointments();
    refetchPrescriptions();
    refetchRecords();
  };

  const openRecord = async (record) => {
    if (!record.fileKey) {
      toast('This record has no attached file.', { icon: 'i' });
      return;
    }
    try {
      const response = await fetchSignedUrl(record.fileKey).unwrap();
      const url = unwrap(response)?.url;
      if (!url) {
        toast.error('Unable to create a file link.');
        return;
      }
      window.open(toApiAbsoluteUrl(url), '_blank', 'noopener,noreferrer');
    } catch (err) {
      handleApiError(err?.data ?? err);
    }
  };

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-xl font-semibold text-slate-900">Patients</h1>
        <p className="mt-1 text-sm text-slate-500">
          Patients you have seen, with their visits, prescriptions and accessible records.
        </p>
      </div>

      {loading ? (
        <p className="text-sm text-slate-500">Loading patients...</p>
      ) : error ? (
        <ErrorState
          message={error?.data?.message ?? 'Unable to load patients.'}
          onRetry={retry}
        />
      ) : patients.length === 0 ? (
        <EmptyState title="No patients yet" message="Patients appear here after a booking." />
      ) : (
        <div className="space-y-4">
          {patients.map((patient) => (
            <Card key={patient.id} className="p-5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <h2 className="text-lg font-semibold text-slate-900">{patient.fullName}</h2>
                  <p className="mt-1 text-sm text-slate-600">
                    {patient.appointments.length} visit(s) &middot; {patient.prescriptions.length}{' '}
                    prescription(s) &middot; {patient.records.length} record(s)
                  </p>
                  {patient.upcoming ? (
                    <p className="mt-1 text-xs text-slate-500">
                      Next: {dateLabel(patient.upcoming.appointmentDate)} at {patient.upcoming.startTime}
                    </p>
                  ) : patient.lastVisit ? (
                    <p className="mt-1 text-xs text-slate-500">
                      Last visit: {dateLabel(patient.lastVisit.appointmentDate)}
                    </p>
                  ) : null}
                </div>
                {patient.upcoming ? <Badge tone="green">Upcoming visit</Badge> : null}
              </div>

              <details className="mt-4">
                <summary className="cursor-pointer text-sm font-medium text-brand-600">
                  View patient history
                </summary>

                <div className="mt-3 grid gap-4 lg:grid-cols-3">
                  <section>
                    <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-400">
                      Appointments
                    </h3>
                    <ul className="mt-2 space-y-2">
                      {patient.appointments.map((appointment) => (
                        <li key={appointment.id} className="rounded-md border border-surface-border p-2 text-sm">
                          <Link
                            to={`/doctor/appointments/${appointment.id}`}
                            className="font-medium text-brand-600 hover:underline"
                          >
                            {dateLabel(appointment.appointmentDate)} at {appointment.startTime}
                          </Link>
                          <p className="text-xs text-slate-500">
                            {appointment.status.replaceAll('_', ' ')} &middot;{' '}
                            {consultationLabel(appointment.consultationType)}
                          </p>
                        </li>
                      ))}
                    </ul>
                  </section>

                  <section>
                    <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-400">
                      Prescriptions
                    </h3>
                    {patient.prescriptions.length ? (
                      <ul className="mt-2 space-y-2">
                        {patient.prescriptions.map((prescription) => (
                          <li
                            key={prescription.id}
                            className="rounded-md border border-surface-border p-2 text-sm"
                          >
                            <p className="font-medium text-slate-800">
                              {prescription.diagnosis || 'Prescription'}
                            </p>
                            <p className="text-xs text-slate-500">
                              {(prescription.items ?? []).length} medicine(s) &middot;{' '}
                              {prescription.isPublished ? 'Published' : 'Draft'}
                            </p>
                          </li>
                        ))}
                      </ul>
                    ) : (
                      <p className="mt-2 text-sm text-slate-500">No prescriptions.</p>
                    )}
                  </section>

                  <section>
                    <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-400">
                      Medical records
                    </h3>
                    {patient.records.length ? (
                      <ul className="mt-2 space-y-2">
                        {patient.records.map((record) => (
                          <li
                            key={record.id}
                            className="rounded-md border border-surface-border p-2 text-sm"
                          >
                            <p className="font-medium text-slate-800">{record.title}</p>
                            <p className="text-xs text-slate-500">
                              {record.type.replaceAll('_', ' ')} &middot;{' '}
                              {formatDate(record.createdAt, { dateStyle: 'medium' })}
                            </p>
                            {record.fileKey ? (
                              <Button
                                variant="ghost"
                                loading={opening}
                                onClick={() => openRecord(record)}
                              >
                                Open file
                              </Button>
                            ) : null}
                          </li>
                        ))}
                      </ul>
                    ) : (
                      <p className="mt-2 text-sm text-slate-500">No shared records.</p>
                    )}
                  </section>
                </div>
              </details>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
