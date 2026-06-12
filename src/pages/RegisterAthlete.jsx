import { useEffect, useMemo, useState } from "react";
import { motion } from "framer-motion";
import {
  ArrowLeft,
  CalendarDays,
  Dumbbell,
  Image,
  Mail,
  MapPin,
  Phone,
  Save,
  Target,
  Trophy,
  User,
} from "lucide-react";

import Card from "../components/Card.jsx";
import Header from "../components/Header.jsx";

const initialForm = {
  name: "",
  birthDate: "",
  age: "",
  birthYear: "",
  category: "",
  position: "",
  photo: "",
  height: "",
  weight: "",
  dominantFoot: "",
  phone: "",
  email: "",
  status: "Ativo",

  sport: "",
  sportOther: "",
  level: "",
  mainGoal: "",
  trainingDays: "",
  trainingLocation: "",
  equipment: "",
  injuryHistory: "",
};

const sportOptions = [
  "Futebol",
  "Futsal",
  "Corrida de rua",
  "Tênis",
  "Futevôlei",
  "Vôlei",
  "Beach Tennis",
  "Artes marciais",
  "Musculação",
  "Cross Training",
  "Ciclismo",
  "Triathlon",
  "Basquete",
  "Handebol",
  "Outro",
];

const levelOptions = [
  "Iniciante",
  "Intermediário",
  "Avançado",
  "Competitivo",
  "Alto rendimento",
];

const goalOptions = [
  "Melhorar performance",
  "Controle de carga",
  "Prevenção de lesões",
  "Retorno ao esporte",
  "Condicionamento físico",
  "Ganho de força",
  "Ganho de resistência",
  "Emagrecimento",
  "Preparação para competição",
  "Manutenção",
];

const trainingDaysOptions = [
  "1x por semana",
  "2x por semana",
  "3x por semana",
  "4x por semana",
  "5x por semana",
  "6x por semana",
  "Todos os dias",
];

const trainingLocationOptions = [
  "Academia",
  "Campo",
  "Quadra",
  "Areia",
  "Rua",
  "Casa",
  "Clube",
  "Parque",
  "Outro",
];

const statusOptions = ["Ativo", "Atenção", "Lesionado", "Inativo"];

