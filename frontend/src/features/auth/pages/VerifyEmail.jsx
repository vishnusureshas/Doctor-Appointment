import { useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import toast from 'react-hot-toast';
import AuthCard from '../../../components/AuthCard';
import Button from '../../../components/Button';
import { useVerifyEmailMutation } from '../../../api/authApi';
import { handleApiError } from '../../../utils/errors';

export default function VerifyEmail() {
  const [searchParams] = useSearchParams();
  const token = searchParams.get('token') ?? '';
  const [verifyEmail] = useVerifyEmailMutation();
  const [state, setState] = useState(token ? 'verifying' : 'missing');
  const started = useRef(false);

  useEffect(() => {
    if (!token || started.current) return;
    started.current = true;
    verifyEmail({ token })
      .unwrap()
      .then(() => {
        setState('success');
        toast.success('Email verified');
      })
      .catch((error) => {
        handleApiError(error?.data ?? error);
        setState('error');
      });
  }, [token, verifyEmail]);

  const retry = async () => {
    setState('verifying');
    try {
      await verifyEmail({ token }).unwrap();
      setState('success');
      toast.success('Email verified');
    } catch (error) {
      handleApiError(error?.data ?? error);
      setState('error');
    }
  };

  const loginLink = (
    <Link to="/login" className="font-medium text-brand-600 hover:underline">
      Continue to sign in
    </Link>
  );

  if (state === 'missing') {
    return (
      <AuthCard title="Invalid verification link" footer={loginLink}>
        <p role="alert" className="text-sm text-slate-600">
          This email verification link is missing its token. Open the link from your email again.
        </p>
      </AuthCard>
    );
  }

  if (state === 'success') {
    return (
      <AuthCard title="Email verified" footer={loginLink}>
        <p role="status" className="text-sm text-slate-600">
          Your email address is verified and your account is active.
        </p>
      </AuthCard>
    );
  }

  if (state === 'error') {
    return (
      <AuthCard title="Verification failed" footer={loginLink}>
        <div className="space-y-3">
          <p role="alert" className="text-sm text-slate-600">
            This link may be expired or already used. You can try again or request a new link.
          </p>
          <Button onClick={retry} variant="secondary" className="w-full">
            Try again
          </Button>
        </div>
      </AuthCard>
    );
  }

  return (
    <AuthCard title="Verifying your email" subtitle="This should only take a moment.">
      <div className="flex items-center justify-center gap-3 py-4" role="status" aria-live="polite">
        <span className="h-5 w-5 animate-spin rounded-full border-2 border-brand-500 border-t-transparent" />
        <span className="text-sm text-slate-600">Verifying…</span>
      </div>
    </AuthCard>
  );
}
