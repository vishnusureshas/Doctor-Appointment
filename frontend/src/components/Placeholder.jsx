// Route placeholder shown until each feature phase lands its page
// (plan §18.1: phases 2–7 replace these one by one).
export default function Placeholder({ title }) {
  return (
    <div className="rounded-lg border border-dashed border-surface-border bg-white p-8 text-center">
      <h1 className="text-lg font-semibold text-slate-700">{title}</h1>
      <p className="mt-2 text-sm text-slate-500">Coming in a later phase of the integration plan.</p>
    </div>
  );
}
