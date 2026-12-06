import { api } from './baseQuery';

export const paymentsApi = api.injectEndpoints({
  endpoints: (b) => ({
    createPaymentOrder: b.mutation({
      query: (paymentId) => ({
        url: '/payments/create-order',
        method: 'POST',
        body: { paymentId },
      }),
      invalidatesTags: (_result, _error, paymentId) => [{ type: 'Payment', id: paymentId }],
    }),
    verifyPayment: b.mutation({
      query: (body) => ({ url: '/payments/verify', method: 'POST', body }),
      invalidatesTags: ['Appointment', 'Payment', 'Slot'],
    }),
    getPayment: b.query({
      query: (id) => `/payments/${id}`,
      providesTags: (_result, _error, id) => [{ type: 'Payment', id }],
    }),
  }),
});

export const { useCreatePaymentOrderMutation, useVerifyPaymentMutation, useGetPaymentQuery } =
  paymentsApi;
