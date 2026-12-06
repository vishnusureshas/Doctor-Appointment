import { useEffect, useRef, useState } from 'react';
import { useFieldArray, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useSearchParams } from 'react-router-dom';
import toast from 'react-hot-toast';
import Badge from '../../../components/Badge';
import Button from '../../../components/Button';
import Card from '../../../components/Card';
import EmptyState from '../../../components/EmptyState';
import ErrorState from '../../../components/ErrorState';
import Input from '../../../components/Input';
import Modal from '../../../components/Modal';
import Select from '../../../components/Select';
import Textarea from '../../../components/Textarea';
import {
  useCreatePrescriptionMutation,
  useListPrescriptionsQuery,
  usePublishPrescriptionMutation,
  useUpdatePrescriptionMutation,
} from '../../../api/healthcareApi';
import { useListAppointmentsQuery } from '../../../api/appointmentsApi';
import { prescriptionSchema } from '../../../validations/doctor';
import { unwrapList } from '../../../utils/envelope';
import { handleApiError } from '../../../utils/errors';
import { formatDate } from '../../../utils/format';

const emptyItem = () => ({
  medicineName: '',
  dosage: '',
  frequency: '',
  duration: '',
  route: '',
  instructions: '',
});

const emptyValues = (appointmentId = '') => ({
  appointmentId,
  diagnosis: '',
  instructions: '',
  followUpDate: '',
  items: [emptyItem()],
});

const toValues = (prescription) => ({
  appointmentId: prescription.appointmentId,
  diagnosis: prescription.diagnosis ?? '',
  instructions: prescription.instructions ?? '',
  followUpDate: prescription.followUpDate ? String(prescription.followUpDate).slice(0, 10) : '',
  items:
    prescription.items?.length
      ? prescription.items.map((item) => ({
          medicineName: item.medicineName ?? '',
          dosage: item.dosage ?? '',
          frequency: item.frequency ?? '',
          duration: item.duration ?? '',
          route: item.route ?? '',
          instructions: item.instructions ?? '',
        }))
      : [emptyItem()],
});

const dateLabel = (value) => formatDate(`${String(value).slice(0, 10)}T12:00:00`);

