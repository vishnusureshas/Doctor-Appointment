import { useSelector } from 'react-redux';

// Capability codes mirror backend middleware/rbac.ts. SUPER_ADMIN receives the
// full permission list from the API, so this is only a fallback for older
// sessions that predate the permissions claim.
export const ADMIN_NAV_PERMISSIONS = {
  '/admin': 'dashboard.read',
  '/admin/users': 'users.read',
  '/admin/doctors': 'doctors.read',
  '/admin/specializations': 'specializations.read',
  '/admin/clinics': 'clinics.read',
  '/admin/appointments': 'appointments.read',
  '/admin/payments': 'payments.read',
  '/admin/refunds': 'payments.read',
  '/admin/payouts': 'payouts.read',
  '/admin/medical-records': 'medical_records.read',
  '/admin/reviews': 'reviews.read',
  '/admin/complaints': 'complaints.read',
  '/admin/coupons': 'coupons.read',
  '/admin/reports': 'reports.read',
  '/admin/cms': 'cms.read',
  '/admin/settings': 'settings.read',
  '/admin/admin-users': 'admins.read',
  '/admin/audit-logs': 'audit_logs.read',
  '/admin/notifications': null,
};

export function usePermissions() {
  const user = useSelector((state) => state.auth.user);
  const permissions = Array.isArray(user?.permissions) ? user.permissions : [];
  const isSuperAdmin = user?.role === 'SUPER_ADMIN';
  return {
    permissions,
    isSuperAdmin,
    can: (code) => !code || isSuperAdmin || permissions.includes(code),
  };
}
