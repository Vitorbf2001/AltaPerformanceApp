import { useMemo, useState } from "react";
import { motion } from "framer-motion";
import {
  Search,
  UserPlus,
  Activity,
  AlertTriangle,
  ClipboardList,
  UserRound,
  ListFilter,
} from "lucide-react";

import Card from "../components/Card.jsx";
import StatCard from "../components/StatCard.jsx";
import AlbumStickerCard from "../components/AlbumStickerCard.jsx";

import { calculateAthleteACWR } from "../utils/calculations.js";

export default function Dashboard({
  athletes,
  postTrainingLoads,
  preTrainingResponses,
  gymRecords,
  setActive,
  onSelectAthlete,
}) {
  const [searchTerm, setSearchTerm] = useState("");
  const [selectedAthleteId, setSelectedAthleteId] = useState("");

  const filteredAthletes = useMemo(() => {
    const term = searchTerm.toLowerCase();

    return athletes.filter((athlete) => {
      const matchesSearch =
        athlete.name.toLowerCase().includes(term) ||
        athlete.category.toLowerCase().includes(term) ||
        athlete.position.toLowerCase().includes(term);

      const matchesSelectedAthlete =
        selectedAthleteId === "" ||
        String(athlete.id) === String(selectedAthleteId);

      return matchesSearch && matchesSelectedAthlete;
    });
  }, [athletes, searchTerm, selectedAthleteId]);

  const totalAthletes = athletes.length;
  const totalLoads = postTrainingLoads.length;
  const totalPreResponses = preTrainingResponses.length;

  const athletesWithAlert = athletes.filter((athlete) => {
    const acwrData = calculateAthleteACWR(postTrainingLoads, athlete.id);

    return (
      acwrData.status.tone === "red" ||
      acwrData.status.tone === "amber" ||
      athlete.status === "Atenção" ||
      athlete.status === "Lesionado"
    );
  }).length;

  const handleSelectFromDropdown = (athleteId) => {
    setSelectedAthleteId(athleteId);

    if (!athleteId) return;

    const athlete = athletes.find(
      (item) => String(item.id) === String(athleteId)
    );

    if (athlete) {
      onSelectAthlete(athlete);
    }
  };

  const handleClearFilters = () => {
    setSearchTerm("");
    setSelectedAthleteId("");
  };

  return (
    <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }}>
      <div className="flex flex-col xl:flex-row xl:items-center xl:justify-between gap-5 mb-7">
        <div>
          <span className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-blue-50 text-blue-700 text-xs font-semibold mb-3">
            <UserRound size={14} />
            Controle individual de atletas
          </span>

          <h2 className="text-3xl font-bold text-slate-950">
            Selecione um atleta
          </h2>

          <p className="text-slate-500 mt-1">
            Acompanhe carga interna, pré-treino, academia e ACWR de forma
            individual.
          </p>
        </div>

        <button
          onClick={() => setActive("register")}
          className="px-4 py-3 rounded-2xl bg-slate-950 text-white font-medium flex items-center gap-2 w-fit"
        >
          <UserPlus size={18} /> Novo atleta
        </button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4 mb-5">
        <StatCard
          icon={UserRound}
          label="Atletas cadastrados"
          value={totalAthletes}
          sub="Perfis disponíveis"
          tone="blue"
        />

        <StatCard
          icon={Activity}
          label="Cargas salvas"
          value={totalLoads}
          sub="Registros pós-treino"
          tone="emerald"
        />

        <StatCard
          icon={ClipboardList}
          label="Pré-treinos"
          value={totalPreResponses}
          sub="Respostas registradas"
          tone="amber"
        />

        <StatCard
          icon={AlertTriangle}
          label="Atenções"
          value={athletesWithAlert}
          sub="Atletas com status/ACWR de atenção"
          tone={athletesWithAlert > 0 ? "red" : "slate"}
        />
      </div>

      <Card className="p-5 mb-5">
        <div className="grid grid-cols-1 xl:grid-cols-3 gap-4 items-end">
          <div>
            <h3 className="font-bold text-slate-950">Buscar atleta</h3>
            <p className="text-sm text-slate-500">
              Pesquise livremente ou selecione um atleta cadastrado.
            </p>
          </div>

          <div>
            <label className="text-sm font-medium text-slate-700">
              Pesquisa livre
            </label>

            <div className="relative mt-1">
              <Search
                className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
                size={18}
              />

              <input
                className="w-full pl-10 pr-4 py-3 rounded-2xl border border-slate-200 bg-white outline-none focus:ring-2 focus:ring-blue-300"
                placeholder="Buscar por nome, categoria ou posição..."
                value={searchTerm}
                onChange={(event) => setSearchTerm(event.target.value)}
              />
            </div>
          </div>

          <div>
            <label className="text-sm font-medium text-slate-700">
              Menu de atletas
            </label>

            <div className="relative mt-1">
              <ListFilter
                className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
                size={18}
              />

              <select
                className="w-full pl-10 pr-4 py-3 rounded-2xl border border-slate-200 bg-white outline-none focus:ring-2 focus:ring-blue-300"
                value={selectedAthleteId}
                onChange={(event) =>
                  handleSelectFromDropdown(event.target.value)
                }
              >
                <option value="">Todos os atletas</option>

                {athletes.map((athlete) => (
                  <option key={athlete.id} value={athlete.id}>
                    {athlete.name} • {athlete.category} • {athlete.position}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </div>

        {(searchTerm || selectedAthleteId) && (
          <div className="mt-4 flex justify-end">
            <button
              onClick={handleClearFilters}
              className="px-4 py-2 rounded-xl bg-slate-100 text-slate-700 text-sm font-medium"
            >
              Limpar filtros
            </button>
          </div>
        )}
      </Card>

      {filteredAthletes.length === 0 ? (
        <Card className="p-8 text-center">
          <p className="text-slate-500">
            Nenhum atleta encontrado com esse filtro.
          </p>
        </Card>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-5 items-stretch">
          {filteredAthletes.map((athlete) => (
            <AlbumStickerCard
              key={athlete.id}
              athlete={athlete}
              postTrainingLoads={postTrainingLoads}
              preTrainingResponses={preTrainingResponses}
              gymRecords={gymRecords}
              onClick={() => onSelectAthlete(athlete)}
            />
          ))}
        </div>
      )}
    </motion.div>
  );
}