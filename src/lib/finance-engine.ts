/**
 * Motor de Cálculo para Finanzas de Pareja
 * Fondo Común Proporcional (60%) + Saldo Arrastrado + FCI + Cierre Mensual
 */

export interface MemberContribution {
  userId: string;
  name: string;
  salary: number;
  contributionPct: number; // Ej. 0.60
  committedAmount: number; // salary * contributionPct
  outOfPocketPaid: number; // Lo que pagó con su tarjeta/efectivo
}

export interface PoolSummary {
  totalSalaries: number;
  salaryPool: number; // 60% de ambos sueldos
  carriedOverBalance: number; // Saldo no invertido arrastrado del mes anterior
  totalAvailablePool: number; // salaryPool + carriedOverBalance + fciWithdrawnToPool
  fciWithdrawnToPool: number; // Retiros del FCI inyectados como saldo disponible este mes
  totalExpenses: number;
  investedInFCI: number; // Monto que ya fue transferido/marcado como invertido al FCI
  remainingPool: number; // Saldo disponible libre del mes (totalAvailablePool - totalExpenses - investedInFCI)
  burnRatePct: number; // % del fondo consumido por gastos + inversiones
  memberBalances: Array<{
    userId: string;
    name: string;
    committedAmount: number;
    outOfPocketPaid: number;
    netBalance: number; // outOfPocketPaid - committedAmount
    fciQuotaSharePct: number; // % que le corresponde de ahorros/FCI
  }>;
}

export function calculateMonthlyPool(
  members: Array<{
    userId: string;
    name: string;
    salary: number;
    contributionPct?: number;
    outOfPocketPaid: number;
  }>,
  poolExpensesPaidFromCommonFund: number = 0,
  carriedOverBalance: number = 0,
  investedInFCI: number = 0,
  fciWithdrawnToPool: number = 0
): PoolSummary {
  const memberContributions: MemberContribution[] = members.map((m) => {
    const pct = m.contributionPct ?? 0.60;
    return {
      userId: m.userId,
      name: m.name,
      salary: m.salary,
      contributionPct: pct,
      committedAmount: m.salary * pct,
      outOfPocketPaid: m.outOfPocketPaid,
    };
  });

  const totalSalaries = memberContributions.reduce((acc, m) => acc + m.salary, 0);
  const salaryPool = memberContributions.reduce((acc, m) => acc + m.committedAmount, 0);
  
  // Fondo disponible total = 60% de este mes + saldo a favor no invertido del mes anterior + retiros inyectados al mes
  const totalAvailablePool = salaryPool + Math.max(0, carriedOverBalance) + Math.max(0, fciWithdrawnToPool);

  const totalOutOfPocket = memberContributions.reduce((acc, m) => acc + m.outOfPocketPaid, 0);
  const totalExpenses = totalOutOfPocket + poolExpensesPaidFromCommonFund;

  // Si ya se invirtió en FCI, ese dinero ya NO está como saldo disponible del mes
  const remainingPool = Math.max(0, totalAvailablePool - totalExpenses - investedInFCI);

  // Tasa de uso del fondo (gastos + lo ya invertido)
  const totalCommittedOrSpent = totalExpenses + investedInFCI;
  const burnRatePct = totalAvailablePool > 0 ? (totalCommittedOrSpent / totalAvailablePool) * 100 : 0;

  // Calculamos balances individuales
  const memberBalances = memberContributions.map((m) => {
    const netBalance = m.outOfPocketPaid - m.committedAmount;
    const fciQuotaSharePct =
      salaryPool > 0 ? (m.committedAmount / salaryPool) * 100 : 50;

    return {
      userId: m.userId,
      name: m.name,
      committedAmount: m.committedAmount,
      outOfPocketPaid: m.outOfPocketPaid,
      netBalance,
      fciQuotaSharePct,
    };
  });

  return {
    totalSalaries,
    salaryPool,
    carriedOverBalance,
    totalAvailablePool,
    fciWithdrawnToPool,
    totalExpenses,
    investedInFCI,
    remainingPool,
    burnRatePct,
    memberBalances,
  };
}

