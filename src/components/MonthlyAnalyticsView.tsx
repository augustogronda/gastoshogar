"use client";

import React, { useEffect, useMemo, useState } from "react";
import {
  CategoryIcon,
  PieChart,
  TrendingUp,
  Sparkles,
  Users,
  PiggyBank,
  Check,
  ArrowRight,
  Settings,
  Lock,
  Unlock,
  Layers,
  BarChart3,
  X,
} from "./ui/icons";
import { triggerHaptic } from "@/lib/haptics";
import {
  computeBudgetPaceMetric,
  computeDeltaPct,
  splitCommittedVsVariable,
} from "@/lib/analytics-helpers";
import {
  getMonthlyComparisonAction,
  getMonthlyTrendAction,
  MonthlyComparisonResult,
  MonthlyTrendPoint,
} from "@/app/actions";
import {
  CategoryDonutChart,
  MonthlyTrendBarChart,
  SpendingPaceChart,
} from "./analytics/AnalyticsCharts";

const MONTH_NAMES_LOOKUP = [
  "enero",
  "febrero",
  "marzo",
  "abril",
  "mayo",
  "junio",
  "julio",
  "agosto",
  "septiembre",
  "octubre",
  "noviembre",
  "diciembre",
];

interface ExpenseItem {
  id: string;
  title: string;
  amount: number;
  date?: Date | string;
  paidBy: { id: string; name: string };
  category: { id: string; name: string; color?: string | null };
  isFromPoolFund: boolean;
  recurringExpenseId?: string | null;
  installmentNumber?: number | null;
  totalInstallments?: number | null;
}

interface MemberBalanceItem {
  userId?: string;
  name: string;
  salaryCommitted?: number;
  carriedOverAmount?: number;
  outOfPocketPaid: number;
  committedAmount: number;
}

interface MonthlyAnalyticsViewProps {
  monthName: string;
  year: number;
  month?: number;
  totalSpent: number;
  totalAvailablePool: number;
  remainingPool: number;
  investedInFCI?: number;
  burnRatePct: number;
  contributionPct?: number;
  expenses: ExpenseItem[];
  users: Array<{ id: string; name: string }>;
  memberBalances?: MemberBalanceItem[];
  isClosed?: boolean;
  isProcessingClose?: boolean;
  onOpenFCIModal?: () => void;
  onOpenSalaryModal?: () => void;
  onCloseOrReopenMonth?: () => void;
}

function DeltaBadge({
  deltaPct,
  prevLabel,
}: {
  deltaPct: number | null;
  prevLabel?: string;
}) {
  if (deltaPct === null) return null;
  if (deltaPct === 0) {
    return (
      <span className="inline-flex items-center px-1.5 py-0.5 rounded-md text-[10px] font-semibold bg-white/[0.06] text-zinc-400 tabular-nums">
        = {prevLabel ? `vs ${prevLabel}` : ""}
      </span>
    );
  }
  const isHigher = deltaPct > 0;
  return (
    <span
      className={`inline-flex items-center px-1.5 py-0.5 rounded-md text-[10px] font-bold tabular-nums ${
        isHigher
          ? "bg-rose-500/15 text-rose-300 border border-rose-500/25"
          : "bg-emerald-500/15 text-emerald-300 border border-emerald-500/25"
      }`}
    >
      {isHigher ? "↑" : "↓"} {Math.abs(deltaPct)}%
      {prevLabel ? ` vs ${prevLabel}` : ""}
    </span>
  );
}

