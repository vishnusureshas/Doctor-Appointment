import { useState } from 'react';
import Card from '../../../components/Card';
import ErrorState from '../../../components/ErrorState';
import Select from '../../../components/Select';
import AdminHeader from '../components/AdminHeader';
import StatCard from '../components/StatCard';
import { useGetAdminDashboardQuery } from '../../../api/adminApi';
import { unwrap } from '../../../utils/envelope';
import { formatDate, formatMoney } from '../../../utils/format';

const RANGES = [
  { value: 'today', label: 'Today' },
  { value: 'yesterday', label: 'Yesterday' },
  { value: '7d', label: 'Last 7 days' },
  { value: '30d', label: 'Last 30 days' },
  { value: 'month', label: 'This month' },
];

export default function AdminDashboard() {
  const [range, setRange] = useState('today');
  const { data, isLoading, isFetching, error, refetch } = useGetAdminDashboardQuery({ range });
  const stats = unwrap(data);

  return (
    <div className="space-y-5">
      <AdminHeader
        title="Admin dashboard"
        description="Platform activity, revenue and verification health."
        actions={
          <Select aria-label="Dashboard range" value={range} onChange={(e) => setRange(e.target.value)}>
            {RANGES.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </Select>
        }
      />

      {isLoading ? (
        <p className="text-sm text-slate-500">Loading dashboard...</p>
      ) : error ? (
        <ErrorState message={error?.data?.message ?? 'Unable to load dashboard.'} onRetry={refetch} />
      ) : stats ? (
        <div className={`space-y-5 ${isFetching ? 'opacity-70' : ''}`}>
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <StatCard label="Patients" value={stats.patients} hint="Active patient profiles" />
            <StatCard label="Doctors" value={stats.doctors} hint={`${stats.verified} verified`} />
            <StatCard label="Pending verification" value={stats.pending} hint="Awaiting review" />
            <StatCard label="Today's appointments" value={stats.todayAppts} hint={formatDate(new Date())} />
          </div>

          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <StatCard label="Completed" value={stats.completed} hint="In selected range" />
            <StatCard label="Cancelled" value={stats.cancelled} hint="In selected range" />
            <StatCard label="Revenue" value={formatMoney(stats.revenue)} hint="Successful payments" />
            <StatCard
              label="Platform commission"
              value={formatMoney(stats.platformCommission)}
              hint="Doctor payouts excluded"
            />
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <Card className="p-4">
              <p className="text-xs font-medium uppercase tracking-wide text-slate-500">Refunds</p>
              <p className="mt-2 text-2xl font-semibold text-slate-900">{formatMoney(stats.refunds)}</p>
              <p className="mt-1 text-xs text-slate-500">Settled in selected range</p>
            </Card>
            <Card className="p-4">
              <p className="text-xs font-medium uppercase tracking-wide text-slate-500">
                Open complaints
              </p>
              <p className="mt-2 text-2xl font-semibold text-slate-900">{stats.openComplaints}</p>
              <p className="mt-1 text-xs text-slate-500">Needs triage</p>
            </Card>
          </div>
        </div>
      ) : null}
    </div>
  );
}
