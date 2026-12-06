import AppShell from './AppShell';

const NAV = [
  { to: '/patient', label: 'Dashboard', end: true },
  { to: '/patient/booking', label: 'Book Appointment' },
  { to: '/patient/appointments', label: 'My Appointments' },
  { to: '/patient/records', label: 'Medical Records' },
  { to: '/patient/prescriptions', label: 'Prescriptions' },
  { to: '/patient/complaints', label: 'Complaints' },
  { to: '/patient/notifications', label: 'Notifications' },
  { to: '/patient/profile', label: 'Profile & Settings' },
];

// Patient shell (plan §5.2 — doc §43 page tree).
export default function PatientLayout() {
  return <AppShell title="Patient" nav={NAV} />;
}
