import { useGetStatusQuery } from '../api/settingsApi';

export default function MaintenanceBanner() {
  const { data } = useGetStatusQuery(undefined, {
    pollingInterval: 60_000,
    refetchOnFocus: true,
  });

  if (!data?.data?.maintenance) return null;

  return (
    <div role="status" className="bg-amber-500 px-4 py-2 text-center text-sm font-medium text-white">
      We are currently under maintenance. Some actions may be unavailable — please try again shortly.
    </div>
  );
}
