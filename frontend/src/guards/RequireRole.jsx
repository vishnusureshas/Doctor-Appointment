import { useSelector } from 'react-redux';
import { Navigate, useLocation } from 'react-router-dom';
import FullPageLoader from '../components/FullPageLoader';

// Element-level role check (plan §5.1) for nested routes that need a role
// without re-declaring a branch guard.
export default function RequireRole({ roles, children }) {
  const status = useSelector((s) => s.auth.status);
  const user = useSelector((s) => s.auth.user);
  const location = useLocation();

  if (status === 'booting') return <FullPageLoader />;
  if (status !== 'authenticated' || !user) {
    return <Navigate to="/login" state={{ from: location }} replace />;
  }
  if (!roles.includes(user.role)) return <Navigate to="/403" replace />;
  return children;
}
