import { useMemo, useState } from "react";
import { motion } from "framer-motion";
import {
  CalendarDays,
  CheckCircle2,
  Clock,
  Dumbbell,
  Send,
  Target,
  Trophy,
  User,
  Zap,
} from "lucide-react";

import Card from "../components/Card.jsx";
import Header from "../components/Header.jsx";

const initialConclusionForm = {
  status: "Concluído",
  realDuration: "",
  realRpe: 5,
  executionNote: "",
};

const statusOptions = [
  "Concluído",
  "Parcial",
  "Não realizado",
  "Fiz outro treino",
];

export default function AthleteMyTraining({
  athletes,
  trainingPlans,
  onCompleteTrainingPlan,
  onAddPostTrainingLoad,
}) {
  const [athleteId, setAthleteId] = useState("");
  const [selectedPlan, setSelectedPlan] = useState(null);
  const [conclusionForm, setConclusionForm] = useState(initialConclusionForm);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [successMessage, setSuccessMessage] = useState("");

  const selectedAthlete = useMemo(
    () => athletes.find((athlete) => String(athlete.id) === String(athleteId)),
    [athletes, athleteId]
  );

  const athletePlans = useMemo(() => {
    if (!selectedAthlete) return [];

    return trainingPlans
      .filter(
        (plan) => String(plan.athleteId) === String(selectedAthlete.id)
      )
      .sort((a, b) => {
        const dateA = new Date(a.trainingDate || 0).getTime();
        const dateB = new Date(b.trainingDate || 0).getTime();

        return dateB - dateA;
      });
  }, [trainingPlans, selectedAthlete]);

  const todayPlans = useMemo(() => {
    const today = new Date().toISOString().slice(0, 10);

    return athletePlans.filter((plan) => plan.trainingDate === today);
  }, [athletePlans]);

  const pendingPlans = useMemo(() => {
    return athletePlans.filter(
      (plan) =>
        plan.status !== "Concluído" &&
        plan.status !== "Parcial" &&
        plan.status !== "Não realizado" &&
        plan.status !== "Fiz outro treino"
    );
  }, [athletePlans]);

  const completedPlans = useMemo(() => {
    return athletePlans.filter(
      (plan) =>
        plan.status === "Concluído" ||
        plan.status === "Parcial" ||
        plan.status === "Não realizado" ||
        plan.status === "Fiz outro treino"
    );
  }, [athletePlans]);

  const realLoad = useMemo(() => {
    const duration = Number(conclusionForm.realDuration) || 0;
    const rpe = Number(conclusionForm.realRpe) || 0;

    return duration * rpe;
  }, [conclusionForm.realDuration, conclusionForm.realRpe]);

  const selectedSport = useMemo(() => {
    if (!selectedAthlete) return "";

    if (selectedAthlete.sport === "Outro" && selectedAthlete.sportOther) {
      return selectedAthlete.sportOther;
    }

    return selectedAthlete.sport || "";
  }, [selectedAthlete]);

  const updateConclusionField = (field, value) => {
    setConclusionForm((currentForm) => ({
      ...currentForm,
      [field]: value,
    }));
  };

  const openConclusionForm = (plan) => {
    setSelectedPlan(plan);
    setConclusionForm({
      ...initialConclusionForm,
      realDuration: plan.plannedDuration || "",
      realRpe: plan.expectedRpe || 5,
    });

    setTimeout(() => {
      const element = document.getElementById("concluir-treino");

      if (element) {
        element.scrollIntoView({
          behavior: "smooth",
          block: "start",
        });
      }
    }, 100);
  };

  const resetConclusion = () => {
    setSelectedPlan(null);
    setConclusionForm(initialConclusionForm);
  };

  const handleSubmitConclusion = async (event) => {
    event.preventDefault();

    if (!selectedAthlete) {
      alert("Selecione seu nome antes de concluir o treino.");
      return;
    }

    if (!selectedPlan) {
      alert("Selecione um treino para concluir.");
      return;
    }

    if (conclusionForm.status !== "Não realizado") {
      if (
        !conclusionForm.realDuration ||
        Number(conclusionForm.realDuration) <= 0
      ) {
        alert("Informe a duração real do treino.");
        return;
      }
    }

    setIsSubmitting(true);

    const realDuration =
      conclusionForm.status === "Não realizado"
        ? 0
        : Number(conclusionForm.realDuration);

    const realRpe =
      conclusionForm.status === "Não realizado"
        ? 0
        : Number(conclusionForm.realRpe);

    const realTrainingLoad = realDuration * realRpe;

    const postTrainingData = {
      athleteId: selectedAthlete.id,
      athleteName: selectedAthlete.name,
      category: selectedAthlete.category,
      date: selectedPlan.trainingDate || new Date().toISOString().slice(0, 10),

      session: selectedPlan.title || selectedPlan.trainingType || "Treino",
      sessionType: selectedPlan.trainingType || selectedPlan.title || "Treino",
      trainingType: selectedPlan.trainingType || "",
      activityType: selectedPlan.trainingType || "",

      duration: realDuration,
      minutes: realDuration,
      min: realDuration,

      rpe: realRpe,
      pse: realRpe,

      ua: realTrainingLoad,
      arbitraryUnits: realTrainingLoad,
      load: realTrainingLoad,

      notes: buildPostTrainingNote({
        plan: selectedPlan,
        conclusionForm,
        realDuration,
        realRpe,
        realTrainingLoad,
      }),
    };

    try {
      if (conclusionForm.status !== "Não realizado") {
        await onAddPostTrainingLoad(postTrainingData);
      }

      await onCompleteTrainingPlan(selectedPlan.id, {
        status: conclusionForm.status,
        realDuration,
        realRpe,
        realLoad: realTrainingLoad,
        executionNote: conclusionForm.executionNote,
      });

      setSuccessMessage("Treino registrado com sucesso.");

      resetConclusion();

      setTimeout(() => {
        setSuccessMessage("");
      }, 3000);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }}>
      <div className="max-w-6xl mx-auto pb-24">
        <Header
          title="Meu treino"
          subtitle="Veja o treino planejado, execute a sessão e registre como foi sua realização."
        />

        {successMessage && (
          <div className="mb-5 rounded-2xl border border-emerald-100 bg-emerald-50 text-emerald-700 px-5 py-4 flex items-center gap-2 font-medium">
            <CheckCircle2 size={18} />
            {successMessage}
          </div>
        )}

        <Card className="p-5 mb-5">
          <div className="flex items-center justify-between gap-3 mb-5">
            <div>
              <h3 className="font-bold text-slate-950">Identificação</h3>
              <p className="text-sm text-slate-500 mt-1">
                Selecione seu nome para visualizar os treinos planejados.
              </p>
            </div>

            <div className="w-11 h-11 rounded-2xl bg-purple-600 text-white flex items-center justify-center">
              <User size={20} />
            </div>
          </div>

          <div className="grid grid-cols-1 xl:grid-cols-3 gap-4">
            <Select
              label="Seu nome"
              value={athleteId}
              onChange={setAthleteId}
              options={[
                { value: "", label: "Selecione seu nome" },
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
              value={selectedSport || "Selecione seu nome"}
              icon={Trophy}
            />

            <InfoCard
              label="Objetivo"
              value={selectedAthlete?.mainGoal || "Selecione seu nome"}
              icon={Target}
            />
          </div>
        </Card>

        {selectedAthlete && (
          <>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-5">
              <MetricCard
                label="Treinos de hoje"
                value={todayPlans.length}
                icon={CalendarDays}
              />

              <MetricCard
                label="Treinos pendentes"
                value={pendingPlans.length}
                icon={Clock}
              />

              <MetricCard
                label="Treinos registrados"
                value={completedPlans.length}
                icon={CheckCircle2}
              />
            </div>

            {todayPlans.length > 0 && (
              <section className="mb-8">
                <Header
                  title="Treino de hoje"
                  subtitle="Sessões planejadas para hoje."
                />

                <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
                  {todayPlans.map((plan) => (
                    <TrainingCard
                      key={plan.id}
                      plan={plan}
                      highlight
                      onConclude={openConclusionForm}
                    />
                  ))}
                </div>
              </section>
            )}

            <section className="mb-8">
              <Header
                title="Treinos pendentes"
                subtitle="Treinos planejados que ainda precisam ser registrados."
              />

              <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
                {pendingPlans.length === 0 ? (
                  <Card className="p-6 text-center xl:col-span-2">
                    <p className="text-slate-500">
                      Nenhum treino pendente no momento.
                    </p>
                  </Card>
                ) : (
                  pendingPlans.map((plan) => (
                    <TrainingCard
                      key={plan.id}
                      plan={plan}
                      onConclude={openConclusionForm}
                    />
                  ))
                )}
              </div>
            </section>

            {selectedPlan && (
              <section id="concluir-treino" className="mb-8">
                <Header
                  title="Registrar realização"
                  subtitle="Informe como foi o treino realizado."
                />

                <Card className="p-5">
                  <div className="rounded-3xl bg-purple-50 border border-purple-100 px-5 py-4 mb-5">
                    <p className="text-xs text-purple-700 font-bold uppercase">
                      Treino selecionado
                    </p>
                    <h3 className="text-xl font-black text-purple-950 mt-1">
                      {selectedPlan.title}
                    </h3>
                    <p className="text-sm text-purple-700 mt-1">
                      {formatDate(selectedPlan.trainingDate)} •{" "}
                      {selectedPlan.trainingType} •{" "}
                      {selectedPlan.plannedDuration || 0} min planejados
                    </p>
                  </div>

                  <form onSubmit={handleSubmitConclusion} className="space-y-4">
                    <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
                      <Select
                        label="Você realizou o treino?"
                        value={conclusionForm.status}
                        onChange={(value) =>
                          updateConclusionField("status", value)
                        }
                        options={statusOptions.map((option) => ({
                          value: option,
                          label: option,
                        }))}
                      />

                      <Input
                        label="Duração real em minutos"
                        type="number"
                        placeholder="Ex: 60"
                        value={conclusionForm.realDuration}
                        onChange={(value) =>
                          updateConclusionField("realDuration", value)
                        }
                        disabled={conclusionForm.status === "Não realizado"}
                      />

                      <Select
                        label="PSE real"
                        value={conclusionForm.realRpe}
                        onChange={(value) =>
                          updateConclusionField("realRpe", value)
                        }
                        disabled={conclusionForm.status === "Não realizado"}
                        options={Array.from({ length: 10 }, (_, index) => {
                          const value = index + 1;

                          return {
                            value,
                            label: String(value),
                          };
                        })}
                      />

                      <InfoCard
                        label="Carga real"
                        value={`${realLoad || 0} UA`}
                        icon={Zap}
                        dark
                      />
                    </div>

                    <Textarea
                      label="Observação sobre o treino"
                      placeholder="Ex: completei tudo, senti dor no joelho, fiz menos volume, aumentei intensidade..."
                      value={conclusionForm.executionNote}
                      onChange={(value) =>
                        updateConclusionField("executionNote", value)
                      }
                    />

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                      <button
                        type="submit"
                        disabled={isSubmitting}
                        className="py-4 rounded-2xl bg-slate-950 text-white font-bold shadow-sm flex items-center justify-center gap-2 disabled:opacity-60"
                      >
                        <Send size={18} />
                        {isSubmitting
                          ? "Enviando..."
                          : "Enviar registro do treino"}
                      </button>

                      <button
                        type="button"
                        onClick={resetConclusion}
                        className="py-4 rounded-2xl bg-white border border-slate-200 text-slate-700 font-semibold shadow-sm"
                      >
                        Cancelar
                      </button>
                    </div>
                  </form>
                </Card>
              </section>
            )}

            <section>
              <Header
                title="Histórico registrado"
                subtitle="Treinos que já foram concluídos, parciais ou não realizados."
              />

              <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
                {completedPlans.length === 0 ? (
                  <Card className="p-6 text-center xl:col-span-2">
                    <p className="text-slate-500">
                      Nenhum treino registrado ainda.
                    </p>
                  </Card>
                ) : (
                  completedPlans.map((plan) => (
                    <TrainingCard
                      key={plan.id}
                      plan={plan}
                      completed
                      onConclude={openConclusionForm}
                    />
                  ))
                )}
              </div>
            </section>
          </>
        )}
      </div>
    </motion.div>
  );
}

function TrainingCard({ plan, highlight = false, completed = false, onConclude }) {
  const sport =
    plan.sport === "Outro" ? plan.sportOther || "Outro esporte" : plan.sport;

  const expectedLoad =
    plan.expectedLoad ||
    (Number(plan.plannedDuration) || 0) * (Number(plan.expectedRpe) || 0);

  return (
    <Card
      className={`p-5 ${
        highlight ? "border border-purple-200 shadow-md shadow-purple-100" : ""
      }`}
    >
      <div className="flex items-start justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="px-3 py-1 rounded-full bg-purple-50 text-purple-700 text-xs font-bold">
              {sport || "Sem esporte"}
            </span>

            <span
              className={`px-3 py-1 rounded-full text-xs font-bold ${
                completed
                  ? "bg-emerald-50 text-emerald-700"
                  : "bg-slate-100 text-slate-700"
              }`}
            >
              {plan.status || "Planejado"}
            </span>
          </div>

          <h3 className="text-lg font-black text-slate-950 mt-3">
            {plan.title}
          </h3>

          <p className="text-sm text-slate-500 mt-1">
            {formatDate(plan.trainingDate)} • {plan.trainingType}
          </p>
        </div>

        <div className="text-right">
          <p className="text-xs text-slate-500 font-semibold">Carga esperada</p>
          <p className="text-2xl font-black text-purple-700">
            {expectedLoad || 0} UA
          </p>
        </div>
      </div>

      <div className="grid grid-cols-3 gap-3 mt-4">
        <SmallInfo
          label="Duração"
          value={`${plan.plannedDuration || 0} min`}
        />

        <SmallInfo label="PSE esperado" value={plan.expectedRpe || "-"} />

        <SmallInfo label="Status" value={plan.status || "Planejado"} />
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

      {!completed && (
        <button
          type="button"
          onClick={() => onConclude(plan)}
          className="mt-4 w-full py-4 rounded-2xl bg-slate-950 text-white font-bold flex items-center justify-center gap-2"
        >
          <CheckCircle2 size={18} />
          Registrar treino
        </button>
      )}
    </Card>
  );
}

function MetricCard({ label, value, icon: Icon }) {
  return (
    <Card className="p-5">
      <div className="flex items-center justify-between">
        <div>
          <p className="text-sm text-slate-500 font-semibold">{label}</p>
          <p className="text-3xl font-black text-slate-950 mt-1">{value}</p>
        </div>

        <div className="w-12 h-12 rounded-2xl bg-purple-50 text-purple-600 flex items-center justify-center">
          <Icon size={22} />
        </div>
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
        <p
          className={`text-xs font-semibold ${
            dark ? "text-slate-300" : "text-slate-500"
          }`}
        >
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
  disabled = false,
}) {
  return (
    <label className="block">
      <span className="text-sm font-semibold text-slate-700">{label}</span>

      <input
        type={type}
        className="mt-2 w-full rounded-2xl border border-slate-200 bg-white px-4 py-3 text-sm outline-none focus:ring-2 focus:ring-purple-300 disabled:bg-slate-100 disabled:text-slate-400"
        placeholder={placeholder}
        value={value}
        disabled={disabled}
        onChange={(event) => onChange(event.target.value)}
      />
    </label>
  );
}

function Select({ label, value, onChange, options, disabled = false }) {
  return (
    <label className="block">
      <span className="text-sm font-semibold text-slate-700">{label}</span>

      <select
        className="mt-2 w-full rounded-2xl border border-slate-200 bg-white px-4 py-3 text-sm outline-none focus:ring-2 focus:ring-purple-300 disabled:bg-slate-100 disabled:text-slate-400"
        value={value}
        disabled={disabled}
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
        className="mt-2 w-full h-28 rounded-2xl border border-slate-200 bg-white px-4 py-3 text-sm outline-none focus:ring-2 focus:ring-purple-300"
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

function buildPostTrainingNote({
  plan,
  conclusionForm,
  realDuration,
  realRpe,
  realTrainingLoad,
}) {
  return [
    `Treino planejado: ${plan.title || "-"}`,
    `Tipo: ${plan.trainingType || "-"}`,
    `Status informado: ${conclusionForm.status}`,
    `Duração planejada: ${plan.plannedDuration || 0} min`,
    `PSE esperado: ${plan.expectedRpe || 0}`,
    `Carga esperada: ${plan.expectedLoad || 0} UA`,
    `Duração real: ${realDuration} min`,
    `PSE real: ${realRpe}`,
    `Carga real: ${realTrainingLoad} UA`,
    conclusionForm.executionNote
      ? `Observação do atleta: ${conclusionForm.executionNote}`
      : "",
  ]
    .filter(Boolean)
    .join("\n");
}