"use client";

import React from "react";
import {
  CategoryIcon,
  PieChart,
  TrendingUp,
  AlertCircle,
  Sparkles,
  User,
  Users,
  Wallet,
  PiggyBank,
  Check,
  ArrowRight,
  Settings,
  Lock,
  Unlock,
} from "./ui/icons";
import { triggerHaptic } from "@/lib/haptics";

interface ExpenseItem {
  id: string;
  title: string;
  amount: number;
  paidBy: { id: string; name: string };
  category: { id: string; name: string; color?: string | null };
  isFromPoolFund: boolean;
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

export function MonthlyAnalyticsView({
  monthName,
  year,
  totalSpent,
  totalAvailablePool,
  remainingPool,
  investedInFCI = 0,
  burnRatePct,
  contributionPct = 60,
  expenses,
  users,
  memberBalances = [],
  isClosed = false,
  isProcessingClose = false,
  onOpenFCIModal,
  onOpenSalaryModal,
  onCloseOrReopenMonth,
}: MonthlyAnalyticsViewProps) {
  // Agrupar gastos por categoría
  const categoryTotals: Record<string, { name: string; amount: number; count: number; color?: string | null }> = {};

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

  const sortedCategories = Object.values(categoryTotals).sort((a, b) => b.amount - a.amount);

  // Agrupar gastos por pagador (Agus vs Pareja)
  const payerTotals: Record<string, { name: string; amount: number }> = {};
  for (const u of users) {
    payerTotals[u.id] = { name: u.name, amount: 0 };
  }

  for (const exp of expenses) {
    if (payerTotals[exp.paidBy.id]) {
      payerTotals[exp.paidBy.id].amount += exp.amount;
    }
  }

  const averageExpense = expenses.length > 0 ? Math.round(totalSpent / expenses.length) : 0;

  return (
    <div className="space-y-4 animate-fade-in">
      {/* Tarjeta de Diagnóstico Mensual (Obsidian Glass) */}
      <div className="super-card rounded-3xl p-5 shadow-xl">
        <div className="flex items-center justify-between mb-3">
          <span className="text-[11px] font-bold uppercase tracking-wider text-zinc-300 flex items-center gap-1.5">
            <PieChart className="w-4 h-4 text-purple-400" />
            Análisis de {monthName} {year}
          </span>
          <span className="text-[11px] px-2.5 py-0.5 rounded-full bg-white/[0.08] text-white font-bold border border-white/[0.12] tabular-nums">
            {expenses.length} gastos
          </span>
        </div>

        <div className="grid grid-cols-2 gap-3 mb-4">
          <div className="bg-white/[0.04] border border-white/[0.08] rounded-2xl p-3.5 shadow-sm">
            <span className="text-[11px] font-medium text-zinc-300 block">Total Gastado</span>
            <span className="text-xl font-bold text-white mt-1 block font-mono tabular-nums">
              ${Math.round(totalSpent).toLocaleString("es-AR")}
            </span>
            <span className="text-[10px] text-zinc-400 font-medium block mt-0.5 tabular-nums">
              {Math.round(burnRatePct)}% del fondo común ({contributionPct}%)
            </span>
          </div>

          <div className="bg-white/[0.04] border border-white/[0.08] rounded-2xl p-3.5 shadow-sm">
            <span className="text-[11px] font-medium text-zinc-300 block">Ticket Promedio</span>
            <span className="text-xl font-bold text-white mt-1 block font-mono tabular-nums">
              ${averageExpense.toLocaleString("es-AR")}
            </span>
            <span className="text-[10px] text-zinc-400 font-medium block mt-0.5">
              por cada compra
            </span>
          </div>
        </div>

        {/* Diagnóstico Inteligente */}
        <div className="bg-purple-950/30 border border-purple-500/30 rounded-2xl p-3.5 flex items-start gap-2.5 shadow-sm">
          <Sparkles className="w-4 h-4 text-purple-300 shrink-0 mt-0.5" />
          <div className="text-xs text-zinc-200 leading-relaxed">
            {totalSpent === 0 ? (
              <p>Todavía no hay gastos registrados este mes para generar métricas.</p>
            ) : remainingPool > 0 ? (
              <p>
                <strong className="text-purple-300">¡Muy buen ritmo!</strong> Tienen un remanente proyectado de{" "}
                <span className="text-emerald-400 font-bold font-mono tabular-nums">
                  ${Math.round(remainingPool).toLocaleString("es-AR")}
                </span>{" "}
                que podrán destinar al FCI al cerrar el mes.
              </p>
            ) : (
              <p>
                <strong className="text-amber-300">Atención:</strong> Los gastos superaron el presupuesto común ({contributionPct}%). Convendría revisar categorías secundarias.
              </p>
            )}
          </div>
        </div>

        {/* Banner Remanente para Invertir en FCI (movido desde pantalla principal) */}
        {onOpenFCIModal && (
          <div className="mt-3.5">
            {investedInFCI > 0 && remainingPool === 0 ? (
              <div
                onClick={() => {
                  triggerHaptic(10);
                  onOpenFCIModal();
                }}
                className="cursor-pointer bg-emerald-950/30 hover:bg-emerald-900/40 border border-emerald-500/30 rounded-2xl p-3.5 flex items-center justify-between transition-all duration-150 active:scale-[0.98] group shadow-sm"
              >
                <div className="flex items-center gap-3">
                  <div className="p-2 rounded-xl bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">
                    <Check className="w-4 h-4" />
                  </div>
                  <div>
                    <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-300 block">
                      Excedente Invertido en FCI
                    </span>
                    <span className="text-base font-bold text-white font-mono tabular-nums">
                      ${Math.round(investedInFCI).toLocaleString("es-AR")} asignados
                    </span>
                  </div>
                </div>
                <div className="flex items-center gap-1 text-xs text-emerald-300 font-semibold group-hover:translate-x-0.5 transition-transform">
                  <span>Ver FCI</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </div>
              </div>
            ) : (
              <div
                onClick={() => {
                  triggerHaptic(10);
                  onOpenFCIModal();
                }}
                className="cursor-pointer bg-emerald-950/30 hover:bg-emerald-900/40 border border-emerald-500/30 rounded-2xl p-3.5 flex items-center justify-between transition-all duration-150 active:scale-[0.98] group shadow-sm"
              >
                <div className="flex items-center gap-3">
                  <div className="p-2 rounded-xl bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">
                    <PiggyBank className="w-4 h-4" />
                  </div>
                  <div>
                    <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-300 block">
                      Remanente para FCI
                    </span>
                    <span className="text-lg font-bold text-white font-mono tabular-nums">
                      ${Math.round(remainingPool).toLocaleString("es-AR")}
                    </span>
                  </div>
                </div>
                <div className="flex items-center gap-1 text-xs text-emerald-300 font-bold group-hover:translate-x-0.5 transition-transform">
                  <span>Invertir</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </div>
              </div>
            )}
          </div>
        )}

        {/* Acciones Administrativas del Mes (Sueldos y Cierre) */}
        {(onOpenSalaryModal || onCloseOrReopenMonth) && (
          <div className="grid grid-cols-2 gap-2 mt-3.5 pt-3.5 border-t border-white/[0.06]">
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

      {/* Remanente y Balance por Persona (Augusto & Agus) */}
      {memberBalances.length >= 2 && (() => {
        const memberAugusto = memberBalances.find((m) => m.name.toLowerCase().includes("augusto")) || memberBalances[0];
        const memberAgus = memberBalances.find((m) => !m.name.toLowerCase().includes("augusto")) || memberBalances[1];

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
          <div className="super-card rounded-3xl p-5">
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-[11px] font-bold text-zinc-300 uppercase tracking-wider flex items-center gap-1.5">
                <Users className="w-3.5 h-3.5 text-rose-400" />
                Remanente por Persona
              </h3>
              <span className="text-[10px] font-semibold text-zinc-400 px-2 py-0.5 rounded-full bg-white/[0.06] border border-white/[0.08]">
                Aporte {contributionPct}% c/u
              </span>
            </div>

            <div className="grid grid-cols-2 gap-3">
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
                        {isOverBudget ? "Excedido de su meta" : "Remanente libre"}
                      </span>
                      <span
                        className={`text-xl font-extrabold block mt-0.5 font-mono tabular-nums ${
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
                        <span className="font-sans">Gastado</span>
                        <span className="text-zinc-200 font-semibold">
                          ${Math.round(member.outOfPocketPaid).toLocaleString("es-AR")}
                        </span>
                      </div>
                      <div className="flex items-center justify-between text-[10px] text-zinc-400 font-mono tabular-nums">
                        <span className="font-sans">
                          {(member.carriedOverAmount ?? 0) > 0
                            ? `Total (${contributionPct}% + ant.)`
                            : `Total (${contributionPct}%)`}
                        </span>
                        <span className="text-zinc-300">
                          ${Math.round(member.committedAmount).toLocaleString("es-AR")}
                        </span>
                      </div>
                      {(member.carriedOverAmount ?? 0) > 0 && (
                        <div className="flex items-center justify-between text-[10px] text-blue-300 font-mono tabular-nums">
                          <span className="font-sans">Incl. mes ant.</span>
                          <span className="font-semibold">
                            +${Math.round(member.carriedOverAmount ?? 0).toLocaleString("es-AR")}
                          </span>
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        );
      })()}

      {/* Desglose por Categorías */}
      <div className="super-card rounded-3xl p-5">
        <h3 className="text-[11px] font-bold text-zinc-300 uppercase tracking-wider mb-4">
          Gastos por Categoría
        </h3>

        {sortedCategories.length === 0 ? (
          <p className="text-xs text-zinc-400 italic py-2">Sin gastos en este período.</p>
        ) : (
          <div className="space-y-3.5">
            {sortedCategories.map((cat) => {
              const pctOfTotal = totalSpent > 0 ? (cat.amount / totalSpent) * 100 : 0;

              return (
                <div key={cat.name} className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <div className="flex items-center gap-2">
                      <div className="w-7 h-7 rounded-lg bg-white/[0.06] border border-white/[0.08] flex items-center justify-center text-zinc-200">
                        <CategoryIcon name={cat.name} className="w-3.5 h-3.5" />
                      </div>
                      <span className="font-semibold text-white">{cat.name}</span>
                      <span className="text-zinc-400 text-[10px]">({cat.count})</span>
                    </div>
                    <div className="text-right">
                      <span className="font-bold text-white mr-2 font-mono tabular-nums">
                        ${Math.round(cat.amount).toLocaleString("es-AR")}
                      </span>
                      <span className="text-zinc-300 font-bold tabular-nums">{Math.round(pctOfTotal)}%</span>
                    </div>
                  </div>

                  <div className="w-full bg-zinc-800/80 h-2 rounded-full overflow-hidden p-0.5 border border-white/[0.08]">
                    <div
                      className="h-full bg-blue-500 rounded-full transition-all duration-300"
                      style={{ width: `${Math.max(4, pctOfTotal)}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Desglose por Pagador (Agus vs Pareja) */}
      <div className="super-card rounded-3xl p-5">
        <h3 className="text-[11px] font-semibold text-zinc-400 uppercase tracking-wider mb-3">
          ¿Quién desembolsó más?
        </h3>

        <div className="space-y-3">
          {Object.entries(payerTotals).map(([key, data]) => {
            const pct = totalSpent > 0 ? (data.amount / totalSpent) * 100 : 0;
            const isAugusto = data.name.toLowerCase().includes("augusto");

            return (
              <div key={key} className="space-y-1.5">
                <div className="flex justify-between text-xs">
                  <span className="text-zinc-200 font-semibold flex items-center gap-1.5">
                    <span className={`w-2 h-2 rounded-full ${isAugusto ? "bg-blue-500" : "bg-rose-500"}`} />
                    {data.name}
                  </span>
                  <span className="text-white font-semibold font-mono tabular-nums">
                    ${Math.round(data.amount).toLocaleString("es-AR")}{" "}
                    <span className="text-zinc-500 font-normal">({Math.round(pct)}%)</span>
                  </span>
                </div>
                <div className="w-full bg-zinc-800/80 h-2 rounded-full overflow-hidden p-0.5 border border-white/[0.04]">
                  <div
                    className={`h-full rounded-full transition-all duration-300 ${
                      isAugusto ? "bg-blue-500 shadow-[0_0_8px_rgba(59,130,246,0.5)]" : "bg-rose-500 shadow-[0_0_8px_rgba(244,63,94,0.5)]"
                    }`}
                    style={{ width: `${Math.max(2, pct)}%` }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
