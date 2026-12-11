import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Link } from 'react-router-dom';
import toast from 'react-hot-toast';
import AuthSplitLayout from '../../../components/AuthSplitLayout';
import Button from '../../../components/Button';
import Icon from '../../../components/icons';
import Input from '../../../components/Input';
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

export default function Register() {
  const [role, setRole] = useState('PATIENT');
  const [sentTo, setSentTo] = useState(null);
  const [registerPatient, { isLoading: registeringPatient }] = useRegisterPatientMutation();
  const [registerDoctor, { isLoading: registeringDoctor }] = useRegisterDoctorMutation();
  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm({
    resolver: zodResolver(registerSchema),
    defaultValues: { fullName: '', email: '', password: '', phone: '' },
  });

  const loading = registeringPatient || registeringDoctor;
  const isDoctor = role === 'DOCTOR';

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
      handleApiError(error?.data ?? error);
    }
  };

  if (sentTo) {
    return (
      <AuthSplitLayout
        eyebrow="Almost there"
        title="Check your email"
        subtitle="Your account has been created."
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
        <div className="rounded-2xl border border-brand-100 bg-brand-50/70 p-5">
          <div className="flex items-start gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-white text-brand-600 shadow-sm">
              <Icon name="mail" className="h-5 w-5" />
            </span>
            <p className="text-sm leading-6 text-slate-600">
              We sent a verification link to{' '}
              <span className="font-semibold text-slate-950">{sentTo}</span>. Verify your email to activate your
              account.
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
      <form className="space-y-4" onSubmit={handleSubmit(onSubmit)} noValidate>
        <div className="grid grid-cols-2 gap-2.5" role="group" aria-label="Account type">
          {ROLES.map((option) => {
            const active = role === option.value;
            return (
              <button
                key={option.value}
                type="button"
                aria-pressed={active}
                onClick={() => setRole(option.value)}
                className={`flex items-center gap-2.5 rounded-2xl border p-2.5 text-left transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/40 focus-visible:ring-offset-2 ${
                  active
                    ? 'border-brand-300 bg-brand-50/80 text-brand-900 shadow-sm'
                    : 'border-slate-200 bg-white text-slate-600 hover:border-slate-300 hover:bg-slate-50'
                }`}
              >
                <span
                  className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${
                    active ? 'bg-brand-100 text-brand-700' : 'bg-slate-100 text-slate-500'
                  }`}
                >
                  <Icon name={option.icon} className="h-4 w-4" />
                </span>
                <span className="min-w-0">
                  <span className="block text-sm font-semibold">{option.label}</span>
                  <span className="block truncate text-[11px] text-slate-500">{option.hint}</span>
                </span>
              </button>
            );
          })}
        </div>

        {isDoctor ? (
          <div className="flex items-start gap-2.5 rounded-2xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs leading-5 text-amber-800">
            <Icon name="shield" className="mt-0.5 h-4 w-4 shrink-0" />
            Doctor accounts can receive bookings after an admin verifies the profile.
          </div>
        ) : null}

        <Input label="Full name" autoComplete="name" error={errors.fullName?.message} {...register('fullName')} />
        <Input label="Email" type="email" autoComplete="email" error={errors.email?.message} {...register('email')} />

        <div className="grid gap-3 sm:grid-cols-2">
          <Input
            label="Password"
            type="password"
            autoComplete="new-password"
            hint="At least 8 characters"
            error={errors.password?.message}
            {...register('password')}
          />
          <Input
            label="Phone (optional)"
            type="tel"
            autoComplete="tel"
            error={errors.phone?.message}
            {...register('phone')}
          />
        </div>

        <Button type="submit" loading={loading} className="w-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/40 focus-visible:ring-offset-2">
          Create {isDoctor ? 'doctor' : 'patient'} account
        </Button>
      </form>
    </AuthSplitLayout>
  );
}
