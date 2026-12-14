import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useSelector } from 'react-redux';
import toast from 'react-hot-toast';
import Badge from '../../../components/Badge';
import Button from '../../../components/Button';
import Card from '../../../components/Card';
import ErrorState from '../../../components/ErrorState';
import {
  useCreatePaymentOrderMutation,
  useGetPaymentQuery,
  useVerifyPaymentMutation,
} from '../../../api/paymentsApi';
import { useGetPublicSettingsQuery } from '../../../api/settingsApi';
import { useAppDispatch } from '../../../app/hooks';
import { clearBooking } from '../bookingSlice';
import useHoldCountdown from '../useHoldCountdown';
import { handleApiError } from '../../../utils/errors';
import { unwrap } from '../../../utils/envelope';
import { formatMoney } from '../../../utils/format';

let razorpayPromise = null;

function loadRazorpay() {
  if (window.Razorpay) return Promise.resolve();
  if (!razorpayPromise) {
    razorpayPromise = new Promise((resolve, reject) => {
      const script = document.createElement('script');
      script.src = 'https://checkout.razorpay.com/v1/checkout.js';
      script.async = true;
      script.onload = resolve;
      script.onerror = () => {
        razorpayPromise = null;
        reject(new Error('Unable to load the payment gateway.'));
      };
      document.body.appendChild(script);
    });
  }
  return razorpayPromise;
}

const STATUS_TONE = {
  CREATED: 'amber',
  PENDING: 'amber',
  SUCCESS: 'green',
  FAILED: 'red',
  REFUNDED: 'slate',
};