export default function DoctorPrescriptions() {
  const [params] = useSearchParams();
  const requestedAppointment = params.get('appointmentId') ?? '';
  const [page, setPage] = useState(1);

  const { data, isLoading, error, refetch } = useListPrescriptionsQuery({ page, limit: 20 });
  const { data: appointmentsResponse } = useListAppointmentsQuery({ page: 1, limit: 100 });
  const [createPrescription, { isLoading: creating }] = useCreatePrescriptionMutation();
  const [updatePrescription, { isLoading: updating }] = useUpdatePrescriptionMutation();
  const [publishPrescription, { isLoading: publishing }] = usePublishPrescriptionMutation();

  const { items, pagination } = unwrapList(data);
  const appointments = unwrapList(appointmentsResponse).items;

  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [publishTarget, setPublishTarget] = useState(null);
  const openedFromQuery = useRef(false);

  const eligibleAppointments = appointments.filter((appointment) =>
    ['CONFIRMED', 'COMPLETED'].includes(appointment.status),
  );
  const prescribedAppointmentIds = new Set(items.map((item) => item.appointmentId));

  const {
    register,
    control,
    handleSubmit,
    reset,
    setError,
    formState: { errors },
  } = useForm({
    resolver: zodResolver(prescriptionSchema),
    defaultValues: emptyValues(),
  });
  const { fields, append, remove } = useFieldArray({ control, name: 'items' });

  useEffect(() => {
    if (openedFromQuery.current || !requestedAppointment) return;
    if (isLoading) return;
    openedFromQuery.current = true;
    const existing = items.find((item) => item.appointmentId === requestedAppointment);
    if (existing) {
      if (!existing.isPublished) {
        setEditing(existing);
        reset(toValues(existing));
      }
      setOpen(true);
      return;
    }
    setEditing(null);
    reset(emptyValues(requestedAppointment));
    setOpen(true);
  }, [requestedAppointment, items, isLoading, reset]);

  const openCreate = () => {
    setEditing(null);
    reset(emptyValues());
    setOpen(true);
  };

  const openEdit = (prescription) => {
    setEditing(prescription);
    reset(toValues(prescription));
    setOpen(true);
  };

  const submit = async (values) => {
    const payload = {
      ...(editing ? {} : { appointmentId: values.appointmentId }),
      diagnosis: values.diagnosis?.trim() || undefined,
      instructions: values.instructions?.trim() || undefined,
      followUpDate: values.followUpDate || undefined,
      items: values.items.map((item) => ({
        medicineName: item.medicineName.trim(),
        ...(item.dosage?.trim() ? { dosage: item.dosage.trim() } : {}),
        ...(item.frequency?.trim() ? { frequency: item.frequency.trim() } : {}),
        ...(item.duration?.trim() ? { duration: item.duration.trim() } : {}),
        ...(item.route?.trim() ? { route: item.route.trim() } : {}),
        ...(item.instructions?.trim() ? { instructions: item.instructions.trim() } : {}),
      })),
    };

    try {
      if (editing) await updatePrescription({ id: editing.id, ...payload }).unwrap();
      else await createPrescription(payload).unwrap();
      toast.success(editing ? 'Draft updated' : 'Prescription draft saved');
      setOpen(false);
      setEditing(null);
    } catch (err) {
      handleApiError(err?.data ?? err, {
        setFieldErrors: (path, message) => setError(path, { message }),
      });
    }
  };

  const publish = async () => {
    try {
      await publishPrescription(publishTarget.id).unwrap();
      toast.success('Prescription published to the patient');
      setPublishTarget(null);
    } catch (err) {
      handleApiError(err?.data ?? err);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-slate-900">Prescriptions</h1>
          <p className="mt-1 text-sm text-slate-500">
            Draft, edit and publish prescriptions. Patients only see published versions.
          </p>
        </div>
        <Button onClick={openCreate} disabled={eligibleAppointments.length === 0}>
          New prescription
        </Button>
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
          message="Write a prescription after a consultation."
        />
      ) : (
        <div className="space-y-3">
          {items.map((prescription) => (
            <Card key={prescription.id} className="p-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="font-medium text-slate-800">
                      {prescription.patient?.fullName ?? 'Patient'}
                    </p>
                    <Badge tone={prescription.isPublished ? 'green' : 'amber'}>
                      {prescription.isPublished ? 'Published' : 'Draft'}
                    </Badge>
                  </div>
                  <p className="mt-1 text-sm text-slate-600">
                    {prescription.diagnosis || 'No diagnosis recorded'}
                  </p>
                  <p className="mt-1 text-xs text-slate-400">
                    {(prescription.items ?? []).length} medicine(s)
                    {prescription.appointment?.appointmentDate
                      ? ` - visit ${dateLabel(prescription.appointment.appointmentDate)}`
                      : ''}
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  {!prescription.isPublished ? (
                    <>
                      <Button variant="secondary" onClick={() => openEdit(prescription)}>
                        Edit
                      </Button>
                      <Button onClick={() => setPublishTarget(prescription)}>Publish</Button>
                    </>
                  ) : (
                    <Badge tone="slate">Read-only</Badge>
                  )}
                </div>
              </div>

              <details className="mt-3">
                <summary className="cursor-pointer text-sm font-medium text-brand-600">
                  View medicines
                </summary>
                <ul className="mt-2 divide-y divide-surface-border">
                  {(prescription.items ?? []).map((item) => (
                    <li key={item.id} className="py-2 text-sm">
                      <span className="font-medium text-slate-800">{item.medicineName}</span>
                      <span className="text-slate-600">
                        {[item.dosage, item.frequency, item.duration, item.route]
                          .filter(Boolean)
                          .map((part) => ` - ${part}`)
                          .join('')}
                      </span>
                      {item.instructions ? (
                        <p className="text-xs text-slate-500">{item.instructions}</p>
                      ) : null}
                    </li>
                  ))}
                </ul>
              </details>
            </Card>
          ))}
        </div>
      )}

      {pagination.totalPages > 1 ? (
        <div className="flex justify-between">
          <Button variant="secondary" disabled={page <= 1} onClick={() => setPage(page - 1)}>
            Previous
          </Button>
          <Button
            variant="secondary"
            disabled={page >= pagination.totalPages}
            onClick={() => setPage(page + 1)}
          >
            Next
          </Button>
        </div>
      ) : null}

      <Modal
        open={open}
        title={editing ? 'Edit prescription draft' : 'New prescription'}
        onClose={() => {
          setOpen(false);
          setEditing(null);
        }}
        footer={
          <>
            <Button
              variant="secondary"
              onClick={() => {
                setOpen(false);
                setEditing(null);
              }}
            >
              Cancel
            </Button>
            <Button loading={creating || updating} onClick={handleSubmit(submit)}>
              {editing ? 'Save draft' : 'Create draft'}
            </Button>
          </>
        }
      >
        <form className="space-y-4" onSubmit={handleSubmit(submit)} noValidate>
          {!editing ? (
            <Select
              label="Appointment"
              error={errors.appointmentId?.message}
              {...register('appointmentId')}
            >
              <option value="">Select an appointment</option>
              {eligibleAppointments
                .filter(
                  (appointment) =>
                    !prescribedAppointmentIds.has(appointment.id) ||
                    appointment.id === requestedAppointment,
                )
                .map((appointment) => (
                  <option key={appointment.id} value={appointment.id}>
                    {appointment.patient?.fullName ?? 'Patient'} - {dateLabel(appointment.appointmentDate)}{' '}
                    {appointment.startTime} ({appointment.id.slice(0, 8)})
                  </option>
                ))}
            </Select>
          ) : (
            <p className="rounded-md bg-surface-muted p-3 text-xs text-slate-600">
              Appointment #{editing.appointmentId.slice(0, 8)} - patient{' '}
              {editing.patient?.fullName ?? 'Patient'}
            </p>
          )}

          <Input label="Diagnosis (optional)" error={errors.diagnosis?.message} {...register('diagnosis')} />
          <Textarea
            label="Instructions (optional)"
            rows={3}
            maxLength={2000}
            error={errors.instructions?.message}
            {...register('instructions')}
          />
          <Input
            label="Follow-up date (optional)"
            type="date"
            error={errors.followUpDate?.message}
            {...register('followUpDate')}
          />

          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-slate-700">Medicines</h3>
              <Button variant="secondary" onClick={() => append(emptyItem())}>
                Add medicine
              </Button>
            </div>
            {errors.items?.message ? (
              <p role="alert" className="text-xs text-red-600">
                {errors.items.message}
              </p>
            ) : null}

            {fields.map((field, index) => (
              <div key={field.id} className="rounded-md border border-surface-border p-3">
                <div className="grid gap-3 sm:grid-cols-2">
                  <Input
                    label="Medicine name"
                    error={errors.items?.[index]?.medicineName?.message}
                    {...register(`items.${index}.medicineName`)}
                  />
                  <Input label="Dosage" {...register(`items.${index}.dosage`)} />
                  <Input label="Frequency" {...register(`items.${index}.frequency`)} />
                  <Input label="Duration" {...register(`items.${index}.duration`)} />
                  <Input label="Route" {...register(`items.${index}.route`)} />
                  <Input label="Instructions" {...register(`items.${index}.instructions`)} />
                </div>
                {fields.length > 1 ? (
                  <div className="mt-2 text-right">
                    <Button variant="ghost" onClick={() => remove(index)}>
                      Remove
                    </Button>
                  </div>
                ) : null}
              </div>
            ))}
          </div>
        </form>
      </Modal>

      <Modal
        open={Boolean(publishTarget)}
        title="Publish prescription"
        onClose={() => setPublishTarget(null)}
        footer={
          <>
            <Button variant="secondary" onClick={() => setPublishTarget(null)}>
              Keep draft
            </Button>
            <Button loading={publishing} onClick={publish}>
              Publish
            </Button>
          </>
        }
      >
        <p className="text-sm text-slate-600">
          Publish this prescription to {publishTarget?.patient?.fullName ?? 'the patient'}? Published
          prescriptions become read-only.
        </p>
      </Modal>
    </div>
  );
}
