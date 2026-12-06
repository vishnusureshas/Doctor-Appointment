import { forwardRef, useId } from 'react';

const Textarea = forwardRef(function Textarea({ label, error, hint, id, className = '', rows = 4, ...rest }, ref) {
  const autoId = useId();
  const textareaId = id ?? rest.name ?? autoId;

  return (
    <div className="space-y-1">
      {label ? (
        <label htmlFor={textareaId} className="block text-sm font-medium text-slate-700">
          {label}
        </label>
      ) : null}
      <textarea
        id={textareaId}
        ref={ref}
        rows={rows}
        aria-invalid={error ? 'true' : undefined}
        className={`w-full rounded-xl border bg-white px-3.5 py-2.5 text-sm text-slate-900 shadow-sm outline-none transition placeholder:text-slate-400 focus:border-brand-500 focus:ring-4 focus:ring-brand-100/70 ${
          error ? 'border-red-400 focus:border-red-500 focus:ring-red-100' : 'border-slate-200'
        } ${className}`}
        {...rest}
      />
      {error ? (
        <p className="text-xs text-red-600">{error}</p>
      ) : hint ? (
        <p className="text-xs text-slate-500">{hint}</p>
      ) : null}
    </div>
  );
});

export default Textarea;
