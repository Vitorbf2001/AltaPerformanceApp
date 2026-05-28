import { supabase } from "../lib/supabaseClient.js";

function mapPostTrainingFromSupabase(item) {
  return {
    id: item.id,
    athleteId: item.athlete_id,
    athleteName: item.athlete_name || "",
    category: item.category || "",
    date: item.session_date || "",
    sessionType: item.session_type || "",
    duration: item.duration || 0,
    rpe: item.rpe || 0,
    ua: item.ua || 0,
    notes: item.notes || "",
  };
}

function mapPostTrainingToSupabase(load) {
  return {
    athlete_id: load.athleteId,
    athlete_name: load.athleteName,
    category: load.category,
    session_date: load.date || null,
    session_type: load.sessionType,
    duration: Number(load.duration) || 0,
    rpe: Number(load.rpe) || 0,
    ua: Number(load.ua) || 0,
    notes: load.notes || "",
  };
}

export async function getPostTrainingLoads() {
  const { data, error } = await supabase
    .from("post_training_loads")
    .select("*")
    .order("session_date", { ascending: false });

  if (error) {
    console.error("Erro ao buscar cargas pós-treino:", error);
    throw error;
  }

  return data.map(mapPostTrainingFromSupabase);
}

export async function createPostTrainingLoad(load) {
  const loadToInsert = mapPostTrainingToSupabase(load);

  const { data, error } = await supabase
    .from("post_training_loads")
    .insert(loadToInsert)
    .select()
    .single();

  if (error) {
    console.error("Erro ao cadastrar carga pós-treino:", error);
    throw error;
  }

  return mapPostTrainingFromSupabase(data);
}

export async function updatePostTrainingLoad(load) {
  const loadToUpdate = mapPostTrainingToSupabase(load);

  const { data, error } = await supabase
    .from("post_training_loads")
    .update(loadToUpdate)
    .eq("id", load.id)
    .select()
    .single();

  if (error) {
    console.error("Erro ao editar carga pós-treino:", error);
    throw error;
  }

  return mapPostTrainingFromSupabase(data);
}

export async function deletePostTrainingLoad(loadId) {
  const { error } = await supabase
    .from("post_training_loads")
    .delete()
    .eq("id", loadId);

  if (error) {
    console.error("Erro ao excluir carga pós-treino:", error);
    throw error;
  }

  return true;
}