import { createBrowserRouter } from 'react-router-dom';
import RootLayout from './RootLayout';
import PublicLayout from '../layouts/PublicLayout';
import PatientLayout from '../layouts/PatientLayout';
import DoctorLayout from '../layouts/DoctorLayout';
import AdminLayout from '../layouts/AdminLayout';
import RequireAuth from '../guards/RequireAuth';

import Login from '../features/auth/pages/Login';
import Register from '../features/auth/pages/Register';
import ForgotPassword from '../features/auth/pages/ForgotPassword';
import ResetPassword from '../features/auth/pages/ResetPassword';
import VerifyEmail from '../features/auth/pages/VerifyEmail';
import Home from '../features/home/pages/Home';
import DoctorsSearch from '../features/doctors/pages/DoctorsSearch';
import DoctorDetail from '../features/doctors/pages/DoctorDetail';
import ClinicsDirectory from '../features/clinics/pages/ClinicsDirectory';
import ClinicDetail from '../features/clinics/pages/ClinicDetail';
import CmsPage from '../features/cms/pages/CmsPage';
import PatientProfile from '../features/patient/pages/Profile';
import BookAppointment from '../features/booking/pages/BookAppointment';
import Payment from '../features/booking/pages/Payment';
import BookingSuccess from '../features/booking/pages/BookingSuccess';
import PatientDashboard from '../features/patient/pages/Dashboard';
import Appointments from '../features/appointments/pages/Appointments';
import AppointmentDetail from '../features/appointments/pages/AppointmentDetail';
import MedicalRecords from '../features/records/pages/MedicalRecords';
import Prescriptions from '../features/prescriptions/pages/Prescriptions';
import PrescriptionDetail from '../features/prescriptions/pages/PrescriptionDetail';
import Notifications from '../features/notifications/pages/Notifications';
import Complaints from '../features/complaints/pages/Complaints';
import ComplaintDetail from '../features/complaints/pages/ComplaintDetail';
import DoctorDashboard from '../features/doctor/pages/Dashboard';
import DoctorProfile from '../features/doctor/pages/Profile';
import DoctorVerification from '../features/doctor/pages/Verification';
import DoctorAvailability from '../features/doctor/pages/Availability';
import DoctorClinics from '../features/doctor/pages/Clinics';
import DoctorLeaves from '../features/doctor/pages/Leaves';
import DoctorBlockedSlots from '../features/doctor/pages/BlockedSlots';
import DoctorAppointments from '../features/doctor/pages/Appointments';
import DoctorAppointmentDetail from '../features/doctor/pages/AppointmentDetail';
import DoctorConsultations from '../features/doctor/pages/Consultations';
import DoctorConsultationRoom from '../features/doctor/pages/ConsultationRoom';
import DoctorPatients from '../features/doctor/pages/Patients';
import DoctorPrescriptions from '../features/doctor/pages/Prescriptions';
import DoctorEarnings from '../features/doctor/pages/Earnings';
import DoctorReviews from '../features/doctor/pages/Reviews';
import DoctorSettings from '../features/doctor/pages/Settings';
import AdminDashboard from '../features/admin/pages/Dashboard';
import AdminUsers from '../features/admin/pages/Users';
import AdminDoctors from '../features/admin/pages/Doctors';
import AdminSpecializations from '../features/admin/pages/Specializations';
import AdminClinics from '../features/admin/pages/Clinics';
import AdminAppointments from '../features/admin/pages/Appointments';
import AdminPayments from '../features/admin/pages/Payments';
import AdminRefunds from '../features/admin/pages/Refunds';
import AdminPayouts from '../features/admin/pages/Payouts';
import AdminMedicalRecords from '../features/admin/pages/MedicalRecords';
import AdminReviews from '../features/admin/pages/Reviews';
import AdminComplaints from '../features/admin/pages/Complaints';
import AdminCoupons from '../features/admin/pages/Coupons';
import AdminReports from '../features/admin/pages/Reports';
import AdminCms from '../features/admin/pages/Cms';
import AdminSettings from '../features/admin/pages/Settings';
import AdminStaff from '../features/admin/pages/AdminUsers';
import AdminAuditLogs from '../features/admin/pages/AuditLogs';
import Forbidden from '../pages/Forbidden';
import NotFound from '../pages/NotFound';

