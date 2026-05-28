import { motion } from "framer-motion";

import Card from "../components/Card.jsx";
import Header from "../components/Header.jsx";

import { statusStyle } from "../utils/calculations.js";

function InfoMini({ label, value }) {
  return (
    <div className="bg-slate-50 p-3 rounded-2xl">
      <p className="text-slate-400">{label}</p>
      <p className="font-semibold text-slate-800">{value}</p>
    </div>
  );
}

export default function Athletes({ athletes, onSelectAthlete, setActive }) {
  return (
    <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }}>
      <Header
        title="Atletas"
        subtitle="Cadastro, status e dados principais dos atletas."
        onNewAthlete={() => setActive("register")}
      />

<div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-5 items-stretch">
        {athletes.map((athlete) => (
          <button
            key={athlete.id}
            onClick={() => onSelectAthlete(athlete)}
            className="text-left"
          >
            <Card className="overflow-hidden hover:shadow-md transition">
              <div className="relative">
                <img
                  src={athlete.photo}
                  alt={athlete.name}
                  className="h-44 w-full object-cover"
                />

                <div className="absolute top-3 right-3 bg-white/90 text-slate-950 rounded-2xl px-3 py-1 font-bold text-sm">
                  #{athlete.shirt}
                </div>
              </div>

              <div className="p-5">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <h3 className="font-bold text-slate-950">
                      {athlete.name}
                    </h3>

                    <p className="text-sm text-slate-500">
                      {athlete.position} • {athlete.category}
                    </p>
                  </div>

                  <span
                    className={`text-xs px-2 py-1 rounded-full border ${statusStyle(
                      athlete.status
                    )}`}
                  >
                    {athlete.status}
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-3 mt-5 text-sm">
                  <InfoMini label="Idade" value={`${athlete.age} anos`} />
                  <InfoMini label="Ano" value={athlete.birthYear} />
                  <InfoMini label="Altura" value={`${athlete.height} cm`} />
                  <InfoMini label="Peso" value={`${athlete.weight} kg`} />
                </div>
              </div>
            </Card>
          </button>
        ))}
      </div>
    </motion.div>
  );
}