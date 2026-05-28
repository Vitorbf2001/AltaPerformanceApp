import { Activity, Ruler, Shirt, UserRound, Weight } from "lucide-react";
import { statusStyle, calculateAthleteACWR } from "../utils/calculations.js";

function getInitials(name = "") {
  return name
    .split(" ")
    .filter(Boolean)
    .map((part) => part[0])
    .slice(0, 2)
    .join("")
    .toUpperCase();
}

export default function AlbumStickerCard({
  athlete,
  postTrainingLoads = [],
  preTrainingResponses = [],
  gymRecords = [],
  onClick,
}) {
  const athleteLoads = postTrainingLoads.filter(
    (item) => String(item.athleteId) === String(athlete.id)
  );

  const athletePreResponses = preTrainingResponses.filter(
    (item) => String(item.athleteId) === String(athlete.id)
  );

  const athleteGymRecords = gymRecords.filter(
    (item) => String(item.athleteId) === String(athlete.id)
  );

  const totalUA = athleteLoads.reduce(
    (sum, item) => sum + Number(item.ua || 0),
    0
  );

  const acwrData = calculateAthleteACWR(postTrainingLoads, athlete.id);

  return (
    <button onClick={onClick} className="text-left w-full h-full">
      <div className="h-[430px] rounded-[24px] overflow-hidden bg-white border border-slate-200 shadow-sm hover:shadow-md transition-all flex flex-col">
        <div className="relative h-[190px] shrink-0 bg-gradient-to-br from-emerald-100 via-sky-100 to-yellow-50 p-2.5">
          <div className="absolute top-3 right-3 z-10 bg-white/95 text-slate-950 rounded-full px-3 py-1 font-bold text-xs shadow-sm">
            #{athlete.shirt || "-"}
          </div>

          <div className="absolute top-3 left-3 z-10">
            <span
              className={`text-[10px] px-2 py-1 rounded-full border ${statusStyle(
                athlete.status
              )}`}
            >
              {athlete.status}
            </span>
          </div>

          <div className="h-full rounded-[18px] overflow-hidden border border-white/80 bg-white/60">
            {athlete.photo ? (
              <img
                src={athlete.photo}
                alt={athlete.name}
                className="w-full h-full object-cover object-center"
              />
            ) : (
              <div className="w-full h-full flex flex-col items-center justify-center bg-gradient-to-br from-slate-800 via-slate-700 to-slate-950 text-white">
                <div className="w-16 h-16 rounded-full bg-white/15 flex items-center justify-center text-2xl font-black mb-3 border border-white/20">
                  {getInitials(athlete.name)}
                </div>

                <p className="text-[10px] uppercase tracking-[0.2em] text-white/70">
                  Sem foto
                </p>
              </div>
            )}
          </div>
        </div>

        <div className="p-4 flex-1 flex flex-col">
          <div className="rounded-2xl bg-slate-900 text-white px-3 py-3 text-center shadow-sm h-[64px] flex flex-col justify-center">
            <h3 className="font-extrabold uppercase tracking-wide text-sm leading-tight truncate">
              {athlete.name}
            </h3>

            <p className="text-[11px] text-slate-300 mt-0.5 truncate">
              {athlete.position} • {athlete.category}
            </p>
          </div>

          <div className="grid grid-cols-2 gap-2.5 mt-3">
            <MiniInfo
              icon={Shirt}
              label="Camisa"
              value={`#${athlete.shirt || "-"}`}
            />

            <MiniInfo
              icon={Ruler}
              label="Altura"
              value={athlete.height ? `${athlete.height} cm` : "-"}
            />

            <MiniInfo
              icon={Weight}
              label="Peso"
              value={athlete.weight ? `${athlete.weight} kg` : "-"}
            />

            <MiniInfo
              icon={Activity}
              label="ACWR"
              value={acwrData.acwr ? acwrData.acwr.toFixed(2) : "-"}
            />
          </div>

          <div className="mt-3 rounded-2xl border border-slate-100 bg-slate-50 p-3">
            <div className="grid grid-cols-3 gap-2 text-center">
              <Metric label="UA" value={totalUA.toLocaleString("pt-BR")} />
              <Metric label="Pré" value={athletePreResponses.length} />
              <Metric label="Gym" value={athleteGymRecords.length} />
            </div>
          </div>

          <div className="mt-auto pt-3 flex items-center justify-between text-[11px] text-slate-500">
            <div className="flex items-center gap-1 min-w-0">
              <UserRound size={12} />
              <span className="truncate">{athlete.dominantFoot || "-"}</span>
            </div>

            <div className="font-medium text-right truncate max-w-[110px]">
              {acwrData.status.label}
            </div>
          </div>
        </div>
      </div>
    </button>
  );
}

function MiniInfo({ icon: Icon, label, value }) {
  return (
    <div className="h-[56px] rounded-2xl border border-slate-100 bg-white px-3 py-2 flex flex-col justify-center">
      <div className="flex items-center gap-1 text-slate-400 mb-0.5">
        <Icon size={12} />
        <span className="text-[10px]">{label}</span>
      </div>

      <p className="text-xs font-bold text-slate-800 truncate">{value}</p>
    </div>
  );
}

function Metric({ label, value }) {
  return (
    <div>
      <p className="text-[10px] text-slate-400 uppercase">{label}</p>
      <p className="text-sm font-bold text-slate-800 truncate">{value}</p>
    </div>
  );
}