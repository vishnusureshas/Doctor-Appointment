import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import AuthCard from '../../../components/AuthCard';
import Button from '../../../components/Button';
import Input from '../../../components/Input';
import { useLoginMutation } from '../../../api/authApi';
import { setSession } from '../authSlice';
import { loginSchema } from '../../../validations/auth';
import { handleApiError } from '../../../utils/errors';
import { unwrap } from '../../../utils/envelope';
import { safeRedirect } from '../roleHome';
import { useAppDispatch } from '../../../app/hooks';
import { markSessionHint } from '../../../utils/sessionHint';

export default function Login() {
  const dispatch = useAppDispatch();
  const navigate = useNavigate();
  const location = useLocation();
  const [login, { isLoading }] = useLoginMutation();
  const [suspended, setSuspended] = useState(false);
  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm({
    resolver: zodResolver(loginSchema),
    defaultValues: { email: '', password: '' },
  });

  const onSubmit = async (values) => {
    setSuspended(false);
    try {
      const response = await login(values).unwrap();
      const session = unwrap(response);
      dispatch(setSession(session));
      markSessionHint();
      toast.success('Signed in');
      const from = location.state?.from;
      const target = from ? `${from.pathname ?? ''}${from.search ?? ''}${from.hash ?? ''}` : null;
      navigate(safeRedirect(target, session?.user?.role), { replace: true });
    } catch (error) {
      const payload = error?.data ?? error;
      if (payload?.code === 'ACCOUNT_SUSPENDED') setSuspended(true);
      handleApiError(payload);
    }
  };

  return (
    <AuthCard
      title="Welcome back"
      subtitle="Sign in to manage your appointments."
      footer={
        <>
          New here?{' '}
          <Link to="/register" className="font-medium text-brand-600 hover:underline">
            Create an account
          </Link>
        </>
      }
    >
      <form className="space-y-4" onSubmit={handleSubmit(onSubmit)} noValidate>
        {suspended ? (
          <div role="alert" className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
            This account is suspended. Contact support for help.
          </div>
        ) : null}

        <Input label="Email" type="email" autoComplete="email" error={errors.email?.message} {...register('email')} />
        <Input
          label="Password"
          type="password"
          autoComplete="current-password"
          error={errors.password?.message}
          {...register('password')}
        />

        <Button type="submit" loading={isLoading} disabled={suspended} className="w-full">
          Sign in
        </Button>

        <p className="text-center text-sm">
          <Link to="/forgot-password" className="text-brand-600 hover:underline">
            Forgot your password?
          </Link>
        </p>
      </form>
    </AuthCard>
  );
}
