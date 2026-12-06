import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Link, useSearchParams } from 'react-router-dom';
import toast from 'react-hot-toast';
import AuthCard from '../../../components/AuthCard';
import Button from '../../../components/Button';
import Input from '../../../components/Input';
import { useResetPasswordMutation } from '../../../api/authApi';
import { resetPasswordSchema } from '../../../validations/auth';
import { handleApiError } from '../../../utils/errors';

export default function ResetPassword() {
  const [searchParams] = useSearchParams();
  const token = searchParams.get('token') ?? '';
  const [resetPassword, { isLoading }] = useResetPasswordMutation();
  const [done, setDone] = useState(false);
  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm({
    resolver: zodResolver(resetPasswordSchema),
    defaultValues: { password: '', confirmPassword: '' },
  });

  const onSubmit = async (values) => {
    try {
      await resetPassword({ token, password: values.password }).unwrap();
      setDone(true);
      toast.success('Password updated');
    } catch (error) {
      handleApiError(error?.data ?? error);
    }
  };

  if (!token) {
    return (
      <AuthCard
        title="Invalid reset link"
        footer={
          <Link to="/forgot-password" className="font-medium text-brand-600 hover:underline">
            Request a new link
          </Link>
        }
      >
        <p role="alert" className="text-sm text-slate-600">
          This password reset link is missing its token. Request a new link to continue.
        </p>
      </AuthCard>
    );
  }

  if (done) {
    return (
      <AuthCard
        title="Password updated"
        footer={
          <Link to="/login" className="font-medium text-brand-600 hover:underline">
            Sign in
          </Link>
        }
      >
        <p role="status" className="text-sm text-slate-600">
          Your password has been changed. You can now sign in with your new password.
        </p>
      </AuthCard>
    );
  }

  return (
    <AuthCard title="Choose a new password" subtitle="Use at least 8 characters.">
      <form className="space-y-4" onSubmit={handleSubmit(onSubmit)} noValidate>
        <Input
          label="New password"
          type="password"
          autoComplete="new-password"
          error={errors.password?.message}
          {...register('password')}
        />
        <Input
          label="Confirm password"
          type="password"
          autoComplete="new-password"
          error={errors.confirmPassword?.message}
          {...register('confirmPassword')}
        />
        <Button type="submit" loading={isLoading} className="w-full">
          Update password
        </Button>
      </form>
    </AuthCard>
  );
}
