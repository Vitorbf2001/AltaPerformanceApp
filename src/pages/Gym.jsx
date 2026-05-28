import { useEffect, useState } from "react";
import { motion } from "framer-motion";
import {
  ArrowLeft,
  CalendarDays,
  Pencil,
  Trash2,
  X,
  PlusCircle,
} from "lucide-react";

import Card from "../components/Card.jsx";
import Header from "../components/Header.jsx";

const initialForm = {
  athleteId: "",
  date: "",
  trainingType: "",
  rpe: 5,
  notes: "",
};

const initialExercise = {
  exercise: "",
  sets: "",
  reps: "",
  load: "",
};

export default function Gym({
  athletes,
  selectedAthlete,
  gymRecords,
  onAddGymRecord,
  onUpdateGymRecord,
  onDeleteGymRecord,
  onBackToAthleteProfile,
}) {
  const [form, setForm] = useState(initialForm);
  const [exercises, setExercises] = useState([{ ...initialExercise, id: 1 }]);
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

  const updateExercise = (exerciseId, field, value) => {
    setExercises((currentExercises) =>
      currentExercises.map((item) =>
        item.id === exerciseId ? { ...item, [field]: value } : item
      )
    );
  };

  const addExercise = () => {
    setExercises((currentExercises) => [
      ...currentExercises,
      {
        ...initialExercise,
        id: Date.now(),
      },
    ]);
  };

  const removeExercise = (exerciseId) => {
    if (exercises.length === 1) return;

    setExercises((currentExercises) =>
      currentExercises.filter((item) => item.id !== exerciseId)
    );
  };

  const athleteSelectedInForm = athletes.find(
    (athlete) => String(athlete.id) === String(form.athleteId)
  );

  const resetForm = () => {
    setForm({
      ...initialForm,
      athleteId: selectedAthlete?.id || "",
    });

    setExercises([{ ...initialExercise, id: 1 }]);
    setEditingId(null);
  };

  const handleSubmit = (event) => {
    event.preventDefault();

    const validExercises = exercises.filter(
      (item) => item.exercise || item.sets || item.reps || item.load
    );

    if (validExercises.length === 0) {
      alert("Adicione pelo menos um exercício.");
      return;
    }

    if (editingId) {
      const exercise = validExercises[0];

      const recordData = {
        id: editingId,
        athleteId: form.athleteId,
        athleteName: athleteSelectedInForm?.name || "Atleta não informado",
        category: athleteSelectedInForm?.category || "Sem categoria",
        date: form.date || "Sem data",
        trainingType: form.trainingType || "Não informado",
        exercise: exercise.exercise || "Não informado",
        sets: exercise.sets || "-",
        reps: exercise.reps || "-",
        load: exercise.load || "-",
        rpe: Number(form.rpe) || 0,
        notes: form.notes || "",
      };

      onUpdateGymRecord(recordData);
      resetForm();

      if (selectedAthlete && onBackToAthleteProfile) {
        onBackToAthleteProfile();
      }

      return;
    }

    const recordsToSave = validExercises.map((exercise) => ({
      athleteId: form.athleteId,
      athleteName: athleteSelectedInForm?.name || "Atleta não informado",
      category: athleteSelectedInForm?.category || "Sem categoria",
      date: form.date || "Sem data",
      trainingType: form.trainingType || "Não informado",
      exercise: exercise.exercise || "Não informado",
      sets: exercise.sets || "-",
      reps: exercise.reps || "-",
      load: exercise.load || "-",
      rpe: Number(form.rpe) || 0,
      notes: form.notes || "",
    }));

    onAddGymRecord(recordsToSave);
    resetForm();

    if (selectedAthlete && onBackToAthleteProfile) {
      onBackToAthleteProfile();
    }
  };

  const handleEdit = (record) => {
    setEditingId(record.id);

    setForm({
      athleteId: record.athleteId || "",
      date: record.date || "",
      trainingType: record.trainingType || "",
      rpe: record.rpe || 5,
      notes: record.notes || "",
    });

    setExercises([
      {
        id: 1,
        exercise: record.exercise || "",
        sets: record.sets || "",
        reps: record.reps || "",
        load: record.load || "",
      },
    ]);
  };

  const handleCancelEdit = () => {
    resetForm();
  };

  const handleDelete = (recordId) => {
    const confirmDelete = window.confirm(
      "Tem certeza que deseja excluir esse exercício da sessão de academia?"
    );

    if (!confirmDelete) return;

    onDeleteGymRecord(recordId);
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
        title="Academia"
        subtitle={
          selectedAthlete
            ? `Registro de academia para ${selectedAthlete.name}.`
            : "Controle de exercícios, séries, repetições, carga e PSE do treino do dia."
        }
      />

      <div className="grid grid-cols-1 xl:grid-cols-3 gap-5">
        <Card className="p-5">
          <div className="flex items-center justify-between gap-3 mb-4">
            <h3 className="font-bold text-slate-950">
              {editingId ? "Editar exercício" : "Nova sessão"}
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
            <div className="mb-4 bg-slate-100 border border-slate-200 rounded-2xl p-4">
              <p className="text-xs text-slate-600 font-medium">
                Atleta selecionado pelo perfil
              </p>
              <p className="text-sm font-bold text-slate-800 mt-1">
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
              label="Tipo de treino"
              value={form.trainingType}
              onChange={(value) => updateField("trainingType", value)}
              options={[
                { value: "", label: "Selecione" },
                { value: "Academia", label: "Academia" },
                { value: "Campo + Academia", label: "Campo + Academia" },
                { value: "Força", label: "Força" },
                { value: "Potência", label: "Potência" },
                { value: "Preventivo", label: "Preventivo" },
                { value: "Recovery", label: "Recovery" },
                { value: "Core", label: "Core" },
              ]}
            />

            <div className="rounded-3xl bg-blue-50 border border-blue-100 p-4">
              <ScaleInput
                label="PSE do treino do dia"
                value={form.rpe}
                min={1}
                max={10}
                onChange={(value) => updateField("rpe", value)}
              />

              <p className="text-xs text-blue-700 mt-2">
                Esse PSE representa a percepção geral do treino do dia. Se o
                atleta fez campo e academia, use o mesmo PSE da sessão completa.
              </p>
            </div>

            <div className="space-y-3">
              <div className="flex items-center justify-between gap-3">
                <h4 className="font-bold text-slate-950">
                  Exercícios da sessão
                </h4>

                {!editingId && (
                  <button
                    type="button"
                    onClick={addExercise}
                    className="px-3 py-2 rounded-xl bg-blue-50 text-blue-700 text-xs font-medium flex items-center gap-1 hover:bg-blue-100"
                  >
                    <PlusCircle size={14} />
                    Adicionar
                  </button>
                )}
              </div>

              {exercises.map((exercise, index) => (
                <div
                  key={exercise.id}
                  className="rounded-3xl border border-slate-100 bg-slate-50 p-4 space-y-3"
                >
                  <div className="flex items-center justify-between gap-3">
                    <p className="font-semibold text-slate-700">
                      Exercício {index + 1}
                    </p>

                    {!editingId && exercises.length > 1 && (
                      <button
                        type="button"
                        onClick={() => removeExercise(exercise.id)}
                        className="text-xs px-2 py-1 rounded-lg bg-red-50 text-red-700"
                      >
                        Remover
                      </button>
                    )}
                  </div>

                  <Input
                    label="Exercício"
                    placeholder="Ex: Agachamento"
                    value={exercise.exercise}
                    onChange={(value) =>
                      updateExercise(exercise.id, "exercise", value)
                    }
                  />

                  <div className="grid grid-cols-2 gap-3">
                    <Input
                      label="Séries"
                      placeholder="Ex: 4"
                      value={exercise.sets}
                      onChange={(value) =>
                        updateExercise(exercise.id, "sets", value)
                      }
                    />

                    <Input
                      label="Repetições"
                      placeholder="Ex: 6"
                      value={exercise.reps}
                      onChange={(value) =>
                        updateExercise(exercise.id, "reps", value)
                      }
                    />
                  </div>

                  <Input
                    label="Carga"
                    placeholder="Ex: 80kg ou peso corporal"
                    value={exercise.load}
                    onChange={(value) =>
                      updateExercise(exercise.id, "load", value)
                    }
                  />
                </div>
              ))}
            </div>

            <label className="block">
              <span className="text-sm font-medium text-slate-700">
                Observações gerais da sessão
              </span>

              <textarea
                className="mt-1 w-full h-24 rounded-2xl border border-slate-200 bg-white px-4 py-3 outline-none focus:ring-2 focus:ring-blue-300"
                placeholder="Observações da sessão de academia..."
                value={form.notes}
                onChange={(event) => updateField("notes", event.target.value)}
              />
            </label>

            <button
              type="submit"
              className="w-full py-3 rounded-2xl bg-slate-950 text-white font-medium"
            >
              {editingId ? "Salvar alterações" : "Salvar sessão"}
            </button>
          </form>
        </Card>

        <Card className="p-5 xl:col-span-2">
          <h3 className="font-bold text-slate-950 mb-4">
            Exercícios registrados
          </h3>

          {gymRecords.length === 0 ? (
            <div className="bg-slate-50 border border-slate-100 rounded-2xl p-5 text-sm text-slate-500">
              Nenhuma sessão registrada ainda. Preencha o formulário ao lado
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
                      "Tipo",
                      "Exercício",
                      "Séries",
                      "Reps",
                      "Carga",
                      "PSE Dia",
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
                  {gymRecords.map((item) => (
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
                        {item.trainingType}
                      </td>

                      <td className="py-4 px-3 text-sm text-slate-700 font-semibold">
                        {item.exercise}
                      </td>

                      <td className="py-4 px-3 text-sm text-slate-700">
                        {item.sets}
                      </td>

                      <td className="py-4 px-3 text-sm text-slate-700">
                        {item.reps}
                      </td>

                      <td className="py-4 px-3 text-sm text-slate-700">
                        {item.load}
                      </td>

                      <td className="py-4 px-3 text-sm text-slate-700">
                        {item.rpe}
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