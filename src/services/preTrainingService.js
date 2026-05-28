import { supabase } from "../lib/supabaseClient.js";

function mapPreTrainingFromSupabase(item) {
  return {
    id: item.id,
    athleteId: item.athlete_id,
    athleteName: item.athlete_name || "",
    category: item.category || "",
    date: item.response_date || "",

    // Campos antigos, mantidos para não quebrar telas anteriores
    sleep: item.sleep || 0,
    fatigue: item.fatigue || 0,
    soreness: item.soreness || 0,
    stress: item.stress || 0,
    mood: item.mood || 0,
    readiness: item.readiness || 0,

    // Campos novos do questionário real
    recovery: item.recovery || 0,
    sleepHours: item.sleep_hours || "",
    sleepQuality: item.sleep_quality || 0,
    mentalStress: item.mental_stress || 0,
    painLocation: item.pain_location || "",
    painLaterality: item.pain_laterality || "",
    painLevel: item.pain_level || 0,
    clinicalComplaint: item.clinical_complaint || "",
    clinicalComplaintOther: item.clinical_complaint_other || "",
    emotionalState: item.emotional_state || "",

    notes: item.notes || "",
  };
}

function mapPreTrainingToSupabase(response) {
  return {
    athlete_id: response.athleteId,
    athlete_name: response.athleteName,
    category: response.category,
    response_date: response.date || null,

    // Campos antigos
    sleep: Number(response.sleep) || 0,
    fatigue: Number(response.fatigue) || 0,
    soreness: Number(response.soreness) || 0,
    stress: Number(response.stress) || 0,
    mood: Number(response.mood) || 0,
    readiness: Number(response.readiness) || 0,

    // Campos novos
    recovery: Number(response.recovery) || 0,
    sleep_hours: response.sleepHours || "",
    sleep_quality: Number(response.sleepQuality) || 0,
    mental_stress: Number(response.mentalStress) || 0,
    pain_location: response.painLocation || "",
    pain_laterality: response.painLaterality || "",
    pain_level: Number(response.painLevel) || 0,
    clinical_complaint: response.clinicalComplaint || "",
    clinical_complaint_other: response.clinicalComplaintOther || "",
    emotional_state: response.emotionalState || "",

    notes: response.notes || "",
  };
}

export async function getPreTrainingResponses() {
  const { data, error } = await supabase
    .from("pre_training_responses")
    .select("*")
    .order("response_date", { ascending: false });

  if (error) {
    console.error("Erro ao buscar respostas de pré-treino:", error);
    throw error;
  }

  return data.map(mapPreTrainingFromSupabase);
}

export async function createPreTrainingResponse(response) {
  const responseToInsert = mapPreTrainingToSupabase(response);

  const { data, error } = await supabase
    .from("pre_training_responses")
    .insert(responseToInsert)
    .select()
    .single();

  if (error) {
    console.error("Erro ao cadastrar resposta de pré-treino:", error);
    throw error;
  }

  return mapPreTrainingFromSupabase(data);
}

export async function updatePreTrainingResponse(response) {
  const responseToUpdate = mapPreTrainingToSupabase(response);

  const { data, error } = await supabase
    .from("pre_training_responses")
    .update(responseToUpdate)
    .eq("id", response.id)
    .select()
    .single();

  if (error) {
    console.error("Erro ao editar resposta de pré-treino:", error);
    throw error;
  }

  return mapPreTrainingFromSupabase(data);
}

export async function deletePreTrainingResponse(responseId) {
  const { error } = await supabase
    .from("pre_training_responses")
    .delete()
    .eq("id", responseId);

  if (error) {
    console.error("Erro ao excluir resposta de pré-treino:", error);
    throw error;
  }

  return true;
}