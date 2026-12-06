import { useState } from 'react';
import { Link } from 'react-router-dom';
import Button from '../../../components/Button';
import Card from '../../../components/Card';
import EmptyState from '../../../components/EmptyState';
import ErrorState from '../../../components/ErrorState';
import Pagination from '../../../components/Pagination';
import {
  useListNotificationsQuery,
  useMarkAllNotificationsReadMutation,
  useMarkNotificationReadMutation,
} from '../../../api/notificationsApi';
import { useSelector } from 'react-redux';
import { unwrapList } from '../../../utils/envelope';
import { formatDate } from '../../../utils/format';

const notificationLink = (notification, role) => {
  const data = notification.data ?? {};
  if (role !== 'PATIENT') return null;
  if (data.appointmentId) return `/patient/appointments/${data.appointmentId}`;
  if (data.prescriptionId) return `/patient/prescriptions/${data.prescriptionId}`;
  if (data.complaintId) return `/patient/complaints/${data.complaintId}`;
  return null;
};

export default function Notifications() {
  const [page, setPage] = useState(1);
  const role = useSelector((state) => state.auth.user?.role);
  const args = { page, limit: 20 };
  const { data, isLoading, isFetching, error, refetch } = useListNotificationsQuery(args, {
    pollingInterval: 30_000,
  });
  const [markRead] = useMarkNotificationReadMutation();
  const [markAll, { isLoading: markingAll }] = useMarkAllNotificationsReadMutation();
  const { items, pagination } = unwrapList(data);

  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-slate-900">Notifications</h1>
          <p className="mt-1 text-sm text-slate-500">
            Appointment, payment and record updates. Refreshes automatically.
          </p>
        </div>
        <Button
          variant="secondary"
          loading={markingAll}
          onClick={() => markAll(args)}
          disabled={items.every((item) => item.readAt)}
        >
          Mark all read
        </Button>
      </div>

      {isLoading ? (
        <p className="text-sm text-slate-500">Loading notifications...</p>
      ) : error ? (
        <ErrorState
          message={error?.data?.message ?? 'Unable to load notifications.'}
          onRetry={refetch}
        />
      ) : items.length === 0 ? (
        <EmptyState title="No notifications" message="You are all caught up." />
      ) : (
        <div className={`space-y-2 ${isFetching ? 'opacity-70' : ''}`}>
          {items.map((notification) => {
            const link = notificationLink(notification, role);
            const unread = !notification.readAt;
            return (
              <Card
                key={notification.id}
                className={`p-4 ${unread ? 'border-brand-200 bg-brand-50/40' : ''}`}
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      {unread ? (
                        <span
                          className="h-2 w-2 rounded-full bg-brand-600"
                          aria-label="Unread"
                        />
                      ) : null}
                      <p className="font-medium text-slate-800">{notification.title}</p>
                    </div>
                    <p className="mt-1 text-sm text-slate-600">{notification.message}</p>
                    <p className="mt-1 text-xs text-slate-400">
                      {formatDate(notification.createdAt, { dateStyle: 'medium', timeStyle: 'short' })}
                    </p>
                  </div>
                  <div className="flex shrink-0 gap-2">
                    {link ? (
                      <Link
                        to={link}
                        className="inline-flex items-center rounded-md border border-surface-border bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-surface-muted"
                      >
                        View
                      </Link>
                    ) : null}
                    {unread ? (
                      <Button
                        variant="ghost"
                        onClick={() => markRead({ id: notification.id, args })}
                      >
                        Mark read
                      </Button>
                    ) : null}
                  </div>
                </div>
              </Card>
            );
          })}
          <Pagination
            page={pagination.page}
            totalPages={pagination.totalPages}
            onChange={setPage}
          />
        </div>
      )}
    </div>
  );
}