// Route tree (plan §5.2 — doc §43/§44/§45). Private branches are wrapped in
// RequireAuth with their role list; pages land in phases 2–7 (§18.1).
export const routes = [
  {
    path: '/',
    element: <RootLayout />,
    children: [
      // ---------- AUTH (full-screen split layout) ----------
      { path: 'login', element: <Login /> },
      { path: 'register', element: <Register /> },

      // ---------- PUBLIC (doc §43) ----------
      {
        element: <PublicLayout />,
        children: [
          { index: true, element: <Home /> },
          { path: 'doctors', element: <DoctorsSearch /> },
          { path: 'doctors/:id', element: <DoctorDetail /> },
          { path: 'clinics', element: <ClinicsDirectory /> },
          { path: 'clinics/:id', element: <ClinicDetail /> },
          { path: 'forgot-password', element: <ForgotPassword /> },
          { path: 'reset-password', element: <ResetPassword /> },
          { path: 'verify-email', element: <VerifyEmail /> },
          { path: 'cms/:slug', element: <CmsPage /> },
          { path: '403', element: <Forbidden /> },
          { path: '*', element: <NotFound /> },
        ],
      },

      // ---------- PATIENT (doc §43) ----------
      {
        element: <RequireAuth roles={['PATIENT']} />,
        children: [
          {
            path: 'patient',
            element: <PatientLayout />,
            children: [
              { index: true, element: <PatientDashboard /> },
              { path: 'booking', element: <BookAppointment /> },
              { path: 'booking/:doctorId', element: <BookAppointment /> },
              { path: 'payment/:paymentId', element: <Payment /> },
              { path: 'booking-success/:appointmentId', element: <BookingSuccess /> },
              { path: 'appointments', element: <Appointments /> },
              { path: 'appointments/:id', element: <AppointmentDetail /> },
              { path: 'records', element: <MedicalRecords /> },
              { path: 'prescriptions', element: <Prescriptions /> },
              { path: 'prescriptions/:id', element: <PrescriptionDetail /> },
              { path: 'notifications', element: <Notifications /> },
              { path: 'complaints', element: <Complaints /> },
              { path: 'complaints/:id', element: <ComplaintDetail /> },
              { path: 'profile', element: <PatientProfile /> },
            ],
          },
        ],
      },

      // ---------- DOCTOR (doc §44) ----------
      {
        element: <RequireAuth roles={['DOCTOR']} />,
        children: [
          {
            path: 'doctor',
            element: <DoctorLayout />,
            children: [
              { index: true, element: <DoctorDashboard /> },
              { path: 'profile', element: <DoctorProfile /> },
              { path: 'verification', element: <DoctorVerification /> },
              { path: 'appointments', element: <DoctorAppointments /> },
              { path: 'appointments/:id', element: <DoctorAppointmentDetail /> },
              { path: 'availability', element: <DoctorAvailability /> },
              { path: 'clinics', element: <DoctorClinics /> },
              { path: 'leaves', element: <DoctorLeaves /> },
              { path: 'blocked-slots', element: <DoctorBlockedSlots /> },
              { path: 'patients', element: <DoctorPatients /> },
              { path: 'consultation', element: <DoctorConsultations /> },
              { path: 'consultation/:id', element: <DoctorConsultationRoom /> },
              { path: 'prescriptions', element: <DoctorPrescriptions /> },
              { path: 'earnings', element: <DoctorEarnings /> },
              { path: 'reviews', element: <DoctorReviews /> },
              { path: 'notifications', element: <Notifications /> },
              { path: 'settings', element: <DoctorSettings /> },
            ],
          },
        ],
      },

      // ---------- ADMIN (doc §45) ----------
      {
        element: <RequireAuth roles={['ADMIN', 'SUPER_ADMIN']} />,
        children: [
          {
            path: 'admin',
            element: <AdminLayout />,
            children: [
              { index: true, element: <AdminDashboard /> },
              { path: 'users', element: <AdminUsers /> },
              { path: 'admin-users', element: <AdminStaff /> },
              { path: 'doctors', element: <AdminDoctors /> },
              { path: 'specializations', element: <AdminSpecializations /> },
              { path: 'clinics', element: <AdminClinics /> },
              { path: 'appointments', element: <AdminAppointments /> },
              { path: 'payments', element: <AdminPayments /> },
              { path: 'refunds', element: <AdminRefunds /> },
              { path: 'payouts', element: <AdminPayouts /> },
              { path: 'medical-records', element: <AdminMedicalRecords /> },
              { path: 'reviews', element: <AdminReviews /> },
              { path: 'complaints', element: <AdminComplaints /> },
              { path: 'coupons', element: <AdminCoupons /> },
              { path: 'reports', element: <AdminReports /> },
              { path: 'cms', element: <AdminCms /> },
              { path: 'settings', element: <AdminSettings /> },
              { path: 'audit-logs', element: <AdminAuditLogs /> },
              { path: 'notifications', element: <Notifications /> },
            ],
          },
        ],
      },

    ],
  },
  { path: '*', element: <NotFound /> },
];

export const router = createBrowserRouter(routes);