export default function RegisterAthlete({
  setActive,
  onAddAthlete,
  editingAthlete,
  onUpdateAthlete,
  onCancelEditAthlete,
}) {
  const [form, setForm] = useState(initialForm);

  const isEditing = Boolean(editingAthlete);

  useEffect(() => {
    if (editingAthlete) {
      setForm({
        ...initialForm,
        ...editingAthlete,
        birthDate: editingAthlete.birthDate || "",
        age: editingAthlete.age || "",
        birthYear: editingAthlete.birthYear || "",
        sport: editingAthlete.sport || "",
        sportOther: editingAthlete.sportOther || "",
        level: editingAthlete.level || "",
        mainGoal: editingAthlete.mainGoal || "",
        trainingDays: editingAthlete.trainingDays || "",
        trainingLocation: editingAthlete.trainingLocation || "",
        equipment: editingAthlete.equipment || "",
        injuryHistory: editingAthlete.injuryHistory || "",
      });
    } else {
      setForm(initialForm);
    }
  }, [editingAthlete]);

  const visibleSport = useMemo(() => {
    if (form.sport === "Outro" && form.sportOther) {
      return form.sportOther;
    }

    return form.sport;
  }, [form.sport, form.sportOther]);

  const updateField = (field, value) => {
    if (field === "birthDate") {
      const { age, birthYear } = calculateAgeAndBirthYear(value);

      setForm((currentForm) => ({
        ...currentForm,
        birthDate: value,
        age,
        birthYear,
      }));

      return;
    }

    setForm((currentForm) => ({
      ...currentForm,
      [field]: value,
    }));
  };

  const handleSubmit = async (event) => {
    event.preventDefault();

    if (!form.name.trim()) {
      alert("Informe o nome do atleta.");
      return;
    }

    if (!form.birthDate) {
      alert("Informe a data de nascimento.");
      return;
    }

    if (!form.sport) {
      alert("Selecione o esporte principal do atleta.");
      return;
    }

    if (form.sport === "Outro" && !form.sportOther.trim()) {
      alert("Digite o esporte do atleta.");
      return;
    }

    if (!form.level) {
      alert("Selecione o nível do atleta.");
      return;
    }

    if (!form.mainGoal) {
      alert("Selecione o objetivo principal do atleta.");
      return;
    }

    const athleteData = {
      ...form,
      name: form.name.trim(),
      sport: form.sport,
      sportOther: form.sport === "Outro" ? form.sportOther.trim() : "",
      age: form.age ? Number(form.age) : "",
      birthYear: form.birthYear ? Number(form.birthYear) : "",
    };

    if (isEditing) {
      await onUpdateAthlete({
        ...editingAthlete,
        ...athleteData,
      });

      return;
    }

    await onAddAthlete(athleteData);

    setForm(initialForm);
  };

  const handleCancel = () => {
    if (isEditing && onCancelEditAthlete) {
      onCancelEditAthlete();
      return;
    }

    setActive("athletes");
  };

  return (
    <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }}>
      <Header
        title={isEditing ? "Editar atleta" : "Cadastrar atleta"}
        subtitle={
          isEditing
            ? "Atualize os dados gerais, esportivos e de acompanhamento do atleta."
            : "Cadastre os dados do atleta para monitoramento, prescrição de treino e controle de carga."
        }
      />

      <form onSubmit={handleSubmit} className="space-y-5">
        <Card className="p-5">
          <div className="flex items-center justify-between gap-3 mb-5">
            <div>
              <h3 className="font-bold text-slate-950">Dados principais</h3>
              <p className="text-sm text-slate-500 mt-1">
                Informações básicas para identificação do atleta.
              </p>
            </div>

            <div className="w-11 h-11 rounded-2xl bg-slate-950 text-white flex items-center justify-center">
              <User size={20} />
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
            <Input
              label="Nome do atleta"
              placeholder="Ex: João Gabriel"
              value={form.name}
              onChange={(value) => updateField("name", value)}
              icon={User}
            />

            <Input
              label="Data de nascimento"
              type="date"
              value={form.birthDate}
              onChange={(value) => updateField("birthDate", value)}
              icon={CalendarDays}
            />

            <Input
              label="Idade"
              value={form.age}
              onChange={(value) => updateField("age", value)}
              disabled
            />

            <Input
              label="Ano de nascimento"
              value={form.birthYear}
              onChange={(value) => updateField("birthYear", value)}
              disabled
            />

            <Input
              label="Categoria / Turma"
              placeholder="Ex: Sub-15, Adulto, Amador"
              value={form.category}
              onChange={(value) => updateField("category", value)}
            />

            <Input
              label="Posição / Função"
              placeholder="Ex: Atacante, Corredor, Lutador"
              value={form.position}
              onChange={(value) => updateField("position", value)}
            />

            <Input
              label="Altura"
              placeholder="Ex: 1,78"
              value={form.height}
              onChange={(value) => updateField("height", value)}
            />

            <Input
              label="Peso"
              placeholder="Ex: 72 kg"
              value={form.weight}
              onChange={(value) => updateField("weight", value)}
            />

            <Input
              label="Dominância"
              placeholder="Ex: Destro, Canhoto, Ambidestro"
              value={form.dominantFoot}
              onChange={(value) => updateField("dominantFoot", value)}
            />

            <Input
              label="Telefone"
              placeholder="Ex: (71) 99999-9999"
              value={form.phone}
              onChange={(value) => updateField("phone", value)}
              icon={Phone}
            />

            <Input
              label="E-mail"
              placeholder="Ex: atleta@email.com"
              value={form.email}
              onChange={(value) => updateField("email", value)}
              icon={Mail}
            />

            <Select
              label="Status"
              value={form.status}
              onChange={(value) => updateField("status", value)}
              options={statusOptions}
            />
          </div>
        </Card>

        <Card className="p-5">
          <div className="flex items-center justify-between gap-3 mb-5">
            <div>
              <h3 className="font-bold text-slate-950">
                Perfil esportivo
              </h3>
              <p className="text-sm text-slate-500 mt-1">
                Esses dados serão usados para montar treinos e puxar o esporte automaticamente no planejamento.
              </p>
            </div>

            <div className="w-11 h-11 rounded-2xl bg-purple-600 text-white flex items-center justify-center">
              <Trophy size={20} />
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
            <Select
              label="Esporte principal"
              value={form.sport}
              onChange={(value) => updateField("sport", value)}
              options={sportOptions}
            />

            {form.sport === "Outro" && (
              <Input
                label="Digite o esporte"
                placeholder="Ex: Natação, Rugby..."
                value={form.sportOther}
                onChange={(value) => updateField("sportOther", value)}
              />
            )}

            <Select
              label="Nível do atleta"
              value={form.level}
              onChange={(value) => updateField("level", value)}
              options={levelOptions}
            />

            <Select
              label="Objetivo principal"
              value={form.mainGoal}
              onChange={(value) => updateField("mainGoal", value)}
              options={goalOptions}
            />

            <Select
              label="Dias disponíveis para treino"
              value={form.trainingDays}
              onChange={(value) => updateField("trainingDays", value)}
              options={trainingDaysOptions}
            />

            <Select
              label="Local principal de treino"
              value={form.trainingLocation}
              onChange={(value) => updateField("trainingLocation", value)}
              options={trainingLocationOptions}
              icon={MapPin}
            />

            <Input
              label="Equipamentos disponíveis"
              placeholder="Ex: academia, elástico, halteres, quadra..."
              value={form.equipment}
              onChange={(value) => updateField("equipment", value)}
              icon={Dumbbell}
            />
          </div>

          {visibleSport && (
            <div className="mt-5 rounded-3xl border border-purple-100 bg-purple-50 px-5 py-4">
              <p className="text-xs text-purple-700 font-semibold">
                Esporte selecionado
              </p>
              <p className="text-lg font-black text-purple-950 mt-1">
                {visibleSport}
              </p>
              <p className="text-sm text-purple-700 mt-1">
                Esse esporte será puxado automaticamente na futura aba de Planejamento/Treinos.
              </p>
            </div>
          )}
        </Card>

        <Card className="p-5">
          <div className="flex items-center justify-between gap-3 mb-5">
            <div>
              <h3 className="font-bold text-slate-950">
                Foto e observações
              </h3>
              <p className="text-sm text-slate-500 mt-1">
                Use uma URL de imagem e registre informações importantes sobre histórico do atleta.
              </p>
            </div>

            <div className="w-11 h-11 rounded-2xl bg-blue-600 text-white flex items-center justify-center">
              <Image size={20} />
            </div>
          </div>

          <div className="grid grid-cols-1 xl:grid-cols-3 gap-4">
            <div className="xl:col-span-2">
              <Input
                label="URL da foto"
                placeholder="Cole aqui a URL da foto do atleta"
                value={form.photo}
                onChange={(value) => updateField("photo", value)}
                icon={Image}
              />
            </div>

            <div className="rounded-3xl bg-slate-100 border border-slate-200 overflow-hidden min-h-[160px] flex items-center justify-center">
              {form.photo ? (
                <img
                  src={form.photo}
                  alt={form.name || "Foto do atleta"}
                  className="w-full h-full object-cover"
                />
              ) : (
                <div className="text-center px-4">
                  <Image className="mx-auto text-slate-400" size={28} />
                  <p className="text-sm text-slate-500 mt-2">
                    Prévia da foto
                  </p>
                </div>
              )}
            </div>
          </div>

          <div className="mt-4">
            <Textarea
              label="Histórico de lesão / observações"
              placeholder="Ex: dor recorrente no joelho, retorno de lesão, limitações, cuidados específicos..."
              value={form.injuryHistory}
              onChange={(value) => updateField("injuryHistory", value)}
            />
          </div>
        </Card>

        <div className="flex flex-col md:flex-row gap-3">
          <button
            type="submit"
            className="flex-1 py-4 rounded-2xl bg-slate-950 text-white font-bold shadow-sm flex items-center justify-center gap-2"
          >
            <Save size={18} />
            {isEditing ? "Salvar alterações" : "Cadastrar atleta"}
          </button>

          <button
            type="button"
            onClick={handleCancel}
            className="px-6 py-4 rounded-2xl bg-white border border-slate-200 text-slate-700 font-semibold shadow-sm flex items-center justify-center gap-2"
          >
            <ArrowLeft size={18} />
            Cancelar
          </button>
        </div>
      </form>
    </motion.div>
  );
}

