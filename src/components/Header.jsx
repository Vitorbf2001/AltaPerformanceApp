import { Search, UserPlus } from "lucide-react";

export default function Header({ title, subtitle, onNewAthlete }) {
  return (
    <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 mb-7">
      <div>
        <h2 className="text-3xl font-bold text-slate-950">{title}</h2>
        <p className="text-slate-500 mt-1">{subtitle}</p>
      </div>

      <div className="flex items-center gap-3">
        <div className="relative hidden sm:block">
          <Search
            className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
            size={18}
          />

          <input
            className="pl-10 pr-4 py-3 rounded-2xl border border-slate-200 bg-white outline-none focus:ring-2 focus:ring-blue-300 w-64"
            placeholder="Buscar atleta..."
          />
        </div>

        {onNewAthlete && (
          <button
            onClick={onNewAthlete}
            className="px-4 py-3 rounded-2xl bg-slate-950 text-white font-medium flex items-center gap-2"
          >
            <UserPlus size={18} /> Novo atleta
          </button>
        )}
      </div>
    </div>
  );
}