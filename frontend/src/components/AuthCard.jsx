export default function AuthCard({ title, subtitle, children, footer }) {
  return (
    <div className="mx-auto flex w-full max-w-md flex-col gap-5 px-4 py-12">
      <div className="text-center">
        <h1 className="text-3xl font-semibold tracking-tight text-slate-950">{title}</h1>
        {subtitle ? <p className="mt-2 text-sm leading-6 text-slate-500">{subtitle}</p> : null}
      </div>
      <div className="rounded-3xl border border-slate-200/80 bg-white p-6 shadow-soft sm:p-8">{children}</div>
      {footer ? <div className="text-center text-sm text-slate-500">{footer}</div> : null}
    </div>
  );
}
