import { useMemo, useState } from "react";
import { motion } from "framer-motion";
import { CalendarDays, CheckCircle2 } from "lucide-react";

import Card from "../components/Card.jsx";
import Header from "../components/Header.jsx";

const initialForm = {
  athleteId: "",
  date: new Date().toISOString().slice(0, 10),
  recovery: 5,
  sleepHours: "",
  sleepQuality: 4,
  mentalStress: 4,
  painLocation: "Não estou com dor",
  painLaterality: "",
  painLevel: 1,
  clinicalComplaint: "Não",
  clinicalComplaintOther: "",
  emotionalState: "",
  notes: "",
};

const sleepHourOptions = [
  "Menos de 5h",
  "6h a 7h",
  "7h a 8h",
  "Mais de 8h",
];

const painLocationOptions = [
  "Não estou com dor",
  "Cabeça",
  "Músculos superiores",
  "Abdômen",
  "Coluna",
  "Quadril",
  "Púbis",
  "Glúteo",
  "Adutor",
  "Anterior da coxa",
  "Posterior da coxa",
  "Joelho",
  "Panturrilha",
  "Tornozelo",
  "Tendão de Aquiles",
  "Pé",
  "Dor geral",
];

const lateralityOptions = ["Direita", "Esquerda", "Ambos os lados"];

const clinicalComplaintOptions = [
  "Não",
  "Gripe",
  "Diarreia",
  "Dor no estômago",
  "Enjoo",
  "Dor de garganta",
  "Outro",
];

const emotionOptions = [
  { label: "Raiva", emoji: "😡" },
  { label: "Triste", emoji: "😢" },
  { label: "Entediado", emoji: "😐" },
  { label: "Cansado", emoji: "😴" },
  { label: "Indiferente", emoji: "😶" },
  { label: "Tranquilo", emoji: "🙂" },
  { label: "Energizado", emoji: "⚡" },
  { label: "Interessado", emoji: "🤔" },
  { label: "Feliz", emoji: "😀" },
];

