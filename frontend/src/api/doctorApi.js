import { api } from './baseQuery';

// Doctor self-service endpoints (plan §9.3/§11).
export const doctorApi = api.injectEndpoints({
  endpoints: (b) => ({
    // ---------- Profile & verification ----------
    getMyDoctorProfile: b.query({
      query: () => '/doctors/me',
      providesTags: ['Doctor'],
    }),
    updateMyDoctorProfile: b.mutation({
      query: (body) => ({ url: '/doctors/me', method: 'PATCH', body }),
      invalidatesTags: ['Doctor', 'DoctorList', 'User'],
    }),
    uploadDoctorDocument: b.mutation({
      // FormData: never set Content-Type manually; fetchBaseQuery adds it.
      query: (formData) => ({ url: '/doctors/me/documents', method: 'POST', body: formData }),
      invalidatesTags: ['Doctor'],
    }),
    submitVerification: b.mutation({
      query: () => ({ url: '/doctors/me/submit', method: 'POST' }),
      invalidatesTags: ['Doctor', 'DoctorList'],
    }),

    // ---------- Weekly availability ----------
    getMyAvailability: b.query({
      query: () => '/doctors/me/availability',
      providesTags: ['Schedule'],
    }),
    createAvailability: b.mutation({
      query: (body) => ({ url: '/doctors/me/availability', method: 'POST', body }),
      invalidatesTags: ['Schedule', 'Slot'],
    }),
    updateAvailability: b.mutation({
      query: ({ id, ...body }) => ({
        url: `/doctors/me/availability/${id}`,
        method: 'PATCH',
        body,
      }),
      invalidatesTags: ['Schedule', 'Slot'],
    }),
    deleteAvailability: b.mutation({
      query: (id) => ({ url: `/doctors/me/availability/${id}`, method: 'DELETE' }),
      invalidatesTags: ['Schedule', 'Slot'],
    }),

    // ---------- Leaves ----------
    listLeaves: b.query({
      query: () => '/doctors/me/leaves',
      providesTags: ['Schedule'],
    }),
    createLeave: b.mutation({
      query: (body) => ({ url: '/doctors/me/leaves', method: 'POST', body }),
      invalidatesTags: ['Schedule', 'Slot'],
    }),
    deleteLeave: b.mutation({
      query: (id) => ({ url: `/doctors/me/leaves/${id}`, method: 'DELETE' }),
      invalidatesTags: ['Schedule', 'Slot'],
    }),

    // ---------- Blocked slots ----------
    listBlockedSlots: b.query({
      query: (params = {}) => ({ url: '/doctors/me/blocked-slots', params }),
      providesTags: ['Schedule'],
    }),
    createBlockedSlot: b.mutation({
      query: (body) => ({ url: '/doctors/me/blocked-slots', method: 'POST', body }),
      invalidatesTags: ['Schedule', 'Slot'],
    }),
    deleteBlockedSlot: b.mutation({
      query: (id) => ({ url: `/doctors/me/blocked-slots/${id}`, method: 'DELETE' }),
      invalidatesTags: ['Schedule', 'Slot'],
    }),

    // ---------- Dashboard, earnings & transactions ----------
    getDoctorDashboard: b.query({
      query: () => '/doctors/me/dashboard',
      providesTags: ['Dashboard'],
    }),
    getDoctorCharts: b.query({
      query: (range = '7d') => ({ url: '/doctors/me/dashboard/charts', params: { range } }),
      providesTags: ['Dashboard'],
    }),
    getDoctorEarnings: b.query({
      query: () => '/doctors/me/earnings',
      providesTags: ['Earning'],
    }),
    listDoctorTransactions: b.query({
      query: (params = {}) => ({ url: '/doctors/me/transactions', params }),
      providesTags: ['Earning'],
    }),

    // ---------- Reviews ----------
    replyToReview: b.mutation({
      query: ({ id, reply }) => ({
        url: `/reviews/${id}/reply`,
        method: 'POST',
        body: { reply },
      }),
      invalidatesTags: ['Review'],
    }),
  }),
});

export const {
  useGetMyDoctorProfileQuery,
  useUpdateMyDoctorProfileMutation,
  useUploadDoctorDocumentMutation,
  useSubmitVerificationMutation,
  useGetMyAvailabilityQuery,
  useCreateAvailabilityMutation,
  useUpdateAvailabilityMutation,
  useDeleteAvailabilityMutation,
  useListLeavesQuery,
  useCreateLeaveMutation,
  useDeleteLeaveMutation,
  useListBlockedSlotsQuery,
  useCreateBlockedSlotMutation,
  useDeleteBlockedSlotMutation,
  useGetDoctorDashboardQuery,
  useGetDoctorChartsQuery,
  useGetDoctorEarningsQuery,
  useListDoctorTransactionsQuery,
  useReplyToReviewMutation,
} = doctorApi;
