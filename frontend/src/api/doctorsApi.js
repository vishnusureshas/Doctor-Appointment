import { api } from './baseQuery';

export const doctorsApi = api.injectEndpoints({
  endpoints: (b) => ({
    searchDoctors: b.query({
      query: (params = {}) => ({ url: '/doctors', params }),
      providesTags: (result) => [
        'DoctorList',
        ...(result?.data ?? []).map((doctor) => ({ type: 'Doctor', id: doctor.id })),
      ],
    }),
    semanticSearchDoctors: b.query({
      query: (params = {}) => ({ url: '/doctors/search/semantic', params }),
      providesTags: (result) => [
        'DoctorList',
        ...(result?.data ?? []).map((doctor) => ({ type: 'Doctor', id: doctor.id })),
      ],
    }),
    getSimilarDoctors: b.query({
      query: ({ doctorId, limit = 4 }) => ({
        url: `/doctors/${doctorId}/similar`,
        params: { limit },
      }),
      providesTags: (result) => [
        'DoctorList',
        ...(result?.data ?? []).map((doctor) => ({ type: 'Doctor', id: doctor.id })),
      ],
    }),
    getDoctor: b.query({
      query: (id) => `/doctors/${id}`,
      providesTags: (_result, _error, id) => [{ type: 'Doctor', id }],
    }),
    getAvailability: b.query({
      query: ({ doctorId, date, consultationType, clinicId }) => ({
        url: `/doctors/${doctorId}/availability`,
        params: { date, consultationType, ...(clinicId ? { clinicId } : {}) },
      }),
      providesTags: (_result, _error, { doctorId, clinicId }) => [
        { type: 'Slot', id: `${doctorId}:${clinicId ?? 'legacy'}:availability` },
      ],
    }),
    getDoctorReviews: b.query({
      query: ({ doctorId, page = 1, limit = 10 }) => ({
        url: `/doctors/${doctorId}/reviews`,
        params: { page, limit },
      }),
      providesTags: (_result, _error, { doctorId }) => [{ type: 'Review', id: doctorId }],
    }),
  }),
});

export const {
  useSearchDoctorsQuery,
  useSemanticSearchDoctorsQuery,
  useGetSimilarDoctorsQuery,
  useGetDoctorQuery,
  useGetAvailabilityQuery,
  useGetDoctorReviewsQuery,
} = doctorsApi;
