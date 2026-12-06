import { useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import toast from 'react-hot-toast';
import Badge from '../../../components/Badge';
import Button from '../../../components/Button';
import Card from '../../../components/Card';
import ErrorState from '../../../components/ErrorState';
import Input from '../../../components/Input';
import { statusTone } from '../../../components/badgeMap';
import AdminHeader from '../components/AdminHeader';
import AdminTable from '../components/AdminTable';
import StatCard from '../components/StatCard';
import { useExportAdminReportsMutation, useGetAdminReportsQuery } from '../../../api/adminApi';
import { handleApiError } from '../../../utils/errors';
import { formatMoney } from '../../../utils/format';
import { usePermissions } from '../../../utils/permissions';

const defaultRange = () => {
  const to = new Date();
  const from = new Date(Date.now() - 30 * 864e5);
  return {
    from: from.toISOString().slice(0, 10),
    to: to.toISOString().slice(0, 10),
  };
};

export default function AdminReports() {
  const { can } = usePermissions();
  const [range, setRange] = useState(defaultRange);
  const { data, isLoading, error } = useGetAdminReportsQuery(range);
  const [exportReports, { isLoading: exporting }] = useExportAdminReportsMutation();
  const report = data?.data;

  const chartData = useMemo(() => {
    const buckets = new Map();
    for (const row of report?.appointments ?? []) {
      const key = String(row.bucket).slice(0, 10);
      buckets.set(key, (buckets.get(key) ?? 0) + Number(row.count));
    }
    return [...buckets.entries()]
      .map(([date, count]) => ({ date, count }))
      .sort((a, b) => a.date.localeCompare(b.date));
  }, [report]);

  const exportCsv = async () => {
    try {
      const result = await exportReports(range).unwrap();
      const payload = result?.data ?? result;
      if (typeof payload === 'string') {
        const url = URL.createObjectURL(new Blob([payload], { type: 'text/csv' }));
        const link = document.createElement('a');
        link.href = url;
        link.download = 'appointments.csv';
        link.click();
        URL.revokeObjectURL(url);
        toast.success('Export downloaded');
      } else if (result?.data?.exportId) {
        toast.success('Large export queued — you will be notified when ready');
      } else {
        toast.success('Export requested');
      }
    } catch (err) {
      handleApiError(err?.data ?? err);
    }
  };

  const doctorColumns = [
    { key: 'fullName', label: 'Doctor' },
    {
      key: 'verificationStatus',
      label: 'Verification',
      render: (row) => <Badge tone={statusTone(row.verificationStatus)}>{row.verificationStatus}</Badge>,
    },
    { key: 'appointments', label: 'Appointments', render: (row) => row._count?.appointments ?? 0 },
    { key: 'earnings', label: 'Earnings', render: (row) => row._count?.earnings ?? 0 },
    {
      key: 'rating',
      label: 'Rating',
      render: (row) => `${Number(row.ratingAvg ?? 0).toFixed(1)} (${row.ratingCount ?? 0})`,
    },
    {
      key: 'consultationFee',
      label: 'Fee',
      render: (row) => formatMoney(row.consultationFee, row.currency ?? 'INR'),
    },
  ];

  return (
    <div className="space-y-5">
      <AdminHeader
        title="Reports"
        description="Appointment, revenue and doctor performance analytics."
        actions={
          can('reports.export') ? (
            <Button variant="secondary" onClick={exportCsv} loading={exporting}>
              Export CSV
            </Button>
          ) : null
        }
      />

      <div className="grid gap-3 sm:grid-cols-2 max-w-xl">
        <Input
          label="From"
          type="date"
          value={range.from}
          onChange={(event) => setRange((prev) => ({ ...prev, from: event.target.value }))}
        />
        <Input
          label="To"
          type="date"
          value={range.to}
          onChange={(event) => setRange((prev) => ({ ...prev, to: event.target.value }))}
        />
      </div>

      {isLoading ? (
        <p className="text-sm text-slate-500">Loading reports...</p>
      ) : error ? (
        <ErrorState message={error?.data?.message ?? 'Unable to load reports.'} />
      ) : report ? (
        <div className="space-y-5">
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <StatCard label="Gross revenue" value={formatMoney(report.revenue.gross)} />
            <StatCard label="Payments" value={report.revenue.payments} />
            <StatCard label="Refunds" value={formatMoney(report.revenue.refunds)} />
            <StatCard label="Platform commission" value={formatMoney(report.revenue.platformCommission)} />
          </div>

          <Card className="p-4">
            <p className="mb-3 text-sm font-medium text-slate-700">Appointments by day</p>
            {chartData.length ? (
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={chartData}>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} />
                    <XAxis dataKey="date" tick={{ fontSize: 11 }} />
                    <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                    <Tooltip />
                    <Bar dataKey="count" fill="#2563eb" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            ) : (
              <p className="text-sm text-slate-500">No appointment activity in this range.</p>
            )}
          </Card>

          <div>
            <p className="mb-2 text-sm font-medium text-slate-700">Doctor performance</p>
            <AdminTable columns={doctorColumns} rows={report.doctors ?? []} emptyMessage="No doctors." />
          </div>
        </div>
      ) : null}
    </div>
  );
}
