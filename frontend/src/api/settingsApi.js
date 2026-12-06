import { api } from './baseQuery';

export const settingsApi = api.injectEndpoints({
  endpoints: (b) => ({
    getPublicSettings: b.query({
      query: () => '/settings',
      providesTags: ['Settings'],
      keepUnusedDataFor: 300,
    }),
    getStatus: b.query({
      query: () => '/status',
      providesTags: ['Settings'],
      keepUnusedDataFor: 60,
    }),
  }),
});

export const { useGetPublicSettingsQuery, useGetStatusQuery } = settingsApi;
