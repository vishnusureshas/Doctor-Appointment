import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Link } from 'react-router-dom';
import toast from 'react-hot-toast';
import AuthSplitLayout from '../../../components/AuthSplitLayout';
import Button from '../../../components/Button';
import Icon from '../../../components/icons';
import Input from '../../../components/Input';
import PasswordInput from '../components/PasswordInput';
import { useRegisterDoctorMutation, useRegisterPatientMutation } from '../../../api/authApi';
import { registerSchema } from '../../../validations/auth';
import { handleApiError } from '../../../utils/errors';

const ROLES = [
  { value: 'PATIENT', label: 'Patient', hint: 'Book and manage care', icon: 'user' },
  { value: 'DOCTOR', label: 'Doctor', hint: 'Grow your practice', icon: 'stethoscope' },
];

const PATIENT_POINTS = [
  'Book appointments with verified specialists',
  'Access prescriptions and medical records',
  'Pay securely and manage your bookings',
];

const DOCTOR_POINTS = [
  'Publish your availability and clinics',
  'Manage appointments and patient records',
  'Track earnings, reviews, and payouts',
];

const STRENGTH_LABELS = ['Weak', 'Fair', 'Good', 'Strong'];
const STRENGTH_TONES = ['bg-rose-400', 'bg-amber-400', 'bg-sky-400', 'bg-emerald-400'];

