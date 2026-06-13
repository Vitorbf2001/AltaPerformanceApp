import { useMemo, useState } from "react";
import { motion } from "framer-motion";
import {
  CalendarDays,
  CheckCircle2,
  Clock,
  Edit3,
  Save,
  Target,
  Trash2,
  Trophy,
  User,
  Zap,
} from "lucide-react";

import Card from "../components/Card.jsx";
import Header from "../components/Header.jsx";

const initialForm = {
  athleteId: "",
  trainingDate: new Date().toISOString().slice(0, 10),
  title: "",
  trainingType: "",
  goal: "",
  plannedDuration: "",
  expectedRpe: 5,
  blocks: "",
  notes: "",
  status: "Planejado",
};

const defaultTrainingTypes = [
  "Força",
  "Resistência",
  "Velocidade",
  "Agilidade",
  "Mobilidade",
  "Recovery",
  "Técnico complementar",
  "Condicionamento",
  "Prevenção",
];

const trainingTypesBySport = {
  "Corrida de rua": [
    "Rodagem leve",
    "Intervalado",
    "Longão",
    "Ritmo",
    "Regenerativo",
    "Força complementar",
    "Mobilidade",
  ],
  Futebol: [
    "Força",
    "Velocidade",
    "Agilidade",
    "Resistência",
    "Potência",
    "Recovery",
    "Prevenção",
    "Técnico complementar",
  ],
  Futsal: [
    "Força",
    "Velocidade",
    "Agilidade",
    "Resistência",
    "Potência",
    "Recovery",
    "Prevenção",
    "Técnico complementar",
  ],
  Futevôlei: [
    "Deslocamento na areia",
    "Potência de salto",
    "Core",
    "Mobilidade",
    "Força",
    "Recovery",
    "Técnico complementar",
  ],
  Vôlei: [
    "Potência de salto",
    "Força",
    "Agilidade",
    "Mobilidade",
    "Core",
    "Prevenção",
    "Recovery",
  ],
  "Beach Tennis": [
    "Deslocamento na areia",
    "Agilidade",
    "Core",
    "Mobilidade",
    "Força",
    "Recovery",
    "Técnico complementar",
  ],
  Tênis: [
    "Agilidade",
    "Força",
    "Resistência",
    "Mobilidade",
    "Core",
    "Recovery",
    "Técnico complementar",
  ],
  "Artes marciais": [
    "Condicionamento",
    "Força",
    "Mobilidade",
    "Core",
    "Potência",
    "Recovery",
    "Técnico complementar",
  ],
  Musculação: [
    "Força",
    "Hipertrofia",
    "Resistência muscular",
    "Potência",
    "Mobilidade",
    "Recovery",
  ],
  Ciclismo: [
    "Rodagem leve",
    "Intervalado",
    "Longão",
    "Ritmo",
    "Regenerativo",
    "Força complementar",
  ],
  Triathlon: [
    "Corrida",
    "Bike",
    "Natação",
    "Transição",
    "Força complementar",
    "Recovery",
  ],
};

