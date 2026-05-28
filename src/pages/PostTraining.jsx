import { useEffect, useState } from "react";
import { motion } from "framer-motion";
import { ArrowLeft, CalendarDays, Pencil, Trash2, X } from "lucide-react";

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
import Header from "../components/Header.jsx";

import { loadData } from "../data/mockData.js";
import { acwrStatus } from "../utils/calculations.js";

const initialForm = {
  athleteId: "",
  date: "",
  sessionType: "",
  duration: 60,
  rpe: 7,
  notes: "",
};

export default function PostTraining({
  athletes,
  selectedAthlete,
  postTrainingLoads,
  onAddPostTrainingLoad,
  onUpdatePostTrainingLoad,
  onDeletePostTrainingLoad,
  onBackToAthleteProfile,
}) {
  const [form, setForm] = useState(initialForm);
  const [editingId, setEditingId] = useState(null);

  useEffect(() => {
    if (selectedAthlete) {
      setForm((currentForm) => ({
        ...currentForm,
        athleteId: selectedAthlete.id,
      }));
    }
  }, [selectedAthlete]);

  const updateField = (field, value) => {
    setForm((currentForm) => ({
      ...currentForm,
      [field]: value,
    }));
  };

  const athleteSelectedInForm = athletes.find(
    (athlete) => String(athlete.id) === String(form.athleteId)
  );

  const ua = Number(form.duration || 0) * Number(form.rpe || 0);

  const handleSubmit = (event) => {
    event.preventDefault();

    const loadDataToSave = {
      id: editingId,
      athleteId: form.athleteId,
      athleteName: athleteSelectedInForm?.name || "Atleta não informado",
      category: athleteSelectedInForm?.category || "Sem categoria",
      date: form.date || "Sem data",
      sessionType: form.sessionType || "Treino",
      duration: Number(form.duration) || 0,
      rpe: Number(form.rpe) || 0,
      ua,
      notes: form.notes || "",
    };

    if (editingId) {
      onUpdatePostTrainingLoad(loadDataToSave);
      setEditingId(null);
    } else {
      onAddPostTrainingLoad(loadDataToSave);
    }

    setForm({
      ...initialForm,
      athleteId: selectedAthlete?.id || "",
    });

    if (selectedAthlete && onBackToAthleteProfile) {
      onBackToAthleteProfile();
    }
  };

  const handleEdit = (load) => {
    setEditingId(load.id);

    setForm({
      athleteId: load.athleteId || "",
      date: load.date || "",
      sessionType: load.sessionType || "",
      duration: load.duration || 60,
      rpe: load.rpe || 7,
      notes: load.notes || "",
    });
  };

  const handleCancelEdit = () => {
    setEditingId(null);

    setForm({
      ...initialForm,
      athleteId: selectedAthlete?.id || "",
    });
  };

  const handleDelete = (loadId) => {
    const confirmDelete = window.confirm(
      "Tem certeza que deseja excluir essa carga pós-treino?"
    );

    if (!confirmDelete) return;

    onDeletePostTrainingLoad(loadId);
  };

  return (
    <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }}>
      {selectedAthlete && (
        <button
          onClick={onBackToAthleteProfile}
          className="mb-5 flex items-center gap-2 text-slate-600 hover:text-slate-950"
        >
          <ArrowLeft size={18} /> Voltar para o perfil
        </button>
      )}

      <Header
        title="Pós-treino"
        subtitle={
          selectedAthlete
            ? `Registro de carga para ${selectedAthlete.name}.`
            : "Registro da sessão, PSE e cálculo automático da unidade arbitrária."
        }
      />

      <div className="grid grid-cols-1 xl:grid-cols-3 gap-5">
        <Card className="p-5">
          <div className="flex items-center justify-between gap-3 mb-4">
            <h3 className="font-bold text-slate-950">
              {editingId ? "Editar carga" : "Nova carga"}
            </h3>

            {editingId && (
              <button
                type="button"
                onClick={handleCancelEdit}
                className="text-xs px-3 py-2 rounded-xl bg-slate-100 text-slate-600 font-medium flex items-center gap-1"
              >
                <X size={14} />
                Cancelar
              </button>
            )}
          </div>

          {selectedAthlete && (
            <div className="mb-4 bg-emerald-50 border border-emerald-100 rounded-2xl p-4">
              <p className="text-xs text-emerald-600 font-medium">
                Atleta selecionado pelo perfil
              </p>
              <p className="text-sm font-bold text-emerald-800 mt-1">
                {selectedAthlete.name} • {selectedAthlete.category}
              </p>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <Select
              label="Atleta"
              value={form.athleteId}
              onChange={(value) => updateField("athleteId", value)}
              options={[
                { value: "", label: "Selecione o atleta" },
                ...athletes.map((athlete) => ({
                  value: athlete.id,
                  label: `${athlete.name} • ${athlete.category}`,
                })),
              ]}
            />

            <Input
              label="Data"
              type="date"
              value={form.date}
              onChange={(value) => updateField("date", value)}
              icon={CalendarDays}
            />

            <Input
              label="Categoria"
              value={athleteSelectedInForm?.category || ""}
              onChange={() => {}}
              disabled
              placeholder="Preenchida pelo atleta"
            />

            <Select
              label="Tipo de sessão"
              value={form.sessionType}
              onChange={(value) => updateField("sessionType", value)}
              options={[
                { value: "", label: "Selecione" },
                { value: "Treino", label: "Treino" },
                { value: "Jogo", label: "Jogo" },
                { value: "Academia", label: "Academia" },
                { value: "Regenerativo", label: "Regenerativo" },
              ]}
            />

            <Input
              label="Duração em minutos"
              type="number"
              value={form.duration}
              onChange={(value) => updateField("duration", value)}
            />

            <Input
              label="PSE/RPE"
              type="number"
              value={form.rpe}
              onChange={(value) => updateField("rpe", value)}
            />

            <div className="bg-blue-50 rounded-3xl p-4 border border-blue-100">
              <p className="text-sm text-blue-700">Unidade Arbitrária</p>

              <p className="text-4xl font-bold text-blue-700 mt-1">{ua}</p>

              <p className="text-xs text-blue-600 mt-1">
                {form.duration || 0} min x PSE {form.rpe || 0}
              </p>
            </div>

            <label className="block">
              <span className="text-sm font-medium text-slate-700">
                Observações
              </span>

              <textarea
                className="mt-1 w-full h-24 rounded-2xl border border-slate-200 bg-white px-4 py-3 outline-none focus:ring-2 focus:ring-blue-300"
                placeholder="Observações da sessão..."
                value={form.notes}
                onChange={(event) => updateField("notes", event.target.value)}
              />
            </label>

            <button
              type="submit"
              className="w-full py-3 rounded-2xl bg-slate-950 text-white font-medium"
            >
              {editingId ? "Salvar alterações" : "Salvar carga"}
            </button>
          </form>
        </Card>

        <div className="xl:col-span-2 space-y-5">
          <Card className="p-5">
            <div className="flex items-center justify-between mb-5">
              <div>
                <h3 className="font-bold text-slate-950">ACWR Ratio</h3>

                <p className="text-sm text-slate-500">
                  Relação entre carga aguda e crônica.
                </p>
              </div>

              <span
                className={`text-xs px-3 py-1 rounded-full border ${
                  acwrStatus(loadData[5].acwr).className
                }`}
              >
                {acwrStatus(loadData[5].acwr).label}
              </span>
            </div>

            <div className="h-72">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={loadData}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} />
                  <XAxis dataKey="date" />
                  <YAxis domain={[0, 2]} />
                  <Tooltip />

                  <Line
                    type="monotone"
                    dataKey="acwr"
                    strokeWidth={3}
                    dot={{ r: 5 }}
                  />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </Card>

          <Card className="p-5">
            <h3 className="font-bold text-slate-950 mb-4">
              Cargas registradas
            </h3>

            {postTrainingLoads.length === 0 ? (
              <div className="bg-slate-50 border border-slate-100 rounded-2xl p-5 text-sm text-slate-500">
                Nenhuma carga registrada ainda. Preencha o formulário ao lado
                para testar.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left">
                  <thead>
                    <tr className="border-b border-slate-100">
                      {[
                        "Data",
                        "Atleta",
                        "Categoria",
                        "Sessão",
                        "Min",
                        "PSE",
                        "UA",
                        "Ações",
                      ].map((column) => (
                        <th
                          key={column}
                          className="py-3 px-3 text-sm font-semibold text-slate-500"
                        >
                          {column}
                        </th>
                      ))}
                    </tr>
                  </thead>

                  <tbody>
                    {postTrainingLoads.map((item) => (
                      <tr
                        key={item.id}
                        className="border-b border-slate-50 hover:bg-slate-50"
                      >
                        <td className="py-4 px-3 text-sm text-slate-700">
                          {item.date}
                        </td>
                        <td className="py-4 px-3 text-sm text-slate-700">
                          {item.athleteName}
                        </td>
                        <td className="py-4 px-3 text-sm text-slate-700">
                          {item.category}
                        </td>
                        <td className="py-4 px-3 text-sm text-slate-700">
                          {item.sessionType}
                        </td>
                        <td className="py-4 px-3 text-sm text-slate-700">
                          {item.duration}
                        </td>
                        <td className="py-4 px-3 text-sm text-slate-700">
                          {item.rpe}
                        </td>
                        <td className="py-4 px-3 text-sm text-slate-700 font-semibold">
                          {item.ua}
                        </td>
                        <td className="py-4 px-3 text-sm text-slate-700">
                          <div className="flex items-center gap-2">
                            <button
                              onClick={() => handleEdit(item)}
                              className="px-3 py-2 rounded-xl bg-blue-50 text-blue-700 font-medium flex items-center gap-1"
                            >
                              <Pencil size={14} />
                              Editar
                            </button>

                            <button
                              onClick={() => handleDelete(item.id)}
                              className="px-3 py-2 rounded-xl bg-red-50 text-red-700 font-medium flex items-center gap-1"
                            >
                              <Trash2 size={14} />
                              Excluir
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Card>
        </div>
      </div>
    </motion.div>
  );
}

function Input({
  label,
  placeholder,
  value,
  onChange,
  type = "text",
  icon: Icon,
  disabled = false,
}) {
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
          type={type}
          className={`w-full rounded-2xl border border-slate-200 bg-white py-3 ${
            Icon ? "pl-10 pr-4" : "px-4"
          } outline-none focus:ring-2 focus:ring-blue-300 disabled:bg-slate-50 disabled:text-slate-400`}
          placeholder={placeholder}
          value={value}
          disabled={disabled}
          onChange={(event) => onChange(event.target.value)}
        />
      </div>
    </label>
  );
}

function Select({ label, value, onChange, options }) {
  return (
    <label className="block">
      <span className="text-sm font-medium text-slate-700">{label}</span>

      <select
        className="mt-1 w-full rounded-2xl border border-slate-200 bg-white px-4 py-3 outline-none focus:ring-2 focus:ring-blue-300"
        value={value}
        onChange={(event) => onChange(event.target.value)}
      >
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
    </label>
  );
} 