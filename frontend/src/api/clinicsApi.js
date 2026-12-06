import { api } from './baseQuery';

// Multiple clinics / locations — backend §53.
// Public directory, doctor self-service, and admin management all share the
// 'Clinic' tag so any mutation refreshes the affected lists.
export const clinicsApi = api.injectEndpoints({
  endpoints: (b) => ({
    // ---------- Public ----------
    listClinics: b.query({
      query: () => '/clinics',
      providesTags: (result) => [
        'Clinic',
        ...(result?.data ?? []).map((clinic) => ({ type: 'Clinic', id: clinic.id })),
      ],
    }),
    getClinic: b.query({
      query: (id) => `/clinics/${id}`,
      providesTags: (_result, _error, id) => [{ type: 'Clinic', id }],
    }),

    // ---------- Doctor self-service ----------
    listMyClinics: b.query({
      query: () => '/doctors/me/clinics',
      providesTags: ['Clinic', 'Doctor'],
    }),
    assignMyClinic: b.mutation({
      query: (body) => ({ url: '/doctors/me/clinics', method: 'POST', body }),
      invalidatesTags: ['Clinic', 'Doctor', 'Schedule', 'Slot'],
    }),
    unassignMyClinic: b.mutation({
      query: (clinicId) => ({ url: `/doctors/me/clinics/${clinicId}`, method: 'DELETE' }),
      invalidatesTags: ['Clinic', 'Doctor', 'Schedule', 'Slot'],
    }),
    listMyClinicSchedules: b.query({
      query: (params = {}) => ({ url: '/doctors/me/clinic-schedules', params }),
      providesTags: ['Schedule', 'Clinic'],
    }),
    createMyClinicSchedule: b.mutation({
      query: (body) => ({ url: '/doctors/me/clinic-schedules', method: 'POST', body }),
      invalidatesTags: ['Schedule', 'Clinic', 'Slot'],
    }),
    updateMyClinicSchedule: b.mutation({
      query: ({ id, ...body }) => ({
        url: `/doctors/me/clinic-schedules/${id}`,
        method: 'PATCH',
        body,
      }),
      invalidatesTags: ['Schedule', 'Clinic', 'Slot'],
    }),
    deleteMyClinicSchedule: b.mutation({
      query: (id) => ({ url: `/doctors/me/clinic-schedules/${id}`, method: 'DELETE' }),
      invalidatesTags: ['Schedule', 'Clinic', 'Slot'],
    }),

    // ---------- Admin (clinics.read / clinics.write) ----------
    adminListClinics: b.query({
      query: () => '/admin/clinics',
      providesTags: (result) => [
        'Clinic',
        ...(result?.data ?? []).map((clinic) => ({ type: 'Clinic', id: clinic.id })),
      ],
    }),
    adminCreateClinic: b.mutation({
      query: (body) => ({ url: '/admin/clinics', method: 'POST', body }),
      invalidatesTags: ['Clinic', 'Audit'],
    }),
    adminUpdateClinic: b.mutation({
      query: ({ id, ...body }) => ({ url: `/admin/clinics/${id}`, method: 'PATCH', body }),
      invalidatesTags: (_result, _error, { id }) => [
        { type: 'Clinic', id },
        'Clinic',
        'Audit',
      ],
    }),
    adminDeactivateClinic: b.mutation({
      query: (id) => ({ url: `/admin/clinics/${id}`, method: 'DELETE' }),
      invalidatesTags: (_result, _error, id) => [
        { type: 'Clinic', id },
        'Clinic',
        'DoctorList',
        'Audit',
        'Slot',
      ],
    }),
    adminAssignClinicDoctor: b.mutation({
      query: ({ clinicId, doctorId }) => ({
        url: `/admin/clinics/${clinicId}/doctors`,
        method: 'POST',
        body: { doctorId },
      }),
      invalidatesTags: (_result, _error, { clinicId }) => [
        { type: 'Clinic', id: clinicId },
        'Clinic',
        'Doctor',
        'DoctorList',
        'Slot',
        'Audit',
      ],
    }),
    adminUnassignClinicDoctor: b.mutation({
      query: ({ clinicId, doctorId }) => ({
        url: `/admin/clinics/${clinicId}/doctors/${doctorId}`,
        method: 'DELETE',
      }),
      invalidatesTags: (_result, _error, { clinicId }) => [
        { type: 'Clinic', id: clinicId },
        'Clinic',
        'Doctor',
        'DoctorList',
        'Slot',
        'Audit',
      ],
    }),
  }),
});

export const {
  useListClinicsQuery,
  useGetClinicQuery,
  useListMyClinicsQuery,
  useAssignMyClinicMutation,
  useUnassignMyClinicMutation,
  useListMyClinicSchedulesQuery,
  useCreateMyClinicScheduleMutation,
  useUpdateMyClinicScheduleMutation,
  useDeleteMyClinicScheduleMutation,
  useAdminListClinicsQuery,
  useAdminCreateClinicMutation,
  useAdminUpdateClinicMutation,
  useAdminDeactivateClinicMutation,
  useAdminAssignClinicDoctorMutation,
  useAdminUnassignClinicDoctorMutation,
} = clinicsApi;