export interface MonthCloseMemberLiquidation {
  userId: string;
  name: string;
  committedAmount: number;
  outOfPocketPaid: number;
  individualRemaining: number; // committedAmount - outOfPocketPaid
  toLiquidateToFCI: number; // Monto >= 0 que le corresponde liquidar al FCI
}

export interface MonthCloseBreakdown {
  totalToLiquidate: number;
  members: MonthCloseMemberLiquidation[];
  compensation: {
    fromUserId: string;
    fromName: string;
    toUserId: string;
    toName: string;
    amount: number;
  } | null;
  fromPreviousCarryOver: number;
}

/**
 * Calcula cuánto debe liquidar cada integrante al Fondo de Inversión al cerrar el mes,
 * contemplando si alguno se excedió de su aporte comprometido o si hay saldo acumulado previo.
 */
export function calculateMonthCloseBreakdown(
  poolSummary: Pick<PoolSummary, "remainingPool" | "memberBalances">
): MonthCloseBreakdown {
  const remainingPool = Math.max(0, poolSummary.remainingPool || 0);
  const baseMembers = poolSummary.memberBalances.map((m) => ({
    userId: m.userId,
    name: m.name,
    committedAmount: m.committedAmount,
    outOfPocketPaid: m.outOfPocketPaid,
    individualRemaining: m.committedAmount - m.outOfPocketPaid,
    toLiquidateToFCI: 0,
  }));

  if (baseMembers.length === 0) {
    return {
      totalToLiquidate: remainingPool,
      members: [],
      compensation: null,
      fromPreviousCarryOver: remainingPool,
    };
  }

  const overspent = baseMembers.filter((m) => m.individualRemaining < -0.5);
  const underspent = baseMembers.filter((m) => m.individualRemaining > 0.5);

  let compensation: MonthCloseBreakdown["compensation"] = null;
  let fromPreviousCarryOver = 0;

  if (overspent.length === 1 && underspent.length === 1) {
    const over = overspent[0];
    const under = underspent[0];
    const overAmt = Math.abs(over.individualRemaining);
    const compAmt = Math.min(overAmt, under.individualRemaining);

    if (compAmt >= 1) {
      compensation = {
        fromUserId: under.userId,
        fromName: under.name,
        toUserId: over.userId,
        toName: over.name,
        amount: compAmt,
      };
    }

    const netUnderForFCI = Math.max(0, under.individualRemaining - compAmt);
    under.toLiquidateToFCI = Math.min(remainingPool, netUnderForFCI);
    over.toLiquidateToFCI = 0;
    fromPreviousCarryOver = Math.max(0, remainingPool - under.toLiquidateToFCI);
  } else if (overspent.length === 0) {
    const sumPositive = baseMembers.reduce(
      (acc, m) => acc + Math.max(0, m.individualRemaining),
      0
    );

    if (sumPositive <= 0 || remainingPool <= 0) {
      fromPreviousCarryOver = remainingPool;
    } else if (remainingPool >= sumPositive) {
      for (const m of baseMembers) {
        m.toLiquidateToFCI = Math.max(0, m.individualRemaining);
      }
      fromPreviousCarryOver = remainingPool - sumPositive;
    } else {
      for (const m of baseMembers) {
        m.toLiquidateToFCI = remainingPool * (Math.max(0, m.individualRemaining) / sumPositive);
      }
      fromPreviousCarryOver = 0;
    }
  } else {
    // Todos se excedieron respecto a su 60%: cualquier remanente proviene de saldo previo
    fromPreviousCarryOver = remainingPool;
  }

  if (fromPreviousCarryOver < 1) {
    fromPreviousCarryOver = 0;
  }

  return {
    totalToLiquidate: remainingPool,
    members: baseMembers,
    compensation,
    fromPreviousCarryOver,
  };
}
