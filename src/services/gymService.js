import { supabase } from "../lib/supabaseClient.js";

function mapGymFromSupabase(item) {
  return {
    id: item.id,
    athleteId: item.athlete_id,
    athleteName: item.athlete_name || "",
    category: item.category || "",
    date: item.session_date || "",
    trainingType: item.training_type || "",
    exercise: item.exercise || "",
    sets: item.sets || "",
    reps: item.reps || "",
    load: item.load || "",
    rpe: item.rpe || 0,
    notes: item.notes || "",
  };
}

function mapGymToSupabase(record) {
  return {
    athlete_id: record.athleteId,
    athlete_name: record.athleteName,
    category: record.category,
    session_date: record.date || null,
    training_type: record.trainingType,
    exercise: record.exercise,
    sets: record.sets,
    reps: record.reps,
    load: record.load,
    rpe: Number(record.rpe) || 0,
    notes: record.notes || "",
  };
}

export async function getGymRecords() {
  const { data, error } = await supabase
    .from("gym_records")
    .select("*")
    .order("session_date", { ascending: false });

  if (error) {
    console.error("Erro ao buscar registros de academia:", error);
    throw error;
  }

  return data.map(mapGymFromSupabase);
}

export async function createGymRecord(record) {
  const recordToInsert = mapGymToSupabase(record);

  const { data, error } = await supabase
    .from("gym_records")
    .insert(recordToInsert)
    .select()
    .single();

  if (error) {
    console.error("Erro ao cadastrar exercício de academia:", error);
    throw error;
  }

  return mapGymFromSupabase(data);
}

export async function createManyGymRecords(records) {
  const recordsToInsert = records.map(mapGymToSupabase);

  const { data, error } = await supabase
    .from("gym_records")
    .insert(recordsToInsert)
    .select();

  if (error) {
    console.error("Erro ao cadastrar exercícios de academia:", error);
    throw error;
  }

  return data.map(mapGymFromSupabase);
}

export async function updateGymRecord(record) {
  const recordToUpdate = mapGymToSupabase(record);

  const { data, error } = await supabase
    .from("gym_records")
    .update(recordToUpdate)
    .eq("id", record.id)
    .select()
    .single();

  if (error) {
    console.error("Erro ao editar exercício de academia:", error);
    throw error;
  }

  return mapGymFromSupabase(data);
}

export async function deleteGymRecord(recordId) {
  const { error } = await supabase
    .from("gym_records")
    .delete()
    .eq("id", recordId);

  if (error) {
    console.error("Erro ao excluir exercício de academia:", error);
    throw error;
  }

  return true;
}