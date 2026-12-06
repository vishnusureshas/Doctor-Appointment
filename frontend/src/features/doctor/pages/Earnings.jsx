import { useState } from 'react';
import Badge from '../../../components/Badge';
import Card from '../../../components/Card';
import EmptyState from '../../../components/EmptyState';
import ErrorState from '../../../components/ErrorState';
import Pagination from '../../../components/Pagination';
import StatCard from '../components/StatCard';
import { statusTone } from '../../../components/badgeMap';
import { useGetDoctorEarningsQuery, useListDoctorTransactionsQuery } from '../../../api/doctorApi';
import { unwrap, unwrapList } from '../../../utils/envelope';
import { formatDate, formatMoney } from '../../../utils/format';

export default function Earnings() {
  const [page, setPage] = useState(1);
  const { data, isLoading, error, refetch } = useGetDoctorEarningsQuery();
  const {
    data: transactionsResponse,
    isLoading: loadingTransactions,
    error: transactionsError,
    refetch: refetchTransactions,
  } = useListDoctorTransactionsQuery({ page, limit: 20 });

  const earnings = unwrap(data);
  const { items, pagination } = unwrapList(transactionsResponse);
  const currency = items[0]?.currency ?? 'INR';

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-xl font-semibold text-slate-900">Earnings</h1>
        <p className="mt-1 text-sm text-slate-500">
          Net payable, platform fees and payout history. Earnings are fixed at payment confirmation.
        </p>
      </div>

      {isLoading ? (
        <p className="text-sm text-slate-500">Loading earnings...</p>
      ) : error ? (
        <ErrorState message={error?.data?.message ?? 'Unable to load earnings.'} onRetry={refetch} />
      ) : (
        <>
          <div className="grid gap-4 sm:grid-cols-3">
            <StatCard
              label="Payable now"
              value={formatMoney(earnings?.payable ?? 0, currency)}
              hint="Pending or processing payouts"
            />
            <StatCard
              label="Gross collected"
              value={formatMoney(earnings?.gross ?? 0, currency)}
              hint="Before platform commission"
            />
            <StatCard
              label="Platform fees"
              value={formatMoney(earnings?.platformFee ?? 0, currency)}
              hint="Deducted by the platform"
            />
          </div>

          <Card className="overflow-hidden">
            <div className="border-b border-surface-border p-4">
              <h2 className="text-sm font-semibold uppercase tracking-wide text-slate-500">
                Transactions
              </h2>
            </div>

            {loadingTransactions ? (
              <p className="p-4 text-sm text-slate-500">Loading transactions...</p>
            ) : transactionsError ? (
              <div className="p-4">
                <ErrorState
                  message={transactionsError?.data?.message ?? 'Unable to load transactions.'}
                  onRetry={refetchTransactions}
                />
              </div>
            ) : items.length === 0 ? (
              <div className="p-4">
                <EmptyState title="No transactions" message="Paid consultations will appear here." />
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="min-w-full text-sm">
                  <thead className="bg-surface-muted text-left text-xs uppercase tracking-wide text-slate-500">
                    <tr>
                      <th className="px-4 py-3">Date</th>
                      <th className="px-4 py-3">Transaction</th>
                      <th className="px-4 py-3">Gross</th>
                      <th className="px-4 py-3">Fee</th>
                      <th className="px-4 py-3">Net</th>
                      <th className="px-4 py-3">Payout</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-surface-border">
                    {items.map((transaction) => (
                      <tr key={transaction.id}>
                        <td className="px-4 py-3 text-slate-600">
                          {formatDate(transaction.createdAt, { dateStyle: 'medium' })}
                        </td>
                        <td className="px-4 py-3 text-slate-600">
                          {transaction.payment?.transactionId ?? transaction.paymentId.slice(0, 8)}
                        </td>
                        <td className="px-4 py-3 text-slate-700">
                          {formatMoney(transaction.grossAmount, transaction.currency)}
                        </td>
                        <td className="px-4 py-3 text-slate-600">
                          {formatMoney(transaction.platformFee, transaction.currency)}
                        </td>
                        <td className="px-4 py-3 font-medium text-slate-900">
                          {formatMoney(transaction.doctorAmount, transaction.currency)}
                        </td>
                        <td className="px-4 py-3">
                          <Badge tone={statusTone(transaction.payoutStatus)}>
                            {transaction.payoutStatus}
                          </Badge>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            <div className="p-4">
              <Pagination
                page={pagination.page}
                totalPages={pagination.totalPages}
                onChange={setPage}
              />
            </div>
          </Card>
        </>
      )}
    </div>
  );
}
