"use client";

import React from "react";
import { Calendar, ArrowRight, Search } from "./ui/icons";
import { triggerHaptic } from "@/lib/haptics";

export type ExpenseSearchScope = "month" | "all";

export const SEARCH_MONTH_NAMES = [
  "Enero",
  "Febrero",
  "Marzo",
  "Abril",
  "Mayo",
  "Junio",
  "Julio",
  "Agosto",
  "Septiembre",
  "Octubre",
  "Noviembre",
  "Diciembre",
];

export interface MonthExpenseGroup<T> {
  key: string;
  year: number;
  month: number;
  label: string;
  items: T[];
  subtotal: number;
}

export function groupExpensesByMonth<T extends { amount: number }>(
  items: T[],
  getYearMonth: (item: T) => { year: number; month: number }
): MonthExpenseGroup<T>[] {
  const map = new Map<string, MonthExpenseGroup<T>>();
  for (const item of items) {
    const { year, month } = getYearMonth(item);
    const key = `${year}-${String(month).padStart(2, "0")}`;
    let group = map.get(key);
    if (!group) {
      const monthName = SEARCH_MONTH_NAMES[month - 1] || `Mes ${month}`;
      group = {
        key,
        year,
        month,
        label: `${monthName} ${year}`,
        items: [],
        subtotal: 0,
      };
      map.set(key, group);
    }
    group.items.push(item);
    group.subtotal += item.amount;
  }
  return Array.from(map.values());
}

export function SearchScopeToggle({
  scope,
  onChange,
  monthLabel,
  accent = "blue",
  isLoading = false,
}: {
  scope: ExpenseSearchScope;
  onChange: (scope: ExpenseSearchScope) => void;
  monthLabel: string;
  accent?: "blue" | "indigo";
  isLoading?: boolean;
}) {
  const activeClass =
    accent === "indigo"
      ? "bg-gradient-to-r from-indigo-600 to-violet-600 text-white shadow-sm font-bold"
      : "bg-blue-600 text-white shadow-sm font-bold";

  return (
    <div className="flex items-center justify-between gap-2 animate-fade-in">
      <div className="inline-flex items-center p-0.5 rounded-xl bg-zinc-900/90 border border-white/[0.08]">
        <button
          type="button"
          onClick={() => {
            if (scope !== "month") {
              triggerHaptic(8);
              onChange("month");
            }
          }}
          className={`px-2.5 py-1 rounded-[9px] text-[11px] font-semibold transition-all cursor-pointer select-none ${
            scope === "month"
              ? activeClass
              : "text-zinc-400 hover:text-zinc-200"
          }`}
        >
          {monthLabel}
        </button>
        <button
          type="button"
          onClick={() => {
            if (scope !== "all") {
              triggerHaptic(8);
              onChange("all");
            }
          }}
          className={`px-2.5 py-1 rounded-[9px] text-[11px] font-semibold transition-all cursor-pointer select-none flex items-center gap-1.5 ${
            scope === "all"
              ? activeClass
              : "text-zinc-400 hover:text-zinc-200"
          }`}
        >
          <Calendar className="w-3 h-3" />
          <span>Todos los meses</span>
        </button>
      </div>

      {scope === "all" && isLoading && (
        <span className="inline-flex items-center gap-1.5 text-[11px] text-zinc-400">
          <span className="w-3 h-3 rounded-full border-2 border-zinc-500 border-t-white animate-spin" />
          Buscando...
        </span>
      )}
    </div>
  );
}

export function AllMonthsSummaryBar({
  shownCount,
  totalCount,
  monthCount,
  totalAmount,
  onClear,
  accent = "blue",
}: {
  shownCount: number;
  totalCount: number;
  monthCount: number;
  totalAmount: number;
  onClear: () => void;
  accent?: "blue" | "indigo";
}) {
  const containerClass =
    accent === "indigo"
      ? "bg-indigo-500/10 border-indigo-500/25"
      : "bg-blue-950/30 border-blue-500/20";
  const amountClass = accent === "indigo" ? "text-indigo-200" : "text-blue-300";

  return (
    <div
      className={`flex items-center justify-between gap-2 px-3 py-1.5 rounded-xl border text-[11px] animate-fade-in ${containerClass}`}
    >
      <span className="text-zinc-300 truncate">
        <strong className="text-white">{totalCount}</strong>{" "}
        {totalCount === 1 ? "resultado" : "resultados"}
        {shownCount < totalCount ? ` (mostrando ${shownCount})` : ""}
        {monthCount > 0
          ? ` en ${monthCount} ${monthCount === 1 ? "mes" : "meses"}`
          : ""}
      </span>
      <div className="flex items-center gap-2 shrink-0">
        <span className={`font-mono font-bold tabular-nums ${amountClass}`}>
          Total: ${Math.round(totalAmount).toLocaleString("es-AR")}
        </span>
        <button
          type="button"
          onClick={onClear}
          className="text-[10px] font-bold text-zinc-400 hover:text-white underline cursor-pointer"
        >
          Limpiar
        </button>
      </div>
    </div>
  );
}

