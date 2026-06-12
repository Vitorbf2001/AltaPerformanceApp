import {
  Activity,
  CalendarCheck,
  ClipboardCheck,
  ClipboardList,
  Dumbbell,
  LayoutDashboard,
  Send,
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
    id: "planning",
    label: "Planejamento",
    icon: CalendarCheck,
  },
  {
    id: "questionnaire",
    label: "Questionário Pré",
    icon: ClipboardCheck,
  },
  {
    id: "post-questionnaire",
    label: "Questionário Pós",
    icon: Send,
  },
  {
    id: "pre",
    label: "Registros Pré",
    icon: ClipboardList,
  },
  {
    id: "post",
    label: "Registros Pós",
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
        <div className="w-11 h-11 rounded-2xl bg-purple-600 flex items-center justify-center mb-4 shadow-lg shadow-purple-950/30">
          <Shield size={24} />
        </div>

        <h1 className="text-xl font-black">Alta Performance</h1>

        <p className="text-sm text-slate-400 mt-1">
          Treinos • Carga • Recuperação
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
              className={`w-full flex items-center gap-3 px-4 py-3 rounded-2xl text-left font-semibold transition ${
                selected
                  ? "bg-white text-slate-950 shadow-sm"
                  : "text-slate-300 hover:bg-slate-900 hover:text-white"
              }`}
            >
              <Icon size={20} />
              <span>{item.label}</span>
            </button>
          );
        })}
      </nav>

      <div className="mt-auto rounded-3xl bg-slate-900 border border-slate-800 p-4">
        <p className="text-sm text-slate-300">Links dos atletas</p>

        <div className="mt-3 space-y-2">
          <a
            href="/#/questionario"
            target="_blank"
            rel="noreferrer"
            className="block w-full rounded-2xl bg-purple-600 hover:bg-purple-500 text-white text-center text-sm font-bold py-3 transition"
          >
            Abrir Pré-treino
          </a>

          <a
            href="/#/pos-treino"
            target="_blank"
            rel="noreferrer"
            className="block w-full rounded-2xl bg-white hover:bg-slate-100 text-slate-950 text-center text-sm font-bold py-3 transition"
          >
            Abrir Pós-treino
          </a>
        </div>

        <p className="text-xs text-slate-500 mt-3">
          Envie esses links para os atletas responderem pelo celular.
        </p>
      </div>
    </aside>
  );
}