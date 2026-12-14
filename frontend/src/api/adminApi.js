import { api } from './baseQuery';

const tags = (...types) => types;

export const adminApi = api.injectEndpoints({
  endpoints: (b) => ({
    getAdminDashboard: b.query({
      query: (params = {}) => ({ url: '/admin/dashboard', params }),
      providesTags: ['Dashboard'],
    }),

    getAdminUsers: b.query({
      query: (params = {}) => ({ url: '/admin/users', params }),
      providesTags: ['AdminUser'],
    }),
    getAdminUser: b.query({
      query: (id) => `/admin/users/${id}`,
      providesTags: (_r, _e, id) => [{ type: 'AdminUser', id }],
    }),
    updateAdminUser: b.mutation({
      query: ({ id, ...body }) => ({ url: `/admin/users/${id}`, method: 'PATCH', body }),
      invalidatesTags: (_r, _e, { id }) => [{ type: 'AdminUser', id }, 'AdminUser'],
    }),
    setAdminUserStatus: b.mutation({
      query: ({ id, action, reason }) => ({
        url: `/admin/users/${id}/${action}`,
        method: 'POST',
        body: reason ? { reason } : {},
      }),
      invalidatesTags: (_r, _e, { id }) => [{ type: 'AdminUser', id }, 'AdminUser', 'Audit'],
    }),
    restoreAdminUser: b.mutation({
      query: (id) => ({ url: `/admin/users/${id}/restore`, method: 'POST' }),
      invalidatesTags: (_r, _e, id) => [{ type: 'AdminUser', id }, 'AdminUser', 'Audit'],
    }),
    deleteAdminUser: b.mutation({
      query: (id) => ({ url: `/admin/users/${id}`, method: 'DELETE' }),
      invalidatesTags: ['AdminUser', 'Audit'],
    }),

    getAdminDoctors: b.query({
      query: (params = {}) => ({ url: '/admin/doctors', params }),
      providesTags: ['DoctorList', 'Doctor'],
    }),
    getPendingAdminDoctors: b.query({
      query: () => '/admin/doctors/pending',
      providesTags: ['DoctorList', 'Doctor'],
    }),
    approveAdminDoctor: b.mutation({
      query: (id) => ({ url: `/admin/doctors/${id}/approve`, method: 'POST' }),
      invalidatesTags: tags('DoctorList', 'Doctor', 'AdminUser', 'Audit'),
    }),
    rejectAdminDoctor: b.mutation({
      query: ({ id, reason }) => ({ url: `/admin/doctors/${id}/reject`, method: 'POST', body: { reason } }),
      invalidatesTags: tags('DoctorList', 'Doctor', 'AdminUser', 'Audit'),
    }),
    suspendAdminDoctor: b.mutation({
      query: (id) => ({ url: `/admin/doctors/${id}/suspend`, method: 'POST' }),
      invalidatesTags: tags('DoctorList', 'Doctor', 'AdminUser', 'Audit'),
    }),

    getAdminSpecializations: b.query({
      query: () => '/admin/specializations',
      providesTags: ['Specialization'],
    }),
    createAdminSpecialization: b.mutation({
      query: (body) => ({ url: '/admin/specializations', method: 'POST', body }),
      invalidatesTags: ['Specialization', 'Audit'],
    }),
    updateAdminSpecialization: b.mutation({
      query: ({ id, ...body }) => ({ url: `/admin/specializations/${id}`, method: 'PATCH', body }),
      invalidatesTags: ['Specialization', 'Audit'],
    }),
    deleteAdminSpecialization: b.mutation({
      query: (id) => ({ url: `/admin/specializations/${id}`, method: 'DELETE' }),
      invalidatesTags: ['Specialization', 'Audit'],
    }),

    getAdminAppointments: b.query({
      query: (params = {}) => ({ url: '/admin/appointments', params }),
      providesTags: ['Appointment'],
    }),
    cancelAdminAppointment: b.mutation({
      query: ({ id, reason }) => ({
        url: `/admin/appointments/${id}/cancel`,
        method: 'POST',
        body: reason ? { reason } : {},
      }),
      invalidatesTags: ['Appointment', 'Audit', 'AdminUser'],
    }),
    rescheduleAdminAppointment: b.mutation({
      query: ({ id, ...body }) => ({
        url: `/admin/appointments/${id}/reschedule`,
        method: 'POST',
        body,
      }),
      invalidatesTags: ['Appointment', 'Slot', 'Audit', 'AdminUser'],
    }),

    getAdminPayments: b.query({
      query: (params = {}) => ({ url: '/admin/payments', params }),
      providesTags: ['Payment'],
    }),
    refundAdminPayment: b.mutation({
      query: ({ id, ...body }) => ({ url: `/admin/payments/${id}/refund`, method: 'POST', body }),
      invalidatesTags: ['Payment', 'Refund', 'Appointment', 'Audit'],
    }),
    getAdminRefunds: b.query({
      query: (params = {}) => ({ url: '/admin/refunds', params }),
      providesTags: ['Refund'],
    }),
    retryAdminRefund: b.mutation({
      query: (id) => ({ url: `/admin/refunds/${id}/retry`, method: 'POST' }),
      invalidatesTags: ['Refund', 'Payment', 'Audit'],
    }),
    getAdminPayouts: b.query({
      query: (params = {}) => ({ url: '/admin/payouts', params }),
      providesTags: ['Earning'],
    }),
    runAdminPayout: b.mutation({
      query: (doctorId) => ({ url: `/admin/payouts/${doctorId}/run`, method: 'POST' }),
      invalidatesTags: ['Earning', 'Doctor', 'Audit'],
    }),
    retryAdminPayout: b.mutation({
      query: (doctorId) => ({ url: `/admin/payouts/${doctorId}/retry`, method: 'POST' }),
      invalidatesTags: ['Earning', 'Doctor', 'Audit'],
    }),
    syncAdminPayout: b.mutation({
      query: (doctorId) => ({ url: `/admin/payouts/${doctorId}/sync`, method: 'POST' }),
      invalidatesTags: ['Earning', 'Doctor', 'Audit'],
    }),

    getAdminMedicalRecords: b.query({
      query: (params = {}) => ({ url: '/admin/medical-records', params }),
      providesTags: ['Record'],
    }),
    getAdminMedicalRecord: b.query({
      query: (id) => `/admin/medical-records/${id}`,
      providesTags: (_result, _error, id) => [{ type: 'Record', id }],
    }),

    getAdminReviews: b.query({
      query: (params = {}) => ({ url: '/admin/reviews', params }),
      providesTags: ['Review'],
    }),
    moderateAdminReview: b.mutation({
      query: ({ id, status }) => ({
        url: `/admin/reviews/${id}/moderate`,
        method: 'POST',
        body: { status },
      }),
      invalidatesTags: ['Review', 'DoctorList', 'Audit'],
    }),

    getAdminComplaints: b.query({
      query: (params = {}) => ({ url: '/admin/complaints', params }),
      providesTags: ['Complaint'],
    }),
    updateAdminComplaint: b.mutation({
      query: ({ id, ...body }) => ({ url: `/admin/complaints/${id}`, method: 'PATCH', body }),
      invalidatesTags: ['Complaint', 'Audit'],
    }),

    getAdminCoupons: b.query({
      query: (params = {}) => ({ url: '/admin/coupons', params }),
      providesTags: ['Coupon'],
    }),
    createAdminCoupon: b.mutation({
      query: (body) => ({ url: '/admin/coupons', method: 'POST', body }),
      invalidatesTags: ['Coupon', 'Audit'],
    }),
    updateAdminCoupon: b.mutation({
      query: ({ id, ...body }) => ({ url: `/admin/coupons/${id}`, method: 'PATCH', body }),
      invalidatesTags: ['Coupon', 'Audit'],
    }),
    deleteAdminCoupon: b.mutation({
      query: (id) => ({ url: `/admin/coupons/${id}`, method: 'DELETE' }),
      invalidatesTags: ['Coupon', 'Audit'],
    }),

    getAdminReports: b.query({
      query: (params = {}) => ({ url: '/admin/reports', params }),
      providesTags: ['Report'],
    }),
    exportAdminReports: b.mutation({
      query: (params = {}) => ({
        url: '/admin/reports/export',
        method: 'POST',
        params,
        responseHandler: async (response) => {
          const type = response.headers.get('content-type') ?? '';
          return type.includes('json') ? response.json() : response.text();
        },
      }),
      invalidatesTags: ['Audit'],
    }),

    getAdminCmsPages: b.query({
      query: () => '/admin/cms',
      providesTags: ['Cms'],
    }),
    createAdminCmsPage: b.mutation({
      query: (body) => ({ url: '/admin/cms', method: 'POST', body }),
      invalidatesTags: ['Cms', 'Audit'],
    }),
    updateAdminCmsPage: b.mutation({
      query: ({ id, ...body }) => ({ url: `/admin/cms/${id}`, method: 'PATCH', body }),
      invalidatesTags: ['Cms', 'Audit'],
    }),
    publishAdminCmsPage: b.mutation({
      query: (id) => ({ url: `/admin/cms/${id}/publish`, method: 'POST' }),
      invalidatesTags: ['Cms', 'Audit'],
    }),

    getAdminSettings: b.query({
      query: () => '/admin/settings',
      providesTags: ['Settings'],
    }),
    updateAdminSetting: b.mutation({
      query: (body) => ({ url: '/admin/settings', method: 'PATCH', body }),
      invalidatesTags: ['Settings', 'Audit'],
    }),

    getAdminRoles: b.query({
      query: () => '/admin/admin-roles',
      providesTags: ['AdminUser'],
    }),
    getAdminStaff: b.query({
      query: (params = {}) => ({ url: '/admin/admin-users', params }),
      providesTags: ['AdminUser'],
    }),
    createAdminStaff: b.mutation({
      query: (body) => ({ url: '/admin/admin-users', method: 'POST', body }),
      invalidatesTags: ['AdminUser', 'Audit'],
    }),
    updateAdminStaff: b.mutation({
      query: ({ id, ...body }) => ({ url: `/admin/admin-users/${id}`, method: 'PATCH', body }),
      invalidatesTags: ['AdminUser', 'Audit'],
    }),

    getAuditLogs: b.query({
      query: (params = {}) => ({ url: '/admin/audit-logs', params }),
      providesTags: ['Audit'],
    }),
  }),
});