export default function Payment() {
  const { paymentId } = useParams();
  const navigate = useNavigate();
  const dispatch = useAppDispatch();
  const user = useSelector((state) => state.auth.user);
  const booking = useSelector((state) => state.booking);
  const [starting, setStarting] = useState(false);

  const {
    data: paymentResponse,
    isLoading,
    error,
    refetch,
  } = useGetPaymentQuery(paymentId, {
    pollingInterval: 5000,
  });
  const { data: settingsResponse } = useGetPublicSettingsQuery();
  const [createOrder] = useCreatePaymentOrderMutation();
  const [verifyPayment] = useVerifyPaymentMutation();

  const payment = unwrap(paymentResponse);
  const settings = unwrap(settingsResponse);

  const fallbackExpiry =
    payment?.createdAt != null
      ? new Date(new Date(payment.createdAt).getTime() + 10 * 60 * 1000).toISOString()
      : null;
  const holdExpiresAt =
    booking.paymentId === paymentId && booking.holdExpiresAt
      ? booking.holdExpiresAt
      : fallbackExpiry;
  const countdown = useHoldCountdown(holdExpiresAt);

  useEffect(() => {
    if (payment?.status === 'SUCCESS' && payment.appointmentId) {
      dispatch(clearBooking());
      navigate(`/patient/booking-success/${payment.appointmentId}`, {
        replace: true,
        state: { doctorId: booking.doctorId },
      });
    }
  }, [payment, dispatch, navigate, booking.doctorId]);

  const finish = async (payload) => {
    const response = await verifyPayment(payload).unwrap();
    const result = unwrap(response);
    const doctorId = booking.doctorId;
    dispatch(clearBooking());
    toast.success('Payment confirmed');
    navigate(`/patient/booking-success/${result.appointmentId}`, {
      replace: true,
      state: { doctorId },
    });
  };

  const openGateway = async (order) => {
    await loadRazorpay();
    if (!window.Razorpay) throw new Error('Payment gateway is unavailable.');
    const checkout = new window.Razorpay({
      key: order.keyId,
      order_id: order.orderId,
      amount: order.amount,
      currency: order.currency,
      name: 'Doctor Appointment',
      description: 'Consultation payment',
      prefill: {
        email: user?.email ?? '',
        contact: user?.phone ?? '',
      },
      theme: { color: '#2563eb' },
      handler: (response) => {
        finish({
          paymentId,
          txnId: response.razorpay_payment_id,
          signature: response.razorpay_signature,
        }).catch((e) => handleApiError(e?.data ?? e));
      },
      modal: {
        ondismiss: () => refetch(),
      },
    });
    checkout.open();
  };

  const pay = async () => {
    setStarting(true);
    try {
      const response = await createOrder(paymentId).unwrap();
      const order = unwrap(response);
      // Fully discounted booking: the backend confirmed it without a gateway.
      if (order?.appointmentId) {
        const doctorId = booking.doctorId;
        dispatch(clearBooking());
        toast.success('Booking confirmed');
        navigate(`/patient/booking-success/${order.appointmentId}`, {
          replace: true,
          state: { doctorId },
        });
        return;
      }
      if (order?.mode === 'test_sandbox' || order?.sandbox) {
        if (!order.sandbox?.txnId || !order.sandbox?.signature) {
          throw new Error('Sandbox payment details are missing.');
        }
        await finish({
          paymentId,
          txnId: order.sandbox.txnId,
          signature: order.sandbox.signature,
        });
        return;
      }
      await openGateway(order);
    } catch (e) {
      handleApiError(e?.data ?? e);
    } finally {
      setStarting(false);
    }
  };

  const simulateFailure = async () => {
    setStarting(true);
    try {
      await createOrder(paymentId).unwrap();
      await verifyPayment({
        paymentId,
        txnId: `sandbox_failed_${Date.now()}`,
        signature: 'invalid',
      }).unwrap();
    } catch (e) {
      handleApiError(e?.data ?? e);
      refetch();
    } finally {
      setStarting(false);
    }
  };

  if (isLoading) return <p className="text-sm text-slate-500">Loading payment…</p>;

  if (error || !payment) {
    return (
      <ErrorState
        message={error?.data?.message ?? 'Unable to load this payment.'}
        onRetry={refetch}
      />
    );
  }

  const isFinal = payment.status === 'SUCCESS';
  const expired = countdown.expired && !isFinal;
  const canPay = !isFinal && !expired;

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <div>
        <p className="text-xs font-medium uppercase tracking-wide text-brand-600">Payment</p>
        <h1 className="mt-1 text-xl font-semibold text-slate-900">Complete your booking</h1>
        <p className="mt-1 text-sm text-slate-500">
          Your slot is reserved while the payment is being completed.
        </p>
      </div>

      <Card className="p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-sm text-slate-500">Amount payable</p>
            <p className="text-2xl font-semibold text-slate-900">
              {formatMoney(payment.amount, payment.currency)}
            </p>
          </div>
          <Badge tone={STATUS_TONE[payment.status] ?? 'slate'}>{payment.status}</Badge>
        </div>

        <dl className="mt-5 grid gap-3 border-t border-surface-border pt-4 text-sm sm:grid-cols-2">
          <div>
            <dt className="text-slate-400">Payment ID</dt>
            <dd className="break-all text-slate-700">{payment.id}</dd>
          </div>
          <div>
            <dt className="text-slate-400">Order ID</dt>
            <dd className="break-all text-slate-700">{payment.orderId}</dd>
          </div>
          <div>
            <dt className="text-slate-400">Gateway</dt>
            <dd className="capitalize text-slate-700">{payment.gateway}</dd>
          </div>
          <div>
            <dt className="text-slate-400">Hold expires</dt>
            <dd className={expired ? 'font-medium text-red-600' : 'text-slate-700'}>
              {expired ? 'Expired' : countdown.label ?? '—'}
            </dd>
          </div>
        </dl>

        {settings?.payment_mode === 'test_sandbox' ? (
          <p className="mt-4 rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">
            Test sandbox mode — no real money is charged.
          </p>
        ) : null}

        {isFinal ? (
          <p className="mt-5 rounded-md border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-800">
            Payment confirmed. Taking you to your booking…
          </p>
        ) : expired ? (
          <div className="mt-5 space-y-3">
            <p className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
              The payment window expired and the slot was released.
            </p>
            <Link
              to={booking.doctorId ? `/patient/booking/${booking.doctorId}` : '/doctors'}
              className="inline-flex rounded-md bg-brand-600 px-4 py-2 text-sm font-medium text-white hover:bg-brand-700"
            >
              Pick another slot
            </Link>
          </div>
        ) : (
          <div className="mt-5 space-y-3">
            {payment.status === 'FAILED' ? (
              <p className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
                The last attempt failed. You can retry while the slot is still held.
              </p>
            ) : null}
            <Button className="w-full" loading={starting} onClick={pay} disabled={!canPay}>
              {payment.status === 'FAILED' ? 'Retry payment' : `Pay ${formatMoney(payment.amount, payment.currency)}`}
            </Button>
            {settings?.payment_mode === 'test_sandbox' ? (
              <Button
                variant="secondary"
                className="w-full"
                onClick={simulateFailure}
                disabled={!canPay || starting}
              >
                Simulate failed payment
              </Button>
            ) : null}
          </div>
        )}
      </Card>

      <p className="text-center text-xs text-slate-500">
        Need help? <Link to="/cms/contact" className="text-brand-600 hover:underline">Contact support</Link>
      </p>
    </div>
  );
}
