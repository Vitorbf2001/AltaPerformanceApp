import { supabase } from "../lib/supabaseClient.js";

function normalizeNumber(value) {
  if (value === "" || value === null || value === undefined) {
    return null;
  }

  const cleanedValue = String(value)
    .replace(",", ".")
    .replace(/[^\d.-]/g, "");

  if (!cleanedValue) {
    return null;
  }

  const number = Number(cleanedValue);

  return Number.isNaN(number) ? null : number;
}

function mapAthleteFromSupabase(item) {
  return {
    id: item.id,

    name: item.name || "",
    birthDate: item.birth_date || "",
    age: item.age ?? "",
    birthYear: item.birth_year ?? "",
    category: item.category || "",
    position: item.position || "",
    photo: item.photo || "",

    height: item.height ?? "",
    weight: item.weight ?? "",

    dominantFoot: item.dominant_foot || "",
    phone: item.phone || "",
    email: item.email || "",
    status: item.status || "Ativo",

    sport: item.sport || "",
    sportOther: item.sport_other || "",
    level: item.level || "",
    mainGoal: item.main_goal || "",
    trainingDays: item.training_days || "",
    trainingLocation: item.training_location || "",
    equipment: item.equipment || "",
    injuryHistory: item.injury_history || "",

    createdAt: item.created_at || "",
    updatedAt: item.updated_at || "",
  };
}

function mapAthleteToSupabase(athlete) {
  const age = normalizeNumber(athlete.age);
  const birthYear = normalizeNumber(athlete.birthYear);
  const height = normalizeNumber(athlete.height);
  const weight = normalizeNumber(athlete.weight);

  return {
    name: athlete.name?.trim() || "",
    birth_date: athlete.birthDate || null,
    age,
    birth_year: birthYear,

    category: athlete.category || "",
    position: athlete.position || "",
    photo: athlete.photo || "",

    height,
    weight,

    dominant_foot: athlete.dominantFoot || "",
    phone: athlete.phone || "",
    email: athlete.email || "",
    status: athlete.status || "Ativo",

    sport: athlete.sport || "",
    sport_other: athlete.sport === "Outro" ? athlete.sportOther || "" : "",
    level: athlete.level || "",
    main_goal: athlete.mainGoal || "",
    training_days: athlete.trainingDays || "",
    training_location: athlete.trainingLocation || "",
    equipment: athlete.equipment || "",
    injury_history: athlete.injuryHistory || "",

    updated_at: new Date().toISOString(),
  };
}

export async function getAthletes() {
  const { data, error } = await supabase
    .from("athletes")
    .select("*")
    .order("created_at", { ascending: false });

  if (error) {
    console.error("Erro ao buscar atletas:", error);
    throw error;
  }

  return (data || []).map(mapAthleteFromSupabase);
}

export async function createAthlete(athlete) {
  const athleteToInsert = mapAthleteToSupabase(athlete);

  const { data, error } = await supabase
    .from("athletes")
    .insert([athleteToInsert])
    .select("*")
    .single();

  if (error) {
    console.error("Erro ao cadastrar atleta:", error);
    throw error;
  }

  return mapAthleteFromSupabase(data);
}

export async function updateAthlete(athlete) {
  if (!athlete.id) {
    throw new Error("ID do atleta não encontrado para edição.");
  }

  const athleteToUpdate = mapAthleteToSupabase(athlete);

  const { data, error } = await supabase
    .from("athletes")
    .update(athleteToUpdate)
    .eq("id", athlete.id)
    .select("*")
    .single();

  if (error) {
    console.error("Erro ao editar atleta:", error);
    throw error;
  }

  return mapAthleteFromSupabase(data);
}

export async function deleteAthlete(athleteId) {
  const { error } = await supabase
    .from("athletes")
    .delete()
    .eq("id", athleteId);

  if (error) {
    console.error("Erro ao excluir atleta:", error);
    throw error;
  }

  return true;
}