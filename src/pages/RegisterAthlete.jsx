import { useEffect, useState } from "react";
import { motion } from "framer-motion";
import { Save, X } from "lucide-react";

import Card from "../components/Card.jsx";
import Header from "../components/Header.jsx";

const initialForm = {
  name: "",
  category: "",
  birthDate: "",
  birthYear: "",
  age: "",
  position: "",
  dominantFoot: "",
  height: "",
  weight: "",
  status: "Ativo",
  shirt: "",
  photo: "",
  notes: "",
};

function calculateAgeAndYear(birthDate) {
  if (!birthDate) {
    return {
      age: "",
      birthYear: "",
    };
  }

  const birth = new Date(`${birthDate}T00:00:00`);
  const today = new Date();

  let age = today.getFullYear() - birth.getFullYear();

  const hasHadBirthdayThisYear =
    today.getMonth() > birth.getMonth() ||
    (today.getMonth() === birth.getMonth() &&
      today.getDate() >= birth.getDate());

  if (!hasHadBirthdayThisYear) {
    age -= 1;
  }

  return {
    age,
    birthYear: birth.getFullYear(),
  };
}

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
      const calculated = calculateAgeAndYear(editingAthlete.birthDate);

      setForm({
        name: editingAthlete.name || "",
        category: editingAthlete.category || "",
        birthDate: editingAthlete.birthDate || "",
        birthYear: calculated.birthYear || editingAthlete.birthYear || "",
        age: calculated.age || editingAthlete.age || "",
        position: editingAthlete.position || "",
        dominantFoot: editingAthlete.dominantFoot || "",
        height: editingAthlete.height || "",
        weight: editingAthlete.weight || "",
        status: editingAthlete.status || "Ativo",
        shirt: editingAthlete.shirt || "",
        photo: editingAthlete.photo || "",
        notes: editingAthlete.notes || "",
      });
    } else {
      setForm(initialForm);
    }
  }, [editingAthlete]);

  const updateField = (field, value) => {
    if (field === "birthDate") {
      const calculated = calculateAgeAndYear(value);

      setForm((currentForm) => ({
        ...currentForm,
        birthDate: value,
        birthYear: calculated.birthYear,
        age: calculated.age,
      }));

      return;
    }

    setForm((currentForm) => ({
      ...currentForm,
      [field]: value,
    }));
  };

  const handleSubmit = (event) => {
    event.preventDefault();

    const calculated = calculateAgeAndYear(form.birthDate);

    const athleteData = {
      id: editingAthlete?.id,
      name: form.name || "Novo atleta",
      category: form.category || "Sem categoria",
      birthDate: form.birthDate,
      birthYear: Number(calculated.birthYear) || "",
      age: Number(calculated.age) || "",
      position: form.position || "Sem posição",
      dominantFoot: form.dominantFoot || "Não informado",
      height: Number(form.height) || "",
      weight: Number(form.weight) || "",
      status: form.status || "Ativo",
      shirt: Number(form.shirt) || "",
      photo: form.photo || "",
      notes: form.notes || "Sem observações.",
    };

    if (isEditing) {
      onUpdateAthlete(athleteData);
    } else {
      onAddAthlete(athleteData);
      setForm(initialForm);
    }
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
        title={isEditing ? "Editar atleta" : "Cadastro de atleta"}
        subtitle={
          isEditing
            ? "Atualize os dados principais do atleta selecionado."
            : "Dados principais para identificação, controle e análise individual."
        }
      />

      <form onSubmit={handleSubmit}>
        <Card className="p-5">
          <div className="grid grid-cols-1 xl:grid-cols-3 gap-5">
            <div className="xl:col-span-2 grid grid-cols-1 md:grid-cols-2 gap-4">
              <Input
                label="Nome completo"
                placeholder="Ex: João Gabriel Santos"
                value={form.name}
                onChange={(value) => updateField("name", value)}
              />

              <Input
                label="Foto do atleta"
                placeholder="URL da imagem"
                value={form.photo}
                onChange={(value) => updateField("photo", value)}
              />

              <Input
                label="Categoria"
                placeholder="Sub-15, Sub-16, Sub-17..."
                value={form.category}
                onChange={(value) => updateField("category", value)}
              />

              <Input
                label="Data de nascimento"
                type="date"
                value={form.birthDate}
                onChange={(value) => updateField("birthDate", value)}
              />

              <Input
                label="Ano de nascimento"
                value={form.birthYear}
                onChange={() => {}}
                disabled
                placeholder="Automático"
              />

              <Input
                label="Idade"
                value={form.age ? `${form.age} anos` : ""}
                onChange={() => {}}
                disabled
                placeholder="Automática"
              />

              <Input
                label="Posição"
                placeholder="Volante, zagueiro, atacante..."
                value={form.position}
                onChange={(value) => updateField("position", value)}
              />

              <Select
                label="Pé dominante"
                value={form.dominantFoot}
                onChange={(value) => updateField("dominantFoot", value)}
                options={["", "Direito", "Esquerdo", "Ambidestro"]}
              />

              <Input
                label="Número da camisa"
                placeholder="Ex: 8"
                value={form.shirt}
                onChange={(value) => updateField("shirt", value)}
              />

              <Select
                label="Status"
                value={form.status}
                onChange={(value) => updateField("status", value)}
                options={["Ativo", "Atenção", "Transição", "Lesionado"]}
              />

              <Input
                label="Altura"
                placeholder="Ex: 178"
                value={form.height}
                onChange={(value) => updateField("height", value)}
              />

              <Input
                label="Peso"
                placeholder="Ex: 72.4"
                value={form.weight}
                onChange={(value) => updateField("weight", value)}
              />
            </div>

            <div className="space-y-4">
              <div
                className={`rounded-3xl p-5 border ${
                  isEditing
                    ? "bg-blue-50 border-blue-100"
                    : "bg-slate-50 border-slate-100"
                }`}
              >
                <h3
                  className={`font-bold ${
                    isEditing ? "text-blue-800" : "text-slate-950"
                  }`}
                >
                  {isEditing ? "Modo edição" : "Cadastro funcional"}
                </h3>

                <p
                  className={`text-sm mt-2 ${
                    isEditing ? "text-blue-700" : "text-slate-500"
                  }`}
                >
                  {isEditing
                    ? "Ao salvar, os dados da figurinha e do perfil serão atualizados."
                    : "Ao salvar, o atleta será adicionado à lista e ficará salvo no Supabase."}
                </p>
              </div>

              <label className="block">
                <span className="text-sm font-medium text-slate-700">
                  Observações
                </span>

                <textarea
                  className="mt-1 w-full h-40 rounded-2xl border border-slate-200 bg-white px-4 py-3 outline-none focus:ring-2 focus:ring-blue-300"
                  placeholder="Informações importantes sobre o atleta..."
                  value={form.notes}
                  onChange={(event) => updateField("notes", event.target.value)}
                />
              </label>

              <button
                type="submit"
                className="w-full py-3 rounded-2xl bg-slate-950 text-white font-medium flex items-center justify-center gap-2"
              >
                <Save size={18} />
                {isEditing ? "Salvar alterações" : "Salvar atleta"}
              </button>

              <button
                type="button"
                onClick={handleCancel}
                className="w-full py-3 rounded-2xl bg-slate-100 text-slate-700 font-medium flex items-center justify-center gap-2"
              >
                <X size={18} />
                Cancelar
              </button>
            </div>
          </div>
        </Card>
      </form>
    </motion.div>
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
      <span className="text-sm font-medium text-slate-700">{label}</span>

      <input
        type={type}
        className="mt-1 w-full rounded-2xl border border-slate-200 bg-white px-4 py-3 outline-none focus:ring-2 focus:ring-blue-300 disabled:bg-slate-50 disabled:text-slate-400"
        placeholder={placeholder}
        value={value}
        disabled={disabled}
        onChange={(event) => onChange(event.target.value)}
      />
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
          <option key={option} value={option}>
            {option || "Selecione"}
          </option>
        ))}
      </select>
    </label>
  );
}