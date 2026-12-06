import { api } from './baseQuery';

export const specializationsApi = api.injectEndpoints({
  endpoints: (b) => ({
    getSpecializations: b.query({
      query: () => '/specializations',
      providesTags: ['Specialization'],
      keepUnusedDataFor: 600,
    }),
  }),
});

export const { useGetSpecializationsQuery } = specializationsApi;
