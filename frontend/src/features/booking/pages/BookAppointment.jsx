import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import toast from 'react-hot-toast';
import Badge from '../../../components/Badge';
import Button from '../../../components/Button';
import Card from '../../../components/Card';
import ErrorState from '../../../components/ErrorState';
import Input from '../../../components/Input';
import Textarea from '../../../components/Textarea';
import SlotPicker from '../components/SlotPicker';
import { useGetDoctorQuery } from '../../../api/doctorsApi';
import { useGetPublicSettingsQuery } from '../../../api/settingsApi';
import { useCreateAppointmentMutation } from '../../../api/appointmentsApi';
import { useValidateCouponMutation } from '../../../api/couponsApi';
import { api } from '../../../api/baseQuery';
import { useAppDispatch, useAppSelector } from '../../../app/hooks';
import { startBooking, holdCreated, clearBooking } from '../bookingSlice';
import { handleApiError } from '../../../utils/errors';
import { unwrap } from '../../../utils/envelope';
import { formatDate, formatMoney, nextDays } from '../../../utils/format';
import { consultationLabel } from '../../../utils/labels';

const DATES = nextDays(14);

export default function BookAppointment() {
  const { doctorId } = useParams();
  const navigate = useNavigate();
  const dispatch = useAppDispatch();
  const booking = useAppSelector((state) => state.booking);

  const {
    data: doctorResponse,
    isLoading: doctorLoading,
    error: doctorError,
    refetch: refetchDoctor,
  } = useGetDoctorQuery(doctorId, { skip: !doctorId });
  const { data: settingsResponse } = useGetPublicSettingsQuery();
  const [createAppointment, { isLoading: creating }] = useCreateAppointmentMutation();
  const [validateCoupon, { isLoading: validatingCoupon }] = useValidateCouponMutation();

  const doctor = unwrap(doctorResponse);
  const settings = unwrap(settingsResponse);

  const [date, setDate] = useState(booking.selectedDate ?? DATES[0]);
  const [consultationType, setConsultationType] = useState(
    booking.consultationType ?? 'IN_PERSON',
  );
  const [selectedSlot, setSelectedSlot] = useState(booking.selectedSlot ?? null);
  const [clinicId, setClinicId] = useState(booking.clinicId ?? '');
  const [reason, setReason] = useState('');
  const [couponInput, setCouponInput] = useState('');
  const [coupon, setCoupon] = useState(null);

  useEffect(() => {
    if (!doctor) return;
    if (doctor.consultationTypes?.length && !doctor.consultationTypes.includes(consultationType)) {
      setConsultationType(doctor.consultationTypes[0]);
    }
  }, [doctor, consultationType]);

  // Default to a clinic location when the doctor practises at clinics. Keep a
  // manual selection as long as it still belongs to this doctor; on a doctor
  // change fall back to the booking draft value or the first clinic.
  useEffect(() => {
    if (!doctor) return;
    const clinicIds = (doctor.clinics ?? [])
      .map((entry) => entry.clinic?.id)
      .filter(Boolean);
    setClinicId((current) => {
      const preferred = current || booking.clinicId || '';
      if (preferred && clinicIds.includes(preferred)) return preferred;
      return clinicIds[0] ?? '';
    });
  }, [doctor, booking.clinicId]);

  const clinics = (doctor?.clinics ?? []).map((entry) => entry.clinic).filter(Boolean);
  const selectedClinic = clinics.find((clinic) => clinic.id === clinicId);

  const discount = coupon?.discount ?? 0;
  const fee = doctor?.consultationFee ?? 0;
  const previewPayable = Math.max(0, fee - discount);
  const currency = doctor?.currency ?? settings?.currency ?? 'INR';

  const dateLabel = useMemo(
    () =>
      formatDate(`${date}T12:00:00`, {
        weekday: 'long',
        month: 'long',
        day: 'numeric',
      }),
    [date],
  );

  const handleCouponChange = (event) => {
    setCouponInput(event.target.value);
    if (coupon && event.target.value.trim().toUpperCase() !== coupon.code) setCoupon(null);
  };

  const applyCoupon = async () => {
    const code = couponInput.trim().toUpperCase();
    if (!code) return;
    try {
      const response = await validateCoupon({
        code,
        doctorId: doctor.id,
        amount: doctor.consultationFee,
      }).unwrap();
      const result = unwrap(response);
      setCoupon({ code, discount: result?.discount ?? 0 });
      toast.success('Coupon applied');
    } catch (error) {
      handleApiError(error?.data ?? error);
    }
  };

  const submit = async () => {
    if (!selectedSlot) {
      toast.error('Pick a time slot first.');
      return;
    }
    dispatch(
      startBooking({
        doctorId: doctor.id,
        selectedDate: date,
        consultationType,
        selectedSlot,
        clinicId: clinicId || null,
      }),
    );
    try {
      const response = await createAppointment({
        doctorId: doctor.id,
        appointmentDate: date,
        startTime: selectedSlot,
        consultationType,
        clinicId: clinicId || undefined,
        reason: reason.trim() || undefined,
        couponCode: coupon?.code,
      }).unwrap();
      const hold = unwrap(response);
      dispatch(
        holdCreated({
          ...hold,
          fee: doctor.consultationFee,
        }),
      );
      toast.success('Slot held for 10 minutes. Complete payment to confirm.');
      navigate(`/patient/payment/${hold.paymentId}`, { replace: true });
    } catch (error) {
      const payload = error?.data ?? error;
      if (payload?.code === 'SLOT_UNAVAILABLE') {
        dispatch(api.util.invalidateTags(['Slot']));
        setSelectedSlot(null);
        dispatch(clearBooking());
      }
      handleApiError(payload);
    }
  };

  if (!doctorId) {
    return (
      <Card className="mx-auto max-w-xl p-8 text-center">
        <h1 className="text-lg font-semibold text-slate-900">Find a doctor to book</h1>
        <p className="mt-2 text-sm text-slate-500">
          Search by specialization, location or availability, then pick a slot from the doctor&apos;s
          profile.
        </p>
        <Link
          to="/doctors"
          className="mt-5 inline-flex rounded-md bg-brand-600 px-4 py-2 text-sm font-medium text-white hover:bg-brand-700"
        >
          Search doctors
        </Link>
      </Card>
    );
  }

  if (doctorLoading) return <p className="text-sm text-slate-500">Loading doctor…</p>;

  if (doctorError || !doctor) {
    return (
      <ErrorState
        message={doctorError?.data?.message ?? 'Unable to load this doctor.'}
        onRetry={refetchDoctor}
      />
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-xs font-medium uppercase tracking-wide text-brand-600">Book appointment</p>
          <h1 className="mt-1 text-xl font-semibold text-slate-900">{doctor.fullName}</h1>
          <p className="mt-1 text-sm text-slate-500">
            {doctor.qualification || 'Doctor'}
            {doctor.clinicName ? ` · ${doctor.clinicName}` : ''}
          </p>
        </div>
        <Badge tone="blue">{formatMoney(doctor.consultationFee, currency)}</Badge>
      </div>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_320px]">
        <Card className="p-5">
          <SlotPicker
            doctor={doctor}
            date={date}
            consultationType={consultationType}
            selectedSlot={selectedSlot}
            clinicId={clinicId}
            onClinicChange={(value) => {
              setClinicId(value);
              setSelectedSlot(null);
            }}
            onDateChange={(value) => {
              setDate(value);
              setSelectedSlot(null);
            }}
            onTypeChange={(value) => {
              setConsultationType(value);
              setSelectedSlot(null);
            }}
            onSelect={setSelectedSlot}
          />
        </Card>

        <Card className="h-fit p-5">
          <h2 className="text-sm font-semibold uppercase tracking-wide text-slate-500">Confirm</h2>

          <dl className="mt-4 space-y-2 text-sm">
            <div className="flex justify-between gap-3">
              <dt className="text-slate-500">Doctor</dt>
              <dd className="text-right font-medium text-slate-800">{doctor.fullName}</dd>
            </div>
            {selectedClinic ? (
              <div className="flex justify-between gap-3">
                <dt className="text-slate-500">Location</dt>
                <dd className="text-right text-slate-800">{selectedClinic.name}</dd>
              </div>
            ) : null}
            <div className="flex justify-between gap-3">
              <dt className="text-slate-500">Date</dt>
              <dd className="text-right text-slate-800">{dateLabel}</dd>
            </div>
            <div className="flex justify-between gap-3">
              <dt className="text-slate-500">Time</dt>
              <dd className="text-right text-slate-800">{selectedSlot ?? 'Not selected'}</dd>
            </div>
            <div className="flex justify-between gap-3">
              <dt className="text-slate-500">Type</dt>
              <dd className="text-right text-slate-800">{consultationLabel(consultationType)}</dd>
            </div>
          </dl>

          <div className="mt-4">
            <Textarea
              label="Reason (optional)"
              rows={3}
              maxLength={500}
              placeholder="Briefly describe your symptoms or concern"
              value={reason}
              onChange={(event) => setReason(event.target.value)}
            />
          </div>

          <div className="mt-4 space-y-2">
            <label htmlFor="coupon" className="block text-sm font-medium text-slate-700">
              Coupon code
            </label>
            <div className="flex gap-2">
              <Input
                id="coupon"
                className="uppercase"
                placeholder="SAVE10"
                value={couponInput}
                onChange={handleCouponChange}
                disabled={Boolean(coupon)}
              />
              {coupon ? (
                <Button
                  variant="secondary"
                  onClick={() => {
                    setCoupon(null);
                    setCouponInput('');
                  }}
                >
                  Remove
                </Button>
              ) : (
                <Button
                  variant="secondary"
                  loading={validatingCoupon}
                  onClick={applyCoupon}
                  disabled={!couponInput.trim()}
                >
                  Apply
                </Button>
              )}
            </div>
            {coupon ? (
              <p className="text-xs text-emerald-700">
                {coupon.code} applied — {formatMoney(coupon.discount, currency)} off
              </p>
            ) : null}
          </div>

          <dl className="mt-4 space-y-1 border-t border-surface-border pt-3 text-sm">
            <div className="flex justify-between">
              <dt className="text-slate-500">Consultation fee</dt>
              <dd className="text-slate-800">{formatMoney(fee, currency)}</dd>
            </div>
            {discount > 0 ? (
              <div className="flex justify-between">
                <dt className="text-slate-500">Discount</dt>
                <dd className="text-emerald-700">−{formatMoney(discount, currency)}</dd>
              </div>
            ) : null}
            <div className="flex justify-between text-base font-semibold">
              <dt className="text-slate-900">Payable</dt>
              <dd className="text-slate-900">{formatMoney(previewPayable, currency)}</dd>
            </div>
          </dl>

          {settings ? (
            <p className="mt-3 text-xs text-slate-500">
              Free cancellation up to {settings.cancellation_window_hours} hours before your
              appointment.
            </p>
          ) : null}

          <Button
            className="mt-4 w-full"
            loading={creating}
            disabled={!selectedSlot}
            onClick={submit}
          >
            Hold slot & continue
          </Button>
          <p className="mt-2 text-center text-xs text-slate-400">
            The slot is held for 10 minutes while you pay.
          </p>
        </Card>
      </div>
    </div>
  );
}
