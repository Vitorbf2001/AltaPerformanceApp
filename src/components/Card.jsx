export default function Card({ children, className = "" }) {
  return (
    <div
      className={`bg-white border border-slate-100 rounded-3xl shadow-sm ${className}`}
    >
      {children}
    </div>
  );
}