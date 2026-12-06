import { api } from './baseQuery';

export const usersApi = api.injectEndpoints({
  endpoints: (b) => ({
    getMe: b.query({
      query: () => '/users/me',
      providesTags: ['User'],
    }),
    updateMe: b.mutation({
      query: (body) => ({ url: '/users/me', method: 'PATCH', body }),
      invalidatesTags: ['User'],
    }),
  }),
});

export const { useGetMeQuery, useUpdateMeMutation } = usersApi;