export default function AthleteQuestionnaire({
  athletes,
  onAddPreTrainingResponse,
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

    if (!form.sleepHours) {
      alert("Informe quantas horas de sono você teve.");
      return;
    }

    if (!form.emotionalState) {
      alert("Informe como você está se sentindo agora.");
      return;
    }

    if (form.painLocation !== "Não estou com dor" && !form.painLaterality) {
      alert("Informe a lateralidade da dor.");
      return;
    }

    if (
      form.clinicalComplaint === "Outro" &&
      !form.clinicalComplaintOther.trim()
    ) {
      alert("Digite qual é a queixa clínica.");
      return;
    }

    setIsSubmitting(true);

    const responseData = {
      athleteId: selectedAthlete.id,
      athleteName: selectedAthlete.name,
      category: selectedAthlete.category,
      date: form.date,

      recovery: Number(form.recovery),
      sleepHours: form.sleepHours,
      sleepQuality: Number(form.sleepQuality),
      mentalStress: Number(form.mentalStress),
      painLocation: form.painLocation,
      painLaterality:
        form.painLocation === "Não estou com dor" ? "" : form.painLaterality,
      painLevel:
        form.painLocation === "Não estou com dor"
          ? 0
          : Number(form.painLevel),
      clinicalComplaint: form.clinicalComplaint,
      clinicalComplaintOther:
        form.clinicalComplaint === "Outro"
          ? form.clinicalComplaintOther
          : "",
      emotionalState: form.emotionalState,
      notes: form.notes,

      sleep: Number(form.sleepQuality),
      fatigue: 0,
      soreness:
        form.painLocation === "Não estou com dor"
          ? 0
          : Number(form.painLevel),
      stress: Number(form.mentalStress),
      mood: 0,
      readiness: Number(form.recovery),
    };

    try {
      await onAddPreTrainingResponse(responseData);

      setSuccessMessage("Questionário enviado com sucesso.");

      setForm({
        ...initialForm,
        date: new Date().toISOString().slice(0, 10),
      });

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
          title="Questionário do atleta"
          subtitle="Responda antes do treino para registrar recuperação, sono, dor, estresse e estado emocional."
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

          <ScaleQuestion
            number="2"
            title="Como está sua recuperação para treinar?"
            value={form.recovery}
            min={0}
            max={10}
            onChange={(value) => updateField("recovery", value)}
            variant="recovery"
          />

          <QuestionBlock
            number="3"
            title="Quantas horas de sono você teve essa noite?"
          >
            <OptionGrid
              value={form.sleepHours}
              options={sleepHourOptions}
              onChange={(value) => updateField("sleepHours", value)}
              columns="four"
            />
          </QuestionBlock>

          <ScaleQuestion
            number="4"
            title="Qual foi sua qualidade de sono hoje?"
            value={form.sleepQuality}
            min={1}
            max={7}
            onChange={(value) => updateField("sleepQuality", value)}
            variant="sleep"
          />

          <ScaleQuestion
            number="5"
            title="Nível de estresse mental"
            value={form.mentalStress}
            min={1}
            max={7}
            onChange={(value) => updateField("mentalStress", value)}
            variant="stress"
          />

          <QuestionBlock number="6" title="Local da dor">
            <OptionGrid
              value={form.painLocation}
              options={painLocationOptions}
              onChange={(value) => updateField("painLocation", value)}
              columns="pain"
            />
          </QuestionBlock>

          {form.painLocation !== "Não estou com dor" && (
            <>
              <QuestionBlock number="7" title="Lateralidade da dor">
                <OptionGrid
                  value={form.painLaterality}
                  options={lateralityOptions}
                  onChange={(value) => updateField("painLaterality", value)}
                  columns="three"
                />
              </QuestionBlock>

              <ScaleQuestion
                number="8"
                title="Nível da dor"
                value={form.painLevel}
                min={1}
                max={10}
                onChange={(value) => updateField("painLevel", value)}
                variant="pain"
              />
            </>
          )}

          <QuestionBlock number="9" title="Alguma queixa clínica?">
            <OptionGrid
              value={form.clinicalComplaint}
              options={clinicalComplaintOptions}
              onChange={(value) => updateField("clinicalComplaint", value)}
              columns="seven"
            />

            {form.clinicalComplaint === "Outro" && (
              <div className="mt-4">
                <Input
                  label="Descreva a queixa"
                  placeholder="Digite sua queixa clínica"
                  value={form.clinicalComplaintOther}
                  onChange={(value) =>
                    updateField("clinicalComplaintOther", value)
                  }
                />
              </div>
            )}
          </QuestionBlock>

          <QuestionBlock number="10" title="Como você está se sentindo agora?">
            <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-5 gap-3 w-full">
              {emotionOptions.map((option) => {
                const selected = form.emotionalState === option.label;

                return (
                  <button
                    key={option.label}
                    type="button"
                    onClick={() => updateField("emotionalState", option.label)}
                    className={`w-full min-h-[78px] rounded-xl border px-3 py-3 text-center transition flex flex-col items-center justify-center ${
                      selected
                        ? "bg-slate-950 text-white border-slate-950 shadow-sm"
                        : "bg-white text-slate-700 border-slate-200 hover:bg-slate-50"
                    }`}
                  >
                    <div className="text-2xl mb-1">{option.emoji}</div>
                    <div className="font-semibold text-sm">{option.label}</div>
                  </button>
                );
              })}
            </div>
          </QuestionBlock>

          <QuestionBlock number="11" title="Observações">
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
              {isSubmitting ? "Enviando..." : "Enviar questionário"}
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

function ScaleQuestion({ number, title, value, min, max, onChange, variant }) {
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

            <div className="mt-3 w-full">
              {variant === "recovery" && <RecoveryLegend />}
              {variant === "sleep" && <BarLegend type="sleep" />}
              {variant === "stress" && <BarLegend type="stress" />}
              {variant === "pain" && <PainLegend />}
            </div>
          </div>
        </div>
      </div>

      <div className="bg-slate-50 px-4 md:px-6 py-4">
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

function RecoveryLegend() {
  const items = [
    { value: 0, color: "#dc2626" },
    { value: 1, color: "#ef4444" },
    { value: 2, color: "#f97316" },
    { value: 3, color: "#fb923c" },
    { value: 4, color: "#fbbf24" },
    { value: 5, color: "#facc15" },
    { value: 6, color: "#cddc39" },
    { value: 7, color: "#84cc16" },
    { value: 8, color: "#22c55e" },
    { value: 9, color: "#16a34a" },
    { value: 10, color: "#15803d" },
  ];

  return (
    <div
      style={{
        width: "100%",
        backgroundColor: "#ffffff",
        border: "1px solid #e2e8f0",
        borderRadius: "14px",
        padding: "14px 18px",
      }}
    >
      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(11, minmax(0, 1fr))",
          gap: "8px",
          alignItems: "center",
        }}
      >
        {items.map((item) => (
          <div
            key={item.value}
            style={{
              width: "42px",
              height: "42px",
              borderRadius: "999px",
              backgroundColor: item.color,
              color: "#ffffff",
              fontWeight: 900,
              fontSize: "16px",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              justifySelf: "center",
              lineHeight: 1,
            }}
          >
            {item.value}
          </div>
        ))}
      </div>

      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(11, minmax(0, 1fr))",
          gap: "8px",
          marginTop: "10px",
          textAlign: "center",
          fontWeight: 900,
          lineHeight: 1.1,
          fontSize: "13px",
          minHeight: "34px",
        }}
      >
        <div
          style={{
            gridColumn: "1 / 2",
            color: "#dc2626",
            justifySelf: "center",
          }}
        >
          Não
          <br />
          recuperado
        </div>

        <div
          style={{
            gridColumn: "4 / 5",
            color: "#f97316",
            justifySelf: "center",
            alignSelf: "center",
          }}
        >
          Moderado
        </div>

        <div
          style={{
            gridColumn: "6 / 7",
            color: "#eab308",
            justifySelf: "center",
            alignSelf: "center",
          }}
        >
          Bom
        </div>

        <div
          style={{
            gridColumn: "8 / 9",
            color: "#65a30d",
            justifySelf: "center",
          }}
        >
          Muito
          <br />
          bem
        </div>

        <div
          style={{
            gridColumn: "11 / 12",
            color: "#15803d",
            justifySelf: "center",
          }}
        >
          100%
          <br />
          recuperado
        </div>
      </div>
    </div>
  );
}

