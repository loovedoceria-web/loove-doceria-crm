// Data de hoje no fuso do aparelho (Brasil), no formato AAAA-MM-DD.
// Antes usava toISOString(), que é UTC: depois das 21h a data já virava o dia seguinte.
export function localISO(d) {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

export function todayISO() {
  return localISO(new Date());
}

export function addDaysISO(iso, delta) {
  const [y, m, d] = iso.split("-").map(Number);
  return localISO(new Date(y, m - 1, d + delta));
}

export function addMonthsKey(ym, delta) {
  const [y, m] = ym.split("-").map(Number);
  const d = new Date(y, m - 1 + delta, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
}

export function formatMonthKey(ym) {
  const [y, m] = ym.split("-");
  const label = new Date(Number(y), Number(m) - 1, 1).toLocaleDateString("pt-BR", { month: "long", year: "numeric" });
  return label.charAt(0).toUpperCase() + label.slice(1);
}

export function isSameMonth(dateStr, ref) {
  return dateStr.slice(0, 7) === ref.slice(0, 7);
}

// ─── UTILITÁRIOS PARA O CICLO DE FATURAMENTO CUSTOMIZADO ───────────────────────
export function getLastDayOfMonth(year, monthIndex0) {
  return new Date(year, monthIndex0 + 1, 0).getDate();
}

export function formatISODate(d) {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

// Retorna as datas de início e fim [startDateISO, endDateISO] de um ciclo chave "YYYY-MM"
export function getCycleBounds(cycleKey, cycleStartDay) {
  const [yStr, mStr] = cycleKey.split("-");
  const year = parseInt(yStr, 10);
  const monthIdx = parseInt(mStr, 10) - 1; // 0-indexed do mês de fechamento do ciclo

  if (cycleStartDay <= 1) {
    const maxDay = getLastDayOfMonth(year, monthIdx);
    const start = `${cycleKey}-01`;
    const end = `${cycleKey}-${String(maxDay).padStart(2, "0")}`;
    return { startDate: start, endDate: end };
  }

  // Se o ciclo fecha no mês M, ele iniciou no mês M-1
  let prevYear = year;
  let prevMonthIdx = monthIdx - 1;
  if (prevMonthIdx < 0) {
    prevMonthIdx = 11;
    prevYear -= 1;
  }

  const maxPrevDays = getLastDayOfMonth(prevYear, prevMonthIdx);
  const actualStartDay = Math.min(cycleStartDay, maxPrevDays);
  const startDate = new Date(prevYear, prevMonthIdx, actualStartDay);

  const maxCurrDays = getLastDayOfMonth(year, monthIdx);
  const targetEndDay = Math.min(cycleStartDay - 1, maxCurrDays);
  const endDate = new Date(year, monthIdx, targetEndDay);

  return {
    startDate: formatISODate(startDate),
    endDate: formatISODate(endDate),
  };
}

// Identifica em qual ciclo "YYYY-MM" uma data específica se encaixa
export function getCycleForDate(dateStr, cycleStartDay) {
  if (!dateStr) return todayISO().slice(0, 7);
  if (cycleStartDay <= 1) return dateStr.slice(0, 7);

  const [yStr, mStr, dStr] = dateStr.split("-");
  const year = parseInt(yStr, 10);
  const monthIdx = parseInt(mStr, 10) - 1;
  const day = parseInt(dStr, 10);

  const maxDaysThisMonth = getLastDayOfMonth(year, monthIdx);
  const effectiveStartDay = Math.min(cycleStartDay, maxDaysThisMonth);

  // Se o dia já atingiu o corte do ciclo, ele pertence ao ciclo do mês seguinte
  if (day >= effectiveStartDay) {
    let nextMonthIdx = monthIdx + 1;
    let nextYear = year;
    if (nextMonthIdx > 11) {
      nextMonthIdx = 0;
      nextYear += 1;
    }
    return `${nextYear}-${String(nextMonthIdx + 1).padStart(2, "0")}`;
  }

  // Caso contrário, cai no ciclo do próprio mês
  return `${year}-${String(monthIdx + 1).padStart(2, "0")}`;
}
