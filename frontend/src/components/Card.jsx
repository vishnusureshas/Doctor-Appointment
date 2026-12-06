export default function Card({ className = '', children, ...rest }) {
  return (
    <div className={`rounded-2xl border border-slate-200/80 bg-white shadow-soft ${className}`} {...rest}>
      {children}
    </div>
  );
}