export function MonthGroupHeader({
  label,
  count,
  subtotal,
  year,
  month,
  isCurrentMonth,
  onSelectMonth,
  accent = "blue",
}: {
  label: string;
  count: number;
  subtotal: number;
  year: number;
  month: number;
  isCurrentMonth: boolean;
  onSelectMonth?: (year: number, month: number) => void;
  accent?: "blue" | "indigo";
}) {
  const linkClass =
    accent === "indigo"
      ? "text-indigo-300 hover:text-indigo-200"
      : "text-blue-300 hover:text-blue-200";

  return (
    <div className="flex items-center justify-between gap-2 px-1 pt-2 pb-1">
      <div className="flex items-center gap-2 min-w-0">
        <span className="text-[11px] font-bold uppercase tracking-wider text-zinc-300 truncate">
          {label}
        </span>
        <span className="text-[10px] text-zinc-500 font-medium shrink-0">
          {count} {count === 1 ? "gasto" : "gastos"} · $
          {Math.round(subtotal).toLocaleString("es-AR")}
        </span>
      </div>
      {onSelectMonth && !isCurrentMonth && (
        <button
          type="button"
          onClick={() => {
            triggerHaptic(8);
            onSelectMonth(year, month);
          }}
          className={`inline-flex items-center gap-1 text-[10px] font-semibold shrink-0 transition cursor-pointer ${linkClass}`}
        >
          <span>Ir al mes</span>
          <ArrowRight className="w-3 h-3" />
        </button>
      )}
    </div>
  );
}

export function ExpandToAllMonthsFooter({
  onExpand,
  query,
  accent = "blue",
}: {
  onExpand: () => void;
  query?: string;
  accent?: "blue" | "indigo";
}) {
  const btnClass =
    accent === "indigo"
      ? "border-indigo-500/25 bg-indigo-500/[0.06] hover:bg-indigo-500/[0.12] text-indigo-200"
      : "border-blue-500/25 bg-blue-500/[0.06] hover:bg-blue-500/[0.12] text-blue-200";

  return (
    <button
      type="button"
      onClick={() => {
        triggerHaptic(8);
        onExpand();
      }}
      className={`w-full mt-2 px-3.5 py-2.5 rounded-xl border text-xs font-semibold flex items-center justify-between gap-2 transition active:scale-[0.99] cursor-pointer ${btnClass}`}
    >
      <span className="flex items-center gap-2 truncate">
        <Search className="w-3.5 h-3.5 shrink-0 opacity-80" />
        <span className="truncate">
          {query
            ? `Buscar "${query}" en todos los meses`
            : "Buscar con este filtro en todos los meses"}
        </span>
      </span>
      <ArrowRight className="w-3.5 h-3.5 shrink-0" />
    </button>
  );
}

export function LoadMoreAllMonthsButton({
  onLoadMore,
  isLoading,
  remainingCount,
}: {
  onLoadMore: () => void;
  isLoading: boolean;
  remainingCount: number;
}) {
  return (
    <button
      type="button"
      onClick={() => {
        triggerHaptic(8);
        onLoadMore();
      }}
      disabled={isLoading}
      className="w-full mt-2 py-2.5 px-4 rounded-xl bg-zinc-900/90 hover:bg-zinc-800/90 border border-white/[0.08] text-xs font-semibold text-zinc-200 transition active:scale-[0.99] disabled:opacity-50 cursor-pointer flex items-center justify-center gap-2"
    >
      {isLoading ? (
        <>
          <span className="w-3.5 h-3.5 rounded-full border-2 border-zinc-500 border-t-white animate-spin" />
          <span>Cargando más...</span>
        </>
      ) : (
        <span>
          Cargar más ({remainingCount}{" "}
          {remainingCount === 1 ? "restante" : "restantes"})
        </span>
      )}
    </button>
  );
}