function calculateAgeAndBirthYear(dateValue) {
  if (!dateValue) {
    return {
      age: "",
      birthYear: "",
    };
  }

  const birthDate = new Date(`${dateValue}T00:00:00`);

  if (Number.isNaN(birthDate.getTime())) {
    return {
      age: "",
      birthYear: "",
    };
  }

  const today = new Date();
  let age = today.getFullYear() - birthDate.getFullYear();

  const monthDifference = today.getMonth() - birthDate.getMonth();
  const dayDifference = today.getDate() - birthDate.getDate();

  if (monthDifference < 0 || (monthDifference === 0 && dayDifference < 0)) {
    age -= 1;
  }

  return {
    age,
    birthYear: birthDate.getFullYear(),
  };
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
          } outline-none focus:ring-2 focus:ring-purple-300 disabled:bg-slate-50 disabled:text-slate-400`}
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
      <span className="text-sm font-semibold text-slate-700">{label}</span>

      <select
        className="mt-2 w-full rounded-2xl border border-slate-200 bg-white px-4 py-3 text-sm outline-none focus:ring-2 focus:ring-purple-300"
        value={value}
        onChange={(event) => onChange(event.target.value)}
      >
        <option value="">Selecione</option>

        {options.map((option) => (
          <option key={option} value={option}>
            {option}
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