export const {
  useGetAdminDashboardQuery,
  useGetAdminUsersQuery,
  useGetAdminUserQuery,
  useUpdateAdminUserMutation,
  useSetAdminUserStatusMutation,
  useRestoreAdminUserMutation,
  useDeleteAdminUserMutation,
  useGetAdminDoctorsQuery,
  useGetPendingAdminDoctorsQuery,
  useApproveAdminDoctorMutation,
  useRejectAdminDoctorMutation,
  useSuspendAdminDoctorMutation,
  useGetAdminSpecializationsQuery,
  useCreateAdminSpecializationMutation,
  useUpdateAdminSpecializationMutation,
  useDeleteAdminSpecializationMutation,
  useGetAdminAppointmentsQuery,
  useCancelAdminAppointmentMutation,
  useRescheduleAdminAppointmentMutation,
  useGetAdminPaymentsQuery,
  useRefundAdminPaymentMutation,
  useGetAdminRefundsQuery,
  useRetryAdminRefundMutation,
  useGetAdminPayoutsQuery,
  useRunAdminPayoutMutation,
  useRetryAdminPayoutMutation,
  useSyncAdminPayoutMutation,
  useGetAdminMedicalRecordsQuery,
  useGetAdminMedicalRecordQuery,
  useGetAdminReviewsQuery,
  useModerateAdminReviewMutation,
  useGetAdminComplaintsQuery,
  useUpdateAdminComplaintMutation,
  useGetAdminCouponsQuery,
  useCreateAdminCouponMutation,
  useUpdateAdminCouponMutation,
  useDeleteAdminCouponMutation,
  useGetAdminReportsQuery,
  useExportAdminReportsMutation,
  useGetAdminCmsPagesQuery,
  useCreateAdminCmsPageMutation,
  useUpdateAdminCmsPageMutation,
  usePublishAdminCmsPageMutation,
  useGetAdminSettingsQuery,
  useUpdateAdminSettingMutation,
  useGetAdminRolesQuery,
  useGetAdminStaffQuery,
  useCreateAdminStaffMutation,
  useUpdateAdminStaffMutation,
  useGetAuditLogsQuery,
} = adminApi;
