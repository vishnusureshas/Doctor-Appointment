import AppShell from './AppShell';

const NAV = [
  { to: '/doctor', label: 'Dashboard', end: true },
  { to: '/doctor/appointments', label: 'Appointments' },
  { to: '/doctor/availability', label: 'Availability' },
  { to: '/doctor/clinics', label: 'Clinics' },
  { to: '/doctor/leaves', label: 'Leaves' },
  { to: '/doctor/blocked-slots', label: 'Blocked Slots' },
  { to: '/doctor/consultation', label: 'Consultation' },
  { to: '/doctor/prescriptions', label: 'Prescriptions' },
  { to: '/doctor/patients', label: 'Patients' },
  { to: '/doctor/earnings', label: 'Earnings' },
  { to: '/doctor/reviews', label: 'Reviews' },
  { to: '/doctor/verification', label: 'Verification' },
  { to: '/doctor/profile', label: 'Profile' },
  { to: '/doctor/notifications', label: 'Notifications' },
  { to: '/doctor/settings', label: 'Settings' },
];

// Doctor shell (plan §5.2 — doc §44 page tree).
export default function DoctorLayout() {
  return <AppShell title="Doctor" nav={NAV} />;
}
