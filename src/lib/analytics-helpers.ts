export const COMMITTED_CATEGORY_KEYWORDS = [
  "alquiler",
  "expensa",
  "servicio",
  "luz",
  "gas",
  "wifi",
  "internet",
  "agua",
  "prepaga",
  "obra social",
  "seguro",
  "impuesto",
  "patente",
  "abl",
  "cochera",
  "suscrip",
  "colegio",
  "facultad",
  "gimnasio",
  "gym",
  "abono",
  "celular",
  "telefono",
  "teléfono",
];

export interface ClassifiableExpense {
  id: string;
  title: string;
  amount: number;
  date?: Date | string;
  category?: { name: string } | null;
  recurringExpenseId?: string | null;
  personalRecurringId?: string | null;
  installmentNumber?: number | null;
  totalInstallments?: number | null;
}

/**
 * Determina si un gasto es "Fijo / Esencial" (recurrente, cuota, o categoría
 * estructural como Alquiler, Expensas, Servicios, etc.) o "Variable" (día a día).
 */
export function isCommittedExpense(exp: ClassifiableExpense): boolean {
  if (exp.recurringExpenseId || exp.personalRecurringId) return true;
  if (exp.installmentNumber && exp.totalInstallments) return true;

  const catName = (exp.category?.name || "").toLowerCase();
  if (!catName) return false;

  return COMMITTED_CATEGORY_KEYWORDS.some((kw) => catName.includes(kw));
}

export function splitCommittedVsVariable<T extends ClassifiableExpense>(expenses: T[]) {
  let committedAmount = 0;
  let committedCount = 0;
  let variableAmount = 0;
  let variableCount = 0;

  for (const exp of expenses) {
    if (isCommittedExpense(exp)) {
      committedAmount += exp.amount;
      committedCount += 1;
    } else {
      variableAmount += exp.amount;
      variableCount += 1;
    }
  }

  const total = committedAmount + variableAmount;
  const committedPct = total > 0 ? Math.round((committedAmount / total) * 100) : 0;
  const variablePct = total > 0 ? 100 - committedPct : 0;

  return {
    committedAmount,
    committedCount,
    committedPct,
    variableAmount,
    variableCount,
    variablePct,
  };
}

export type BudgetPaceMetric =
  | {
      mode: "daily";
      amountPerDay: number;
      daysLeft: number;
      isOverBudget: boolean;
    }
  | {
      mode: "savings";
      savingsPct: number;
      remainingPool: number;
    };

/**
 * Si es el mes calendario actual y está abierto, devuelve cuánto se puede gastar
 * por día en lo que resta del mes. Si es un mes pasado/cerrado (o futuro),
 * devuelve la tasa de ahorro proyectada/lograda.
 */
export function computeBudgetPaceMetric(params: {
  year: number;
  month: number; // 1..12
  remainingPool: number;
  totalAvailablePool: number;
  totalSpent?: number;
  isClosed?: boolean;
}): BudgetPaceMetric {
  const now = new Date();
  const isCurrentRealMonth =
    params.year === now.getFullYear() && params.month === now.getMonth() + 1;

  if (isCurrentRealMonth && !params.isClosed) {
    const daysInMonth = new Date(params.year, params.month, 0).getDate();
    const daysLeft = Math.max(1, daysInMonth - now.getDate() + 1);
    const isOverBudget = params.remainingPool <= 0;
    const amountPerDay = isOverBudget
      ? 0
      : Math.round(params.remainingPool / daysLeft);
    return {
      mode: "daily",
      amountPerDay,
      daysLeft,
      isOverBudget,
    };
  }

  // En meses cerrados/pasados el ahorro real es (disponible - gastado),
  // independiente de si el excedente ya se transfirió a FCI/BBVA o se puso en 0.
  const actualSaved =
    typeof params.totalSpent === "number"
      ? params.totalAvailablePool - params.totalSpent
      : params.remainingPool;

  const savingsPct =
    params.totalAvailablePool > 0
      ? Math.round((actualSaved / params.totalAvailablePool) * 100)
      : 0;

  return {
    mode: "savings",
    savingsPct,
    remainingPool: actualSaved,
  };
}

export function computeDeltaPct(current: number, previous: number): number | null {
  if (previous <= 0) return null;
  return Math.round(((current - previous) / previous) * 100);
}
