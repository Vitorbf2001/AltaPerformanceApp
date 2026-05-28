import { loadData } from "../data/mockData.js";

export function calculateWeeklyUA() {
  return loadData.reduce((sum, item) => sum + item.ua, 0);
}

export function statusStyle(status) {
  if (status === "Atenção")
    return "bg-amber-100 text-amber-700 border-amber-200";

  if (status === "Transição")
    return "bg-blue-100 text-blue-700 border-blue-200";

  if (status === "Lesionado")
    return "bg-red-100 text-red-700 border-red-200";

  return "bg-emerald-100 text-emerald-700 border-emerald-200";
}

export function acwrStatus(value) {
  if (!value || value === 0)
    return {
      label: "Sem dados",
      className: "text-slate-600 bg-slate-50 border-slate-100",
      tone: "slate",
    };

  if (value >= 1.5)
    return {
      label: "Alerta alto",
      className: "text-red-600 bg-red-50 border-red-100",
      tone: "red",
    };

  if (value > 1.3)
    return {
      label: "Atenção",
      className: "text-amber-600 bg-amber-50 border-amber-100",
      tone: "amber",
    };

  if (value < 0.8)
    return {
      label: "Baixa carga",
      className: "text-blue-600 bg-blue-50 border-blue-100",
      tone: "blue",
    };

  return {
    label: "Zona esperada",
    className: "text-emerald-600 bg-emerald-50 border-emerald-100",
    tone: "emerald",
  };
}

function parseDate(dateValue) {
  if (!dateValue) return null;

  const date = new Date(dateValue);

  if (Number.isNaN(date.getTime())) return null;

  return date;
}

function getDaysDifference(dateA, dateB) {
  const oneDay = 1000 * 60 * 60 * 24;
  return Math.floor((dateA - dateB) / oneDay);
}

export function calculateAcuteLoad(loads, referenceDate = new Date()) {
  return loads.reduce((sum, item) => {
    const itemDate = parseDate(item.date);

    if (!itemDate) return sum;

    const diffDays = getDaysDifference(referenceDate, itemDate);

    if (diffDays >= 0 && diffDays <= 6) {
      return sum + Number(item.ua || 0);
    }

    return sum;
  }, 0);
}

export function calculateChronicLoad(loads, referenceDate = new Date()) {
  const chronicTotal = loads.reduce((sum, item) => {
    const itemDate = parseDate(item.date);

    if (!itemDate) return sum;

    const diffDays = getDaysDifference(referenceDate, itemDate);

    if (diffDays >= 0 && diffDays <= 27) {
      return sum + Number(item.ua || 0);
    }

    return sum;
  }, 0);

  return chronicTotal / 4;
}

export function calculateACWR(loads) {
  if (!loads || loads.length === 0) {
    return {
      acuteLoad: 0,
      chronicLoad: 0,
      acwr: 0,
      status: acwrStatus(0),
    };
  }

  const validDates = loads
    .map((item) => parseDate(item.date))
    .filter(Boolean)
    .sort((a, b) => b - a);

  const referenceDate = validDates[0] || new Date();

  const acuteLoad = calculateAcuteLoad(loads, referenceDate);
  const chronicLoad = calculateChronicLoad(loads, referenceDate);

  const acwr = chronicLoad > 0 ? acuteLoad / chronicLoad : 0;

  return {
    acuteLoad,
    chronicLoad,
    acwr,
    status: acwrStatus(acwr),
  };
}

export function calculateAthleteACWR(loads, athleteId) {
  const athleteLoads = loads.filter(
    (item) => String(item.athleteId) === String(athleteId)
  );

  return calculateACWR(athleteLoads);
}