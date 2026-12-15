import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import AuthSplitLayout from '../../../components/AuthSplitLayout';
import Button from '../../../components/Button';
import Icon from '../../../components/icons';
import Input from '../../../components/Input';
import LoadingScreen from '../../../components/LoadingScreen';
import PasswordInput from '../components/PasswordInput';
import { useLoginMutation } from '../../../api/authApi';
import { setSession } from '../authSlice';
import { loginSchema } from '../../../validations/auth';
import { handleApiError } from '../../../utils/errors';
import { unwrap } from '../../../utils/envelope';
import { safeRedirect } from '../roleHome';
import { useAppDispatch } from '../../../app/hooks';
import { markSessionHint } from '../../../utils/sessionHint';

const ASIDE_POINTS = [
  'Book verified specialists in minutes',
  'Consult in person, by video, or by phone',
  'Keep prescriptions and records together',
];

export default function Login() {
  const dispatch = useAppDispatch();
  const navigate = useNavigate();
  const location = useLocation();
  const [login, { isLoading }] = useLoginMutation();
  const [blocked, setBlocked] = useState(null);
  const [signingIn, setSigningIn] = useState(false);
  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm({
    resolver: zodResolver(loginSchema),
    defaultValues: { email: '', password: '' },
  });

  const onSubmit = async (values) => {
    setBlocked(null);
    setSigningIn(true);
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
      setSigningIn(false);
      const payload = error?.data ?? error;
      if (payload?.code === 'ACCOUNT_SUSPENDED') setBlocked('suspended');
      else if (payload?.code === 'ACCOUNT_INACTIVE') setBlocked('inactive');
      handleApiError(payload);
    }
  };

  return (
    <>
      {signingIn ? (
        <LoadingScreen
          title="Signing you in"
          subtitle="Verifying your credentials and preparing your workspace."
        />
      ) : null}
      <AuthSplitLayout
        eyebrow="Patient and doctor portal"
        title="Welcome back"
        subtitle="Sign in to manage appointments, consultations, and your health records."
        asideTitle="Your care, all in one place."
        asideDescription="Pick up where you left off and keep every appointment, prescription, and conversation within reach."
        asidePoints={ASIDE_POINTS}
        footer={
          <>
            New here?{' '}
            <Link to="/register" className="font-semibold text-brand-600 hover:text-brand-700">
              Create an account
            </Link>
          </>
        }
      >
        <form className="space-y-4" onSubmit={handleSubmit(onSubmit)} noValidate>
          {blocked ? (
            <div
              role="alert"
              className="rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
            >
              {blocked === 'inactive'
                ? 'This account is inactive. Contact support for help.'
                : 'This account is suspended. Contact support for help.'}
            </div>
          ) : null}

          <Input
            label="Email"
            type="email"
            autoComplete="email"
            placeholder="you@example.com"
            leadingIcon={<Icon name="mail" className="h-4 w-4" />}
            error={errors.email?.message}
            {...register('email')}
          />
          <PasswordInput
            label="Password"
            autoComplete="current-password"
            placeholder="Enter your password"
            error={errors.password?.message}
            {...register('password')}
          />

          <div className="flex items-center justify-between gap-3">
            <span className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-400">
              <Icon name="lock" className="h-3.5 w-3.5" />
              Secure sign in
            </span>
            <Link
              to="/forgot-password"
              className="rounded-full text-sm font-semibold text-brand-600 transition hover:text-brand-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/40 focus-visible:ring-offset-2"
            >
              Forgot password?
            </Link>
          </div>

          <Button
            type="submit"
            loading={isLoading}
            disabled={Boolean(blocked)}
            className="group w-full bg-gradient-to-r from-brand-600 to-brand-500 py-3 shadow-lg shadow-brand-600/25 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/40 focus-visible:ring-offset-2"
          >
            Sign in
            <Icon
              name="arrowRight"
              className="h-4 w-4 transition-transform group-hover:translate-x-0.5"
            />
          </Button>
        </form>
      </AuthSplitLayout>
    </>
  );
}
