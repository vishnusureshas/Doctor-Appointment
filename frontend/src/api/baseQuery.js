import { createApi, fetchBaseQuery } from '@reduxjs/toolkit/query/react';
import { setAccessToken, clearSession } from '../features/auth/authSlice';
import { clearSessionHint } from '../utils/sessionHint';

const rawBase = fetchBaseQuery({
  baseUrl: import.meta.env.VITE_API_URL,
  credentials: 'include', // refresh_token httpOnly cookie (backend §13)
  prepareHeaders: (headers, { getState }) => {
    const token = getState().auth.accessToken; // memory-only (§111)
    if (token) headers.set('Authorization', `Bearer ${token}`);
    return headers;
  },
});

// Single-flight refresh: concurrent 401s share ONE POST /auth/refresh, then
// each original request retries (plan §7/§15 "single-flight refresh").
let refreshPromise = null;
const runRefresh = (api, extraOptions) => {
  if (!refreshPromise) {
    refreshPromise = rawBase({ url: '/auth/refresh', method: 'POST' }, api, extraOptions).finally(
      () => {
        refreshPromise = null;
      },
    );
  }
  return refreshPromise;
};

const isRefreshRequest = (args) => {
  const url = typeof args === 'string' ? args : args?.url ?? '';
  return url.includes('/auth/refresh');
};

const baseQueryWithReauth = async (args, api, extraOptions) => {
  // Capture the session generation before the request. A login/logout that
  // happens while this request is in flight must not be undone by its stale
  // refresh result (this was logging fresh logins back out).
  const epoch = api.getState().auth.sessionEpoch;
  let result = await rawBase(args, api, extraOptions);

  if (result.error?.status === 401 && !isRefreshRequest(args)) {
    const refresh = await runRefresh(api, extraOptions);

    if (refresh.data?.success && refresh.data?.data?.accessToken) {
      // A newer session exists: never overwrite its token with this stale one.
      if (api.getState().auth.sessionEpoch !== epoch) return result;
      // Keep the current status: bootstrapping stays 'booting' until
      // /users/me hydrates the user, and authenticated sessions keep their user.
      api.dispatch(setAccessToken(refresh.data.data.accessToken));
      result = await rawBase(args, api, extraOptions);
    } else if (api.getState().auth.sessionEpoch === epoch) {
      if (refresh.error?.status === 401) clearSessionHint();
      api.dispatch(clearSession());
    }
  }
  return result;
};

// Core RTK Query api (plan §6.2): domain files inject endpoints into it.
export const api = createApi({
  reducerPath: 'api',
  baseQuery: baseQueryWithReauth,
  tagTypes: [
    'Doctor',
    'DoctorList',
    'Slot',
    'Appointment',
    'Payment',
    'Refund',
    'Prescription',
    'Record',
    'Review',
    'Complaint',
    'Notification',
    'Schedule',
    'Earning',
    'User',
    'AdminUser',
    'Coupon',
    'Specialization',
    'Clinic',
    'Report',
    'Cms',
    'Settings',
    'Audit',
    'Dashboard',
  ],
  endpoints: () => ({}),
});
