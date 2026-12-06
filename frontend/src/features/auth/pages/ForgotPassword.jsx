import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Link } from 'react-router-dom';
import AuthCard from '../../../components/AuthCard';
import Button from '../../../components/Button';
import Input from '../../../components/Input';
import { useForgotPasswordMutation } from '../../../api/authApi';
import { forgotPasswordSchema } from '../../../validations/auth';
import { handleApiError } from '../../../utils/errors';

export default function ForgotPassword() {
  const [forgotPassword, { isLoading }] = useForgotPasswordMutation();
  const [sent, setSent] = useState(false);
  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm({
    resolver: zodResolver(forgotPasswordSchema),
    defaultValues: { email: '' },
  });

  const onSubmit = async (values) => {
    try {
      await forgotPassword(values).unwrap();
      setSent(true);
    } catch (error) {
      handleApiError(error?.data ?? error);
    }
  };

  return (
    <AuthCard
      title="Forgot your password?"
      subtitle="We will email you a secure reset link."
      footer={
        <Link to="/login" className="font-medium text-brand-600 hover:underline">
          Back to sign in
        </Link>
      }
    >
      {sent ? (
        <p role="status" className="text-sm text-slate-600">
          If an account exists for that email, a reset link has been sent. Check your inbox and spam folder.
        </p>
      ) : (
        <form className="space-y-4" onSubmit={handleSubmit(onSubmit)} noValidate>
          <Input label="Email" type="email" autoComplete="email" error={errors.email?.message} {...register('email')} />
          <Button type="submit" loading={isLoading} className="w-full">
            Send reset link
          </Button>
        </form>
      )}
    </AuthCard>
  );
}
