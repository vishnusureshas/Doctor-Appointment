import { useSelector } from 'react-redux';
import { Navigate, Outlet, useLocation } from 'react-router-dom';
import FullPageLoader from '../components/FullPageLoader';

// Route guard (plan §5.1): booting -> loader, guest -> /login (remember
// origin), wrong role -> /403. Role gating only shapes UI — the backend
// re-checks every permission (§111).
export default function RequireAuth({ roles }) {
  const status = useSelector((s) => s.auth.status);
  const user = useSelector((s) => s.auth.user);
  const location = useLocation();

  if (status === 'booting') return <FullPageLoader />;
  if (status !== 'authenticated' || !user) {
    return <Navigate to="/login" state={{ from: location }} replace />;
  }
  if (roles && !roles.includes(user.role)) return <Navigate to="/403" replace />;
  return <Outlet />;
}