export default function Planning({
  athletes,
  trainingPlans,
  onAddTrainingPlan,
  onUpdateTrainingPlan,
  onDeleteTrainingPlan,
  onCompleteTrainingPlan,
}) {
  const [form, setForm] = useState(initialForm);
  const [editingPlan, setEditingPlan] = useState(null);
  const [successMessage, setSuccessMessage] = useState("");

  const selectedAthlete = useMemo(
    () =>
      athletes.find((athlete) => String(athlete.id) === String(form.athleteId)),
    [athletes, form.athleteId]
  );

  const selectedSport = useMemo(() => {
    if (!selectedAthlete) return "";

    if (selectedAthlete.sport === "Outro" && selectedAthlete.sportOther) {
      return selectedAthlete.sportOther;
    }

    return selectedAthlete.sport || "";
  }, [selectedAthlete]);

  const trainingTypeOptions = useMemo(() => {
    if (!selectedAthlete?.sport) return defaultTrainingTypes;

    return trainingTypesBySport[selectedAthlete.sport] || defaultTrainingTypes;
  }, [selectedAthlete]);

  const expectedLoad = useMemo(() => {
    const duration = Number(form.plannedDuration) || 0;
    const rpe = Number(form.expectedRpe) || 0;

    return duration * rpe;
  }, [form.plannedDuration, form.expectedRpe]);

  const filteredPlans = useMemo(() => {
    return [...trainingPlans].sort((a, b) => {
      const dateA = new Date(a.trainingDate || 0).getTime();
      const dateB = new Date(b.trainingDate || 0).getTime();

      return dateB - dateA;
    });
  }, [trainingPlans]);

  const updateField = (field, value) => {
    if (field === "athleteId") {
      const athlete = athletes.find(
        (item) => String(item.id) === String(value)
      );

      setForm((currentForm) => ({
        ...currentForm,
        athleteId: value,
        trainingType: "",
        title: athlete?.sport
          ? `Treino de ${athlete.sport === "Outro" ? athlete.sportOther : athlete.sport}`
          : currentForm.title,
      }));

      return;
    }

    setForm((currentForm) => ({
      ...currentForm,
      [field]: value,
    }));
  };

  const resetForm = () => {
    setForm(initialForm);
    setEditingPlan(null);
  };

  const handleSubmit = async (event) => {
    event.preventDefault();

    if (!selectedAthlete) {
      alert("Selecione o atleta.");
      return;
    }

    if (!form.trainingDate) {
      alert("Selecione a data do treino.");
      return;
    }

    if (!form.title.trim()) {
      alert("Informe o título do treino.");
      return;
    }

    if (!form.trainingType) {
      alert("Selecione o tipo de treino.");
      return;
    }

    if (!form.goal.trim()) {
      alert("Informe o objetivo da sessão.");
      return;
    }

    if (!form.plannedDuration || Number(form.plannedDuration) <= 0) {
      alert("Informe a duração planejada em minutos.");
      return;
    }

    if (!form.blocks.trim()) {
      alert("Descreva os blocos do treino.");
      return;
    }

    const trainingPlanData = {
      ...form,
      athleteId: selectedAthlete.id,
      athleteName: selectedAthlete.name,
      category: selectedAthlete.category,
      sport: selectedAthlete.sport,
      sportOther: selectedAthlete.sportOther,
      plannedDuration: Number(form.plannedDuration),
      expectedRpe: Number(form.expectedRpe),
      expectedLoad,
      status: form.status || "Planejado",
    };

    if (editingPlan) {
      await onUpdateTrainingPlan({
        ...editingPlan,
        ...trainingPlanData,
      });

      setSuccessMessage("Treino editado com sucesso.");
      resetForm();
    } else {
      await onAddTrainingPlan(trainingPlanData);

      setSuccessMessage("Treino planejado salvo com sucesso.");
      resetForm();
    }

    setTimeout(() => {
      setSuccessMessage("");
    }, 2500);
  };

  const handleEdit = (plan) => {
    setEditingPlan(plan);

    setForm({
      athleteId: plan.athleteId || "",
      trainingDate: plan.trainingDate || new Date().toISOString().slice(0, 10),
      title: plan.title || "",
      trainingType: plan.trainingType || "",
      goal: plan.goal || "",
      plannedDuration: plan.plannedDuration || "",
      expectedRpe: plan.expectedRpe || 5,
      blocks: plan.blocks || "",
      notes: plan.notes || "",
      status: plan.status || "Planejado",
    });

    window.scrollTo({
      top: 0,
      behavior: "smooth",
    });
  };

  const handleDelete = async (planId) => {
    const confirmDelete = window.confirm(
      "Tem certeza que deseja excluir este treino planejado?"
    );

    if (!confirmDelete) return;

    await onDeleteTrainingPlan(planId);
  };

  const handleComplete = async (planId) => {
    await onCompleteTrainingPlan(planId);
  };

  return (
    <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }}>
      <Header
        title="Planejamento de treinos"
        subtitle="Prescreva treinos por atleta, puxando automaticamente esporte, nível e objetivo cadastrados."
      />

      {successMessage && (
        <div className="mb-5 rounded-2xl border border-emerald-100 bg-emerald-50 text-emerald-700 px-5 py-4 flex items-center gap-2 font-medium">
          <CheckCircle2 size={18} />
          {successMessage}
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-5">
        <Card className="p-5">
          <div className="flex items-center justify-between gap-3 mb-5">
            <div>
              <h3 className="font-bold text-slate-950">Selecionar atleta</h3>
              <p className="text-sm text-slate-500 mt-1">
                Ao selecionar o atleta, o esporte e o perfil esportivo serão
                puxados automaticamente.
              </p>
            </div>

            <div className="w-11 h-11 rounded-2xl bg-purple-600 text-white flex items-center justify-center">
              <User size={20} />
            </div>
          </div>

          <div className="grid grid-cols-1 xl:grid-cols-3 gap-4">
            <Select
              label="Atleta"
              value={form.athleteId}
              onChange={(value) => updateField("athleteId", value)}
              options={[
                { value: "", label: "Selecione o atleta" },
                ...athletes.map((athlete) => ({
                  value: athlete.id,
                  label: `${athlete.name} • ${
                    athlete.sport === "Outro"
                      ? athlete.sportOther || "Outro esporte"
                      : athlete.sport || "Sem esporte"
                  }`,
                })),
              ]}
            />

            <InfoCard
              label="Esporte"
              value={selectedSport || "Selecione um atleta"}
              icon={Trophy}
            />

            <InfoCard
              label="Objetivo"
              value={selectedAthlete?.mainGoal || "Selecione um atleta"}
              icon={Target}
            />
          </div>

          {selectedAthlete && (
            <div className="grid grid-cols-1 md:grid-cols-4 gap-3 mt-4">
              <SmallInfo label="Nível" value={selectedAthlete.level || "-"} />
              <SmallInfo
                label="Categoria"
                value={selectedAthlete.category || "-"}
              />
              <SmallInfo
                label="Dias disponíveis"
                value={selectedAthlete.trainingDays || "-"}
              />
              <SmallInfo
                label="Local"
                value={selectedAthlete.trainingLocation || "-"}
              />
            </div>
          )}
        </Card>

        <Card className="p-5">
          <div className="flex items-center justify-between gap-3 mb-5">
            <div>
              <h3 className="font-bold text-slate-950">
                Montagem do treino
              </h3>
              <p className="text-sm text-slate-500 mt-1">
                Defina o treino planejado para o atleta executar.
              </p>
            </div>

            <div className="w-11 h-11 rounded-2xl bg-slate-950 text-white flex items-center justify-center">
              <Zap size={20} />
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
            <Input
              label="Data do treino"
              type="date"
              value={form.trainingDate}
              onChange={(value) => updateField("trainingDate", value)}
              icon={CalendarDays}
            />

            <Input
              label="Título do treino"
              placeholder="Ex: Rodagem leve, Força inferior..."
              value={form.title}
              onChange={(value) => updateField("title", value)}
            />

            <Select
              label="Tipo de treino"
              value={form.trainingType}
              onChange={(value) => updateField("trainingType", value)}
              options={[
                { value: "", label: "Selecione" },
                ...trainingTypeOptions.map((item) => ({
                  value: item,
                  label: item,
                })),
              ]}
            />

            <Input
              label="Objetivo da sessão"
              placeholder="Ex: resistência aeróbia"
              value={form.goal}
              onChange={(value) => updateField("goal", value)}
              icon={Target}
            />

            <Input
              label="Duração planejada"
              type="number"
              placeholder="Ex: 60"
              value={form.plannedDuration}
              onChange={(value) => updateField("plannedDuration", value)}
              icon={Clock}
            />

            <Select
              label="PSE esperado"
              value={form.expectedRpe}
              onChange={(value) => updateField("expectedRpe", value)}
              options={Array.from({ length: 10 }, (_, index) => {
                const value = index + 1;

                return {
                  value,
                  label: String(value),
                };
              })}
            />

            <InfoCard
              label="Carga esperada"
              value={`${expectedLoad || 0} UA`}
              icon={Zap}
              dark
            />

            <Select
              label="Status"
              value={form.status}
              onChange={(value) => updateField("status", value)}
              options={[
                { value: "Planejado", label: "Planejado" },
                { value: "Enviado", label: "Enviado" },
                { value: "Concluído", label: "Concluído" },
                { value: "Parcial", label: "Parcial" },
                { value: "Não realizado", label: "Não realizado" },
              ]}
            />
          </div>

          <div className="grid grid-cols-1 xl:grid-cols-2 gap-4 mt-4">
            <Textarea
              label="Blocos do treino"
              placeholder={`Ex:
Aquecimento: 10 min mobilidade
Parte principal: 5 km leve
Complementar: 4 acelerações de 80 m
Final: alongamento leve`}
              value={form.blocks}
              onChange={(value) => updateField("blocks", value)}
            />

            <Textarea
              label="Observações"
              placeholder="Ex: manter PSE entre 5 e 6, controlar dor no joelho, hidratar bem..."
              value={form.notes}
              onChange={(value) => updateField("notes", value)}
            />
          </div>
        </Card>

        <div className="flex flex-col md:flex-row gap-3">
          <button
            type="submit"
            className="flex-1 py-4 rounded-2xl bg-slate-950 text-white font-bold shadow-sm flex items-center justify-center gap-2"
          >
            <Save size={18} />
            {editingPlan ? "Salvar alterações" : "Salvar treino planejado"}
          </button>

          {editingPlan && (
            <button
              type="button"
              onClick={resetForm}
              className="px-6 py-4 rounded-2xl bg-white border border-slate-200 text-slate-700 font-semibold shadow-sm"
            >
              Cancelar edição
            </button>
          )}
        </div>
      </form>

      <div className="mt-8">
        <Header
          title="Treinos planejados"
          subtitle="Histórico dos treinos prescritos para os atletas."
        />

        <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
          {filteredPlans.length === 0 ? (
            <Card className="p-6 text-center xl:col-span-2">
              <p className="text-slate-500">
                Nenhum treino planejado cadastrado ainda.
              </p>
            </Card>
          ) : (
            filteredPlans.map((plan) => (
              <TrainingPlanCard
                key={plan.id}
                plan={plan}
                onEdit={handleEdit}
                onDelete={handleDelete}
                onComplete={handleComplete}
              />
            ))
          )}
        </div>
      </div>
    </motion.div>
  );
}