export function MonthlyAnalyticsView({
  monthName,
  year,
  month,
  totalSpent,
  totalAvailablePool,
  remainingPool,
  investedInFCI = 0,
  burnRatePct,
  contributionPct = 60,
  expenses,
  memberBalances = [],
  isClosed = false,
  isProcessingClose = false,
  onOpenFCIModal,
  onOpenSalaryModal,
  onCloseOrReopenMonth,
}: MonthlyAnalyticsViewProps) {
  const resolvedMonth = useMemo(() => {
    if (month && month >= 1 && month <= 12) return month;
    const idx = MONTH_NAMES_LOOKUP.indexOf(monthName.trim().toLowerCase());
    return idx >= 0 ? idx + 1 : new Date().getMonth() + 1;
  }, [month, monthName]);

  const [comparison, setComparison] = useState<MonthlyComparisonResult | null>(null);
  const [trendData, setTrendData] = useState<MonthlyTrendPoint[]>([]);
  const [selectedCategory, setSelectedCategory] = useState<string | null>(null);

  useEffect(() => {
    setSelectedCategory(null);
  }, [year, resolvedMonth]);

  useEffect(() => {
    let active = true;
    Promise.all([
      getMonthlyComparisonAction({
        scope: "hogar",
        year,
        month: resolvedMonth,
      }),
      getMonthlyTrendAction({
        scope: "hogar",
        year,
        month: resolvedMonth,
        months: 6,
      }),
    ])
      .then(([compRes, trendRes]) => {
        if (!active) return;
        setComparison(compRes);
        setTrendData(trendRes);
      })
      .catch((err) => {
        console.warn("Error cargando analítica mensual hogar:", err);
      });
    return () => {
      active = false;
    };
  }, [year, resolvedMonth]);

  // Agrupar gastos por categoría con variación vs mes anterior
  const sortedCategories = useMemo(() => {
    const categoryTotals: Record<
      string,
      { name: string; amount: number; count: number; color?: string | null }
    > = {};

    for (const exp of expenses) {
      const catName = exp.category.name;
      if (!categoryTotals[catName]) {
        categoryTotals[catName] = {
          name: catName,
          amount: 0,
          count: 0,
          color: exp.category.color,
        };
      }
      categoryTotals[catName].amount += exp.amount;
      categoryTotals[catName].count += 1;
    }

    return Object.values(categoryTotals)
      .sort((a, b) => b.amount - a.amount)
      .map((cat) => {
        const prevCatAmount = comparison?.prevByCategory[cat.name] ?? 0;
        const deltaPct = comparison ? computeDeltaPct(cat.amount, prevCatAmount) : null;
        return { ...cat, deltaPct };
      });
  }, [expenses, comparison]);

  const selectedCategoryExpenses = useMemo(() => {
    if (!selectedCategory) return [];
    return expenses
      .filter((e) => e.category.name === selectedCategory)
      .sort((a, b) => b.amount - a.amount);
  }, [expenses, selectedCategory]);

  // Fijos y Esenciales vs Variables
  const structureSplit = useMemo(() => splitCommittedVsVariable(expenses), [expenses]);

  // Top 5 gastos más grandes del mes
  const topExpenses = useMemo(() => {
    return [...expenses].sort((a, b) => b.amount - a.amount).slice(0, 5);
  }, [expenses]);

  // Disponible por día (mes en curso abierto) o Tasa de ahorro (mes cerrado/pasado)
  const paceMetric = useMemo(
    () =>
      computeBudgetPaceMetric({
        year,
        month: resolvedMonth,
        remainingPool,
        totalAvailablePool,
        totalSpent,
        isClosed,
      }),
    [year, resolvedMonth, remainingPool, totalAvailablePool, totalSpent, isClosed]
  );

  // Porcentaje real gastado (sin contar lo transferido a inversión como gasto)
  const realSpendPct =
    totalAvailablePool > 0 ? Math.round((totalSpent / totalAvailablePool) * 100) : Math.round(burnRatePct);
  const netSaved = totalAvailablePool - totalSpent;

  const totalDeltaPct = comparison
    ? computeDeltaPct(totalSpent, comparison.prevTotalSpent)
    : null;

  return (
    <div className="space-y-5 animate-fade-in">
      {/* 1. Tarjeta de Diagnóstico Mensual + 4 KPIs ejecutivos en Desktop */}
      <div className="super-card rounded-3xl p-5 shadow-xl space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-[11px] font-bold uppercase tracking-wider text-zinc-300 flex items-center gap-1.5">
            <PieChart className="w-4 h-4 text-purple-400" />
            Análisis de {monthName} {year}
          </span>
          <div className="flex items-center gap-2">
            <span className="text-[11px] px-2.5 py-0.5 rounded-full bg-white/[0.08] text-white font-bold border border-white/[0.12] tabular-nums">
              {expenses.length} {expenses.length === 1 ? "gasto" : "gastos"}
            </span>
            {(onOpenSalaryModal || onCloseOrReopenMonth) && (
              <div className="hidden lg:flex items-center gap-2">
                {onOpenSalaryModal && (
                  <button
                    type="button"
                    onClick={() => {
                      triggerHaptic(10);
                      onOpenSalaryModal();
                    }}
                    className="py-1.5 px-3 rounded-xl bg-white/[0.05] hover:bg-white/[0.09] text-xs font-semibold text-zinc-200 flex items-center gap-1.5 transition border border-white/[0.08] cursor-pointer"
                  >
                    <Settings className="w-3.5 h-3.5 text-blue-400" />
                    <span>Sueldos</span>
                  </button>
                )}
                {onCloseOrReopenMonth && (
                  <button
                    type="button"
                    onClick={() => {
                      triggerHaptic(15);
                      onCloseOrReopenMonth();
                    }}
                    disabled={isProcessingClose}
                    className={`py-1.5 px-3 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition border disabled:opacity-50 cursor-pointer ${
                      isClosed
                        ? "bg-amber-500/20 hover:bg-amber-500/30 text-amber-300 border-amber-500/30"
                        : "bg-white/[0.05] hover:bg-white/[0.09] text-zinc-200 border-white/[0.08]"
                    }`}
                  >
                    {isClosed ? (
                      <>
                        <Unlock className="w-3.5 h-3.5" />
                        <span>Reabrir Mes</span>
                      </>
                    ) : (
                      <>
                        <Lock className="w-3.5 h-3.5 text-zinc-400" />
                        <span>Cerrar Mes</span>
                      </>
                    )}
                  </button>
                )}
              </div>
            )}
          </div>
        </div>

        {/* 4 KPIs en Desktop (2x2 en Mobile) */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          {/* KPI 1: Total Gastado */}
          <div className="bg-white/[0.04] border border-white/[0.08] rounded-2xl p-3.5 shadow-sm">
            <div className="flex items-center justify-between gap-1">
              <span className="text-[11px] font-medium text-zinc-300 block">
                Total Gastado
              </span>
              {totalSpent > 0 && comparison && comparison.prevTotalSpent > 0 && (
                <DeltaBadge
                  deltaPct={totalDeltaPct}
                  prevLabel={comparison.prevMonthShortLabel}
                />
              )}
            </div>
            <span className="text-xl lg:text-2xl font-bold text-white mt-1 block font-mono tabular-nums">
              ${Math.round(totalSpent).toLocaleString("es-AR")}
            </span>
            <span className="text-[10px] text-zinc-400 font-medium block mt-0.5 tabular-nums">
              {realSpendPct}% del fondo común ({contributionPct}%)
            </span>
          </div>

          {/* KPI 2: Disponible por día / Tasa de ahorro */}
          <div className="bg-white/[0.04] border border-white/[0.08] rounded-2xl p-3.5 shadow-sm">
            {paceMetric.mode === "daily" ? (
              <>
                <span className="text-[11px] font-medium text-zinc-300 block">
                  Disponible por día
                </span>
                <span
                  className={`text-xl lg:text-2xl font-bold mt-1 block font-mono tabular-nums ${
                    paceMetric.isOverBudget ? "text-rose-400" : "text-emerald-400"
                  }`}
                >
                  ${paceMetric.amountPerDay.toLocaleString("es-AR")}
                </span>
                <span className="text-[10px] text-zinc-400 font-medium block mt-0.5 tabular-nums">
                  {paceMetric.isOverBudget
                    ? "Presupuesto excedido"
                    : `quedan ${paceMetric.daysLeft} ${
                        paceMetric.daysLeft === 1 ? "día" : "días"
                      }`}
                </span>
              </>
            ) : (
              <>
                <span className="text-[11px] font-medium text-zinc-300 block">
                  Tasa de Ahorro
                </span>
                <span
                  className={`text-xl lg:text-2xl font-bold mt-1 block font-mono tabular-nums ${
                    paceMetric.savingsPct >= 0 ? "text-emerald-400" : "text-rose-400"
                  }`}
                >
                  {paceMetric.savingsPct}%
                </span>
                <span className="text-[10px] text-zinc-400 font-medium block mt-0.5 font-mono tabular-nums">
                  {paceMetric.remainingPool >= 0
                    ? `$${Math.round(paceMetric.remainingPool).toLocaleString("es-AR")} ahorrados`
                    : `$${Math.round(Math.abs(paceMetric.remainingPool)).toLocaleString("es-AR")} excedido`}
                </span>
              </>
            )}
          </div>

          {/* KPI 3: Estructura Fijos vs Variables */}
          <div className="bg-white/[0.04] border border-white/[0.08] rounded-2xl p-3.5 shadow-sm">
            <span className="text-[11px] font-medium text-zinc-300 block">
              Fijos y Esenciales
            </span>
            <span className="text-xl lg:text-2xl font-bold text-blue-300 mt-1 block font-mono tabular-nums">
              {structureSplit.committedPct}%
            </span>
            <span className="text-[10px] text-zinc-400 font-medium block mt-0.5 font-mono tabular-nums">
              ${Math.round(structureSplit.committedAmount).toLocaleString("es-AR")} · {structureSplit.variablePct}% var.
            </span>
          </div>

          {/* KPI 4: Remanente / FCI */}
          <div className="bg-emerald-950/20 border border-emerald-500/25 rounded-2xl p-3.5 shadow-sm">
            <span className="text-[11px] font-medium text-emerald-300 block">
              {investedInFCI > 0 && remainingPool === 0 ? "Invertido FCI" : "Remanente"}
            </span>
            <span
              className={`text-xl lg:text-2xl font-bold mt-1 block font-mono tabular-nums ${
                netSaved < 0 ? "text-rose-400" : "text-white"
              }`}
            >
              $
              {Math.round(
                investedInFCI > 0 && remainingPool === 0 ? investedInFCI : remainingPool
              ).toLocaleString("es-AR")}
            </span>
            <span className="text-[10px] text-emerald-200/80 font-medium block mt-0.5">
              {isClosed ? "Cierre confirmado" : "Proyección al cierre"}
            </span>
          </div>
        </div>

        {/* Diagnóstico + Banner FCI en 2 columnas en Desktop */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-3">
          <div
            className={`${
              onOpenFCIModal ? "lg:col-span-7" : "lg:col-span-12"
            } bg-purple-950/30 border border-purple-500/30 rounded-2xl p-3.5 flex items-start gap-2.5 shadow-sm`}
          >
            <Sparkles className="w-4 h-4 text-purple-300 shrink-0 mt-0.5" />
            <div className="text-xs text-zinc-200 leading-relaxed">
              {totalSpent === 0 ? (
                <p>Todavía no hay gastos registrados este mes para generar métricas.</p>
              ) : isClosed && netSaved > 0 ? (
                <p>
                  <strong className="text-purple-300">¡Excelente cierre!</strong> Ahorraron{" "}
                  <span className="text-emerald-400 font-bold font-mono tabular-nums">
                    ${Math.round(netSaved).toLocaleString("es-AR")}
                  </span>{" "}
                  ({Math.max(0, 100 - realSpendPct)}% del fondo común) en {monthName}.
                </p>
              ) : netSaved > 0 ? (
                <p>
                  <strong className="text-purple-300">¡Muy buen ritmo!</strong> Tienen un remanente proyectado de{" "}
                  <span className="text-emerald-400 font-bold font-mono tabular-nums">
                    ${Math.round(netSaved).toLocaleString("es-AR")}
                  </span>{" "}
                  que podrán destinar a inversión al cerrar el mes.
                </p>
              ) : (
                <p>
                  <strong className="text-amber-300">Atención:</strong> Los gastos superaron el presupuesto común ({contributionPct}%). Convendría revisar categorías variables.
                </p>
              )}
            </div>
          </div>

          {onOpenFCIModal && (
            <div className="lg:col-span-5">
              <div
                onClick={() => {
                  triggerHaptic(10);
                  onOpenFCIModal();
                }}
                className="h-full cursor-pointer bg-emerald-950/30 hover:bg-emerald-900/40 border border-emerald-500/30 rounded-2xl p-3.5 flex items-center justify-between transition-all duration-150 active:scale-[0.98] group shadow-sm"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="p-2 rounded-xl bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 shrink-0">
                    {investedInFCI > 0 && remainingPool === 0 ? (
                      <Check className="w-4 h-4" />
                    ) : (
                      <PiggyBank className="w-4 h-4" />
                    )}
                  </div>
                  <div className="min-w-0">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-300 block truncate">
                      {investedInFCI > 0 && remainingPool === 0
                        ? "Excedente Invertido en FCI"
                        : isClosed
                        ? `Remanente de ${monthName}`
                        : `Proyección al cierre`}
                    </span>
                    <span className="text-base font-bold text-white font-mono tabular-nums block">
                      $
                      {Math.round(
                        investedInFCI > 0 && remainingPool === 0 ? investedInFCI : remainingPool
                      ).toLocaleString("es-AR")}
                    </span>
                  </div>
                </div>
                <div className="flex items-center gap-1 text-xs text-emerald-300 font-bold group-hover:translate-x-0.5 transition-transform shrink-0">
                  <span>
                    {investedInFCI > 0 && remainingPool === 0
                      ? "Ver FCI"
                      : isClosed
                      ? "Invertir"
                      : "Ver"}
                  </span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Acciones Administrativas solo en Mobile (en Desktop están en cabecera) */}
        {(onOpenSalaryModal || onCloseOrReopenMonth) && (
          <div className="grid grid-cols-2 gap-2 pt-3 border-t border-white/[0.06] lg:hidden">
            {onOpenSalaryModal && (
              <button
                type="button"
                onClick={() => {
                  triggerHaptic(10);
                  onOpenSalaryModal();
                }}
                className="py-2.5 px-3 rounded-xl bg-white/[0.05] hover:bg-white/[0.08] text-xs font-semibold text-zinc-200 flex items-center justify-center gap-1.5 transition active:scale-95 border border-white/[0.08]"
              >
                <Settings className="w-3.5 h-3.5 text-blue-400" />
                <span>Configurar Sueldos</span>
              </button>
            )}

            {onCloseOrReopenMonth && (
              <button
                type="button"
                onClick={() => {
                  triggerHaptic(15);
                  onCloseOrReopenMonth();
                }}
                disabled={isProcessingClose}
                className={`py-2.5 px-3 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 transition active:scale-95 border disabled:opacity-50 ${
                  isClosed
                    ? "bg-amber-500/20 hover:bg-amber-500/30 text-amber-300 border-amber-500/30"
                    : "bg-white/[0.05] hover:bg-white/[0.08] text-zinc-200 border-white/[0.08]"
                }`}
              >
                {isClosed ? (
                  <>
                    <Unlock className="w-3.5 h-3.5" />
                    <span>Reabrir Mes</span>
                  </>
                ) : (
                  <>
                    <Lock className="w-3.5 h-3.5 text-zinc-400" />
                    <span>Cerrar Mes</span>
                  </>
                )}
              </button>
            )}
          </div>
        )}
      </div>

      {/* 2. FILA PRINCIPAL DE GRÁFICOS (Bento Grid 7 cols Donut + 5 cols Ritmo Diario) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
        {/* Gráfico de Torta / Donut Interactivo por Categoría */}
        <div className="lg:col-span-7 super-card rounded-3xl p-5 flex flex-col justify-between space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h3 className="text-[11px] font-bold text-zinc-300 uppercase tracking-wider flex items-center gap-1.5">
                <PieChart className="w-3.5 h-3.5 text-indigo-400" />
                Distribución por Categoría
              </h3>
              <p className="text-[11px] text-zinc-500 mt-0.5 hidden sm:block">
                Pasá el mouse o hacé clic en una categoría para ver sus gastos
              </p>
            </div>
            {comparison && comparison.prevTotalSpent > 0 && (
              <span className="text-[10px] text-zinc-400 font-medium px-2 py-0.5 rounded-full bg-white/[0.05] border border-white/[0.08]">
                vs. {comparison.prevMonthShortLabel}
              </span>
            )}
          </div>

          <CategoryDonutChart
            categories={sortedCategories}
            totalSpent={totalSpent}
            selectedCategory={selectedCategory}
            onSelectCategory={setSelectedCategory}
            prevMonthShortLabel={comparison?.prevMonthShortLabel}
          />

          {/* Drill-down inline cuando se hace clic en una categoría */}
          {selectedCategory && selectedCategoryExpenses.length > 0 && (
            <div className="pt-3 border-t border-white/[0.08] space-y-2 animate-fade-in">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-bold text-blue-300 uppercase tracking-wider">
                  Gastos en {selectedCategory} ({selectedCategoryExpenses.length})
                </span>
                <button
                  type="button"
                  onClick={() => setSelectedCategory(null)}
                  className="p-1 rounded-lg text-zinc-400 hover:text-white hover:bg-white/[0.08] transition cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-40 overflow-y-auto pr-1">
                {selectedCategoryExpenses.map((exp) => (
                  <div
                    key={exp.id}
                    className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-white/[0.03] border border-white/[0.06] text-xs"
                  >
                    <div className="min-w-0">
                      <span className="font-semibold text-white block truncate">
                        {exp.title}
                      </span>
                      <span className="text-[10px] text-zinc-400 block">
                        Pagó {exp.paidBy.name}
                      </span>
                    </div>
                    <span className="font-mono font-bold text-white tabular-nums shrink-0">
                      ${Math.round(exp.amount).toLocaleString("es-AR")}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Gráfico de Ritmo de Gasto Acumulado del Mes */}
        <div className="lg:col-span-5 super-card rounded-3xl p-5 flex flex-col justify-between space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h3 className="text-[11px] font-bold text-zinc-300 uppercase tracking-wider flex items-center gap-1.5">
                <TrendingUp className="w-3.5 h-3.5 text-blue-400" />
                Ritmo de Gasto Diario
              </h3>
              <p className="text-[11px] text-zinc-500 mt-0.5">
                Curva acumulada vs presupuesto ideal
              </p>
            </div>
          </div>

          <SpendingPaceChart
            expenses={expenses}
            year={year}
            month={resolvedMonth}
            totalBudget={totalAvailablePool}
            accent="blue"
          />

          {/* Resumen Fijos vs Variables compacto integrado */}
          {expenses.length > 0 && (
            <div className="pt-3 border-t border-white/[0.06] space-y-2">
              <div className="flex items-center justify-between text-[11px]">
                <span className="font-semibold text-zinc-300 flex items-center gap-1.5">
                  <Layers className="w-3.5 h-3.5 text-blue-400" />
                  Fijos vs. Variables
                </span>
                <span className="text-zinc-400 font-mono tabular-nums">
                  {structureSplit.committedPct}% / {structureSplit.variablePct}%
                </span>
              </div>
              <div className="w-full h-2 rounded-full overflow-hidden bg-zinc-800/90 border border-white/[0.08] flex">
                {structureSplit.committedPct > 0 && (
                  <div
                    className="h-full bg-blue-500 transition-all duration-300"
                    style={{ width: `${structureSplit.committedPct}%` }}
                  />
                )}
                {structureSplit.variablePct > 0 && (
                  <div
                    className="h-full bg-amber-400 transition-all duration-300"
                    style={{ width: `${structureSplit.variablePct}%` }}
                  />
                )}
              </div>
              <div className="flex items-center justify-between text-[10px] text-zinc-400 font-mono tabular-nums">
                <span className="text-blue-300">
                  Fijos: ${Math.round(structureSplit.committedAmount).toLocaleString("es-AR")} ({structureSplit.committedCount})
                </span>
                <span className="text-amber-300">
                  Var.: ${Math.round(structureSplit.variableAmount).toLocaleString("es-AR")} ({structureSplit.variableCount})
                </span>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* 3. FILA INFERIOR BENTO (Evolución 6 meses + Remanente por Persona + Top 5) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Evolución de últimos 6 meses */}
        <div className="lg:col-span-5 super-card rounded-3xl p-5 space-y-3">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-[11px] font-bold text-zinc-300 uppercase tracking-wider flex items-center gap-1.5">
                <BarChart3 className="w-3.5 h-3.5 text-cyan-400" />
                Evolución Últimos 6 Meses
              </h3>
              <p className="text-[11px] text-zinc-500 mt-0.5">
                Fondo común vs. gasto real mensual
              </p>
            </div>
          </div>
          <MonthlyTrendBarChart data={trendData} accent="blue" />
        </div>

        {/* Remanente y Balance por Persona (Augusto & Agus) */}
        {memberBalances.length >= 2 && (() => {
          const memberAugusto =
            memberBalances.find((m) => m.name.toLowerCase().includes("augusto")) ||
            memberBalances[0];
          const memberAgus =
            memberBalances.find((m) => !m.name.toLowerCase().includes("augusto")) ||
            memberBalances[1];

          const members = [
            {
              member: memberAugusto,
              cardClass: "bg-blue-950/30 border-blue-500/30",
              nameClass: "text-blue-300",
              dotClass: "bg-blue-400 shadow-[0_0_8px_rgba(96,165,250,0.8)]",
              barClass: "bg-blue-500",
            },
            {
              member: memberAgus,
              cardClass: "bg-rose-950/30 border-rose-500/30",
              nameClass: "text-rose-300",
              dotClass: "bg-rose-400 shadow-[0_0_8px_rgba(251,113,133,0.8)]",
              barClass: "bg-rose-500",
            },
          ];

          return (
            <div className="lg:col-span-4 super-card rounded-3xl p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-[11px] font-bold text-zinc-300 uppercase tracking-wider flex items-center gap-1.5">
                  <Users className="w-3.5 h-3.5 text-rose-400" />
                  Remanente por Persona
                </h3>
                <span className="text-[10px] font-semibold text-zinc-400 px-2 py-0.5 rounded-full bg-white/[0.06] border border-white/[0.08]">
                  Meta {contributionPct}%
                </span>
              </div>

              <div className="grid grid-cols-2 lg:grid-cols-1 xl:grid-cols-2 gap-3">
                {members.map(({ member, cardClass, nameClass, dotClass, barClass }) => {
                  const remaining = member.committedAmount - member.outOfPocketPaid;
                  const isOverBudget = remaining < 0;
                  const spentPct =
                    member.committedAmount > 0
                      ? Math.min(100, Math.round((member.outOfPocketPaid / member.committedAmount) * 100))
                      : 0;

                  return (
                    <div
                      key={member.userId || member.name}
                      className={`${cardClass} border rounded-2xl p-3.5 shadow-sm flex flex-col justify-between`}
                    >
                      <div>
                        <div className="flex items-center justify-between">
                          <span className={`text-xs font-bold ${nameClass} truncate`}>
                            {member.name}
                          </span>
                          <span className={`w-2 h-2 rounded-full ${dotClass}`} />
                        </div>

                        <span className="text-[10px] font-medium text-zinc-400 block mt-1.5">
                          {isOverBudget ? "Excedido de meta" : "Remanente libre"}
                        </span>
                        <span
                          className={`text-lg font-extrabold block mt-0.5 font-mono tabular-nums ${
                            isOverBudget ? "text-amber-300" : "text-white"
                          }`}
                        >
                          {isOverBudget ? "-" : ""}${Math.round(Math.abs(remaining)).toLocaleString("es-AR")}
                        </span>
                      </div>

                      <div className="mt-2.5 pt-2 border-t border-white/[0.08] space-y-1">
                        <div className="w-full bg-zinc-900/80 h-1.5 rounded-full overflow-hidden">
                          <div
                            className={`h-full rounded-full transition-all duration-300 ${
                              isOverBudget ? "bg-amber-400" : barClass
                            }`}
                            style={{ width: `${spentPct}%` }}
                          />
                        </div>
                        <div className="flex items-center justify-between text-[10px] text-zinc-400 font-mono tabular-nums">
                          <span className="font-sans">Pagó</span>
                          <span className="text-zinc-200 font-semibold">
                            ${Math.round(member.outOfPocketPaid).toLocaleString("es-AR")}
                          </span>
                        </div>
                        <div className="flex items-center justify-between text-[10px] text-zinc-400 font-mono tabular-nums">
                          <span className="font-sans">Meta</span>
                          <span className="text-zinc-300">
                            ${Math.round(member.committedAmount).toLocaleString("es-AR")}
                          </span>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          );
        })()}

        {/* Top 5 Mayores Gastos del Mes */}
        <div
          className={`${
            memberBalances.length >= 2 ? "lg:col-span-3" : "lg:col-span-7"
          } super-card rounded-3xl p-5 space-y-3`}
        >
          <div className="flex items-center justify-between">
            <h3 className="text-[11px] font-bold text-zinc-300 uppercase tracking-wider flex items-center gap-1.5">
              <TrendingUp className="w-3.5 h-3.5 text-amber-400" />
              Mayores Gastos
            </h3>
            <span className="text-[10px] text-zinc-400 font-medium">
              Top {topExpenses.length}
            </span>
          </div>

          {topExpenses.length === 0 ? (
            <p className="text-xs text-zinc-400 italic py-2">Sin gastos en este período.</p>
          ) : (
            <div className="space-y-2">
              {topExpenses.map((exp, idx) => {
                const pct = totalSpent > 0 ? Math.round((exp.amount / totalSpent) * 100) : 0;
                return (
                  <div
                    key={exp.id}
                    className="flex items-center justify-between gap-2.5 px-3 py-2 rounded-2xl bg-white/[0.03] border border-white/[0.06]"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="w-5 h-5 rounded-full bg-white/[0.07] text-[10px] font-bold text-zinc-300 flex items-center justify-center shrink-0 tabular-nums">
                        {idx + 1}
                      </span>
                      <div className="min-w-0">
                        <span className="text-xs font-semibold text-white block truncate">
                          {exp.title}
                        </span>
                        <span className="text-[10px] text-zinc-400 block truncate">
                          {exp.category.name} · {exp.paidBy.name}
                        </span>
                      </div>
                    </div>
                    <div className="text-right shrink-0">
                      <span className="text-xs font-bold text-white font-mono tabular-nums block">
                        ${Math.round(exp.amount).toLocaleString("es-AR")}
                      </span>
                      <span className="text-[10px] text-zinc-400 tabular-nums">{pct}%</span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
