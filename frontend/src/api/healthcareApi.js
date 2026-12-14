import { api } from './baseQuery';

export const healthcareApi = api.injectEndpoints({
  endpoints: (b) => ({
    // ---------- Prescriptions (patient read-only) ----------
    listPrescriptions: b.query({
      query: (params = {}) => ({ url: '/prescriptions', params }),
      providesTags: (result) => [
        { type: 'Prescription', id: 'LIST' },
        ...(result?.data ?? []).map((item) => ({ type: 'Prescription', id: item.id })),
      ],
    }),
    getPrescription: b.query({
      query: (id) => `/prescriptions/${id}`,
      providesTags: (_result, _error, id) => [{ type: 'Prescription', id }],
    }),
    createPrescription: b.mutation({
      query: (body) => ({ url: '/prescriptions', method: 'POST', body }),
      invalidatesTags: [
        { type: 'Prescription', id: 'LIST' },
        'Appointment',
        'Dashboard',
      ],
    }),
    updatePrescription: b.mutation({
      query: ({ id, ...body }) => ({
        url: `/prescriptions/${id}`,
        method: 'PATCH',
        body,
      }),
      invalidatesTags: (_result, _error, { id }) => [
        { type: 'Prescription', id },
        { type: 'Prescription', id: 'LIST' },
      ],
    }),
    publishPrescription: b.mutation({
      query: (id) => ({ url: `/prescriptions/${id}/publish`, method: 'POST' }),
      invalidatesTags: (_result, _error, id) => [
        { type: 'Prescription', id },
        { type: 'Prescription', id: 'LIST' },
        'Appointment',
      ],
    }),

    // ---------- Medical records ----------
    listMedicalRecords: b.query({
      query: (params = {}) => ({ url: '/medical-records', params }),
      providesTags: (result) => [
        { type: 'Record', id: 'LIST' },
        ...(result?.data ?? []).map((item) => ({ type: 'Record', id: item.id })),
      ],
    }),
    getMedicalRecord: b.query({
      query: (id) => `/medical-records/${id}`,
      providesTags: (_result, _error, id) => [{ type: 'Record', id }],
    }),
    createMedicalRecord: b.mutation({
      // FormData: never set Content-Type manually; fetchBaseQuery adds the
      // multipart boundary (plan 10.4).
      query: (formData) => ({ url: '/medical-records', method: 'POST', body: formData }),
      invalidatesTags: [{ type: 'Record', id: 'LIST' }],
    }),
    getFileSignedUrl: b.query({
      query: (fileKey) => `/files/${encodeURIComponent(fileKey)}/signed-url`,
      keepUnusedDataFor: 60,
    }),

    // ---------- Complaints ----------
    listComplaints: b.query({
      query: (params = {}) => ({ url: '/complaints', params }),
      providesTags: (result) => [
        { type: 'Complaint', id: 'LIST' },
        ...(result?.data ?? []).map((item) => ({ type: 'Complaint', id: item.id })),
      ],
    }),
    getComplaint: b.query({
      query: (id) => `/complaints/${id}`,
      providesTags: (_result, _error, id) => [{ type: 'Complaint', id }],
    }),
    createComplaint: b.mutation({
      query: (body) => ({ url: '/complaints', method: 'POST', body }),
      invalidatesTags: [{ type: 'Complaint', id: 'LIST' }],
    }),

    // ---------- Reviews ----------
    createReview: b.mutation({
      query: (body) => ({ url: '/reviews', method: 'POST', body }),
      invalidatesTags: (_result, _error, { appointmentId }) => [
        'Review',
        { type: 'Appointment', id: appointmentId },
      ],
    }),

    // ---------- Refunds ----------
    listRefunds: b.query({
      query: (params = {}) => ({ url: '/refunds', params }),
      providesTags: ['Refund'],
    }),
    requestRefund: b.mutation({
      query: (body) => ({ url: '/refunds/request', method: 'POST', body }),
      invalidatesTags: (_result, _error, { appointmentId }) => [
        'Refund',
        { type: 'Appointment', id: appointmentId },
      ],
    }),
  }),
});

export const {
  useListPrescriptionsQuery,
  useGetPrescriptionQuery,
  useListMedicalRecordsQuery,
  useGetMedicalRecordQuery,
  useCreateMedicalRecordMutation,
  useGetFileSignedUrlQuery,
  useLazyGetFileSignedUrlQuery,
  useListComplaintsQuery,
  useGetComplaintQuery,
  useCreateComplaintMutation,
  useCreateReviewMutation,
  useCreatePrescriptionMutation,
  useUpdatePrescriptionMutation,
  usePublishPrescriptionMutation,
  useListRefundsQuery,
  useRequestRefundMutation,
} = healthcareApi;
