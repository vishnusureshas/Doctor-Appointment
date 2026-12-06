export default function AuthCard({ title, subtitle, children, footer }) {
  return (
    <div className="mx-auto flex w-full max-w-md flex-col gap-4 px-4 py-10">
      <div className="text-center">
        <h1 className="text-2xl font-semibold text-slate-900">{title}</h1>
        {subtitle ? <p className="mt-1 text-sm text-slate-500">{subtitle}</p> : null}
      </div>
      <div className="rounded-lg border border-surface-border bg-white p-6 shadow-card">{children}</div>
      {footer ? <div className="text-center text-sm text-slate-500">{footer}</div> : null}
    </div>
  );
}
