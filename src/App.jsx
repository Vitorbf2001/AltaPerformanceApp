import React, { useMemo, useState, useEffect } from "react";

import Sidebar from "./components/Sidebar.jsx";

import Dashboard from "./pages/Dashboard.jsx";
import Athletes from "./pages/Athletes.jsx";
import AthleteProfile from "./pages/AthleteProfile.jsx";
import RegisterAthlete from "./pages/RegisterAthlete.jsx";
import PreTraining from "./pages/PreTraining.jsx";
import PostTraining from "./pages/PostTraining.jsx";
import Gym from "./pages/Gym.jsx";
import AthleteQuestionnaire from "./pages/AthleteQuestionnaire.jsx";
import AthletePostQuestionnaire from "./pages/AthletePostQuestionnaire.jsx";
import AthleteMyTraining from "./pages/AthleteMyTraining.jsx";
import Planning from "./pages/Planning.jsx";

import {
  getAthletes,
  createAthlete,
  updateAthlete,
  deleteAthlete,
} from "./services/athletesService.js";

import {
  getPostTrainingLoads,
  createPostTrainingLoad,
  updatePostTrainingLoad,
  deletePostTrainingLoad,
} from "./services/postTrainingService.js";

import {
  getPreTrainingResponses,
  createPreTrainingResponse,
  updatePreTrainingResponse,
  deletePreTrainingResponse,
} from "./services/preTrainingService.js";

import {
  getGymRecords,
  createGymRecord,
  createManyGymRecords,
  updateGymRecord,
  deleteGymRecord,
} from "./services/gymService.js";

import {
  getTrainingPlans,
  createTrainingPlan,
  updateTrainingPlan,
  deleteTrainingPlan,
  markTrainingPlanAsCompleted,
} from "./services/trainingPlanService.js";

function getInitialRoute() {
  return window.location.hash || "";
}

