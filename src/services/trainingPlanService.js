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

    plannedDuration: item.planned_duration ?? "",
    expectedRpe: item.expected_rpe ?? "",
    expectedLoad: item.expected_load ?? "",

    realDuration: item.real_duration ?? "",
    realRpe: item.real_rpe ?? "",
    realLoad: item.real_load ?? "",
    executionNote: item.execution_note || "",

    blocks: item.blocks || "",
    notes: item.notes || "",

    status: item.status || "Planejado",

    completedAt: item.completed_at || "",
    createdAt: item.created_at || "",
    updatedAt: item.updated_at || "",
  };
}

function normalizeNumber(value) {
  if (value === "" || value === null || value === undefined) {
    return null;
  }

  const number = Number(value);

  return Number.isNaN(number) ? null : number;
}

function mapTrainingPlanToSupabase(trainingPlan) {
  const plannedDuration = normalizeNumber(trainingPlan.plannedDuration);
  const expectedRpe = normalizeNumber(trainingPlan.expectedRpe);

  const expectedLoad =
    plannedDuration !== null && expectedRpe !== null
      ? plannedDuration * expectedRpe
      : null;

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

    real_duration: normalizeNumber(trainingPlan.realDuration),
    real_rpe: normalizeNumber(trainingPlan.realRpe),
    real_load: normalizeNumber(trainingPlan.realLoad),
    execution_note: trainingPlan.executionNote || "",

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

  return (data || []).map(mapTrainingPlanFromSupabase);
}

export async function createTrainingPlan(trainingPlan) {
  const trainingPlanToInsert = mapTrainingPlanToSupabase(trainingPlan);

  const { data, error } = await supabase
    .from("training_plans")
    .insert([trainingPlanToInsert])
    .select("*")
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
    .select("*")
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

export async function markTrainingPlanAsCompleted(
  trainingPlanId,
  completionData = {}
) {
  const status = completionData.status || "Concluído";

  const realDuration = normalizeNumber(completionData.realDuration);
  const realRpe = normalizeNumber(completionData.realRpe);

  const realLoad =
    completionData.realLoad !== "" &&
    completionData.realLoad !== null &&
    completionData.realLoad !== undefined
      ? normalizeNumber(completionData.realLoad)
      : realDuration !== null && realRpe !== null
        ? realDuration * realRpe
        : null;

  const { data, error } = await supabase
    .from("training_plans")
    .update({
      status,
      real_duration: realDuration,
      real_rpe: realRpe,
      real_load: realLoad,
      execution_note: completionData.executionNote || "",
      completed_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    })
    .eq("id", trainingPlanId)
    .select("*")
    .single();

  if (error) {
    console.error("Erro ao marcar treino como concluído:", error);
    throw error;
  }

  return mapTrainingPlanFromSupabase(data);
}