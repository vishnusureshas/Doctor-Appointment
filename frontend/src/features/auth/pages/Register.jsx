import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Link } from 'react-router-dom';
import toast from 'react-hot-toast';
import AuthCard from '../../../components/AuthCard';
import Button from '../../../components/Button';
import Input from '../../../components/Input';
import { useRegisterDoctorMutation, useRegisterPatientMutation } from '../../../api/authApi';
import { registerSchema } from '../../../validations/auth';
import { handleApiError } from '../../../utils/errors';

const ROLES = [
  { value: 'PATIENT', label: 'Patient' },
  { value: 'DOCTOR', label: 'Doctor' },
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

  const onSubmit = async (values) => {
    const payload = {
      fullName: values.fullName,
      email: values.email,
      password: values.password,
      ...(values.phone ? { phone: values.phone } : {}),
    };

    try {
      const mutation = role === 'DOCTOR' ? registerDoctor : registerPatient;
      await mutation(payload).unwrap();
      setSentTo(values.email);
      toast.success('Registration successful');
    } catch (error) {
      handleApiError(error?.data ?? error);
    }
  };

  if (sentTo) {
    return (
      <AuthCard
        title="Check your email"
        subtitle="Your account has been created."
        footer={
          <Link to="/login" className="font-medium text-brand-600 hover:underline">
            Back to sign in
          </Link>
        }
      >
        <p className="text-sm text-slate-600">
          We sent a verification link to <span className="font-medium text-slate-900">{sentTo}</span>. Verify your
          email to activate your account.
        </p>
      </AuthCard>
    );
  }

  return (
    <AuthCard
      title="Create your account"
      subtitle="Choose the account type that fits you."
      footer={
        <>
          Already registered?{' '}
          <Link to="/login" className="font-medium text-brand-600 hover:underline">
            Sign in
          </Link>
        </>
      }
    >
      <form className="space-y-4" onSubmit={handleSubmit(onSubmit)} noValidate>
        <div className="grid grid-cols-2 gap-2" role="group" aria-label="Account type">
          {ROLES.map((option) => (
            <button
              key={option.value}
              type="button"
              aria-pressed={role === option.value}
              onClick={() => setRole(option.value)}
              className={`rounded-md border px-3 py-2 text-sm font-medium transition ${
                role === option.value
                  ? 'border-brand-500 bg-brand-50 text-brand-700'
                  : 'border-surface-border bg-white text-slate-600 hover:bg-surface-muted'
              }`}
            >
              {option.label}
            </button>
          ))}
        </div>

        {role === 'DOCTOR' ? (
          <p className="rounded-md bg-surface-muted px-3 py-2 text-xs text-slate-500">
            Doctor accounts can receive bookings after an admin verifies the profile.
          </p>
        ) : null}

        <Input label="Full name" autoComplete="name" error={errors.fullName?.message} {...register('fullName')} />
        <Input label="Email" type="email" autoComplete="email" error={errors.email?.message} {...register('email')} />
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

        <Button type="submit" loading={loading} className="w-full">
          Create {role === 'DOCTOR' ? 'doctor' : 'patient'} account
        </Button>
      </form>
    </AuthCard>
  );
}
