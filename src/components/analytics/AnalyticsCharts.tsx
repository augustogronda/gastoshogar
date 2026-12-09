"use client";

import React, { useMemo, useRef, useState } from "react";
import { CategoryIcon } from "../ui/icons";
import { triggerHaptic } from "@/lib/haptics";
import type { MonthlyTrendPoint } from "@/app/actions";

export const CATEGORY_CHART_PALETTE = [
  "#6366f1", // Indigo
  "#3b82f6", // Blue
  "#06b6d4", // Cyan
  "#10b981", // Emerald
  "#f59e0b", // Amber
  "#f43f5e", // Rose
  "#a855f7", // Purple
  "#ec4899", // Pink
  "#14b8a6", // Teal
  "#f97316", // Orange
  "#84cc16", // Lime
  "#64748b", // Slate
];

export interface DonutCategoryItem {
  name: string;
  amount: number;
  count: number;
  color?: string | null;
  deltaPct?: number | null;
}

interface CategoryDonutChartProps {
  categories: DonutCategoryItem[];
  totalSpent: number;
  selectedCategory: string | null;
  onSelectCategory?: (categoryName: string | null) => void;
  prevMonthShortLabel?: string;
}

function formatCompactAr(value: number): string {
  const abs = Math.abs(value);
  if (abs >= 1_000_000) {
    return `$${(value / 1_000_000).toFixed(1).replace(".", ",")}M`;
  }
  if (abs >= 10_000) {
    return `$${Math.round(value / 1_000)}k`;
  }
  return `$${Math.round(value).toLocaleString("es-AR")}`;
}

