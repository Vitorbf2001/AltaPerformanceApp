export function Field({ label, placeholder, icon: Icon }) {
  return (
    <label className="block">
      <span className="text-sm font-medium text-slate-700">{label}</span>

      <div className="relative mt-1">
        {Icon && (
          <Icon
            className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
            size={18}
          />
        )}

        <input
          className={`w-full rounded-2xl border border-slate-200 bg-white py-3 ${
            Icon ? "pl-10 pr-4" : "px-4"
          } outline-none focus:ring-2 focus:ring-blue-300`}
          placeholder={placeholder}
        />
      </div>
    </label>
  );
}

export function NumberField({ label, value, onChange }) {
  return (
    <label className="block">
      <span className="text-sm font-medium text-slate-700">{label}</span>

      <input
        type="number"
        value={value}
        onChange={(event) => onChange(Number(event.target.value))}
        className="mt-1 w-full rounded-2xl border border-slate-200 bg-white px-4 py-3 outline-none focus:ring-2 focus:ring-blue-300"
      />
    </label>
  );
}