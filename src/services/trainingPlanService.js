import { supabase } from "../lib/supabaseClient.js";

function mapTrainingPlanFromSupabase(item) {
  return {
    id: item.id,

    athleteId: item.athlete_id || "",
    athleteName: item.athlete_name || "",
    category: item.category || "",

    sport: item.sport || "",
    sportOther: item.sport_other || "",

    trainingDate: item.training_date || "",

    title: item.title || "",
    trainingType: item.training_type || "",
    goal: item.goal || "",

    plannedDuration: item.planned_duration || "",
    expectedRpe: item.expected_rpe || "",
    expectedLoad: item.expected_load || "",

    blocks: item.blocks || "",
    notes: item.notes || "",

    status: item.status || "Planejado",

    completedAt: item.completed_at || "",
    createdAt: item.created_at || "",
    updatedAt: item.updated_at || "",
  };
}

function mapTrainingPlanToSupabase(trainingPlan) {
  const plannedDuration = trainingPlan.plannedDuration
    ? Number(trainingPlan.plannedDuration)
    : null;

  const expectedRpe = trainingPlan.expectedRpe
    ? Number(trainingPlan.expectedRpe)
    : null;

  const expectedLoad =
    plannedDuration && expectedRpe ? plannedDuration * expectedRpe : null;

  return {
    athlete_id: trainingPlan.athleteId || null,
    athlete_name: trainingPlan.athleteName || "",
    category: trainingPlan.category || "",

    sport: trainingPlan.sport || "",
    sport_other: trainingPlan.sportOther || "",

    training_date: trainingPlan.trainingDate || null,

    title: trainingPlan.title || "",
    training_type: trainingPlan.trainingType || "",
    goal: trainingPlan.goal || "",

    planned_duration: plannedDuration,
    expected_rpe: expectedRpe,
    expected_load: expectedLoad,

    blocks: trainingPlan.blocks || "",
    notes: trainingPlan.notes || "",

    status: trainingPlan.status || "Planejado",

    completed_at: trainingPlan.completedAt || null,
    updated_at: new Date().toISOString(),
  };
}

export async function getTrainingPlans() {
  const { data, error } = await supabase
    .from("training_plans")
    .select("*")
    .order("training_date", { ascending: false })
    .order("created_at", { ascending: false });

  if (error) {
    console.error("Erro ao buscar treinos planejados:", error);
    throw error;
  }

  return data.map(mapTrainingPlanFromSupabase);
}

export async function createTrainingPlan(trainingPlan) {
  const trainingPlanToInsert = mapTrainingPlanToSupabase(trainingPlan);

  const { data, error } = await supabase
    .from("training_plans")
    .insert(trainingPlanToInsert)
    .select()
    .single();

  if (error) {
    console.error("Erro ao criar treino planejado:", error);
    throw error;
  }

  return mapTrainingPlanFromSupabase(data);
}

export async function updateTrainingPlan(trainingPlan) {
  const trainingPlanToUpdate = mapTrainingPlanToSupabase(trainingPlan);

  const { data, error } = await supabase
    .from("training_plans")
    .update(trainingPlanToUpdate)
    .eq("id", trainingPlan.id)
    .select()
    .single();

  if (error) {
    console.error("Erro ao editar treino planejado:", error);
    throw error;
  }

  return mapTrainingPlanFromSupabase(data);
}

export async function deleteTrainingPlan(trainingPlanId) {
  const { error } = await supabase
    .from("training_plans")
    .delete()
    .eq("id", trainingPlanId);

  if (error) {
    console.error("Erro ao excluir treino planejado:", error);
    throw error;
  }

  return true;
}

export async function markTrainingPlanAsCompleted(trainingPlanId) {
  const { data, error } = await supabase
    .from("training_plans")
    .update({
      status: "Concluído",
      completed_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    })
    .eq("id", trainingPlanId)
    .select()
    .single();

  if (error) {
    console.error("Erro ao marcar treino como concluído:", error);
    throw error;
  }

  return mapTrainingPlanFromSupabase(data);
}