import { useState } from "react";
import { motion } from "framer-motion";
import {
  Activity,
  TrendingUp,
  AlertTriangle,
  CalendarDays,
  Footprints,
  Ruler,
  Weight,
  ArrowLeft,
  Dumbbell,
  ClipboardList,
  PlusCircle,
  Pencil,
  Trash2,
} from "lucide-react";

import {
  LineChart,
  Line,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  CartesianGrid,
} from "recharts";

import Card from "../components/Card.jsx";
import Table from "../components/Table.jsx";
import StatCard from "../components/StatCard.jsx";

import {
  statusStyle,
  calculateAthleteACWR,
} from "../utils/calculations.js";

function getInitials(name = "") {
  return name
    .split(" ")
    .filter(Boolean)
    .map((part) => part[0])
    .slice(0, 2)
    .join("")
    .toUpperCase();
}

function ProfileInfo({ icon: Icon, label, value }) {
  return (
    <div className="bg-slate-50 p-3 rounded-2xl">
      <div className="flex items-center gap-2 text-slate-400 mb-1">
        <Icon size={15} />
        <p className="text-xs">{label}</p>
      </div>

      <p className="font-semibold text-slate-800">{value}</p>
    </div>
  );
}

export default function AthleteProfile({
  athlete,
  postTrainingLoads,
  preTrainingResponses,
  gymRecords,
  onQuickRegister,
  onEditAthlete,
  onDeleteAthlete,
  onBack,
}) {
  const [activeTab, setActiveTab] = useState("summary");

  const athletePostLoads = postTrainingLoads.filter(
    (item) => String(item.athleteId) === String(athlete.id)
  );

  const athletePreResponses = preTrainingResponses.filter(
    (item) => String(item.athleteId) === String(athlete.id)
  );

  const athleteGymRecords = gymRecords.filter(
    (item) => String(item.athleteId) === String(athlete.id)
  );

  const acwrData = calculateAthleteACWR(postTrainingLoads, athlete.id);

  const totalUA = athletePostLoads.reduce(
    (sum, item) => sum + Number(item.ua || 0),
    0
  );

  const avgPse =
    athletePostLoads.length > 0
      ? (
          athletePostLoads.reduce(
            (sum, item) => sum + Number(item.rpe || 0),
            0
          ) / athletePostLoads.length
        ).toFixed(1)
      : "-";

  const maxUA =
    athletePostLoads.length > 0
      ? Math.max(...athletePostLoads.map((item) => Number(item.ua || 0)))
      : 0;

  const chartData =
    athletePostLoads.length > 0
      ? athletePostLoads.map((item, index) => ({
          date: item.date || `Sessão ${index + 1}`,
          ua: Number(item.ua || 0),
          pse: Number(item.rpe || 0),
        }))
      : [{ date: "Sem dados", ua: 0, pse: 0 }];

  const tabs = [
    { id: "summary", label: "Resumo", icon: Activity },
    { id: "pre", label: "Pré-treino", icon: ClipboardList },
    { id: "post", label: "Pós-treino", icon: TrendingUp },
    { id: "gym", label: "Academia", icon: Dumbbell },
  ];

  return (
    <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }}>
      <button
        onClick={onBack}
        className="mb-5 flex items-center gap-2 text-slate-600 hover:text-slate-950"
      >
        <ArrowLeft size={18} /> Voltar para atletas
      </button>

      <div className="grid grid-cols-1 xl:grid-cols-3 gap-5 mb-5">
        <Card className="overflow-hidden">
          {athlete.photo ? (
            <img
              src={athlete.photo}
              alt={athlete.name}
              className="h-72 w-full object-cover"
            />
          ) : (
            <div className="h-72 w-full flex flex-col items-center justify-center bg-gradient-to-br from-slate-800 via-slate-700 to-slate-950 text-white">
              <div className="w-20 h-20 rounded-full bg-white/15 flex items-center justify-center text-3xl font-black mb-3 border border-white/20">
                {getInitials(athlete.name)}
              </div>

              <p className="text-xs uppercase tracking-[0.2em] text-white/70">
                Sem foto
              </p>
            </div>
          )}

          <div className="p-5">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="text-2xl font-bold text-slate-950">
                  {athlete.name}
                </h2>

                <p className="text-slate-500">
                  {athlete.position} • {athlete.category} • #{athlete.shirt}
                </p>
              </div>

              <span
                className={`text-xs px-2 py-1 rounded-full border ${statusStyle(
                  athlete.status
                )}`}
              >
                {athlete.status}
              </span>
            </div>

            <div className="grid grid-cols-2 gap-3 mt-5">
              <ProfileInfo
                icon={CalendarDays}
                label="Nascimento"
                value={athlete.birthDate || "-"}
              />

              <ProfileInfo
                icon={Footprints}
                label="Pé"
                value={athlete.dominantFoot || "-"}
              />

              <ProfileInfo
                icon={Ruler}
                label="Altura"
                value={athlete.height ? `${athlete.height} cm` : "-"}
              />

              <ProfileInfo
                icon={Weight}
                label="Peso"
                value={athlete.weight ? `${athlete.weight} kg` : "-"}
              />
            </div>

            <div className="mt-5 bg-slate-50 p-4 rounded-2xl">
              <p className="text-xs text-slate-400 mb-1">Observação</p>
              <p className="text-sm text-slate-700">
                {athlete.notes || "Sem observações."}
              </p>
            </div>

            <div className="grid grid-cols-2 gap-3 mt-4">
              <button
                onClick={() => onEditAthlete(athlete)}
                className="py-3 rounded-2xl bg-blue-50 text-blue-700 font-medium flex items-center justify-center gap-2 hover:bg-blue-100"
              >
                <Pencil size={16} />
                Editar
              </button>

              <button
                onClick={() => onDeleteAthlete(athlete.id)}
                className="py-3 rounded-2xl bg-red-50 text-red-700 font-medium flex items-center justify-center gap-2 hover:bg-red-100"
              >
                <Trash2 size={16} />
                Excluir
              </button>
            </div>
          </div>
        </Card>

        <div className="xl:col-span-2">
          <Card className="p-4 mb-5">
            <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
              <div>
                <h3 className="font-bold text-slate-950">Registro rápido</h3>
                <p className="text-sm text-slate-500">
                  Lance dados diretamente para este atleta.
                </p>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                <button
                  onClick={() => onQuickRegister(athlete, "pre")}
                  className="px-4 py-3 rounded-2xl bg-blue-50 text-blue-700 font-medium flex items-center justify-center gap-2 hover:bg-blue-100"
                >
                  <PlusCircle size={17} /> Pré-treino
                </button>

                <button
                  onClick={() => onQuickRegister(athlete, "post")}
                  className="px-4 py-3 rounded-2xl bg-emerald-50 text-emerald-700 font-medium flex items-center justify-center gap-2 hover:bg-emerald-100"
                >
                  <PlusCircle size={17} /> Pós-treino
                </button>

                <button
                  onClick={() => onQuickRegister(athlete, "gym")}
                  className="px-4 py-3 rounded-2xl bg-slate-100 text-slate-700 font-medium flex items-center justify-center gap-2 hover:bg-slate-200"
                >
                  <PlusCircle size={17} /> Academia
                </button>
              </div>
            </div>
          </Card>

          <Card className="p-3 mb-5">
            <div className="grid grid-cols-2 md:grid-cols-4 gap-2">
              {tabs.map((tab) => {
                const Icon = tab.icon;
                const selected = activeTab === tab.id;

                return (
                  <button
                    key={tab.id}
                    onClick={() => setActiveTab(tab.id)}
                    className={`flex items-center justify-center gap-2 px-3 py-3 rounded-2xl text-sm font-medium transition ${
                      selected
                        ? "bg-slate-950 text-white"
                        : "bg-slate-50 text-slate-600 hover:bg-slate-100"
                    }`}
                  >
                    <Icon size={16} />
                    {tab.label}
                  </button>
                );
              })}
            </div>
          </Card>

          {activeTab === "summary" && (
            <div className="space-y-5">
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <StatCard
                  icon={Activity}
                  label="UA total"
                  value={totalUA.toLocaleString("pt-BR")}
                  sub="Soma das cargas salvas"
                  tone="emerald"
                />

                <StatCard
                  icon={TrendingUp}
                  label="PSE média"
                  value={avgPse}
                  sub="Média individual"
                  tone="amber"
                />

                <StatCard
                  icon={AlertTriangle}
                  label="ACWR"
                  value={acwrData.acwr ? acwrData.acwr.toFixed(2) : "-"}
                  sub={acwrData.status.label}
                  tone={acwrData.status.tone}
                />
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <StatCard
                  icon={Activity}
                  label="Carga aguda"
                  value={Math.round(acwrData.acuteLoad).toLocaleString("pt-BR")}
                  sub="Últimos 7 dias"
                  tone="emerald"
                />

                <StatCard
                  icon={TrendingUp}
                  label="Carga crônica"
                  value={Math.round(acwrData.chronicLoad).toLocaleString(
                    "pt-BR"
                  )}
                  sub="Média 28 dias"
                  tone="blue"
                />

                <StatCard
                  icon={AlertTriangle}
                  label="Maior UA"
                  value={maxUA}
                  sub="Maior carga registrada"
                  tone={maxUA >= 800 ? "red" : "slate"}
                />
              </div>

              <Card className="p-5">
                <h3 className="font-bold text-slate-950">
                  Evolução da carga interna
                </h3>

                <p className="text-sm text-slate-500 mb-5">
                  UA e PSE das sessões salvas para este atleta.
                </p>

                <div className="h-72">
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={chartData}>
                      <CartesianGrid strokeDasharray="3 3" vertical={false} />
                      <XAxis dataKey="date" />
                      <YAxis />
                      <Tooltip />

                      <Line
                        type="monotone"
                        dataKey="ua"
                        name="UA"
                        strokeWidth={3}
                        dot={{ r: 5 }}
                      />

                      <Line
                        type="monotone"
                        dataKey="pse"
                        name="PSE"
                        strokeWidth={2}
                        dot={{ r: 4 }}
                      />
                    </LineChart>
                  </ResponsiveContainer>
                </div>
              </Card>
            </div>
          )}

          {activeTab === "pre" && (
            <Card className="p-5">
              <h3 className="font-bold text-slate-950 mb-4">
                Histórico pré-treino
              </h3>

              {athletePreResponses.length === 0 ? (
                <div className="bg-slate-50 border border-slate-100 rounded-2xl p-5 text-sm text-slate-500">
                  Nenhuma resposta pré-treino registrada para este atleta.
                </div>
              ) : (
                <Table
                  columns={[
                    "Data",
                    "Sono",
                    "Fadiga",
                    "Dor",
                    "Estresse",
                    "Humor",
                    "Prontidão",
                  ]}
                  rows={athletePreResponses.map((item) => [
                    item.date,
                    item.sleep,
                    item.fatigue,
                    item.soreness,
                    item.stress,
                    item.mood,
                    item.readiness,
                  ])}
                />
              )}
            </Card>
          )}

          {activeTab === "post" && (
            <Card className="p-5">
              <h3 className="font-bold text-slate-950 mb-4">
                Histórico pós-treino
              </h3>

              {athletePostLoads.length === 0 ? (
                <div className="bg-slate-50 border border-slate-100 rounded-2xl p-5 text-sm text-slate-500">
                  Nenhuma carga registrada para este atleta.
                </div>
              ) : (
                <Table
                  columns={["Data", "Sessão", "Min", "PSE", "UA"]}
                  rows={athletePostLoads.map((item) => [
                    item.date,
                    item.sessionType,
                    item.duration,
                    item.rpe,
                    item.ua,
                  ])}
                />
              )}
            </Card>
          )}

          {activeTab === "gym" && (
            <Card className="p-5">
              <h3 className="font-bold text-slate-950 mb-4">
                Histórico academia
              </h3>

              {athleteGymRecords.length === 0 ? (
                <div className="bg-slate-50 border border-slate-100 rounded-2xl p-5 text-sm text-slate-500">
                  Nenhuma sessão de academia registrada para este atleta.
                </div>
              ) : (
                <Table
                  columns={[
                    "Data",
                    "Tipo",
                    "Exercício",
                    "Séries",
                    "Reps",
                    "Carga",
                    "PSE",
                  ]}
                  rows={athleteGymRecords.map((item) => [
                    item.date,
                    item.trainingType,
                    item.exercise,
                    item.sets,
                    item.reps,
                    item.load,
                    item.rpe,
                  ])}
                />
              )}
            </Card>
          )}
        </div>
      </div>
    </motion.div>
  );
}