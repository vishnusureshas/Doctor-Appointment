import AppShell from './AppShell';
import { usePermissions } from '../utils/permissions';

const NAV = [
  { to: '/admin', label: 'Dashboard', end: true, permission: 'dashboard.read' },
  { to: '/admin/users', label: 'Users', permission: 'users.read' },
  { to: '/admin/doctors', label: 'Doctors', permission: 'doctors.read' },
  {
    to: '/admin/specializations',
    label: 'Specializations',
    permission: 'specializations.read',
  },
  { to: '/admin/clinics', label: 'Clinics', permission: 'clinics.read' },
  { to: '/admin/appointments', label: 'Appointments', permission: 'appointments.read' },
  { to: '/admin/payments', label: 'Payments', permission: 'payments.read' },
  { to: '/admin/refunds', label: 'Refunds', permission: 'payments.read' },
  { to: '/admin/payouts', label: 'Payouts', permission: 'payouts.read' },
  { to: '/admin/medical-records', label: 'Medical Records', permission: 'medical_records.read' },
  { to: '/admin/reviews', label: 'Reviews', permission: 'reviews.read' },
  { to: '/admin/complaints', label: 'Complaints', permission: 'complaints.read' },
  { to: '/admin/coupons', label: 'Coupons', permission: 'coupons.read' },
  { to: '/admin/reports', label: 'Reports', permission: 'reports.read' },
  { to: '/admin/cms', label: 'CMS', permission: 'cms.read' },
  { to: '/admin/settings', label: 'Settings', permission: 'settings.read' },
  { to: '/admin/admin-users', label: 'Admin Users', permission: 'admins.read' },
  { to: '/admin/audit-logs', label: 'Audit Logs', permission: 'audit_logs.read' },
  { to: '/admin/notifications', label: 'Notifications' },
];

// Admin shell (plan A5.2 - doc A45 tree). Nav items mirror backend RBAC so
// admins only see sections their role can actually use (A49.2).
export default function AdminLayout() {
  const { can } = usePermissions();
  const nav = NAV.filter((item) => can(item.permission));
  return <AppShell title="Admin" nav={nav} />;
}
