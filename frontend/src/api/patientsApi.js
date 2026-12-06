import { api } from './baseQuery';

export const patientsApi = api.injectEndpoints({
  endpoints: (b) => ({
    getMyPatientProfile: b.query({
      query: () => '/patients/me',
      providesTags: ['User'],
    }),
    updateMyPatientProfile: b.mutation({
      query: (body) => ({ url: '/patients/me', method: 'PATCH', body }),
      invalidatesTags: ['User'],
    }),
    getPatientDashboard: b.query({
      query: () => '/patients/me/dashboard',
      providesTags: ['Dashboard'],
    }),
  }),
});

export const {
  useGetMyPatientProfileQuery,
  useUpdateMyPatientProfileMutation,
  useGetPatientDashboardQuery,
} = patientsApi;
