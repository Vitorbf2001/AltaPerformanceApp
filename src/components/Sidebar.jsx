import {
  Activity,
  ClipboardCheck,
  ClipboardList,
  Dumbbell,
  LayoutDashboard,
  Shield,
  UserPlus,
  Users,
} from "lucide-react";

const menuItems = [
  {
    id: "dashboard",
    label: "Dashboard",
    icon: LayoutDashboard,
  },
  {
    id: "athletes",
    label: "Atletas",
    icon: Users,
  },
  {
    id: "register",
    label: "Cadastro",
    icon: UserPlus,
  },
  {
    id: "questionnaire",
    label: "Questionário",
    icon: ClipboardCheck,
  },
  {
    id: "pre",
    label: "Pré-treino",
    icon: ClipboardList,
  },
  {
    id: "post",
    label: "Pós-treino",
    icon: Activity,
  },
  {
    id: "gym",
    label: "Academia",
    icon: Dumbbell,
  },
];

export default function Sidebar({ active, setActive }) {
  return (
    <aside className="hidden md:flex w-72 bg-slate-950 text-white min-h-screen p-5 flex-col">
      <div className="mb-8">
        <div className="w-11 h-11 rounded-2xl bg-blue-600 flex items-center justify-center mb-4">
          <Shield size={24} />
        </div>

        <h1 className="text-xl font-bold">Base Performance</h1>

        <p className="text-sm text-slate-400 mt-1">
          Carga interna • Academia • ACWR
        </p>
      </div>

      <nav className="space-y-2">
        {menuItems.map((item) => {
          const Icon = item.icon;
          const selected = active === item.id;

          return (
            <button
              key={item.id}
              onClick={() => setActive(item.id)}
              className={`w-full flex items-center gap-3 px-4 py-3 rounded-2xl text-left font-medium transition ${
                selected
                  ? "bg-white text-slate-950"
                  : "text-slate-300 hover:bg-slate-900 hover:text-white"
              }`}
            >
              <Icon size={20} />
              {item.label}
            </button>
          );
        })}
      </nav>

      <div className="mt-auto rounded-3xl bg-slate-900 border border-slate-800 p-4">
        <p className="text-sm text-slate-300">Resumo da semana</p>

        <p className="text-2xl font-bold mt-2">3.580 UA</p>

        <p className="text-xs text-slate-500 mt-1">
          Soma simulada das sessões
        </p>
      </div>
    </aside>
  );
}