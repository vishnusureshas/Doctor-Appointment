import { api } from './baseQuery';

export const couponsApi = api.injectEndpoints({
  endpoints: (b) => ({
    validateCoupon: b.mutation({
      query: (body) => ({ url: '/coupons/validate', method: 'POST', body }),
    }),
  }),
});

export const { useValidateCouponMutation } = couponsApi;
