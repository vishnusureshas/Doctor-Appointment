import { api } from './baseQuery';

// Auth endpoints (plan §7/§9.2). Envelope: login -> {accessToken, user},
// refresh -> {accessToken} only (user restored via usersApi.getMe at boot).
export const authApi = api.injectEndpoints({
  endpoints: (b) => ({
    login: b.mutation({
      query: (body) => ({ url: '/auth/login', method: 'POST', body }),
    }),
    registerPatient: b.mutation({
      query: (body) => ({ url: '/auth/register/patient', method: 'POST', body }),
    }),
    registerDoctor: b.mutation({
      query: (body) => ({ url: '/auth/register/doctor', method: 'POST', body }),
    }),
    refreshSession: b.mutation({
      query: () => ({ url: '/auth/refresh', method: 'POST' }),
    }),
    logout: b.mutation({
      query: () => ({ url: '/auth/logout', method: 'POST' }),
    }),
    verifyEmail: b.mutation({
      query: (body) => ({ url: '/auth/verify-email', method: 'POST', body }),
    }),
    forgotPassword: b.mutation({
      query: (body) => ({ url: '/auth/forgot-password', method: 'POST', body }),
    }),
    resetPassword: b.mutation({
      query: (body) => ({ url: '/auth/reset-password', method: 'POST', body }),
    }),
  }),
});

export const {
  useLoginMutation,
  useRegisterPatientMutation,
  useRegisterDoctorMutation,
  useLogoutMutation,
  useVerifyEmailMutation,
  useForgotPasswordMutation,
  useResetPasswordMutation,
} = authApi;