export default function Register() {
  const [role, setRole] = useState('PATIENT');
  const [sentTo, setSentTo] = useState(null);
  const [registerPatient, { isLoading: registeringPatient }] = useRegisterPatientMutation();
  const [registerDoctor, { isLoading: registeringDoctor }] = useRegisterDoctorMutation();
  const {
    register,
    handleSubmit,
    watch,
    setError,
    formState: { errors },
  } = useForm({
    resolver: zodResolver(registerSchema),
    defaultValues: { fullName: '', email: '', password: '', phone: '' },
  });

  const loading = registeringPatient || registeringDoctor;
  const isDoctor = role === 'DOCTOR';
  const passwordValue = watch('password') ?? '';
  const strength = [
    passwordValue.length >= 8,
    passwordValue.length >= 12,
    /[A-Z]/.test(passwordValue) && /[a-z]/.test(passwordValue),
    /[^A-Za-z0-9]/.test(passwordValue),
  ].filter(Boolean).length;

  const onSubmit = async (values) => {
    const payload = {
      fullName: values.fullName,
      email: values.email,
      password: values.password,
      ...(values.phone ? { phone: values.phone } : {}),
    };

    try {
      const mutation = isDoctor ? registerDoctor : registerPatient;
      await mutation(payload).unwrap();
      setSentTo(values.email);
      toast.success('Registration successful');
    } catch (error) {
      handleApiError(error?.data ?? error, {
        setFieldErrors: (field, message) => {
          if (['fullName', 'email', 'password', 'phone'].includes(field)) {
            setError(field, { type: 'server', message });
          }
        },
      });
    }
  };

  if (sentTo) {
    return (
      <AuthSplitLayout
        eyebrow="Almost there"
        title="Check your email"
        subtitle="Your account has been created. One quick step and you are ready to go."
        asideTitle="One quick step to get started."
        asideDescription="Verify your email address to activate your account and unlock your care dashboard."
        asidePoints={[
          'Open the verification link we sent you',
          'Sign in once your email is confirmed',
          isDoctor ? 'Complete your doctor profile for review' : 'Start booking your first appointment',
        ]}
        footer={
          <Link to="/login" className="font-semibold text-brand-600 hover:text-brand-700">
            Back to sign in
          </Link>
        }
      >
        <div className="text-center">
          <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-br from-brand-500 to-accent-500 text-white shadow-lg shadow-brand-500/25">
            <Icon name="mail" className="h-6 w-6" />
          </span>
          <p className="mt-4 text-sm leading-6 text-slate-600">
            We sent a verification link to{' '}
            <span className="font-semibold text-slate-950">{sentTo}</span>.
          </p>
          <div className="mt-5 rounded-2xl border border-brand-100 bg-brand-50/70 p-4 text-left">
            <p className="flex items-start gap-2.5 text-xs leading-5 text-slate-600">
              <Icon name="shield" className="mt-0.5 h-4 w-4 shrink-0 text-brand-600" />
              The link expires soon for your security. Check your spam folder if it does not arrive.
            </p>
          </div>
        </div>
      </AuthSplitLayout>
    );
  }

  return (
    <AuthSplitLayout
      eyebrow="Get started"
      title="Create your account"
      subtitle="Choose the account type that fits you and start managing care in minutes."
      asideTitle={isDoctor ? 'Build the practice you want.' : 'Care that fits your life.'}
      asideDescription={
        isDoctor
          ? 'Join a modern care platform built to help you manage availability, bookings, and patient relationships.'
          : 'Find trusted specialists, book on your schedule, and keep your health information in one secure place.'
      }
      asidePoints={isDoctor ? DOCTOR_POINTS : PATIENT_POINTS}
      footer={
        <>
          Already registered?{' '}
          <Link to="/login" className="font-semibold text-brand-600 hover:text-brand-700">
            Sign in
          </Link>
        </>
      }
    >
      <form className="space-y-3" onSubmit={handleSubmit(onSubmit)} noValidate>
        <div className="grid grid-cols-2 gap-2.5" role="group" aria-label="Account type">
          {ROLES.map((option) => {
            const active = role === option.value;
            return (
              <button
                key={option.value}
                type="button"
                aria-pressed={active}
                onClick={() => setRole(option.value)}
                className={`relative flex items-center gap-2.5 rounded-xl border p-2.5 text-left transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/40 focus-visible:ring-offset-2 ${
                  active
                    ? 'border-brand-300 bg-gradient-to-br from-brand-50 to-white shadow-soft ring-1 ring-brand-200'
                    : 'border-slate-200 bg-white text-slate-600 hover:border-slate-300 hover:bg-slate-50'
                }`}
              >
                <span
                  className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${
                    active
                      ? 'bg-gradient-to-br from-brand-500 to-brand-600 text-white shadow-sm shadow-brand-500/25'
                      : 'bg-slate-100 text-slate-500'
                  }`}
                >
                  <Icon name={option.icon} className="h-4 w-4" />
                </span>
                <span className="min-w-0">
                  <span className="block text-sm font-semibold">{option.label}</span>
                  <span className="block truncate text-[10px] text-slate-500">{option.hint}</span>
                </span>
                {active ? (
                  <span className="absolute right-2 top-2 flex h-3.5 w-3.5 items-center justify-center rounded-full bg-brand-600 text-white">
                    <Icon name="check" className="h-2 w-2" />
                  </span>
                ) : null}
              </button>
            );
          })}
        </div>

        {isDoctor ? (
          <div className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-[11px] leading-4 text-amber-800">
            <Icon name="shield" className="mt-0.5 h-3.5 w-3.5 shrink-0" />
            Doctor accounts can receive bookings after an admin verifies the profile.
          </div>
        ) : null}

        <div className="grid gap-3 sm:grid-cols-2">
          <Input
            label="Full name"
            autoComplete="name"
            placeholder="Dr. Alex Morgan"
            leadingIcon={<Icon name="user" className="h-4 w-4" />}
            error={errors.fullName?.message}
            {...register('fullName')}
          />
          <Input
            label="Email address"
            type="email"
            autoComplete="email"
            placeholder="you@example.com"
            leadingIcon={<Icon name="mail" className="h-4 w-4" />}
            error={errors.email?.message}
            {...register('email')}
          />
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <PasswordInput
              label="Password"
              autoComplete="new-password"
              placeholder="At least 8 characters"
              error={errors.password?.message}
              {...register('password')}
            />
            {passwordValue ? (
              <div className="mt-1.5 space-y-1">
                <div className="flex gap-1">
                  {[0, 1, 2, 3].map((index) => (
                    <span
                      key={index}
                      className={`h-1 flex-1 rounded-full transition-colors ${
                        index < strength ? STRENGTH_TONES[strength - 1] : 'bg-slate-200'
                      }`}
                    />
                  ))}
                </div>
                <p className="text-[10px] text-slate-500">
                  Password strength:{' '}
                  <span className="font-semibold text-slate-700">
                    {STRENGTH_LABELS[strength - 1] ?? 'Very weak'}
                  </span>
                </p>
              </div>
            ) : null}
          </div>
          <Input
            label="Phone (optional)"
            type="tel"
            autoComplete="tel"
            placeholder="+91 98765 43210"
            leadingIcon={<Icon name="phone" className="h-4 w-4" />}
            error={errors.phone?.message}
            {...register('phone')}
          />
        </div>

        <Button
          type="submit"
          loading={loading}
          className="group w-full bg-gradient-to-r from-brand-600 to-brand-500 py-2.5 shadow-lg shadow-brand-600/25 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/40 focus-visible:ring-offset-2"
        >
          Create {isDoctor ? 'doctor' : 'patient'} account
          <Icon
            name="arrowRight"
            className="h-4 w-4 transition-transform group-hover:translate-x-0.5"
          />
        </Button>
      </form>
    </AuthSplitLayout>
  );
}