export default function App() {
  const [active, setActive] = useState("dashboard");
  const [routeHash, setRouteHash] = useState(getInitialRoute);

  const [athletes, setAthletes] = useState([]);
  const [postTrainingLoads, setPostTrainingLoads] = useState([]);
  const [preTrainingResponses, setPreTrainingResponses] = useState([]);
  const [gymRecords, setGymRecords] = useState([]);
  const [trainingPlans, setTrainingPlans] = useState([]);

  const [isLoadingAthletes, setIsLoadingAthletes] = useState(true);
  const [isLoadingPostTraining, setIsLoadingPostTraining] = useState(true);
  const [isLoadingPreTraining, setIsLoadingPreTraining] = useState(true);
  const [isLoadingGym, setIsLoadingGym] = useState(true);
  const [isLoadingTrainingPlans, setIsLoadingTrainingPlans] = useState(true);

  const [selectedAthlete, setSelectedAthlete] = useState(null);
  const [quickRegisterAthlete, setQuickRegisterAthlete] = useState(null);
  const [editingAthlete, setEditingAthlete] = useState(null);

  const [notification, setNotification] = useState(null);

  const isPublicQuestionnaire = routeHash === "#/questionario";
  const isPublicPostQuestionnaire = routeHash === "#/pos-treino";
  const isPublicMyTraining = routeHash === "#/meu-treino";

  const showNotification = (message, type = "success") => {
    setNotification({ message, type });

    setTimeout(() => {
      setNotification(null);
    }, 2500);
  };

  useEffect(() => {
    const handleHashChange = () => {
      setRouteHash(window.location.hash || "");
    };

    window.addEventListener("hashchange", handleHashChange);

    return () => {
      window.removeEventListener("hashchange", handleHashChange);
    };
  }, []);

  useEffect(() => {
    async function loadInitialData() {
      try {
        setIsLoadingAthletes(true);
        setIsLoadingPostTraining(true);
        setIsLoadingPreTraining(true);
        setIsLoadingGym(true);
        setIsLoadingTrainingPlans(true);

        const [
          athletesFromSupabase,
          postTrainingFromSupabase,
          preTrainingFromSupabase,
          gymFromSupabase,
          trainingPlansFromSupabase,
        ] = await Promise.all([
          getAthletes(),
          getPostTrainingLoads(),
          getPreTrainingResponses(),
          getGymRecords(),
          getTrainingPlans(),
        ]);

        setAthletes(athletesFromSupabase);
        setPostTrainingLoads(postTrainingFromSupabase);
        setPreTrainingResponses(preTrainingFromSupabase);
        setGymRecords(gymFromSupabase);
        setTrainingPlans(trainingPlansFromSupabase);
      } catch (error) {
        console.error("Erro ao carregar dados do Supabase:", error);
        showNotification("Erro ao carregar dados do Supabase.", "danger");
      } finally {
        setIsLoadingAthletes(false);
        setIsLoadingPostTraining(false);
        setIsLoadingPreTraining(false);
        setIsLoadingGym(false);
        setIsLoadingTrainingPlans(false);
      }
    }

    loadInitialData();
  }, []);

  const handleSelectAthlete = (athlete) => {
    setSelectedAthlete(athlete);
    setActive("profile");
  };

  const handleQuickRegister = (athlete, screen) => {
    setQuickRegisterAthlete(athlete);
    setActive(screen);
  };

  const handleBackToAthleteProfile = () => {
    if (quickRegisterAthlete) {
      setSelectedAthlete(quickRegisterAthlete);
      setQuickRegisterAthlete(null);
      setActive("profile");
    }
  };

  const handleStartEditAthlete = (athlete) => {
    setEditingAthlete(athlete);
    setActive("register");
  };

  const handleAddAthlete = async (newAthlete) => {
    try {
      const athleteCreated = await createAthlete(newAthlete);

      setAthletes((currentAthletes) => [athleteCreated, ...currentAthletes]);

      showNotification("Atleta cadastrado com sucesso.");
      setActive("athletes");
    } catch (error) {
      console.error("Erro ao cadastrar atleta:", error);
      showNotification("Erro ao cadastrar atleta.", "danger");
    }
  };

  const handleUpdateAthlete = async (updatedAthlete) => {
    try {
      const athleteUpdated = await updateAthlete(updatedAthlete);

      setAthletes((currentAthletes) =>
        currentAthletes.map((athlete) =>
          String(athlete.id) === String(athleteUpdated.id)
            ? athleteUpdated
            : athlete
        )
      );

      setSelectedAthlete(athleteUpdated);
      setEditingAthlete(null);

      showNotification("Atleta editado com sucesso.");
      setActive("profile");
    } catch (error) {
      console.error("Erro ao editar atleta:", error);
      showNotification("Erro ao editar atleta.", "danger");
    }
  };

  const handleCancelEditAthlete = () => {
    setEditingAthlete(null);
    setActive(selectedAthlete ? "profile" : "athletes");
  };

  const handleDeleteAthlete = async (athleteId) => {
    const confirmDelete = window.confirm(
      "Tem certeza que deseja excluir este atleta? Os registros de pré-treino, pós-treino, academia e treinos planejados dele também serão removidos."
    );

    if (!confirmDelete) return;

    try {
      await deleteAthlete(athleteId);

      setAthletes((currentAthletes) =>
        currentAthletes.filter(
          (athlete) => String(athlete.id) !== String(athleteId)
        )
      );

      setPostTrainingLoads((currentLoads) =>
        currentLoads.filter(
          (item) => String(item.athleteId) !== String(athleteId)
        )
      );

      setPreTrainingResponses((currentResponses) =>
        currentResponses.filter(
          (item) => String(item.athleteId) !== String(athleteId)
        )
      );

      setGymRecords((currentRecords) =>
        currentRecords.filter(
          (item) => String(item.athleteId) !== String(athleteId)
        )
      );

      setTrainingPlans((currentPlans) =>
        currentPlans.filter(
          (item) => String(item.athleteId) !== String(athleteId)
        )
      );

      setSelectedAthlete(null);
      setQuickRegisterAthlete(null);
      setEditingAthlete(null);

      showNotification("Atleta excluído com sucesso.", "danger");
      setActive("athletes");
    } catch (error) {
      console.error("Erro ao excluir atleta:", error);
      showNotification("Erro ao excluir atleta.", "danger");
    }
  };

  const handleAddPostTrainingLoad = async (newLoad) => {
    try {
      const loadCreated = await createPostTrainingLoad(newLoad);

      setPostTrainingLoads((currentLoads) => [loadCreated, ...currentLoads]);

      showNotification("Carga pós-treino salva com sucesso.");
    } catch (error) {
      console.error("Erro ao salvar carga pós-treino:", error);
      showNotification("Erro ao salvar carga pós-treino.", "danger");
      throw error;
    }
  };

  const handleUpdatePostTrainingLoad = async (updatedLoad) => {
    try {
      const loadUpdated = await updatePostTrainingLoad(updatedLoad);

      setPostTrainingLoads((currentLoads) =>
        currentLoads.map((item) =>
          String(item.id) === String(loadUpdated.id) ? loadUpdated : item
        )
      );

      showNotification("Carga pós-treino editada com sucesso.");
    } catch (error) {
      console.error("Erro ao editar carga pós-treino:", error);
      showNotification("Erro ao editar carga pós-treino.", "danger");
    }
  };

  const handleDeletePostTrainingLoad = async (loadId) => {
    try {
      await deletePostTrainingLoad(loadId);

      setPostTrainingLoads((currentLoads) =>
        currentLoads.filter((item) => String(item.id) !== String(loadId))
      );

      showNotification("Carga pós-treino excluída.", "danger");
    } catch (error) {
      console.error("Erro ao excluir carga pós-treino:", error);
      showNotification("Erro ao excluir carga pós-treino.", "danger");
    }
  };

  const handleAddPreTrainingResponse = async (newResponse) => {
    try {
      const responseCreated = await createPreTrainingResponse(newResponse);

      setPreTrainingResponses((currentResponses) => [
        responseCreated,
        ...currentResponses,
      ]);

      showNotification("Resposta de pré-treino salva com sucesso.");
    } catch (error) {
      console.error("Erro ao salvar resposta de pré-treino:", error);
      showNotification("Erro ao salvar resposta de pré-treino.", "danger");
      throw error;
    }
  };

  const handleUpdatePreTrainingResponse = async (updatedResponse) => {
    try {
      const responseUpdated = await updatePreTrainingResponse(updatedResponse);

      setPreTrainingResponses((currentResponses) =>
        currentResponses.map((item) =>
          String(item.id) === String(responseUpdated.id)
            ? responseUpdated
            : item
        )
      );

      showNotification("Resposta de pré-treino editada com sucesso.");
    } catch (error) {
      console.error("Erro ao editar resposta de pré-treino:", error);
      showNotification("Erro ao editar resposta de pré-treino.", "danger");
    }
  };

  const handleDeletePreTrainingResponse = async (responseId) => {
    try {
      await deletePreTrainingResponse(responseId);

      setPreTrainingResponses((currentResponses) =>
        currentResponses.filter(
          (item) => String(item.id) !== String(responseId)
        )
      );

      showNotification("Resposta de pré-treino excluída.", "danger");
    } catch (error) {
      console.error("Erro ao excluir resposta de pré-treino:", error);
      showNotification("Erro ao excluir resposta de pré-treino.", "danger");
    }
  };

  const handleAddGymRecord = async (newRecord) => {
    try {
      if (Array.isArray(newRecord)) {
        const recordsCreated = await createManyGymRecords(newRecord);

        setGymRecords((currentRecords) => [
          ...recordsCreated,
          ...currentRecords,
        ]);

        showNotification(
          `${recordsCreated.length} exercícios de academia salvos com sucesso.`
        );

        return;
      }

      const recordCreated = await createGymRecord(newRecord);

      setGymRecords((currentRecords) => [recordCreated, ...currentRecords]);

      showNotification("Sessão de academia salva com sucesso.");
    } catch (error) {
      console.error("Erro ao salvar academia:", error);
      showNotification("Erro ao salvar academia.", "danger");
    }
  };

  const handleUpdateGymRecord = async (updatedRecord) => {
    try {
      const recordUpdated = await updateGymRecord(updatedRecord);

      setGymRecords((currentRecords) =>
        currentRecords.map((item) =>
          String(item.id) === String(recordUpdated.id) ? recordUpdated : item
        )
      );

      showNotification("Sessão de academia editada com sucesso.");
    } catch (error) {
      console.error("Erro ao editar academia:", error);
      showNotification("Erro ao editar academia.", "danger");
    }
  };

  const handleDeleteGymRecord = async (recordId) => {
    try {
      await deleteGymRecord(recordId);

      setGymRecords((currentRecords) =>
        currentRecords.filter((item) => String(item.id) !== String(recordId))
      );

      showNotification("Sessão de academia excluída.", "danger");
    } catch (error) {
      console.error("Erro ao excluir academia:", error);
      showNotification("Erro ao excluir academia.", "danger");
    }
  };

  const handleAddTrainingPlan = async (newTrainingPlan) => {
    try {
      const trainingPlanCreated = await createTrainingPlan(newTrainingPlan);

      setTrainingPlans((currentPlans) => [
        trainingPlanCreated,
        ...currentPlans,
      ]);

      showNotification("Treino planejado salvo com sucesso.");
    } catch (error) {
      console.error("Erro ao salvar treino planejado:", error);
      showNotification("Erro ao salvar treino planejado.", "danger");
      throw error;
    }
  };

  const handleUpdateTrainingPlan = async (updatedTrainingPlan) => {
    try {
      const trainingPlanUpdated = await updateTrainingPlan(updatedTrainingPlan);

      setTrainingPlans((currentPlans) =>
        currentPlans.map((item) =>
          String(item.id) === String(trainingPlanUpdated.id)
            ? trainingPlanUpdated
            : item
        )
      );

      showNotification("Treino planejado editado com sucesso.");
    } catch (error) {
      console.error("Erro ao editar treino planejado:", error);
      showNotification("Erro ao editar treino planejado.", "danger");
    }
  };

  const handleDeleteTrainingPlan = async (trainingPlanId) => {
    try {
      await deleteTrainingPlan(trainingPlanId);

      setTrainingPlans((currentPlans) =>
        currentPlans.filter((item) => String(item.id) !== String(trainingPlanId))
      );

      showNotification("Treino planejado excluído.", "danger");
    } catch (error) {
      console.error("Erro ao excluir treino planejado:", error);
      showNotification("Erro ao excluir treino planejado.", "danger");
    }
  };

  const handleCompleteTrainingPlan = async (
    trainingPlanId,
    completionData = {}
  ) => {
    try {
      const trainingPlanUpdated = await markTrainingPlanAsCompleted(
        trainingPlanId,
        completionData
      );

      setTrainingPlans((currentPlans) =>
        currentPlans.map((item) =>
          String(item.id) === String(trainingPlanUpdated.id)
            ? trainingPlanUpdated
            : item
        )
      );

      showNotification("Treino registrado com sucesso.");
    } catch (error) {
      console.error("Erro ao concluir treino planejado:", error);
      showNotification("Erro ao concluir treino planejado.", "danger");
      throw error;
    }
  };

  const isLoading =
    isLoadingAthletes ||
    isLoadingPostTraining ||
    isLoadingPreTraining ||
    isLoadingGym ||
    isLoadingTrainingPlans;

  const loadingContent = (
    <div className="min-h-[50vh] flex items-center justify-center">
      <div className="bg-white border border-slate-100 rounded-3xl px-6 py-5 shadow-sm text-center">
        <p className="font-bold text-slate-900">Carregando dados...</p>
        <p className="text-sm text-slate-500 mt-1">
          Buscando informações no Supabase.
        </p>
      </div>
    </div>
  );

  const content = useMemo(() => {
    if (isLoading) {
      return loadingContent;
    }

    if (active === "profile" && selectedAthlete) {
      return (
        <AthleteProfile
          athlete={selectedAthlete}
          postTrainingLoads={postTrainingLoads}
          preTrainingResponses={preTrainingResponses}
          gymRecords={gymRecords}
          trainingPlans={trainingPlans}
          onQuickRegister={handleQuickRegister}
          onEditAthlete={handleStartEditAthlete}
          onDeleteAthlete={handleDeleteAthlete}
          onBack={() => setActive("athletes")}
        />
      );
    }

    if (active === "athletes") {
      return (
        <Athletes
          athletes={athletes}
          postTrainingLoads={postTrainingLoads}
          preTrainingResponses={preTrainingResponses}
          gymRecords={gymRecords}
          trainingPlans={trainingPlans}
          onSelectAthlete={handleSelectAthlete}
          setActive={setActive}
        />
      );
    }

    if (active === "register") {
      return (
        <RegisterAthlete
          setActive={setActive}
          onAddAthlete={handleAddAthlete}
          editingAthlete={editingAthlete}
          onUpdateAthlete={handleUpdateAthlete}
          onCancelEditAthlete={handleCancelEditAthlete}
        />
      );
    }

    if (active === "planning") {
      return (
        <Planning
          athletes={athletes}
          trainingPlans={trainingPlans}
          onAddTrainingPlan={handleAddTrainingPlan}
          onUpdateTrainingPlan={handleUpdateTrainingPlan}
          onDeleteTrainingPlan={handleDeleteTrainingPlan}
          onCompleteTrainingPlan={handleCompleteTrainingPlan}
        />
      );
    }

    if (active === "questionnaire") {
      return (
        <AthleteQuestionnaire
          athletes={athletes}
          onAddPreTrainingResponse={handleAddPreTrainingResponse}
          setActive={setActive}
        />
      );
    }

    if (active === "post-questionnaire") {
      return (
        <AthletePostQuestionnaire
          athletes={athletes}
          onAddPostTrainingLoad={handleAddPostTrainingLoad}
          setActive={setActive}
        />
      );
    }

    if (active === "pre") {
      return (
        <PreTraining
          athletes={athletes}
          selectedAthlete={quickRegisterAthlete}
          preTrainingResponses={preTrainingResponses}
          onAddPreTrainingResponse={handleAddPreTrainingResponse}
          onUpdatePreTrainingResponse={handleUpdatePreTrainingResponse}
          onDeletePreTrainingResponse={handleDeletePreTrainingResponse}
          onBackToAthleteProfile={handleBackToAthleteProfile}
        />
      );
    }

    if (active === "post") {
      return (
        <PostTraining
          athletes={athletes}
          selectedAthlete={quickRegisterAthlete}
          postTrainingLoads={postTrainingLoads}
          onAddPostTrainingLoad={handleAddPostTrainingLoad}
          onUpdatePostTrainingLoad={handleUpdatePostTrainingLoad}
          onDeletePostTrainingLoad={handleDeletePostTrainingLoad}
          onBackToAthleteProfile={handleBackToAthleteProfile}
        />
      );
    }

    if (active === "gym") {
      return (
        <Gym
          athletes={athletes}
          selectedAthlete={quickRegisterAthlete}
          gymRecords={gymRecords}
          onAddGymRecord={handleAddGymRecord}
          onUpdateGymRecord={handleUpdateGymRecord}
          onDeleteGymRecord={handleDeleteGymRecord}
          onBackToAthleteProfile={handleBackToAthleteProfile}
        />
      );
    }

    return (
      <Dashboard
        athletes={athletes}
        postTrainingLoads={postTrainingLoads}
        preTrainingResponses={preTrainingResponses}
        gymRecords={gymRecords}
        trainingPlans={trainingPlans}
        setActive={setActive}
        onSelectAthlete={handleSelectAthlete}
      />
    );
  }, [
    active,
    athletes,
    selectedAthlete,
    quickRegisterAthlete,
    editingAthlete,
    isLoading,
    postTrainingLoads,
    preTrainingResponses,
    gymRecords,
    trainingPlans,
  ]);

  const notificationContent = notification && (
    <div
      style={{
        position: "fixed",
        top: "16px",
        left: "50%",
        transform: "translateX(-50%)",
        zIndex: 999999,
        pointerEvents: "none",
        width: "auto",
        height: "auto",
        background: "transparent",
      }}
    >
      <div
        style={{
          display: "inline-flex",
          alignItems: "center",
          justifyContent: "center",
          gap: "8px",
          padding: "8px 14px",
          borderRadius: "999px",
          fontSize: "12px",
          fontWeight: 500,
          whiteSpace: "nowrap",
          boxShadow: "0 8px 20px rgba(15, 23, 42, 0.12)",
          border:
            notification.type === "danger"
              ? "1px solid #fecaca"
              : "1px solid #bbf7d0",
          color: notification.type === "danger" ? "#b91c1c" : "#047857",
          backgroundColor:
            notification.type === "danger" ? "#fef2f2" : "#ecfdf5",
        }}
      >
        <span
          style={{
            width: "8px",
            height: "8px",
            borderRadius: "999px",
            backgroundColor:
              notification.type === "danger" ? "#ef4444" : "#10b981",
          }}
        />

        {notification.message}
      </div>
    </div>
  );

  if (isPublicQuestionnaire) {
    return (
      <div className="min-h-screen bg-slate-50">
        {notificationContent}

        <main className="p-4 md:p-8">
          {isLoading ? (
            loadingContent
          ) : (
            <AthleteQuestionnaire
              athletes={athletes}
              onAddPreTrainingResponse={handleAddPreTrainingResponse}
            />
          )}
        </main>
      </div>
    );
  }

  if (isPublicPostQuestionnaire) {
    return (
      <div className="min-h-screen bg-slate-50">
        {notificationContent}

        <main className="p-4 md:p-8">
          {isLoading ? (
            loadingContent
          ) : (
            <AthletePostQuestionnaire
              athletes={athletes}
              onAddPostTrainingLoad={handleAddPostTrainingLoad}
            />
          )}
        </main>
      </div>
    );
  }

  if (isPublicMyTraining) {
    return (
      <div className="min-h-screen bg-slate-50">
        {notificationContent}

        <main className="p-4 md:p-8">
          {isLoading ? (
            loadingContent
          ) : (
            <AthleteMyTraining
              athletes={athletes}
              trainingPlans={trainingPlans}
              onCompleteTrainingPlan={handleCompleteTrainingPlan}
              onAddPostTrainingLoad={handleAddPostTrainingLoad}
            />
          )}
        </main>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 flex">
      {notificationContent}

      <Sidebar active={active} setActive={setActive} />

      <main className="flex-1 p-4 md:p-8 overflow-hidden">
        <div className="md:hidden mb-5 bg-slate-950 text-white rounded-3xl p-4">
          <h1 className="font-bold">Alta Performance</h1>

          <p className="text-sm text-slate-400">
            Treinos, carga interna, recuperação e performance
          </p>

          <div className="grid grid-cols-3 gap-2 mt-4">
            {[
              ["dashboard", "Início"],
              ["athletes", "Atletas"],
              ["planning", "Treinos"],
              ["questionnaire", "Pré"],
              ["post-questionnaire", "Pós"],
              ["gym", "Academia"],
            ].map(([id, label]) => (
              <button
                key={id}
                onClick={() => setActive(id)}
                className={`py-2 rounded-xl text-sm ${
                  active === id ? "bg-white text-slate-950" : "bg-slate-800"
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        {content}
      </main>
    </div>
  );
}