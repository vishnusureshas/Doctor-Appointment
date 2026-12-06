export default function EmptyState({ title = 'Nothing to show', message, action }) {
  return (
    <div className="rounded-lg border border-dashed border-surface-border bg-white p-8 text-center">
      <h2 className="text-base font-semibold text-slate-700">{title}</h2>
      {message ? <p className="mt-1 text-sm text-slate-500">{message}</p> : null}
      {action ? <div className="mt-4 flex justify-center">{action}</div> : null}
    </div>
  );
}
