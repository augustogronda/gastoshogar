"use client";

import React, { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import {
  X,
  TrendingUp,
  ArrowUpRight,
  ArrowDownRight,
  Building2,
  RefreshCw,
  Edit3,
  Plus,
  Sparkles,
  Check,
  Calendar,
  Trash2,
  History,
  Minus,
} from "lucide-react";
import { HydratedInvestment } from "@/lib/investments-service";
import {
  InvestmentPocket,
  POCKET_COLOR_MAP,
  extractPocketFromNotes,
} from "@/lib/investment-pockets";
import { FormattedNumberInput } from "./ui/FormattedNumberInput";
import { parseArNumber } from "@/lib/number-format";
import {
  getInvestmentMovementsAction,
  addInvestmentMovementAction,
  deleteInvestmentMovementAction,
  InvestmentMovementItem,
} from "@/app/actions";
import { triggerHaptic } from "@/lib/haptics";

interface InvestmentDetailModalProps {
  isOpen: boolean;
  onClose: () => void;
  investment: HydratedInvestment | null;
  scope: "personal" | "shared";
  totalPortfolioArs: number;
  mepRate: number;
  availablePockets: InvestmentPocket[];
  isRefreshingQuotes?: boolean;
  onForceRefreshQuotes?: () => Promise<void> | void;
  onOpenEdit: (inv: HydratedInvestment) => void;
  onOpenQuickEdit: (inv: HydratedInvestment) => void;
  onFundsAdded?: () => Promise<void> | void;
}

function formatQuoteDate(raw?: string | null): string | null {
  if (!raw) return null;
  // Formato YYYY-MM-DD (CAFCI)
  const isoMatch = raw.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (isoMatch) {
    return `${isoMatch[3]}/${isoMatch[2]}/${isoMatch[1]}`;
  }
  const d = new Date(raw);
  if (isNaN(d.getTime())) return null;
  return d.toLocaleDateString("es-AR", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  });
}