function TrainingPlanCard({ plan, onEdit, onDelete, onComplete }) {
  const sport =
    plan.sport === "Outro" ? plan.sportOther || "Outro esporte" : plan.sport;

  return (
    <Card className="p-5">
      <div className="flex items-start justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="px-3 py-1 rounded-full bg-purple-50 text-purple-700 text-xs font-bold">
              {sport || "Sem esporte"}
            </span>

            <span className="px-3 py-1 rounded-full bg-slate-100 text-slate-700 text-xs font-bold">
              {plan.status || "Planejado"}
            </span>
          </div>

          <h3 className="text-lg font-black text-slate-950 mt-3">
            {plan.title}
          </h3>

          <p className="text-sm text-slate-500 mt-1">
            {plan.athleteName} • {formatDate(plan.trainingDate)}
          </p>
        </div>

        <div className="text-right">
          <p className="text-xs text-slate-500 font-semibold">Carga</p>
          <p className="text-2xl font-black text-purple-700">
            {plan.expectedLoad || 0} UA
          </p>
        </div>
      </div>

      <div className="grid grid-cols-3 gap-3 mt-4">
        <SmallInfo label="Tipo" value={plan.trainingType || "-"} />
        <SmallInfo
          label="Duração"
          value={`${plan.plannedDuration || 0} min`}
        />
        <SmallInfo label="PSE esperado" value={plan.expectedRpe || "-"} />
      </div>

      <div className="mt-4 rounded-2xl bg-slate-50 border border-slate-100 p-4">
        <p className="text-xs font-bold text-slate-500 uppercase">
          Objetivo
        </p>
        <p className="text-sm text-slate-700 mt-1">{plan.goal || "-"}</p>
      </div>

      <div className="mt-3 rounded-2xl bg-slate-50 border border-slate-100 p-4">
        <p className="text-xs font-bold text-slate-500 uppercase">
          Blocos do treino
        </p>
        <p className="text-sm text-slate-700 mt-1 whitespace-pre-line">
          {plan.blocks || "-"}
        </p>
      </div>

      {plan.notes && (
        <div className="mt-3 rounded-2xl bg-purple-50 border border-purple-100 p-4">
          <p className="text-xs font-bold text-purple-600 uppercase">
            Observações
          </p>
          <p className="text-sm text-purple-900 mt-1 whitespace-pre-line">
            {plan.notes}
          </p>
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-3 gap-2 mt-4">
        <button
          type="button"
          onClick={() => onEdit(plan)}
          className="py-3 rounded-2xl bg-white border border-slate-200 text-slate-700 font-bold flex items-center justify-center gap-2"
        >
          <Edit3 size={16} />
          Editar
        </button>

        <button
          type="button"
          onClick={() => onComplete(plan.id)}
          className="py-3 rounded-2xl bg-emerald-50 border border-emerald-100 text-emerald-700 font-bold flex items-center justify-center gap-2"
        >
          <CheckCircle2 size={16} />
          Concluir
        </button>

        <button
          type="button"
          onClick={() => onDelete(plan.id)}
          className="py-3 rounded-2xl bg-red-50 border border-red-100 text-red-600 font-bold flex items-center justify-center gap-2"
        >
          <Trash2 size={16} />
          Excluir
        </button>
      </div>
    </Card>
  );
}

function InfoCard({ label, value, icon: Icon, dark = false }) {
  return (
    <div
      className={`rounded-2xl border px-4 py-3 flex items-center gap-3 ${
        dark
          ? "bg-slate-950 border-slate-950 text-white"
          : "bg-slate-50 border-slate-100 text-slate-900"
      }`}
    >
      <div
        className={`w-10 h-10 rounded-xl flex items-center justify-center ${
          dark ? "bg-purple-600 text-white" : "bg-white text-purple-600"
        }`}
      >
        <Icon size={18} />
      </div>

      <div>
        <p className={`text-xs font-semibold ${dark ? "text-slate-300" : "text-slate-500"}`}>
          {label}
        </p>
        <p className="font-black mt-0.5">{value}</p>
      </div>
    </div>
  );
}

function SmallInfo({ label, value }) {
  return (
    <div className="rounded-2xl bg-slate-50 border border-slate-100 px-4 py-3">
      <p className="text-xs text-slate-500 font-semibold">{label}</p>
      <p className="text-sm font-black text-slate-900 mt-1">{value}</p>
    </div>
  );
}

function Input({
  label,
  placeholder,
  value,
  onChange,
  type = "text",
  icon: Icon,
}) {
  return (
    <label className="block">
      <span className="text-sm font-semibold text-slate-700">{label}</span>

      <div className="relative mt-2">
        {Icon && (
          <Icon
            className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
            size={18}
          />
        )}

        <input
          type={type}
          className={`w-full rounded-2xl border border-slate-200 bg-white py-3 text-sm ${
            Icon ? "pl-10 pr-4" : "px-4"
          } outline-none focus:ring-2 focus:ring-purple-300`}
          placeholder={placeholder}
          value={value}
          onChange={(event) => onChange(event.target.value)}
        />
      </div>
    </label>
  );
}

function Select({ label, value, onChange, options }) {
  return (
    <label className="block">
      <span className="text-sm font-semibold text-slate-700">{label}</span>

      <select
        className="mt-2 w-full rounded-2xl border border-slate-200 bg-white px-4 py-3 text-sm outline-none focus:ring-2 focus:ring-purple-300"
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

function Textarea({ label, placeholder, value, onChange }) {
  return (
    <label className="block">
      <span className="text-sm font-semibold text-slate-700">{label}</span>

      <textarea
        className="mt-2 w-full h-40 rounded-2xl border border-slate-200 bg-white px-4 py-3 text-sm outline-none focus:ring-2 focus:ring-purple-300"
        placeholder={placeholder}
        value={value}
        onChange={(event) => onChange(event.target.value)}
      />
    </label>
  );
}

function formatDate(dateValue) {
  if (!dateValue) return "-";

  const date = new Date(`${dateValue}T00:00:00`);

  if (Number.isNaN(date.getTime())) {
    return dateValue;
  }

  return date.toLocaleDateString("pt-BR");
}