import { Outlet, ScrollRestoration } from 'react-router-dom';
import { Toaster } from 'react-hot-toast';
import AuthBootstrapper from './AuthBootstrapper';
import RouteTransitionLoader from './RouteTransitionLoader';
import MaintenanceBanner from '../components/MaintenanceBanner';

// Root shell: restores the session once on boot (plan §7.1) and hosts the
// global toast layer used by utils/errors.js (plan §8.2).
export default function RootLayout() {
  return (
    <>
      <AuthBootstrapper />
      <ScrollRestoration />
      <MaintenanceBanner />
      <RouteTransitionLoader />
      <Outlet />
      <Toaster position="top-right" />
    </>
  );
}
