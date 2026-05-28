import { useMemo, useState } from "react";
import { motion } from "framer-motion";
import { CalendarDays, CheckCircle2 } from "lucide-react";

import Card from "../components/Card.jsx";
import Header from "../components/Header.jsx";

const initialForm = {
  athleteId: "",
  date: new Date().toISOString().slice(0, 10),
  activityType: "",
  duration: "",
  rpe: 5,
  notes: "",
};

const activityOptions = [
  "Campo",
  "Academia",
  "Campo + Academia",
  "Jogo",
  "Recovery",
  "Folga ativa",
];

export default function AthletePostQuestionnaire({
  athletes,
  onAddPostTrainingLoad,
  setActive,
}) {
  const [form, setForm] = useState(initialForm);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [successMessage, setSuccessMessage] = useState("");

  const selectedAthlete = useMemo(
    () =>
      athletes.find((athlete) => String(athlete.id) === String(form.athleteId)),
    [athletes, form.athleteId]
  );

  const ua = useMemo(() => {
    const duration = Number(form.duration) || 0;
    const rpe = Number(form.rpe) || 0;

    return duration * rpe;
  }, [form.duration, form.rpe]);

  const updateField = (field, value) => {
    setForm((currentForm) => ({
      ...currentForm,
      [field]: value,
    }));
  };

  const handleSubmit = async (event) => {
    event.preventDefault();

    if (!selectedAthlete) {
      alert("Selecione seu nome antes de enviar.");
      return;
    }

    if (!form.activityType) {
      alert("Selecione o tipo de atividade.");
      return;
    }

    if (!form.duration || Number(form.duration) <= 0) {
      alert("Informe a duração total do treino em minutos.");
      return;
    }

    setIsSubmitting(true);

    const responseData = {
      athleteId: selectedAthlete.id,
      athleteName: selectedAthlete.name,
      category: selectedAthlete.category,
      date: form.date,

      session: form.activityType,
      sessionType: form.activityType,
      trainingType: form.activityType,
      activityType: form.activityType,

      duration: Number(form.duration),
      minutes: Number(form.duration),
      min: Number(form.duration),

      rpe: Number(form.rpe),
      pse: Number(form.rpe),

      ua,
      arbitraryUnits: ua,
      load: ua,

      notes: form.notes,
    };

    try {
      await onAddPostTrainingLoad(responseData);
      setSuccessMessage("Pós-treino enviado com sucesso.");
      setForm({ ...initialForm, date: new Date().toISOString().slice(0, 10) });
      setTimeout(() => setSuccessMessage(""), 3000);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }}>
      <div className="max-w-6xl mx-auto pb-24">
        <Header
          title="Questionário pós-treino"
          subtitle="Responda após a sessão para registrar duração, PSE e carga interna do dia."
        />

        {successMessage && (
          <div className="mb-5 rounded-2xl border border-emerald-100 bg-emerald-50 text-emerald-700 px-5 py-4 flex items-center gap-2 font-medium">
            <CheckCircle2 size={18} />
            {successMessage}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <QuestionBlock number="1" title="Identificação">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <Select
                label="Nome"
                value={form.athleteId}
                onChange={(value) => updateField("athleteId", value)}
                options={[
                  { value: "", label: "Selecione seu nome" },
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
            </div>

            {selectedAthlete && (
              <div className="mt-4 rounded-xl bg-blue-50 border border-blue-100 px-4 py-3">
                <p className="text-xs text-blue-600 font-semibold">
                  Atleta selecionado
                </p>
                <p className="text-sm font-bold text-blue-800 mt-1">
                  {selectedAthlete.name} • {selectedAthlete.category} •{" "}
                  {selectedAthlete.position}
                </p>
              </div>
            )}
          </QuestionBlock>

          <QuestionBlock number="2" title="Tipo de atividade realizada">
            <OptionGrid
              value={form.activityType}
              options={activityOptions}
              onChange={(value) => updateField("activityType", value)}
            />
          </QuestionBlock>

          <QuestionBlock number="3" title="Duração total do treino">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-end">
              <Input
                label="Duração em minutos"
                type="number"
                placeholder="Ex: 75"
                value={form.duration}
                onChange={(value) => updateField("duration", value)}
              />

              <div className="rounded-2xl bg-slate-950 text-white px-5 py-4">
                <p className="text-xs text-slate-300 font-semibold">
                  Carga interna calculada
                </p>
                <p className="text-3xl font-black mt-1">{ua} UA</p>
                <p className="text-xs text-slate-400 mt-1">
                  Duração x PSE do treino
                </p>
              </div>
            </div>
          </QuestionBlock>

          <ScaleQuestion
            number="4"
            title="Qual foi o PSE geral do treino?"
            subtitle="1 = muito leve | 10 = máximo"
            value={form.rpe}
            min={1}
            max={10}
            onChange={(value) => updateField("rpe", value)}
          />

          <QuestionBlock number="5" title="Observações">
            <textarea
              className="w-full h-28 rounded-xl border border-slate-200 bg-white px-4 py-3 text-base outline-none focus:ring-2 focus:ring-blue-300"
              placeholder="Escreva alguma observação importante, se tiver..."
              value={form.notes}
              onChange={(event) => updateField("notes", event.target.value)}
            />
          </QuestionBlock>

          <div className="flex flex-col md:flex-row gap-3 sticky bottom-4 z-20">
            <button
              type="submit"
              disabled={isSubmitting}
              className="flex-1 py-4 rounded-2xl bg-slate-950 text-white font-bold shadow-lg disabled:opacity-60"
            >
              {isSubmitting ? "Enviando..." : "Enviar pós-treino"}
            </button>

            {setActive && (
              <button
                type="button"
                onClick={() => setActive("dashboard")}
                className="px-6 py-4 rounded-2xl bg-white border border-slate-200 text-slate-700 font-semibold shadow-sm"
              >
                Voltar ao painel
              </button>
            )}
          </div>
        </form>
      </div>
    </motion.div>
  );
}

function QuestionBlock({ number, title, children }) {
  return (
    <Card className="overflow-hidden border border-slate-100 shadow-sm">
      <div className="bg-[#eef8f9] px-4 md:px-6 py-4 md:py-5">
        <div className="flex items-start gap-4">
          <QuestionNumber number={number} />
          <div className="flex-1 min-w-0">
            <h3 className="text-base md:text-lg font-bold uppercase tracking-wide text-slate-950 leading-tight">
              {title} <span className="text-red-500">*</span>
            </h3>
            <div className="mt-4 w-full">{children}</div>
          </div>
        </div>
      </div>
    </Card>
  );
}

function ScaleQuestion({ number, title, subtitle, value, min, max, onChange }) {
  const numbers = Array.from(
    { length: max - min + 1 },
    (_, index) => min + index
  );

  return (
    <Card className="overflow-hidden border border-slate-100 shadow-sm">
      <div className="bg-[#eef8f9] px-4 md:px-6 py-4">
        <div className="flex items-start gap-4">
          <QuestionNumber number={number} />
          <div className="flex-1 min-w-0">
            <h3 className="text-base md:text-lg font-bold uppercase tracking-wide text-slate-950 leading-tight">
              {title} <span className="text-red-500">*</span>
            </h3>
            <p className="text-sm text-slate-500 mt-1">{subtitle}</p>

            <div className="mt-4 w-full bg-white px-4 md:px-5 py-4 rounded-xl border border-slate-100">
              <div
                className="grid gap-2 md:gap-3 w-full"
                style={{
                  gridTemplateColumns: `repeat(${numbers.length}, minmax(0, 1fr))`,
                }}
              >
                {numbers.map((number) => {
                  const selected = Number(value) === number;

                  return (
                    <button
                      key={number}
                      type="button"
                      onClick={() => onChange(number)}
                      className={`h-12 rounded-xl border text-base font-bold transition ${
                        selected
                          ? "bg-slate-950 text-white border-slate-950 shadow-sm"
                          : "bg-white text-slate-700 border-slate-200 hover:bg-slate-100"
                      }`}
                    >
                      {number}
                    </button>
                  );
                })}
              </div>

              <div className="flex justify-between text-xs md:text-sm text-slate-500 font-semibold mt-3">
                <span>Muito leve</span>
                <span>Moderado</span>
                <span>Máximo</span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </Card>
  );
}

function QuestionNumber({ number }) {
  return (
    <div className="w-10 h-10 md:w-11 md:h-11 shrink-0 bg-slate-950 text-white flex items-center justify-center font-bold text-base rounded-md">
      {number}
    </div>
  );
}

function OptionGrid({ value, options, onChange }) {
  return (
    <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-3 w-full">
      {options.map((option) => {
        const selected = value === option;

        return (
          <button
            key={option}
            type="button"
            onClick={() => onChange(option)}
            className={`w-full min-h-[54px] border font-bold transition rounded-xl flex items-center justify-center text-center leading-tight px-3 py-3 text-sm md:text-base ${
              selected
                ? "bg-slate-950 text-white border-slate-950 shadow-sm"
                : "bg-white text-slate-700 border-slate-200 hover:bg-slate-50"
            }`}
          >
            {option}
          </button>
        );
      })}
    </div>
  );
}

function Input({ label, placeholder, value, onChange, type = "text", icon: Icon }) {
  return (
    <label className="block">
      <span className="text-base font-bold text-slate-700">{label}</span>

      <div className="relative mt-2">
        {Icon && (
          <Icon
            className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
            size={19}
          />
        )}

        <input
          type={type}
          className={`w-full rounded-xl border border-slate-200 bg-white py-3.5 text-base ${
            Icon ? "pl-10 pr-4" : "px-4"
          } outline-none focus:ring-2 focus:ring-blue-300`}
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
      <span className="text-base font-bold text-slate-700">{label}</span>

      <select
        className="mt-2 w-full rounded-xl border border-slate-200 bg-white px-4 py-3.5 text-base outline-none focus:ring-2 focus:ring-blue-300"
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