export function CategoryDonutChart({
  categories,
  totalSpent,
  selectedCategory,
  onSelectCategory,
  prevMonthShortLabel,
}: CategoryDonutChartProps) {
  const [hoveredName, setHoveredName] = useState<string | null>(null);

  const slices = useMemo(() => {
    if (totalSpent <= 0 || categories.length === 0) return [];
    const radius = 78;
    const circumference = 2 * Math.PI * radius;
    let cumulativeRatio = 0;

    return categories.map((cat, idx) => {
      const ratio = cat.amount / totalSpent;
      const pct = Math.round(ratio * 100);
      const color =
        cat.color && /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(cat.color)
          ? cat.color
          : CATEGORY_CHART_PALETTE[idx % CATEGORY_CHART_PALETTE.length];
      const strokeLength = Math.max(0, ratio * circumference);
      const dashOffset = -cumulativeRatio * circumference;
      cumulativeRatio += ratio;

      return {
        ...cat,
        color,
        ratio,
        pct,
        strokeLength,
        dashOffset,
        circumference,
      };
    });
  }, [categories, totalSpent]);

  const activeName = hoveredName ?? selectedCategory;
  const activeSlice = useMemo(
    () => slices.find((s) => s.name === activeName) ?? null,
    [slices, activeName]
  );

  if (slices.length === 0) {
    return (
      <div className="py-10 text-center text-xs text-zinc-400 italic">
        Sin gastos registrados para graficar categorías.
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 md:grid-cols-12 gap-5 items-center">
      {/* Gráfico Donut SVG */}
      <div className="md:col-span-5 flex flex-col items-center justify-center">
        <div className="relative w-52 h-52 sm:w-56 sm:h-56">
          <svg
            viewBox="0 0 200 200"
            className="w-full h-full -rotate-90 overflow-visible"
            role="img"
            aria-label="Distribución de gastos por categoría"
          >
            {/* Track base */}
            <circle
              cx="100"
              cy="100"
              r="78"
              fill="none"
              stroke="rgba(255,255,255,0.06)"
              strokeWidth="22"
            />
            {slices.map((slice) => {
              const isHighlighted = activeName === slice.name;
              const isDimmed = Boolean(activeName && activeName !== slice.name);
              const gap = slices.length > 1 ? 2.5 : 0;
              const visibleLen = Math.max(1, slice.strokeLength - gap);

              return (
                <circle
                  key={slice.name}
                  cx="100"
                  cy="100"
                  r="78"
                  fill="none"
                  stroke={slice.color}
                  strokeWidth={isHighlighted ? 26 : 22}
                  strokeDasharray={`${visibleLen} ${slice.circumference}`}
                  strokeDashoffset={slice.dashOffset}
                  strokeLinecap="butt"
                  className="transition-all duration-200 cursor-pointer"
                  style={{
                    opacity: isDimmed ? 0.28 : 1,
                    filter: isHighlighted ? `drop-shadow(0 0 10px ${slice.color}88)` : undefined,
                  }}
                  onMouseEnter={() => setHoveredName(slice.name)}
                  onMouseLeave={() => setHoveredName(null)}
                  onClick={() => {
                    triggerHaptic(8);
                    onSelectCategory?.(selectedCategory === slice.name ? null : slice.name);
                  }}
                />
              );
            })}
          </svg>

          {/* Centro del Donut */}
          <div className="absolute inset-0 flex flex-col items-center justify-center text-center px-6 pointer-events-none">
            {activeSlice ? (
              <>
                <span
                  className="text-[10px] font-bold uppercase tracking-wider truncate max-w-[120px]"
                  style={{ color: activeSlice.color }}
                >
                  {activeSlice.name}
                </span>
                <span className="text-lg font-extrabold text-white font-mono tabular-nums mt-0.5">
                  ${Math.round(activeSlice.amount).toLocaleString("es-AR")}
                </span>
                <span className="text-[11px] font-bold text-zinc-300 tabular-nums">
                  {activeSlice.pct}% · {activeSlice.count} {activeSlice.count === 1 ? "gasto" : "gastos"}
                </span>
                {activeSlice.deltaPct !== null &&
                  activeSlice.deltaPct !== undefined &&
                  activeSlice.deltaPct !== 0 && (
                    <span
                      className={`mt-1 inline-flex items-center px-1.5 py-0.5 rounded text-[9px] font-bold tabular-nums ${
                        activeSlice.deltaPct > 0
                          ? "bg-rose-500/20 text-rose-300"
                          : "bg-emerald-500/20 text-emerald-300"
                      }`}
                    >
                      {activeSlice.deltaPct > 0 ? "↑" : "↓"} {Math.abs(activeSlice.deltaPct)}%
                      {prevMonthShortLabel ? ` vs ${prevMonthShortLabel}` : ""}
                    </span>
                  )}
              </>
            ) : (
              <>
                <span className="text-[10px] font-bold uppercase tracking-wider text-zinc-400">
                  Total Mes
                </span>
                <span className="text-xl font-extrabold text-white font-mono tabular-nums mt-0.5">
                  ${Math.round(totalSpent).toLocaleString("es-AR")}
                </span>
                <span className="text-[11px] text-zinc-400 font-medium mt-0.5">
                  {slices.length} {slices.length === 1 ? "categoría" : "categorías"}
                </span>
              </>
            )}
          </div>
        </div>

        {selectedCategory && onSelectCategory && (
          <button
            type="button"
            onClick={() => onSelectCategory(null)}
            className="mt-2 text-[11px] font-semibold text-blue-300 hover:text-blue-200 underline underline-offset-2 cursor-pointer"
          >
            Quitar filtro ({selectedCategory})
          </button>
        )}
      </div>

      {/* Leyenda interactiva con variación vs mes anterior */}
      <div className="md:col-span-7 space-y-1.5 max-h-[280px] overflow-y-auto pr-1">
        {slices.map((slice) => {
          const isHighlighted = activeName === slice.name;
          const isSelected = selectedCategory === slice.name;
          return (
            <button
              key={slice.name}
              type="button"
              onMouseEnter={() => setHoveredName(slice.name)}
              onMouseLeave={() => setHoveredName(null)}
              onClick={() => {
                triggerHaptic(8);
                onSelectCategory?.(selectedCategory === slice.name ? null : slice.name);
              }}
              className={`w-full text-left rounded-xl px-3 py-2 transition-all duration-150 border flex items-center justify-between gap-2 cursor-pointer ${
                isSelected
                  ? "bg-white/[0.1] border-blue-400/50 shadow-sm"
                  : isHighlighted
                  ? "bg-white/[0.07] border-white/[0.14]"
                  : "bg-white/[0.02] border-transparent hover:bg-white/[0.05]"
              }`}
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <span
                  className="w-2.5 h-2.5 rounded-full shrink-0"
                  style={{
                    backgroundColor: slice.color,
                    boxShadow: isHighlighted ? `0 0 8px ${slice.color}` : undefined,
                  }}
                />
                <div className="w-6 h-6 rounded-lg bg-white/[0.06] border border-white/[0.08] flex items-center justify-center text-zinc-200 shrink-0">
                  <CategoryIcon name={slice.name} className="w-3.5 h-3.5" />
                </div>
                <span className="text-xs font-semibold text-white truncate">
                  {slice.name}
                </span>
                <span className="text-[10px] text-zinc-500 shrink-0 tabular-nums">
                  ({slice.count})
                </span>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                {slice.deltaPct !== null && slice.deltaPct !== undefined && slice.deltaPct !== 0 && (
                  <span
                    className={`hidden sm:inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-bold tabular-nums ${
                      slice.deltaPct > 0
                        ? "bg-rose-500/15 text-rose-300"
                        : "bg-emerald-500/15 text-emerald-300"
                    }`}
                    title={prevMonthShortLabel ? `vs ${prevMonthShortLabel}` : undefined}
                  >
                    {slice.deltaPct > 0 ? "↑" : "↓"} {Math.abs(slice.deltaPct)}%
                  </span>
                )}
                <span className="text-xs font-bold text-white font-mono tabular-nums">
                  ${Math.round(slice.amount).toLocaleString("es-AR")}
                </span>
                <span className="text-[11px] font-bold text-zinc-400 tabular-nums w-9 text-right">
                  {slice.pct}%
                </span>
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
}

interface SpendingPaceChartProps {
  expenses: Array<{ amount: number; date?: Date | string }>;
  year: number;
  month: number;
  totalBudget: number;
  accent?: "blue" | "purple";
}

export function SpendingPaceChart({
  expenses,
  year,
  month,
  totalBudget,
  accent = "blue",
}: SpendingPaceChartProps) {
  const [hoveredDay, setHoveredDay] = useState<number | null>(null);
  const svgRef = useRef<SVGSVGElement | null>(null);

  const daysInMonth = useMemo(() => new Date(year, month, 0).getDate(), [year, month]);

  const now = new Date();
  const isCurrentMonth = now.getFullYear() === year && now.getMonth() + 1 === month;
  const isFutureMonth =
    year > now.getFullYear() || (year === now.getFullYear() && month > now.getMonth() + 1);
  const activeLastDay = isFutureMonth
    ? 0
    : isCurrentMonth
    ? Math.min(daysInMonth, now.getDate())
    : daysInMonth;

  const dailySeries = useMemo(() => {
    const perDay = new Array<number>(daysInMonth + 1).fill(0);
    for (const exp of expenses) {
      let day = 1;
      if (exp.date) {
        const d = new Date(exp.date);
        if (!Number.isNaN(d.getTime())) {
          day = Math.min(daysInMonth, Math.max(1, d.getDate()));
        }
      }
      perDay[day] += exp.amount || 0;
    }

    const points: Array<{ day: number; daily: number; cumulative: number; ideal: number }> = [];
    let running = 0;
    for (let d = 1; d <= daysInMonth; d++) {
      running += perDay[d];
      points.push({
        day: d,
        daily: perDay[d],
        cumulative: running,
        ideal: totalBudget > 0 ? (totalBudget * d) / daysInMonth : 0,
      });
    }
    return points;
  }, [expenses, daysInMonth, totalBudget]);

  const maxY = useMemo(() => {
    const maxCum = dailySeries[dailySeries.length - 1]?.cumulative || 0;
    return Math.max(totalBudget, maxCum, 1) * 1.1;
  }, [dailySeries, totalBudget]);

  const width = 460;
  const height = 190;
  const padL = 44;
  const padR = 14;
  const padT = 16;
  const padB = 26;
  const chartW = width - padL - padR;
  const chartH = height - padT - padB;

  const xForDay = (day: number) =>
    padL + ((day - 1) / Math.max(1, daysInMonth - 1)) * chartW;
  const yForVal = (val: number) => padT + chartH - (val / maxY) * chartH;

  const plottedPoints = dailySeries.filter((p) => p.day <= Math.max(1, activeLastDay));
  const linePath = plottedPoints
    .map((p, idx) => `${idx === 0 ? "M" : "L"} ${xForDay(p.day).toFixed(1)} ${yForVal(p.cumulative).toFixed(1)}`)
    .join(" ");

  const areaPath =
    plottedPoints.length > 0
      ? `${linePath} L ${xForDay(plottedPoints[plottedPoints.length - 1].day).toFixed(1)} ${(
          padT + chartH
        ).toFixed(1)} L ${xForDay(plottedPoints[0].day).toFixed(1)} ${(padT + chartH).toFixed(1)} Z`
      : "";

  const idealLinePath =
    totalBudget > 0
      ? `M ${xForDay(1).toFixed(1)} ${yForVal(totalBudget / daysInMonth).toFixed(1)} L ${xForDay(
          daysInMonth
        ).toFixed(1)} ${yForVal(totalBudget).toFixed(1)}`
      : "";

  const strokeColor = accent === "purple" ? "#a855f7" : "#3b82f6";
  const gradId = `paceGrad-${accent}`;

  const activePoint =
    hoveredDay !== null
      ? dailySeries.find((p) => p.day === hoveredDay) ?? null
      : plottedPoints[plottedPoints.length - 1] ?? null;

  const isOverIdeal =
    activePoint && totalBudget > 0 ? activePoint.cumulative > activePoint.ideal * 1.05 : false;

  const updateDayFromClientX = (clientX: number) => {
    const svgEl = svgRef.current;
    if (!svgEl || plottedPoints.length === 0) return;
    const rect = svgEl.getBoundingClientRect();
    if (rect.width <= 0) return;
    const svgX = ((clientX - rect.left) / rect.width) * width;
    const clampedRatio = Math.max(0, Math.min(1, (svgX - padL) / Math.max(1, chartW)));
    const day = Math.round(1 + clampedRatio * Math.max(1, daysInMonth - 1));
    const clampedDay = Math.min(Math.max(1, activeLastDay), Math.max(1, day));
    setHoveredDay((prev) => {
      if (prev !== clampedDay) triggerHaptic(4);
      return clampedDay;
    });
  };

  return (
    <div className="space-y-2">
      {/* Cabecera de lectura dinámica */}
      <div className="flex items-center justify-between text-xs gap-2 min-h-[28px]">
        {activePoint ? (
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <span className="text-zinc-400 font-medium">
              Día <strong className="text-white font-mono">{activePoint.day}</strong>:
            </span>
            <span className="font-mono font-bold text-white tabular-nums">
              ${Math.round(activePoint.cumulative).toLocaleString("es-AR")}
            </span>
            {totalBudget > 0 && (
              <span
                className={`text-[11px] font-semibold tabular-nums ${
                  isOverIdeal ? "text-amber-300" : "text-emerald-300"
                }`}
              >
                {activePoint.cumulative <= activePoint.ideal
                  ? `↓ ${formatCompactAr(activePoint.ideal - activePoint.cumulative)} bajo ritmo`
                  : `↑ ${formatCompactAr(activePoint.cumulative - activePoint.ideal)} sobre ritmo`}
              </span>
            )}
          </div>
        ) : (
          <span className="text-zinc-400 text-xs">Sin datos diarios</span>
        )}
        <div className="flex items-center gap-3 text-[10px] text-zinc-400 shrink-0">
          <span className="flex items-center gap-1">
            <span className="w-2.5 h-0.5 rounded-full inline-block" style={{ backgroundColor: strokeColor }} />
            Real
          </span>
          {totalBudget > 0 && (
            <span className="flex items-center gap-1">
              <span className="w-2.5 h-0.5 border-t border-dashed border-zinc-400 inline-block" />
              Ideal
            </span>
          )}
        </div>
      </div>

      <svg
        ref={svgRef}
        viewBox={`0 0 ${width} ${height}`}
        className="w-full h-44 sm:h-48 overflow-visible select-none touch-none"
        onMouseLeave={() => setHoveredDay(null)}
        onPointerDown={(e) => updateDayFromClientX(e.clientX)}
        onPointerMove={(e) => {
          if (e.pointerType === "touch" || e.buttons > 0) {
            updateDayFromClientX(e.clientX);
          }
        }}
      >
        <defs>
          <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={strokeColor} stopOpacity="0.35" />
            <stop offset="100%" stopColor={strokeColor} stopOpacity="0.02" />
          </linearGradient>
        </defs>

        {/* Líneas guía horizontales */}
        {[0, 0.5, 1].map((frac) => {
          const val = maxY * frac;
          const y = yForVal(val);
          return (
            <g key={frac}>
              <line
                x1={padL}
                x2={width - padR}
                y1={y}
                y2={y}
                stroke="rgba(255,255,255,0.06)"
                strokeWidth="1"
              />
              <text
                x={padL - 6}
                y={y + 3}
                textAnchor="end"
                className="fill-zinc-500 text-[9px] font-mono"
              >
                {formatCompactAr(val)}
              </text>
            </g>
          );
        })}

        {/* Línea ideal de presupuesto */}
        {idealLinePath && (
          <path
            d={idealLinePath}
            fill="none"
            stroke="rgba(161,161,170,0.45)"
            strokeWidth="1.5"
            strokeDasharray="4 4"
          />
        )}

        {/* Área y curva real */}
        {areaPath && <path d={areaPath} fill={`url(#${gradId})`} />}
        {linePath && (
          <path
            d={linePath}
            fill="none"
            stroke={strokeColor}
            strokeWidth="2.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        )}

        {/* Punto activo / hover */}
        {activePoint && activePoint.day <= Math.max(1, activeLastDay) && (
          <g>
            <line
              x1={xForDay(activePoint.day)}
              x2={xForDay(activePoint.day)}
              y1={padT}
              y2={padT + chartH}
              stroke="rgba(255,255,255,0.18)"
              strokeDasharray="3 3"
            />
            <circle
              cx={xForDay(activePoint.day)}
              cy={yForVal(activePoint.cumulative)}
              r="4.5"
              fill={strokeColor}
              stroke="#07090e"
              strokeWidth="2"
            />
          </g>
        )}

        {/* Eje X */}
        {[1, 10, 20, daysInMonth].map((d) => (
          <text
            key={d}
            x={xForDay(d)}
            y={height - 6}
            textAnchor={d === 1 ? "start" : d === daysInMonth ? "end" : "middle"}
            className="fill-zinc-500 text-[9px] font-mono"
          >
            Día {d}
          </text>
        ))}

        {/* Zonas invisibles de hover por día */}
        {plottedPoints.map((p) => {
          const bandW = chartW / Math.max(1, daysInMonth);
          return (
            <rect
              key={p.day}
              x={xForDay(p.day) - bandW / 2}
              y={padT}
              width={bandW}
              height={chartH}
              fill="transparent"
              className="cursor-crosshair"
              onMouseEnter={() => setHoveredDay(p.day)}
            />
          );
        })}
      </svg>
    </div>
  );
}

interface MonthlyTrendBarChartProps {
  data: MonthlyTrendPoint[];
  accent?: "blue" | "purple";
}

export function MonthlyTrendBarChart({
  data,
  accent = "blue",
}: MonthlyTrendBarChartProps) {
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);
  const [selectedIdx, setSelectedIdx] = useState<number | null>(null);

  const maxVal = useMemo(() => {
    const peak = data.reduce((m, d) => Math.max(m, d.budget, d.spent), 0);
    return Math.max(peak, 1) * 1.12;
  }, [data]);

  const effectiveIdx = hoveredIdx ?? selectedIdx;
  const activePoint =
    effectiveIdx !== null ? data[effectiveIdx] ?? null : data[data.length - 1] ?? null;

  const hasAnyData = data.some((d) => d.budget > 0 || d.spent > 0);
  if (!hasAnyData) {
    return (
      <div className="py-10 text-center text-xs text-zinc-400 italic">
        Aún no hay suficientes meses registrados para mostrar tendencia.
      </div>
    );
  }

  const spentBarClass =
    accent === "purple"
      ? "from-purple-500 to-indigo-400"
      : "from-blue-500 to-cyan-400";

  return (
    <div className="space-y-3">
      {/* Detalle del mes seleccionado/hover */}
      {activePoint && (
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs bg-white/[0.03] border border-white/[0.06] rounded-xl px-3 py-2">
          <span className="font-bold text-white capitalize">
            {activePoint.shortLabel} {activePoint.year}
            {activePoint.isCurrent && (
              <span className="ml-1.5 text-[10px] font-semibold px-1.5 py-0.5 rounded bg-white/10 text-zinc-300">
                Actual
              </span>
            )}
          </span>
          <div className="flex items-center gap-3 font-mono tabular-nums text-[11px]">
            <span className="text-zinc-400">
              Base: <strong className="text-zinc-200">{formatCompactAr(activePoint.budget)}</strong>
            </span>
            <span className="text-zinc-400">
              Gastado:{" "}
              <strong
                className={
                  activePoint.budget > 0 && activePoint.spent > activePoint.budget
                    ? "text-rose-400"
                    : "text-white"
                }
              >
                {formatCompactAr(activePoint.spent)}
              </strong>
            </span>
            {activePoint.budget > 0 && (
              <span className="text-emerald-300 font-bold">
                Ahorro {Math.max(0, Math.round(((activePoint.budget - activePoint.spent) / activePoint.budget) * 100))}%
              </span>
            )}
          </div>
        </div>
      )}

      {/* Barras agrupadas */}
      <div className="grid grid-cols-6 gap-2 sm:gap-3 items-end h-40 pt-3 px-1">
        {data.map((point, idx) => {
          const budgetH = Math.max(point.budget > 0 ? 6 : 2, Math.round((point.budget / maxVal) * 100));
          const spentH = Math.max(point.spent > 0 ? 6 : 2, Math.round((point.spent / maxVal) * 100));
          const isOver = point.budget > 0 && point.spent > point.budget;
          const isActive = effectiveIdx === idx || (effectiveIdx === null && point.isCurrent);

          return (
            <button
              key={`${point.year}-${point.month}`}
              type="button"
              className="flex flex-col items-center h-full justify-end gap-1.5 cursor-pointer group focus:outline-none"
              onMouseEnter={() => setHoveredIdx(idx)}
              onMouseLeave={() => setHoveredIdx(null)}
              onClick={() => {
                triggerHaptic(8);
                setSelectedIdx((prev) => (prev === idx ? null : idx));
              }}
            >
              <div className="w-full flex items-end justify-center gap-1 h-full">
                {/* Barra Presupuesto/Base */}
                <div
                  className={`w-3 sm:w-4 rounded-t-md transition-all duration-300 ${
                    isActive ? "bg-white/25" : "bg-white/10 group-hover:bg-white/20"
                  }`}
                  style={{ height: `${budgetH}%` }}
                  title={`Base: $${point.budget.toLocaleString("es-AR")}`}
                />
                {/* Barra Gastado */}
                <div
                  className={`w-3 sm:w-4 rounded-t-md bg-gradient-to-t transition-all duration-300 ${
                    isOver ? "from-rose-600 to-rose-400" : spentBarClass
                  } ${isActive ? "opacity-100 shadow-lg" : "opacity-75 group-hover:opacity-100"}`}
                  style={{ height: `${spentH}%` }}
                  title={`Gastado: $${point.spent.toLocaleString("es-AR")}`}
                />
              </div>
              <span
                className={`text-[10px] font-mono capitalize transition ${
                  isActive ? "text-white font-bold" : "text-zinc-500"
                }`}
              >
                {point.shortLabel}
              </span>
            </button>
          );
        })}
      </div>

      {/* Leyenda */}
      <div className="flex items-center justify-end gap-4 text-[10px] text-zinc-400 pt-1">
        <span className="flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 rounded-sm bg-white/20 inline-block" />
          Presupuesto
        </span>
        <span className="flex items-center gap-1.5">
          <span
            className={`w-2.5 h-2.5 rounded-sm bg-gradient-to-t ${spentBarClass} inline-block`}
          />
          Gastado
        </span>
      </div>
    </div>
  );
}
