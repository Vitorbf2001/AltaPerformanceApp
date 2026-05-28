import { supabase } from "../lib/supabaseClient.js";

function mapAthleteFromSupabase(item) {
  return {
    id: item.id,
    name: item.name || "",
    category: item.category || "",
    birthDate: item.birth_date || "",
    birthYear: item.birth_year || "",
    age: item.age || "",
    position: item.position || "",
    dominantFoot: item.dominant_foot || "",
    height: item.height || "",
    weight: item.weight || "",
    status: item.status || "Ativo",
    shirt: item.shirt || "",
    photo: item.photo || "",
    notes: item.notes || "",
  };
}

function mapAthleteToSupabase(athlete) {
  return {
    name: athlete.name,
    category: athlete.category,
    birth_date: athlete.birthDate || null,
    birth_year: athlete.birthYear ? Number(athlete.birthYear) : null,
    age: athlete.age ? Number(athlete.age) : null,
    position: athlete.position,
    dominant_foot: athlete.dominantFoot,
    height: athlete.height ? Number(athlete.height) : null,
    weight: athlete.weight ? Number(athlete.weight) : null,
    status: athlete.status || "Ativo",
    shirt: athlete.shirt ? Number(athlete.shirt) : null,
    photo: athlete.photo || "",
    notes: athlete.notes || "",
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