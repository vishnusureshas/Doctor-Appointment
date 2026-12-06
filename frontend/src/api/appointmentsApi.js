import { api } from './baseQuery';

export const appointmentsApi = api.injectEndpoints({
  endpoints: (b) => ({
    createAppointment: b.mutation({
      query: (body) => ({ url: '/appointments', method: 'POST', body }),
      invalidatesTags: ['Appointment', 'Slot'],
    }),
    listAppointments: b.query({
      query: (params = {}) => ({ url: '/appointments', params }),
      providesTags: (result) => [
        { type: 'Appointment', id: 'LIST' },
        ...(result?.data ?? []).map((item) => ({ type: 'Appointment', id: item.id })),
      ],
    }),
    getAppointment: b.query({
      query: (id) => `/appointments/${id}`,
      providesTags: (_result, _error, id) => [{ type: 'Appointment', id }],
    }),
    cancelAppointment: b.mutation({
      query: ({ id, reason }) => ({
        url: `/appointments/${id}/cancel`,
        method: 'POST',
        body: { reason },
      }),
      invalidatesTags: (_result, _error, { id }) => [
        { type: 'Appointment', id },
        { type: 'Appointment', id: 'LIST' },
        'Slot',
      ],
    }),
    rescheduleAppointment: b.mutation({
      query: ({ id, appointmentDate, startTime }) => ({
        url: `/appointments/${id}/reschedule`,
        method: 'POST',
        body: { appointmentDate, startTime },
      }),
      invalidatesTags: ['Appointment', 'Slot'],
    }),
    joinAppointment: b.query({
      query: (id) => `/appointments/${id}/join`,
      providesTags: (_result, _error, id) => [{ type: 'Appointment', id: `${id}:join` }],
    }),
    createAppointmentSession: b.mutation({
      query: (id) => ({ url: `/appointments/${id}/session`, method: 'POST' }),
      invalidatesTags: (_result, _error, id) => [{ type: 'Appointment', id }],
    }),
    completeAppointment: b.mutation({
      query: ({ id, notes }) => ({
        url: `/appointments/${id}/complete`,
        method: 'POST',
        body: { notes },
      }),
      invalidatesTags: (_result, _error, { id }) => [
        { type: 'Appointment', id },
        { type: 'Appointment', id: 'LIST' },
        'Dashboard',
        'Earning',
      ],
    }),
    markAppointmentNoShow: b.mutation({
      query: (id) => ({ url: `/appointments/${id}/no-show`, method: 'POST' }),
      invalidatesTags: (_result, _error, id) => [
        { type: 'Appointment', id },
        { type: 'Appointment', id: 'LIST' },
        'Dashboard',
      ],
    }),
  }),
});

export const {
  useCreateAppointmentMutation,
  useListAppointmentsQuery,
  useGetAppointmentQuery,
  useCancelAppointmentMutation,
  useRescheduleAppointmentMutation,
  useJoinAppointmentQuery,
  useLazyJoinAppointmentQuery,
  useCreateAppointmentSessionMutation,
  useCompleteAppointmentMutation,
  useMarkAppointmentNoShowMutation,
} = appointmentsApi;
