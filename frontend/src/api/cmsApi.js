import { api } from './baseQuery';

export const cmsApi = api.injectEndpoints({
  endpoints: (b) => ({
    getCmsPage: b.query({
      query: (slug) => `/cms/${slug}`,
      providesTags: (_result, _error, slug) => [{ type: 'Cms', id: slug }],
      keepUnusedDataFor: 600,
    }),
  }),
});

export const { useGetCmsPageQuery } = cmsApi;