export function InvestmentDetailModal({
  isOpen,
  onClose,
  investment,
  scope,
  totalPortfolioArs,
  mepRate,
  availablePockets,
  isRefreshingQuotes = false,
  onForceRefreshQuotes,
  onOpenEdit,
  onOpenQuickEdit,
  onFundsAdded,
}: InvestmentDetailModalProps) {
  const [mounted, setMounted] = useState(false);
  const [showAddFunds, setShowAddFunds] = useState(false);
  const [movementType, setMovementType] = useState<"DEPOSIT" | "WITHDRAWAL">("DEPOSIT");
  const [movementMode, setMovementMode] = useState<"new" | "historical">("historical");
  const [addAmount, setAddAmount] = useState("");
  const [movementDate, setMovementDate] = useState(() =>
    new Date().toISOString().slice(0, 10)
  );
  const [movementNote, setMovementNote] = useState("");
  const [isSubmittingAdd, setIsSubmittingAdd] = useState(false);
  const [addError, setAddError] = useState<string | null>(null);
  const [movements, setMovements] = useState<InvestmentMovementItem[]>([]);
  const [isLoadingMovements, setIsLoadingMovements] = useState(false);
  const [deletingMovementId, setDeletingMovementId] = useState<string | null>(null);

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (!isOpen || !investment?.id) return;
    setShowAddFunds(false);
    setMovementType("DEPOSIT");
    setMovementMode("historical");
    setAddAmount("");
    setMovementDate(new Date().toISOString().slice(0, 10));
    setMovementNote("");
    setAddError(null);

    let active = true;
    setIsLoadingMovements(true);
    getInvestmentMovementsAction({ scope, investmentId: investment.id })
      .then((rows) => {
        if (active) setMovements(rows);
      })
      .catch(() => {
        if (active) setMovements([]);
      })
      .finally(() => {
        if (active) setIsLoadingMovements(false);
      });

    return () => {
      active = false;
    };
  }, [isOpen, investment?.id, scope]);

  if (!isOpen || !mounted || !investment) return null;

  const { pocket, cleanNotes: brokerText } = extractPocketFromNotes(
    investment.notes,
    availablePockets
  );
  const pocketStyle = POCKET_COLOR_MAP[pocket.color] || POCKET_COLOR_MAP.indigo;

  const isDirectBalance =
    (investment.assetType === "FCI" ||
      investment.assetType === "PLAZO_FIJO" ||
      investment.assetType === "ON" ||
      investment.assetType === "OTRO") &&
    investment.quantity === 1;

  const hasPnl =
    investment.totalCostArs !== null &&
    investment.gainLossArs !== null &&
    investment.gainLossPct !== null;

  const isPositive = (investment.gainLossArs ?? 0) >= 0;
  const portfolioWeightPct =
    totalPortfolioArs > 0
      ? (investment.totalValuationArs / totalPortfolioArs) * 100
      : 0;

  const initialUsd =
    investment.totalCostArs !== null && mepRate > 0
      ? investment.totalCostArs / mepRate
      : null;

  // Calcular tiempo en cartera y rendimiento mensualizado aproximado
  const createdDate = new Date(investment.createdAt);
  const daysHeld = !isNaN(createdDate.getTime())
    ? Math.max(0, Math.floor((Date.now() - createdDate.getTime()) / (1000 * 60 * 60 * 24)))
    : 0;
  const monthlyReturnPct =
    hasPnl && daysHeld >= 3 && investment.gainLossPct !== null
      ? (investment.gainLossPct / daysHeld) * 30
      : null;
  const estimatedTnaPct =
    monthlyReturnPct !== null ? monthlyReturnPct * 12 : null;

  const formattedQuoteDate = formatQuoteDate(investment.quoteDate);
  const quoteSource = investment.quoteSource || (investment.hasLiveQuote ? "YAHOO" : "MANUAL");

  const parsedAddAmount = parseArNumber(addAmount);
  const previewAddedUnits =
    movementMode === "new" &&
    !isDirectBalance &&
    parsedAddAmount > 0 &&
    investment.currentPrice > 0
      ? parsedAddAmount / investment.currentPrice
      : null;

  const totalDepositsFromHistory = movements
    .filter((m) => m.type === "DEPOSIT")
    .reduce((acc, m) => acc + m.amount, 0);
  const totalWithdrawalsFromHistory = movements
    .filter((m) => m.type === "WITHDRAWAL")
    .reduce((acc, m) => acc + m.amount, 0);
  const netInvestedFromHistory = Math.max(
    0,
    totalDepositsFromHistory - totalWithdrawalsFromHistory
  );

  const currencySymbol = investment.currency === "USD" ? "u$s " : "$";

  const refreshMovements = async () => {
    const rows = await getInvestmentMovementsAction({
      scope,
      investmentId: investment.id,
    });
    setMovements(rows);
  };

  const handleAddFundsSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isNaN(parsedAddAmount) || parsedAddAmount <= 0) {
      setAddError("Ingresá un monto válido mayor a 0.");
      return;
    }

    setIsSubmittingAdd(true);
    setAddError(null);
    try {
      await addInvestmentMovementAction({
        scope,
        investmentId: investment.id,
        type: movementType,
        amount: parsedAddAmount,
        date: movementDate,
        note: movementNote.trim() || null,
        mode: movementMode,
        unitPrice: isDirectBalance ? null : investment.currentPrice,
      });
      triggerHaptic("success");
      setShowAddFunds(false);
      setAddAmount("");
      setMovementNote("");
      await refreshMovements();
      if (onFundsAdded) {
        await onFundsAdded();
      }
    } catch (err: unknown) {
      setAddError(err instanceof Error ? err.message : "Error al guardar movimiento");
    } finally {
      setIsSubmittingAdd(false);
    }
  };

  const handleDeleteMovement = async (movementId: string) => {
    setDeletingMovementId(movementId);
    setAddError(null);
    try {
      await deleteInvestmentMovementAction({ scope, movementId });
      triggerHaptic(10);
      await refreshMovements();
      if (onFundsAdded) {
        await onFundsAdded();
      }
    } catch (err: unknown) {
      setAddError(err instanceof Error ? err.message : "Error al eliminar movimiento");
    } finally {
      setDeletingMovementId(null);
    }
  };

  const modalContent = (
    <div
      className="fixed inset-0 z-[9999] flex items-end sm:items-center justify-center p-0 sm:p-4 bg-black/80 backdrop-blur-md animate-fade-in"
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          triggerHaptic(6);
          onClose();
        }
      }}
    >
      <div
        className="w-full max-w-md super-card rounded-t-3xl sm:rounded-3xl shadow-2xl flex flex-col max-h-[90dvh] overflow-hidden border border-white/[0.12]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="shrink-0 px-4 pt-4 pb-3 border-b border-white/[0.08] bg-zinc-950/70 flex items-start justify-between gap-3">
          <div className="min-w-0 space-y-1">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-[10px] font-extrabold uppercase tracking-wider px-2 py-0.5 rounded-full bg-indigo-500/20 text-indigo-300 border border-indigo-500/30">
                {investment.assetType === "PLAZO_FIJO" ? "Plazo Fijo" : investment.assetType}
              </span>
              <span
                className={`text-[10px] font-bold px-2 py-0.5 rounded-full border inline-flex items-center gap-1 ${pocketStyle.badgeBg} ${pocketStyle.badgeText} ${pocketStyle.badgeBorder}`}
              >
                <span>{pocket.icon}</span>
                <span>{pocket.name}</span>
              </span>
            </div>
            <h2 className="text-base font-extrabold text-white tracking-tight truncate">
              {investment.assetType === "FCI" || investment.assetType === "PLAZO_FIJO"
                ? investment.name
                : `${investment.ticker.replace(".BA", "")} · ${investment.name}`}
            </h2>
            <div className="flex items-center gap-1.5 text-[11px] text-zinc-400">
              <Building2 className="w-3 h-3 text-indigo-400 shrink-0" />
              {brokerText ? (
                <span className="text-indigo-200 font-semibold truncate">{brokerText}</span>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenEdit(investment);
                  }}
                  className="text-zinc-400 hover:text-indigo-300 underline transition cursor-pointer"
                >
                  Indicar banco o broker donde está el dinero
                </button>
              )}
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              triggerHaptic(6);
              onClose();
            }}
            className="p-2 rounded-full bg-white/[0.06] hover:bg-white/[0.12] text-zinc-400 hover:text-white transition shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="overflow-y-auto px-4 py-4 space-y-3.5">
          {/* Bloque Principal: Valor Actual vs. Monto Inicial y Ganancia */}
          <div className="rounded-2xl p-4 bg-gradient-to-br from-indigo-950/60 via-zinc-900/90 to-zinc-950 border border-indigo-500/25 space-y-3">
            <div className="flex items-start justify-between gap-2">
              <div>
                <span className="text-[10px] font-bold uppercase tracking-wider text-zinc-400 block">
                  Valor Actual
                </span>
                <span className="text-2xl font-extrabold text-white font-mono tabular-nums block mt-0.5">
                  ${Math.round(investment.totalValuationArs).toLocaleString("es-AR")}
                </span>
                <span className="text-xs text-zinc-400 font-mono tabular-nums">
                  ≈ u$s {Math.round(investment.totalValuationUsd).toLocaleString("es-AR")} MEP
                </span>
              </div>

              {hasPnl && (
                <div
                  className={`px-2.5 py-1.5 rounded-xl border text-right ${
                    isPositive
                      ? "bg-emerald-500/15 border-emerald-500/30 text-emerald-300"
                      : "bg-rose-500/15 border-rose-500/30 text-rose-300"
                  }`}
                >
                  <div className="flex items-center justify-end gap-0.5 text-sm font-extrabold font-mono tabular-nums">
                    {isPositive ? (
                      <ArrowUpRight className="w-4 h-4" />
                    ) : (
                      <ArrowDownRight className="w-4 h-4" />
                    )}
                    <span>
                      {isPositive ? "+" : ""}
                      {(investment.gainLossPct ?? 0).toLocaleString("es-AR", {
                        minimumFractionDigits: 1,
                        maximumFractionDigits: 1,
                      })}
                      %
                    </span>
                  </div>
                  <span className="text-[11px] font-bold font-mono tabular-nums block">
                    {isPositive ? "+" : "-"}$
                    {Math.round(Math.abs(investment.gainLossArs ?? 0)).toLocaleString("es-AR")}
                  </span>
                </div>
              )}
            </div>

            {hasPnl ? (
              <div className="grid grid-cols-2 gap-2.5 pt-3 border-t border-white/[0.08]">
                <div className="bg-black/30 rounded-xl p-2.5 border border-white/[0.05]">
                  <span className="text-[10px] text-zinc-400 block">
                    {movements.length > 0 ? "Total Puesto" : "Capital Inicial"}
                  </span>
                  <span className="text-sm font-bold text-white font-mono tabular-nums block mt-0.5">
                    ${Math.round(investment.totalCostArs ?? 0).toLocaleString("es-AR")}
                  </span>
                  {initialUsd !== null && (
                    <span className="text-[10px] text-zinc-500 font-mono tabular-nums">
                      ≈ u$s {Math.round(initialUsd).toLocaleString("es-AR")}
                    </span>
                  )}
                </div>

                <div className="bg-black/30 rounded-xl p-2.5 border border-white/[0.05]">
                  <span className="text-[10px] text-zinc-400 block">Peso en Cartera</span>
                  <span className="text-sm font-bold text-white font-mono tabular-nums block mt-0.5">
                    {portfolioWeightPct.toLocaleString("es-AR", {
                      minimumFractionDigits: 1,
                      maximumFractionDigits: 1,
                    })}
                    %
                  </span>
                  <span className="text-[10px] text-zinc-500 block">
                    del total invertido
                  </span>
                </div>
              </div>
            ) : (
              <div className="pt-2.5 border-t border-white/[0.08] flex items-center justify-between gap-2">
                <p className="text-[11px] text-zinc-400 leading-snug">
                  Cargá tu precio/monto inicial de compra para calcular tu rendimiento neto.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenEdit(investment);
                  }}
                  className="px-2.5 py-1.5 rounded-xl bg-indigo-500/20 hover:bg-indigo-500/30 border border-indigo-400/30 text-[11px] font-bold text-indigo-200 shrink-0 transition cursor-pointer"
                >
                  Cargar costo
                </button>
              </div>
            )}

            {monthlyReturnPct !== null && estimatedTnaPct !== null && (
              <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-white/[0.04] border border-white/[0.06] text-[11px]">
                <span className="text-zinc-300 flex items-center gap-1.5">
                  <Calendar className="w-3.5 h-3.5 text-indigo-400" />
                  Hace <strong className="text-white">{daysHeld} días</strong>
                </span>
                <span className="font-mono font-bold text-zinc-200 tabular-nums">
                  ~{monthlyReturnPct >= 0 ? "+" : ""}
                  {monthlyReturnPct.toFixed(1)}%/mes ({estimatedTnaPct >= 0 ? "+" : ""}
                  {Math.round(estimatedTnaPct)}% TNA)
                </span>
              </div>
            )}
          </div>

          {/* Bloque de Cotización / Cuotaparte y Fuente */}
          <div className="rounded-2xl p-3.5 bg-white/[0.03] border border-white/[0.08] space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 min-w-0">
                <span
                  className={`w-2 h-2 rounded-full shrink-0 ${
                    quoteSource === "CAFCI"
                      ? "bg-emerald-400"
                      : quoteSource === "YAHOO"
                      ? "bg-indigo-400"
                      : "bg-zinc-500"
                  }`}
                />
                <span className="text-[11px] font-bold text-zinc-200 truncate">
                  {quoteSource === "CAFCI"
                    ? `VCP Oficial CAFCI${formattedQuoteDate ? ` · ${formattedQuoteDate}` : ""}`
                    : quoteSource === "YAHOO"
                    ? "Cotización en vivo · Yahoo Finance"
                    : "Cotización Manual"}
                </span>
              </div>

              {onForceRefreshQuotes && (
                <button
                  type="button"
                  onClick={() => {
                    triggerHaptic(8);
                    onForceRefreshQuotes();
                  }}
                  disabled={isRefreshingQuotes}
                  className="px-2.5 py-1 rounded-lg bg-white/[0.06] hover:bg-white/[0.12] border border-white/[0.1] text-[10px] font-bold text-zinc-200 flex items-center gap-1 transition active:scale-95 disabled:opacity-50 shrink-0 cursor-pointer"
                >
                  <RefreshCw
                    className={`w-3 h-3 ${isRefreshingQuotes ? "animate-spin" : ""}`}
                  />
                  <span>{isRefreshingQuotes ? "Actualizando..." : "Actualizar VCP"}</span>
                </button>
              )}
            </div>

            {isDirectBalance ? (
              <div className="text-xs text-zinc-400 space-y-1.5">
                <p>
                  Cargado como <strong className="text-zinc-200">saldo directo</strong>.
                </p>
                {investment.assetType === "FCI" && (
                  <p className="text-[11px] text-emerald-300/90 bg-emerald-500/10 border border-emerald-500/20 rounded-xl px-2.5 py-2 flex items-start gap-1.5">
                    <Sparkles className="w-3.5 h-3.5 shrink-0 mt-0.5 text-emerald-400" />
                    <span>
                      Tip: Si lo convertís a cuotapartes desde &quot;Actualizar&quot;, el valor se sincroniza solo con CAFCI todos los días.
                    </span>
                  </p>
                )}
              </div>
            ) : (
              <div className="grid grid-cols-3 gap-2 pt-1">
                <div className="bg-black/30 rounded-xl p-2 border border-white/[0.05]">
                  <span className="text-[10px] text-zinc-400 block">
                    {investment.assetType === "FCI" ? "Cuotapartes" : "Cantidad"}
                  </span>
                  <span className="text-xs font-bold text-white font-mono tabular-nums block mt-0.5">
                    {investment.quantity.toLocaleString("es-AR", {
                      maximumFractionDigits: 4,
                    })}
                  </span>
                </div>
                <div className="bg-black/30 rounded-xl p-2 border border-white/[0.05]">
                  <span className="text-[10px] text-zinc-400 block">
                    {investment.assetType === "FCI" ? "VCP Compra" : "P. Compra"}
                  </span>
                  <span className="text-xs font-bold text-zinc-200 font-mono tabular-nums block mt-0.5">
                    {investment.buyPrice
                      ? `${investment.currency === "USD" ? "u$s" : "$"}${investment.buyPrice.toLocaleString(
                          "es-AR",
                          { maximumFractionDigits: 4 }
                        )}`
                      : "—"}
                  </span>
                </div>
                <div className="bg-black/30 rounded-xl p-2 border border-white/[0.05]">
                  <span className="text-[10px] text-zinc-400 block">
                    {investment.assetType === "FCI" ? "VCP Actual" : "P. Actual"}
                  </span>
                  <span className="text-xs font-bold text-emerald-300 font-mono tabular-nums block mt-0.5">
                    {investment.priceCurrency === "USD" ? "u$s" : "$"}
                    {investment.currentPrice.toLocaleString("es-AR", {
                      maximumFractionDigits: 4,
                    })}
                  </span>
                </div>
              </div>
            )}
          </div>

          {/* Historial de Aportes y Retiros dentro de la posición */}
          <div className="rounded-2xl p-3.5 bg-white/[0.03] border border-white/[0.08] space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 min-w-0">
                <History className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                <span className="text-[11px] font-bold text-zinc-200 uppercase tracking-wider truncate">
                  Historial de Aportes ({movements.length})
                </span>
              </div>
              {!showAddFunds && (
                <button
                  type="button"
                  onClick={() => {
                    triggerHaptic(8);
                    setShowAddFunds(true);
                  }}
                  className="px-2.5 py-1 rounded-xl bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-500/35 text-[11px] font-bold text-emerald-200 flex items-center gap-1 transition active:scale-95 shrink-0 cursor-pointer"
                >
                  <Plus className="w-3 h-3" />
                  <span>Registrar</span>
                </button>
              )}
            </div>

            {/* Formulario para agregar movimiento */}
            {showAddFunds && (
              <form
                onSubmit={handleAddFundsSubmit}
                className="rounded-2xl p-3 bg-emerald-950/25 border border-emerald-500/30 space-y-2.5 animate-fade-in"
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-emerald-300">
                    Registrar movimiento
                  </span>
                  <button
                    type="button"
                    onClick={() => setShowAddFunds(false)}
                    className="text-[11px] text-zinc-400 hover:text-white cursor-pointer"
                  >
                    Cancelar
                  </button>
                </div>

                {/* Tipo: Aporte vs Retiro */}
                <div className="grid grid-cols-2 gap-1.5">
                  <button
                    type="button"
                    onClick={() => setMovementType("DEPOSIT")}
                    className={`py-1.5 px-2.5 rounded-xl text-[11px] font-bold flex items-center justify-center gap-1 border transition cursor-pointer ${
                      movementType === "DEPOSIT"
                        ? "bg-emerald-600/30 border-emerald-400 text-emerald-200"
                        : "bg-black/30 border-white/[0.08] text-zinc-400 hover:text-zinc-200"
                    }`}
                  >
                    <Plus className="w-3 h-3" />
                    <span>Aporte</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setMovementType("WITHDRAWAL")}
                    className={`py-1.5 px-2.5 rounded-xl text-[11px] font-bold flex items-center justify-center gap-1 border transition cursor-pointer ${
                      movementType === "WITHDRAWAL"
                        ? "bg-rose-600/30 border-rose-400 text-rose-200"
                        : "bg-black/30 border-white/[0.08] text-zinc-400 hover:text-zinc-200"
                    }`}
                  >
                    <Minus className="w-3 h-3" />
                    <span>Retiro</span>
                  </button>
                </div>

                {/* Modo: Histórico (no duplica saldo actual) vs Nuevo (suma al saldo actual) */}
                <div className="space-y-1">
                  <div className="grid grid-cols-2 gap-1.5">
                    <button
                      type="button"
                      onClick={() => setMovementMode("historical")}
                      className={`py-1.5 px-2 rounded-xl text-[11px] font-bold border transition cursor-pointer ${
                        movementMode === "historical"
                          ? "bg-indigo-600/30 border-indigo-400 text-indigo-200"
                          : "bg-black/30 border-white/[0.08] text-zinc-400 hover:text-zinc-200"
                      }`}
                    >
                      Ya en saldo actual
                    </button>
                    <button
                      type="button"
                      onClick={() => setMovementMode("new")}
                      className={`py-1.5 px-2 rounded-xl text-[11px] font-bold border transition cursor-pointer ${
                        movementMode === "new"
                          ? "bg-emerald-600/30 border-emerald-400 text-emerald-200"
                          : "bg-black/30 border-white/[0.08] text-zinc-400 hover:text-zinc-200"
                      }`}
                    >
                      Nuevo de hoy
                    </button>
                  </div>
                  <p className="text-[10px] text-zinc-400 leading-snug px-0.5">
                    {movementMode === "historical"
                      ? "Recalcula tu total invertido y ganancia/pérdida sin cambiar tu saldo actual."
                      : "Suma/resta este monto a tu saldo actual y también al total invertido."}
                  </p>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="text-[10px] font-bold text-zinc-300 uppercase tracking-wider block mb-1">
                      Monto ({investment.currency === "USD" ? "u$s" : "$"})
                    </label>
                    <FormattedNumberInput
                      maxDecimals={2}
                      value={addAmount}
                      onValueChange={setAddAmount}
                      placeholder="Ej: 150.000"
                      className="w-full bg-black/50 border border-white/[0.14] rounded-xl px-3 py-2 text-sm text-white font-mono tabular-nums focus:outline-none focus:border-emerald-400"
                    />
                  </div>
                  <div>
                    <label className="text-[10px] font-bold text-zinc-300 uppercase tracking-wider block mb-1">
                      Fecha
                    </label>
                    <input
                      type="date"
                      value={movementDate}
                      onChange={(e) => setMovementDate(e.target.value)}
                      className="w-full bg-black/50 border border-white/[0.14] rounded-xl px-2.5 py-2 text-xs text-white font-mono focus:outline-none focus:border-emerald-400"
                    />
                  </div>
                </div>

                <div>
                  <label className="text-[10px] font-bold text-zinc-300 uppercase tracking-wider block mb-1">
                    Nota (opcional)
                  </label>
                  <input
                    type="text"
                    value={movementNote}
                    onChange={(e) => setMovementNote(e.target.value)}
                    placeholder="Ej: Aporte inicial, Sueldo abril..."
                    className="w-full bg-black/50 border border-white/[0.14] rounded-xl px-3 py-2 text-xs text-white placeholder:text-zinc-500 focus:outline-none focus:border-emerald-400"
                  />
                </div>

                {previewAddedUnits !== null && (
                  <p className="text-[11px] text-emerald-200/90 leading-snug">
                    Se {movementType === "DEPOSIT" ? "sumarán" : "restarán"}{" "}
                    <strong className="font-mono text-white">
                      {movementType === "DEPOSIT" ? "+" : "-"}
                      {previewAddedUnits.toLocaleString("es-AR", { maximumFractionDigits: 4 })}
                    </strong>{" "}
                    {investment.assetType === "FCI" ? "cuotapartes" : "unidades"} al valor actual.
                  </p>
                )}

                {addError && (
                  <p className="text-[11px] text-rose-300 font-medium">{addError}</p>
                )}

                <button
                  type="submit"
                  disabled={isSubmittingAdd}
                  className="w-full py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold flex items-center justify-center gap-1.5 transition active:scale-[0.98] disabled:opacity-50 cursor-pointer"
                >
                  <Check className="w-3.5 h-3.5" />
                  <span>{isSubmittingAdd ? "Guardando..." : "Guardar movimiento"}</span>
                </button>
              </form>
            )}

            {/* Resumen del historial si hay movimientos */}
            {movements.length > 0 && (
              <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-black/35 border border-white/[0.06] text-[11px]">
                <span className="text-zinc-400">
                  Total puesto neto:
                </span>
                <span className="font-mono font-extrabold text-white tabular-nums">
                  {currencySymbol}
                  {Math.round(netInvestedFromHistory).toLocaleString("es-AR")}
                </span>
              </div>
            )}

            {/* Lista cronológica de ingresos/retiros */}
            {isLoadingMovements ? (
              <p className="text-[11px] text-zinc-500 text-center py-2">
                Cargando movimientos...
              </p>
            ) : movements.length === 0 ? (
              <p className="text-[11px] text-zinc-400 leading-relaxed">
                Todavía no cargaste ingresos en esta posición. Tocá{" "}
                <strong className="text-emerald-300">+ Registrar</strong> para anotar cuánta plata pusiste en cada fecha y calcular tu ganancia real contra el valor actual.
              </p>
            ) : (
              <div className="space-y-1.5 max-h-48 overflow-y-auto pr-0.5">
                {movements.map((mov) => {
                  const isDep = mov.type === "DEPOSIT";
                  const dateLabel = formatQuoteDate(mov.date) || "";
                  return (
                    <div
                      key={mov.id}
                      className="flex items-center justify-between gap-2 px-2.5 py-2 rounded-xl bg-black/30 border border-white/[0.06]"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <span
                          className={`w-6 h-6 rounded-lg flex items-center justify-center shrink-0 border ${
                            isDep
                              ? "bg-emerald-500/15 border-emerald-500/30 text-emerald-300"
                              : "bg-rose-500/15 border-rose-500/30 text-rose-300"
                          }`}
                        >
                          {isDep ? (
                            <Plus className="w-3 h-3" />
                          ) : (
                            <Minus className="w-3 h-3" />
                          )}
                        </span>
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <span className="text-xs font-semibold text-white truncate">
                              {mov.note || (isDep ? "Aporte" : "Retiro")}
                            </span>
                            {mov.isHistorical && (
                              <span className="text-[9px] px-1.5 py-0.5 rounded bg-white/[0.07] text-zinc-400 font-medium shrink-0">
                                Histórico
                              </span>
                            )}
                          </div>
                          <span className="text-[10px] text-zinc-400 font-mono block">
                            {dateLabel}
                          </span>
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        <span
                          className={`text-xs font-bold font-mono tabular-nums ${
                            isDep ? "text-emerald-300" : "text-rose-300"
                          }`}
                        >
                          {isDep ? "+" : "-"}
                          {currencySymbol}
                          {Math.round(mov.amount).toLocaleString("es-AR")}
                        </span>
                        <button
                          type="button"
                          onClick={() => handleDeleteMovement(mov.id)}
                          disabled={deletingMovementId === mov.id}
                          className="p-1 rounded-lg text-zinc-500 hover:text-rose-400 hover:bg-rose-500/10 transition disabled:opacity-40 cursor-pointer"
                          title="Eliminar movimiento y recalcular"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {/* Footer */}
        <div
          className="shrink-0 px-4 pt-3 pb-4 border-t border-white/[0.08] bg-zinc-950/90 grid grid-cols-2 gap-2"
          style={{ paddingBottom: "max(16px, env(safe-area-inset-bottom, 16px))" }}
        >
          <button
            type="button"
            onClick={() => {
              triggerHaptic(8);
              onClose();
              onOpenQuickEdit(investment);
            }}
            className="py-2.5 px-3 rounded-xl bg-white/[0.06] hover:bg-white/[0.1] border border-white/[0.1] text-xs font-bold text-zinc-200 flex items-center justify-center gap-1.5 transition active:scale-95 cursor-pointer"
          >
            <TrendingUp className="w-3.5 h-3.5 text-indigo-400" />
            <span>Actualizar saldo</span>
          </button>
          <button
            type="button"
            onClick={() => {
              triggerHaptic(8);
              onClose();
              onOpenEdit(investment);
            }}
            className="py-2.5 px-3 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-xs font-bold text-white flex items-center justify-center gap-1.5 transition active:scale-95 cursor-pointer"
          >
            <Edit3 className="w-3.5 h-3.5" />
            <span>Editar posición</span>
          </button>
        </div>
      </div>
    </div>
  );

  return createPortal(modalContent, document.body);
}
