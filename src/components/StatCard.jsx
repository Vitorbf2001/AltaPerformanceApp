import Card from "./Card.jsx";

export default function StatCard({ icon: Icon, label, value, sub, tone = "blue" }) {
  const tones = {
    emerald: "bg-emerald-50 text-emerald-600",
    blue: "bg-blue-50 text-blue-600",
    amber: "bg-amber-50 text-amber-600",
    red: "bg-red-50 text-red-600",
    slate: "bg-slate-100 text-slate-700",
  };

  return (
    <Card className="p-5">
      <div className="flex items-start justify-between">
        <div>
          <p className="text-sm text-slate-500">{label}</p>
          <p className="text-3xl font-bold text-slate-950 mt-2">{value}</p>
          <p className="text-xs text-slate-400 mt-2">{sub}</p>
        </div>

        <div
          className={`w-11 h-11 rounded-2xl flex items-center justify-center ${tones[tone]}`}
        >
          <Icon size={21} />
        </div>
      </div>
    </Card>
  );
}