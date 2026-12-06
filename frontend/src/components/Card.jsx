export default function Card({ className = '', children, ...rest }) {
  return (
    <div className={`rounded-lg border border-surface-border bg-white shadow-card ${className}`} {...rest}>
      {children}
    </div>
  );
}
