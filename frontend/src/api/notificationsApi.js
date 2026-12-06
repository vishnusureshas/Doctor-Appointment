import { api } from './baseQuery';

const patchRead = (draft, id) => {
  const item = draft?.data?.find((row) => row.id === id);
  if (item && !item.readAt) item.readAt = new Date().toISOString();
};

const patchAllRead = (draft) => {
  const now = new Date().toISOString();
  for (const item of draft?.data ?? []) {
    if (!item.readAt) item.readAt = now;
  }
};

export const notificationsApi = api.injectEndpoints({
  endpoints: (b) => ({
    listNotifications: b.query({
      query: (params = {}) => ({ url: '/notifications', params }),
      providesTags: (result) => [
        { type: 'Notification', id: 'LIST' },
        ...(result?.data ?? []).map((item) => ({ type: 'Notification', id: item.id })),
      ],
    }),
    markNotificationRead: b.mutation({
      query: ({ id }) => ({ url: `/notifications/${id}/read`, method: 'PATCH' }),
      invalidatesTags: [{ type: 'Notification', id: 'LIST' }],
      async onQueryStarted({ id, args }, { dispatch, queryFulfilled }) {
        const patches = [
          dispatch(
            api.util.updateQueryData('listNotifications', args, (draft) => patchRead(draft, id)),
          ),
          dispatch(
            api.util.updateQueryData('listNotifications', { unread: true, limit: 1 }, (draft) =>
              patchRead(draft, id),
            ),
          ),
        ];
        try {
          await queryFulfilled;
        } catch {
          for (const patch of patches) patch.undo();
        }
      },
    }),
    markAllNotificationsRead: b.mutation({
      query: () => ({ url: '/notifications/read-all', method: 'PATCH' }),
      invalidatesTags: [{ type: 'Notification', id: 'LIST' }],
      async onQueryStarted(args, { dispatch, queryFulfilled }) {
        const patches = [
          dispatch(
            api.util.updateQueryData('listNotifications', args, (draft) => patchAllRead(draft)),
          ),
          dispatch(
            api.util.updateQueryData('listNotifications', { unread: true, limit: 1 }, (draft) =>
              patchAllRead(draft),
            ),
          ),
        ];
        try {
          await queryFulfilled;
        } catch {
          for (const patch of patches) patch.undo();
        }
      },
    }),
    registerDeviceToken: b.mutation({
      query: (body) => ({ url: '/notifications/device-tokens', method: 'POST', body }),
    }),
    unregisterDeviceToken: b.mutation({
      query: ({ token }) => ({
        url: `/notifications/device-tokens/${encodeURIComponent(token)}`,
        method: 'DELETE',
      }),
    }),
  }),
});

export const {
  useListNotificationsQuery,
  useMarkNotificationReadMutation,
  useMarkAllNotificationsReadMutation,
  useRegisterDeviceTokenMutation,
  useUnregisterDeviceTokenMutation,
} = notificationsApi;
