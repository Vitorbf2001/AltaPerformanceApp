import { useEffect, useState } from "react";
import { motion } from "framer-motion";
import { ArrowLeft, CalendarDays, Pencil, Trash2, X } from "lucide-react";

import Card from "../components/Card.jsx";
import Header from "../components/Header.jsx";

const initialForm = {
  athleteId: "",
  date: "",
  sleep: 3,
  fatigue: 3,
  soreness: 3,
  stress: 3,
  mood: 3,
  readiness: 5,
  notes: "",
};

export default function PreTraining({
  athletes,
  selectedAthlete,
  preTrainingResponses,
  onAddPreTrainingResponse,
  onUpdatePreTrainingResponse,
  onDeletePreTrainingResponse,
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

  const handleSubmit = (event) => {
    event.preventDefault();

    const responseData = {
      id: editingId,
      athleteId: form.athleteId,
      athleteName: athleteSelectedInForm?.name || "Atleta não informado",
      category: athleteSelectedInForm?.category || "Sem categoria",
      date: form.date || "Sem data",
      sleep: Number(form.sleep) || 0,
      fatigue: Number(form.fatigue) || 0,
      soreness: Number(form.soreness) || 0,
      stress: Number(form.stress) || 0,
      mood: Number(form.mood) || 0,
      readiness: Number(form.readiness) || 0,
      notes: form.notes || "",
    };

    if (editingId) {
      onUpdatePreTrainingResponse(responseData);
      setEditingId(null);
    } else {
      onAddPreTrainingResponse(responseData);
    }

    setForm({
      ...initialForm,
      athleteId: selectedAthlete?.id || "",
    });

    if (selectedAthlete && onBackToAthleteProfile) {
      onBackToAthleteProfile();
    }
  };

  const handleEdit = (response) => {
    setEditingId(response.id);

    setForm({
      athleteId: response.athleteId || "",
      date: response.date || "",
      sleep: response.sleep || 3,
      fatigue: response.fatigue || 3,
      soreness: response.soreness || 3,
      stress: response.stress || 3,
      mood: response.mood || 3,
      readiness: response.readiness || 5,
      notes: response.notes || "",
    });
  };

  const handleCancelEdit = () => {
    setEditingId(null);

    setForm({
      ...initialForm,
      athleteId: selectedAthlete?.id || "",
    });
  };

  const handleDelete = (responseId) => {
    const confirmDelete = window.confirm(
      "Tem certeza que deseja excluir essa resposta de pré-treino?"
    );

    if (!confirmDelete) return;

    onDeletePreTrainingResponse(responseId);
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
        title="Pré-treino"
        subtitle={
          selectedAthlete
            ? `Registro de prontidão para ${selectedAthlete.name}.`
            : "Controle de prontidão, sono, dor muscular, fadiga, estresse e humor."
        }
      />

      <div className="grid grid-cols-1 xl:grid-cols-3 gap-5">
        <Card className="p-5 xl:col-span-1">
          <div className="flex items-center justify-between gap-3 mb-4">
            <h3 className="font-bold text-slate-950">
              {editingId ? "Editar resposta" : "Nova resposta"}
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
            <div className="mb-4 bg-blue-50 border border-blue-100 rounded-2xl p-4">
              <p className="text-xs text-blue-600 font-medium">
                Atleta selecionado pelo perfil
              </p>
              <p className="text-sm font-bold text-blue-800 mt-1">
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

            <ScaleInput
              label="Qualidade do sono"
              value={form.sleep}
              onChange={(value) => updateField("sleep", value)}
              min={1}
              max={5}
            />

            <ScaleInput
              label="Dor muscular"
              value={form.soreness}
              onChange={(value) => updateField("soreness", value)}
              min={1}
              max={5}
            />

            <ScaleInput
              label="Fadiga"
              value={form.fatigue}
              onChange={(value) => updateField("fatigue", value)}
              min={1}
              max={5}
            />

            <ScaleInput
              label="Estresse"
              value={form.stress}
              onChange={(value) => updateField("stress", value)}
              min={1}
              max={5}
            />

            <ScaleInput
              label="Humor"
              value={form.mood}
              onChange={(value) => updateField("mood", value)}
              min={1}
              max={5}
            />

            <ScaleInput
              label="Prontidão"
              value={form.readiness}
              onChange={(value) => updateField("readiness", value)}
              min={1}
              max={10}
            />

            <label className="block">
              <span className="text-sm font-medium text-slate-700">
                Observações
              </span>

              <textarea
                className="mt-1 w-full h-24 rounded-2xl border border-slate-200 bg-white px-4 py-3 outline-none focus:ring-2 focus:ring-blue-300"
                placeholder="Observações do pré-treino..."
                value={form.notes}
                onChange={(event) => updateField("notes", event.target.value)}
              />
            </label>

            <button
              type="submit"
              className="w-full py-3 rounded-2xl bg-slate-950 text-white font-medium"
            >
              {editingId ? "Salvar alterações" : "Salvar resposta"}
            </button>
          </form>
        </Card>

        <Card className="p-5 xl:col-span-2">
          <h3 className="font-bold text-slate-950 mb-4">
            Respostas registradas
          </h3>

          {preTrainingResponses.length === 0 ? (
            <div className="bg-slate-50 border border-slate-100 rounded-2xl p-5 text-sm text-slate-500">
              Nenhuma resposta registrada ainda. Preencha o formulário ao lado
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
                      "Sono",
                      "Fadiga",
                      "Dor",
                      "Estresse",
                      "Humor",
                      "Prontidão",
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
                  {preTrainingResponses.map((item) => (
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
                        {item.sleep}
                      </td>
                      <td className="py-4 px-3 text-sm text-slate-700">
                        {item.fatigue}
                      </td>
                      <td className="py-4 px-3 text-sm text-slate-700">
                        {item.soreness}
                      </td>
                      <td className="py-4 px-3 text-sm text-slate-700">
                        {item.stress}
                      </td>
                      <td className="py-4 px-3 text-sm text-slate-700">
                        {item.mood}
                      </td>
                      <td className="py-4 px-3 text-sm text-slate-700">
                        {item.readiness}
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

function ScaleInput({ label, value, onChange, min, max }) {
  return (
    <label className="block">
      <div className="flex items-center justify-between">
        <span className="text-sm font-medium text-slate-700">{label}</span>
        <span className="text-sm font-bold text-blue-600">{value}</span>
      </div>

      <input
        type="range"
        min={min}
        max={max}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className="mt-2 w-full"
      />

      <div className="flex justify-between text-xs text-slate-400 mt-1">
        <span>{min}</span>
        <span>{max}</span>
      </div>
    </label>
  );
}