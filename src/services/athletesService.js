import { supabase } from "../lib/supabaseClient.js";

function mapAthleteFromSupabase(item) {
  return {
    id: item.id,
    name: item.name || "",
    birthDate: item.birth_date || "",
    age: item.age || "",
    birthYear: item.birth_year || "",
    category: item.category || "",
    position: item.position || "",
    photo: item.photo || "",
    height: item.height || "",
    weight: item.weight || "",
    dominantFoot: item.dominant_foot || "",
    phone: item.phone || "",
    email: item.email || "",
    status: item.status || "Ativo",

    // Novos campos para atletas de qualquer modalidade
    sport: item.sport || "",
    sportOther: item.sport_other || "",
    level: item.level || "",
    mainGoal: item.main_goal || "",
    trainingDays: item.training_days || "",
    trainingLocation: item.training_location || "",
    equipment: item.equipment || "",
    injuryHistory: item.injury_history || "",
  };
}

function mapAthleteToSupabase(athlete) {
  return {
    name: athlete.name || "",
    birth_date: athlete.birthDate || null,
    age: athlete.age ? Number(athlete.age) : null,
    birth_year: athlete.birthYear ? Number(athlete.birthYear) : null,
    category: athlete.category || "",
    position: athlete.position || "",
    photo: athlete.photo || "",
    height: athlete.height || "",
    weight: athlete.weight || "",
    dominant_foot: athlete.dominantFoot || "",
    phone: athlete.phone || "",
    email: athlete.email || "",
    status: athlete.status || "Ativo",

    // Novos campos para atletas de qualquer modalidade
    sport: athlete.sport || "",
    sport_other: athlete.sportOther || "",
    level: athlete.level || "",
    main_goal: athlete.mainGoal || "",
    training_days: athlete.trainingDays || "",
    training_location: athlete.trainingLocation || "",
    equipment: athlete.equipment || "",
    injury_history: athlete.injuryHistory || "",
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

  return data.map(mapAthleteFromSupabase);
}

export async function createAthlete(athlete) {
  const athleteToInsert = mapAthleteToSupabase(athlete);

  const { data, error } = await supabase
    .from("athletes")
    .insert(athleteToInsert)
    .select()
    .single();

  if (error) {
    console.error("Erro ao cadastrar atleta:", error);
    throw error;
  }

  return mapAthleteFromSupabase(data);
}

export async function updateAthlete(athlete) {
  const athleteToUpdate = mapAthleteToSupabase(athlete);

  const { data, error } = await supabase
    .from("athletes")
    .update(athleteToUpdate)
    .eq("id", athlete.id)
    .select()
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