function BarLegend({ type }) {
  const items = [
    { value: 1, color: "bg-purple-700" },
    { value: 2, color: "bg-blue-600" },
    { value: 3, color: "bg-green-500" },
    { value: 4, color: "bg-yellow-300" },
    { value: 5, color: "bg-yellow-500" },
    { value: 6, color: "bg-orange-500" },
    { value: 7, color: "bg-red-500" },
  ];

  const leftLabel = type === "sleep" ? "Muito muito bom" : "Muito baixo";
  const rightLabel = type === "sleep" ? "Muito muito mal" : "Muito alto";

  return (
    <div className="w-full bg-white px-3 md:px-5 py-4 rounded-xl border border-slate-100">
      <div className="flex justify-between text-xs md:text-base font-semibold mb-2">
        <span>{leftLabel}</span>
        <span>{rightLabel}</span>
      </div>

      <div
        className="grid overflow-hidden rounded-md"
        style={{ gridTemplateColumns: "repeat(7, minmax(0, 1fr))" }}
      >
        {items.map((item) => (
          <div
            key={item.value}
            className={`${item.color} h-10 md:h-12 flex items-center justify-center font-bold text-slate-950 text-sm md:text-base`}
          >
            {item.value}
          </div>
        ))}
      </div>
    </div>
  );
}

function PainLegend() {
  return (
    <div className="w-full bg-white px-3 md:px-5 py-4 rounded-xl border border-slate-100">
      <div className="text-center font-black text-lg md:text-2xl tracking-widest mb-5">
        NÍVEL DE DOR
      </div>

      <div className="grid grid-cols-5 gap-2 md:gap-4 text-center items-end">
        <PainLevelBox
          color="bg-sky-300"
          numbers={["1", "2"]}
          label="MUITO LEVE"
        />

        <PainLevelBox color="bg-lime-400" numbers={["3", "4"]} label="LEVE" />

        <PainLevelBox
          color="bg-yellow-400"
          numbers={["5", "6"]}
          label="MODERADA"
        />

        <PainLevelBox
          color="bg-orange-400"
          numbers={["7", "8", "9"]}
          label="FORTE"
        />

        <PainLevelBox
          color="bg-red-300"
          numbers={["10"]}
          label="MUITO FORTE"
        />
      </div>
    </div>
  );
}

function PainLevelBox({ color, numbers, label }) {
  return (
    <div>
      <div
        className={`${color} min-h-[64px] flex flex-col items-center justify-center font-bold text-xs md:text-sm rounded-md`}
      >
        {numbers.map((number) => (
          <span key={number}>{number}</span>
        ))}
      </div>

      <p className="text-[9px] md:text-xs font-black mt-2 leading-tight">
        {label}
      </p>
    </div>
  );
}

function OptionGrid({ value, options, onChange, columns = "auto" }) {
  const gridClass = {
    three: "grid-cols-1 sm:grid-cols-3",
    four: "grid-cols-2 md:grid-cols-4",
    seven: "grid-cols-2 md:grid-cols-4 xl:grid-cols-7",
    pain: "grid-cols-2 md:grid-cols-3 xl:grid-cols-4",
    auto: "grid-cols-2 md:grid-cols-4",
  }[columns];

  return (
    <div className={`grid ${gridClass} gap-3 w-full`}>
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