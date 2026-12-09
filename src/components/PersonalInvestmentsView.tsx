"use client";

import React, { useState, useEffect } from "react";
import {
  TrendingUp,
  Plus,
  Trash2,
  Edit3,
  PiggyBank,
  ArrowUpRight,
  ArrowDownRight,
  RefreshCw,
  PieChart,
  Check,
  Building2,
  Target,
  Sparkles,
  Settings2,
  MoveRight,
  ChevronRight,
  ArrowUpDown,
} from "lucide-react";
import { PersonalInvestmentModal } from "./PersonalInvestmentModal";
import { InvestmentDetailModal } from "./InvestmentDetailModal";
import { PocketManagerModal } from "./PocketManagerModal";
import { SetTargetModal } from "./SetTargetModal";
import { PocketPriorityModal } from "./PocketPriorityModal";
import { FormattedNumberInput } from "./ui/FormattedNumberInput";
import { formatNumberToAr, parseArNumber } from "@/lib/number-format";
import {
  deletePersonalInvestmentAction,
  deleteSharedInvestmentAction,
  refreshPersonalInvestmentsAction,
  refreshSharedInvestmentsAction,
  savePersonalInvestmentAction,
  saveSharedInvestmentAction,
  fetchFciQuoteAction,
} from "@/app/actions";
import {
  HydratedInvestment,
  PortfolioSummary,
  CafciFundQuote,
} from "@/lib/investments-service";
import {
  InvestmentPocket,
  DEFAULT_POCKETS,
  FALLBACK_POCKET,
  POCKET_COLOR_MAP,
  extractPocketFromNotes,
  injectPocketIntoNotes,
  injectMasterPocketsData,
  resolveAllPockets,
} from "@/lib/investment-pockets";
import { triggerHaptic } from "@/lib/haptics";
import { InvestmentEvolutionChart } from "./InvestmentEvolutionChart";

interface PersonalInvestmentsViewProps {
  userId?: string;
  householdId?: string;
  userName?: string;
  title?: string;
  investments: HydratedInvestment[];
  summary?: PortfolioSummary | null;
}

const TYPE_COLORS: Record<
  string,
  { bg: string; text: string; border: string; label: string }
> = {
  CEDEAR: {
    bg: "bg-indigo-500/20",
    text: "text-indigo-300",
    border: "border-indigo-500/30",
    label: "CEDEAR",
  },
  ACCION: {
    bg: "bg-blue-500/20",
    text: "text-blue-300",
    border: "border-blue-500/30",
    label: "Acción",
  },
  FCI: {
    bg: "bg-emerald-500/20",
    text: "text-emerald-300",
    border: "border-emerald-500/30",
    label: "FCI",
  },
  BONO: {
    bg: "bg-purple-500/20",
    text: "text-purple-300",
    border: "border-purple-500/30",
    label: "Bono",
  },
  ON: {
    bg: "bg-cyan-500/20",
    text: "text-cyan-300",
    border: "border-cyan-500/30",
    label: "ON",
  },
  PLAZO_FIJO: {
    bg: "bg-teal-500/20",
    text: "text-teal-300",
    border: "border-teal-500/30",
    label: "Plazo Fijo",
  },
  CRYPTO: {
    bg: "bg-amber-500/20",
    text: "text-amber-300",
    border: "border-amber-500/30",
    label: "Cripto",
  },
  OTRO: {
    bg: "bg-zinc-500/20",
    text: "text-zinc-300",
    border: "border-zinc-500/30",
    label: "Otro",
  },
};

export function PersonalInvestmentsView({
  userId,
  householdId,
  title,
  investments: initialInvestments,
  summary: initialSummary,
}: PersonalInvestmentsViewProps) {
  const [investments, setInvestments] = useState<HydratedInvestment[]>(
    initialInvestments || []
  );
  const [summary, setSummary] = useState<PortfolioSummary | null>(
    initialSummary || null
  );
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [defaultModalAssetType, setDefaultModalAssetType] =
    useState<string>("CEDEAR");
  const [editingInvestment, setEditingInvestment] =
    useState<HydratedInvestment | null>(null);
  const [detailInvestmentId, setDetailInvestmentId] = useState<string | null>(null);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  // Estado para Bolsas de Dinero / Pockets
  const [customPockets, setCustomPockets] = useState<InvestmentPocket[]>([]);
  const [selectedPocketId, setSelectedPocketId] = useState<string | "ALL">("ALL");
  const [isPocketModalOpen, setIsPocketModalOpen] = useState(false);
  const [pocketToEdit, setPocketToEdit] = useState<InvestmentPocket | null>(null);

  // Estado para modal dedicado a fijar objetivo/meta
  const [isSetTargetModalOpen, setIsSetTargetModalOpen] = useState(false);
  const [pocketForTarget, setPocketForTarget] = useState<InvestmentPocket | null>(null);

  // Estado para modal de reordenar y ajustar prioridades
  const [isPriorityModalOpen, setIsPriorityModalOpen] = useState(false);

  // Estado para edición rápida inline de cualquier activo
  const [quickEditId, setQuickEditId] = useState<string | null>(null);
  const [quickValuationMode, setQuickValuationMode] = useState<"total" | "units">(
    "total"
  );
  const [quickQuantity, setQuickQuantity] = useState<string>("");
  const [quickManualPrice, setQuickManualPrice] = useState<string>("");
  const [quickBuyPrice, setQuickBuyPrice] = useState<string>("");
  const [quickNotes, setQuickNotes] = useState<string>("");
  const [quickPocketId, setQuickPocketId] = useState<string>("inversiones");
  const [quickFciQuote, setQuickFciQuote] = useState<
    (CafciFundQuote & { recommendedVcp?: number }) | null
  >(null);
  const [isLoadingQuickFci, setIsLoadingQuickFci] = useState(false);
  const [isSavingQuick, setIsSavingQuick] = useState(false);

  // Cargar bolsas personalizadas guardadas localmente
  useEffect(() => {
    try {
      const stored = localStorage.getItem("gastoshogar_shared_pockets");
      if (stored) {
        const parsed = JSON.parse(stored);
        if (Array.isArray(parsed) && parsed.length > 0) {
          setCustomPockets(parsed);
        }
      }
    } catch (e) {
      console.warn("No se pudieron cargar bolsas personalizadas:", e);
    }
  }, []);

  React.useEffect(() => {
    setInvestments(initialInvestments || []);
    setSummary(initialSummary || null);
  }, [initialInvestments, initialSummary]);

  // Auto-actualizar valor de cuotaparte de FCIs abiertos al entrar a Inversiones (caché de 1 día en localStorage)
  useEffect(() => {
    const scopeKey = householdId
      ? `shared_${householdId}`
      : userId
      ? `personal_${userId}`
      : null;
    if (!scopeKey) return;

    const hasTrackableFci = (initialInvestments || []).some(
      (inv) =>
        (inv.assetType === "FCI" || inv.ticker.startsWith("FCI-")) &&
        inv.quantity > 0 &&
        inv.quantity !== 1
    );
    if (!hasTrackableFci) return;

    const ONE_DAY_MS = 24 * 60 * 60 * 1000;
    const storageKey = `gastoshogar_fci_daily_sync_${scopeKey}`;
    try {
      const raw = localStorage.getItem(storageKey);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed?.timestamp && Date.now() - parsed.timestamp < ONE_DAY_MS) {
          return; // Ya actualizado dentro de las últimas 24 horas
        }
      }
    } catch {}

    let cancelled = false;
    (async () => {
      try {
        const res = householdId
          ? await refreshSharedInvestmentsAction(householdId)
          : userId
          ? await refreshPersonalInvestmentsAction(userId)
          : null;
        if (!cancelled && res) {
          setInvestments(res.investments);
          setSummary(res.summary);
          try {
            localStorage.setItem(storageKey, JSON.stringify({ timestamp: Date.now() }));
          } catch {}
        }
      } catch (err) {
        console.warn("Error en actualización diaria automática de FCI:", err);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [householdId, userId]);

  // Lista consolidada de bolsas disponibles (Predeterminadas + Guardadas + Vivas en BD)
  const availablePockets = resolveAllPockets(investments, customPockets);

  // Si abrimos desde un dispositivo nuevo (ej: PC) donde localStorage está vacío,
  // pero la BD ya trajo metas u orden personalizado, sincronizar en el localStorage del nuevo dispositivo
  useEffect(() => {
    if (customPockets.length === 0 && availablePockets.length > 0) {
      const hasSyncedCustomization = availablePockets.some(
        (p) =>
          typeof p.targetAmountArs === "number" ||
          typeof p.priority === "number" ||
          !DEFAULT_POCKETS.some((dp) => dp.id === p.id)
      );
      if (hasSyncedCustomization) {
        setCustomPockets(availablePockets);
        try {
          localStorage.setItem(
            "gastoshogar_shared_pockets",
            JSON.stringify(availablePockets)
          );
        } catch (e) {}
      }
    }
  }, [availablePockets, customPockets.length]);

  /**
   * Sincroniza la lista maestra de bolsas con el servidor guardando el payload en la primera inversión
   */
  const syncPocketsToDatabase = async (nextAllPockets: InvestmentPocket[]) => {
    if (investments.length === 0) return;

    const primaryInv = investments[0];
    const { cleanNotes: primaryCleanNotes, pocket: primaryPocket } =
      extractPocketFromNotes(primaryInv.notes, nextAllPockets);

    let newPrimaryNotes = injectPocketIntoNotes(primaryCleanNotes || null, primaryPocket);
    newPrimaryNotes = injectMasterPocketsData(newPrimaryNotes, nextAllPockets);

    setInvestments((prev) =>
      prev.map((item) =>
        item.id === primaryInv.id ? { ...item, notes: newPrimaryNotes } : item
      )
    );

    try {
      const payload = {
        id: primaryInv.id,
        ticker: primaryInv.ticker,
        name: primaryInv.name,
        assetType: primaryInv.assetType,
        quantity: primaryInv.quantity,
        buyPrice: primaryInv.buyPrice,
        currency: primaryInv.currency,
        manualPrice: primaryInv.manualPrice,
        notes: newPrimaryNotes,
      };
      if (householdId) {
        await saveSharedInvestmentAction({ ...payload, householdId });
      } else if (userId) {
        await savePersonalInvestmentAction({ ...payload, userId });
      }
    } catch (e) {
      console.error("Error sincronizando bolsas maestras con servidor:", e);
    }
  };

  const handleSavePocket = async (newPocket: InvestmentPocket) => {
    const updatedList = availablePockets.map((p) =>
      p.id === newPocket.id ? newPocket : p
    );
    if (!updatedList.some((p) => p.id === newPocket.id)) {
      updatedList.push(newPocket);
    }

    setCustomPockets(updatedList);
    try {
      localStorage.setItem("gastoshogar_shared_pockets", JSON.stringify(updatedList));
    } catch (e) {}
    setSelectedPocketId(newPocket.id);

    await syncPocketsToDatabase(updatedList);
  };

  const handleDeletePocket = async (pocketId: string) => {
    const next = availablePockets.filter((p) => p.id !== pocketId);
    setCustomPockets(next);
    try {
      localStorage.setItem("gastoshogar_shared_pockets", JSON.stringify(next));
    } catch (e) {}
    if (selectedPocketId === pocketId) {
      setSelectedPocketId("ALL");
    }
    await syncPocketsToDatabase(next);
  };

  const handleSaveTarget = async (pocketId: string, targetAmountArs?: number) => {
    const existing =
      availablePockets.find((p) => p.id === pocketId) || FALLBACK_POCKET;
    const updatedPocket: InvestmentPocket = {
      ...existing,
      targetAmountArs,
    };

    const nextPockets = availablePockets.map((p) =>
      p.id === pocketId ? updatedPocket : p
    );
    if (!nextPockets.some((p) => p.id === pocketId)) {
      nextPockets.push(updatedPocket);
    }

    setCustomPockets(nextPockets);
    try {
      localStorage.setItem("gastoshogar_shared_pockets", JSON.stringify(nextPockets));
    } catch (e) {}

    // 1. Sincronizar en la inversión específica asignada a esta bolsa (si existe)
    const pInvs = investments.filter(
      (inv) =>
        extractPocketFromNotes(inv.notes, nextPockets).pocket.id === pocketId
    );

    if (pInvs.length > 0) {
      const firstInv = pInvs[0];
      const { cleanNotes } = extractPocketFromNotes(firstInv.notes, nextPockets);
      let newNotes = injectPocketIntoNotes(cleanNotes || null, updatedPocket);
      if (investments[0] && investments[0].id === firstInv.id) {
        newNotes = injectMasterPocketsData(newNotes, nextPockets);
      }

      setInvestments((prev) =>
        prev.map((item) =>
          item.id === firstInv.id ? { ...item, notes: newNotes } : item
        )
      );

      try {
        const payload = {
          id: firstInv.id,
          ticker: firstInv.ticker,
          name: firstInv.name,
          assetType: firstInv.assetType,
          quantity: firstInv.quantity,
          buyPrice: firstInv.buyPrice,
          currency: firstInv.currency,
          manualPrice: firstInv.manualPrice,
          notes: newNotes,
        };
        if (householdId) {
          await saveSharedInvestmentAction({ ...payload, householdId });
        } else if (userId) {
          await savePersonalInvestmentAction({ ...payload, userId });
        }
      } catch (e) {
        console.error("Error sincronizando objetivo:", e);
      }
    }

    // 2. Sincronizar siempre el payload maestro en investments[0]
    if (investments.length > 0 && (!pInvs.length || pInvs[0].id !== investments[0].id)) {
      await syncPocketsToDatabase(nextPockets);
    }
  };

  const handleSaveOrder = async (orderedPockets: InvestmentPocket[]) => {
    // 1. Actualizar estado local
    setCustomPockets(orderedPockets);
    try {
      localStorage.setItem("gastoshogar_shared_pockets", JSON.stringify(orderedPockets));
    } catch (e) {}

    // 2. Sincronizar en DB para persistencia compartida
    await syncPocketsToDatabase(orderedPockets);

    // 3. Actualizar notas de la primera inversión de cada bolsa
    for (const pocket of orderedPockets) {
      const pInvs = investments.filter(
        (inv) =>
          extractPocketFromNotes(inv.notes, orderedPockets).pocket.id === pocket.id
      );
      if (pInvs.length > 0 && pInvs[0].id !== investments[0]?.id) {
        const firstInv = pInvs[0];
        const { cleanNotes } = extractPocketFromNotes(firstInv.notes, orderedPockets);
        const newNotes = injectPocketIntoNotes(cleanNotes || null, pocket);

        setInvestments((prev) =>
          prev.map((item) =>
            item.id === firstInv.id ? { ...item, notes: newNotes } : item
          )
        );

        try {
          const payload = {
            id: firstInv.id,
            ticker: firstInv.ticker,
            name: firstInv.name,
            assetType: firstInv.assetType,
            quantity: firstInv.quantity,
            buyPrice: firstInv.buyPrice,
            currency: firstInv.currency,
            manualPrice: firstInv.manualPrice,
            notes: newNotes,
          };
          if (householdId) {
            saveSharedInvestmentAction({ ...payload, householdId });
          } else if (userId) {
            savePersonalInvestmentAction({ ...payload, userId });
          }
        } catch (e) {
          console.error("Error sincronizando prioridad de bolsa:", e);
        }
      }
    }
  };

  const handleRefresh = async () => {
    setIsRefreshing(true);
    try {
      const scopeKey = householdId
        ? `shared_${householdId}`
        : userId
        ? `personal_${userId}`
        : null;
      if (householdId) {
        const res = await refreshSharedInvestmentsAction(householdId);
        setInvestments(res.investments);
        setSummary(res.summary);
      } else if (userId) {
        const res = await refreshPersonalInvestmentsAction(userId);
        setInvestments(res.investments);
        setSummary(res.summary);
      }
      if (scopeKey) {
        try {
          localStorage.setItem(
            `gastoshogar_fci_daily_sync_${scopeKey}`,
            JSON.stringify({ timestamp: Date.now() })
          );
        } catch {}
      }
    } catch (err) {
      console.error("Error refreshing investments:", err);
    } finally {
      setIsRefreshing(false);
    }
  };

  const handleOpenQuickEdit = (inv: HydratedInvestment) => {
    triggerHaptic(6);
    if (quickEditId === inv.id) {
      setQuickEditId(null);
      return;
    }
    const isDirect =
      (inv.assetType === "FCI" ||
        inv.assetType === "PLAZO_FIJO" ||
        inv.assetType === "ON" ||
        inv.assetType === "OTRO") &&
      inv.quantity === 1;

    const { pocket, cleanNotes } = extractPocketFromNotes(inv.notes, availablePockets);

    setQuickEditId(inv.id);
    setQuickValuationMode(isDirect ? "total" : "units");
    setQuickQuantity(formatNumberToAr(inv.quantity, { maxDecimals: 6 }));
    setQuickManualPrice(
      inv.manualPrice
        ? formatNumberToAr(inv.manualPrice, { maxDecimals: 6 })
        : formatNumberToAr(inv.currentPrice, { maxDecimals: 6 })
    );
    setQuickBuyPrice(
      inv.buyPrice ? formatNumberToAr(inv.buyPrice, { maxDecimals: 6 }) : ""
    );
    setQuickNotes(cleanNotes);
    setQuickPocketId(pocket.id);
    setQuickFciQuote(null);
  };

  const handleFetchQuickFciQuote = async (inv: HydratedInvestment) => {
    triggerHaptic(8);
    setIsLoadingQuickFci(true);
    try {
      const currentAmount =
        parseArNumber(quickManualPrice) ||
        inv.manualPrice ||
        inv.totalValuationArs ||
        0;
      let quote = inv.name
        ? await fetchFciQuoteAction(inv.name, currentAmount, true)
        : null;
      if (!quote && inv.ticker) {
        quote = await fetchFciQuoteAction(inv.ticker, currentAmount, true);
      }
      if (quote) {
        setQuickFciQuote(quote);
        const vcp = quote.recommendedVcp || quote.vcpUnit;
        if (vcp > 0) {
          // Si el usuario tenía saldo directo (quantity = 1 o modo total),
          // convertir automáticamente los pesos ingresados a cuotapartes exactas
          if (quickValuationMode === "total" || inv.quantity === 1) {
            const deposit = currentAmount > 0 ? currentAmount : (inv.totalValuationArs || 0);
            if (deposit > 0) {
              const calcQty = formatNumberToAr(deposit / vcp, { maxDecimals: 4 });
              const formattedVcp = formatNumberToAr(vcp, { maxDecimals: 6 });
              setQuickQuantity(calcQty);
              setQuickManualPrice(formattedVcp);
              if (!quickBuyPrice) setQuickBuyPrice(formattedVcp);
              setQuickValuationMode("units");
            } else {
              setQuickValuationMode("units");
              setQuickManualPrice(formatNumberToAr(vcp, { maxDecimals: 6 }));
            }
          } else {
            setQuickManualPrice(formatNumberToAr(vcp, { maxDecimals: 6 }));
          }
        }
      } else {
        alert(
          "No se encontró cotización automática en CAFCI para ese nombre. Podés editar el nombre del fondo con el buscador (botón lápiz)."
        );
      }
    } catch (err) {
      console.error("Error fetching quick FCI quote:", err);
    } finally {
      setIsLoadingQuickFci(false);
    }
  };

  const handleSaveQuickEdit = async (inv: HydratedInvestment) => {
    const isDirectBalance =
      (inv.assetType === "FCI" ||
        inv.assetType === "PLAZO_FIJO" ||
        inv.assetType === "ON" ||
        inv.assetType === "OTRO") &&
      quickValuationMode === "total";

    const newQty = isDirectBalance
      ? 1
      : parseArNumber(quickQuantity) || inv.quantity;
    const newManual = quickManualPrice
      ? parseArNumber(quickManualPrice)
      : null;
    const newBuy = quickBuyPrice
      ? parseArNumber(quickBuyPrice)
      : null;

    setIsSavingQuick(true);

    const isManualAsset =
      inv.assetType === "FCI" ||
      inv.assetType === "PLAZO_FIJO" ||
      inv.assetType === "ON" ||
      inv.assetType === "OTRO" ||
      !inv.hasLiveQuote;

    const selPocket =
      availablePockets.find((p) => p.id === quickPocketId) || FALLBACK_POCKET;
    const finalNotes = injectPocketIntoNotes(quickNotes.trim() || null, selPocket);

    const payload = {
      id: inv.id,
      ticker: inv.ticker,
      name: inv.name,
      assetType: inv.assetType,
      quantity: newQty,
      buyPrice: newBuy,
      currency: inv.currency,
      manualPrice: isManualAsset ? newManual : inv.manualPrice,
      notes: finalNotes || null,
    };

    // Actualización optimista inmediata en pantalla (0ms)
    const effectivePrice = isManualAsset ? (newManual ?? inv.currentPrice) : inv.currentPrice;
    const optimisticValuationArs = inv.currency === "USD"
      ? newQty * effectivePrice * (summary?.rates?.mep || 1530)
      : newQty * effectivePrice;
    const optimisticCostArs = newBuy
      ? (inv.currency === "USD" ? newQty * newBuy * (summary?.rates?.mep || 1530) : newQty * newBuy)
      : 0;

    setInvestments((prev) =>
      prev.map((item) =>
        item.id === inv.id
          ? {
              ...item,
              quantity: newQty,
              buyPrice: newBuy,
              manualPrice: isManualAsset ? newManual : item.manualPrice,
              currentPrice: effectivePrice,
              totalValuationArs: optimisticValuationArs,
              totalValuationUsd: (summary?.rates?.mep || 1530) > 0 ? optimisticValuationArs / (summary?.rates?.mep || 1530) : 0,
              totalCostArs: optimisticCostArs,
              notes: finalNotes || null,
            }
          : item
      )
    );

    triggerHaptic("success");
    setQuickEditId(null);

    // Conciliación asíncrona en segundo plano
    try {
      if (householdId) {
        await saveSharedInvestmentAction({ ...payload, householdId });
      } else if (userId) {
        await savePersonalInvestmentAction({ ...payload, userId });
      }
      handleRefresh().catch(() => {});
    } catch (err) {
      alert(err instanceof Error ? err.message : "Error al actualizar");
      handleRefresh().catch(() => {});
    } finally {
      setIsSavingQuick(false);
    }
  };

  const handleMoveInvestmentToPocket = async (
    inv: HydratedInvestment,
    targetPocket: InvestmentPocket
  ) => {
    triggerHaptic(8);
    const { cleanNotes } = extractPocketFromNotes(inv.notes, availablePockets);
    const newNotes = injectPocketIntoNotes(cleanNotes || null, targetPocket);

    // Actualización optimista inmediata
    setInvestments((prev) =>
      prev.map((item) => (item.id === inv.id ? { ...item, notes: newNotes } : item))
    );

    const payload = {
      id: inv.id,
      ticker: inv.ticker,
      name: inv.name,
      assetType: inv.assetType,
      quantity: inv.quantity,
      buyPrice: inv.buyPrice,
      currency: inv.currency,
      manualPrice: inv.manualPrice,
      notes: newNotes,
    };

    try {
      if (householdId) {
        await saveSharedInvestmentAction({ ...payload, householdId });
      } else if (userId) {
        await savePersonalInvestmentAction({ ...payload, userId });
      }
    } catch (err) {
      console.error("Error al mover inversión a otra bolsa:", err);
      handleRefresh().catch(() => {});
    }
  };

  const handleDelete = async (id: string, name: string) => {
    if (confirm(`¿Eliminar ${name} del portafolio?`)) {
      setDeletingId(id);
      try {
        if (householdId) {
          await deleteSharedInvestmentAction(id);
        } else {
          await deletePersonalInvestmentAction(id);
        }
        setInvestments((prev) => prev.filter((i) => i.id !== id));
        handleRefresh();
      } catch (err) {
        alert(err instanceof Error ? err.message : "Error al eliminar");
      } finally {
        setDeletingId(null);
      }
    }
  };

  const totalValuationArs = summary?.totalValuationArs ?? 0;
  const totalValuationUsd = summary?.totalValuationUsd ?? 0;
  const totalGainLossArs = summary?.totalGainLossArs ?? 0;
  const totalGainLossPct = summary?.totalGainLossPct ?? 0;
  const mepRate = summary?.rates?.mep ?? 1530;

  // Filtrado por Bolsa seleccionada
  const activePocket =
    selectedPocketId === "ALL"
      ? null
      : availablePockets.find((p) => p.id === selectedPocketId) || null;

  const displayedInvestments = activePocket
    ? investments.filter(
        (inv) =>
          extractPocketFromNotes(inv.notes, availablePockets).pocket.id ===
          activePocket.id
      )
    : investments;

  // Cálculos específicos para la bolsa activa
  const pocketValuationArs = displayedInvestments.reduce(
    (acc, i) => acc + (i.totalValuationArs || 0),
    0
  );
  const pocketValuationUsd = mepRate > 0 ? pocketValuationArs / mepRate : 0;
  const pocketCostArs = displayedInvestments.reduce(
    (acc, i) => acc + (i.totalCostArs || 0),
    0
  );
  const pocketHasCost = displayedInvestments.some(
    (i) => typeof i.buyPrice === "number" && i.buyPrice > 0
  );
  const pocketGainArs = pocketHasCost ? pocketValuationArs - pocketCostArs : 0;
  const pocketGainPct =
    pocketHasCost && pocketCostArs > 0 ? (pocketGainArs / pocketCostArs) * 100 : 0;

  const targetProgress =
    activePocket && activePocket.targetAmountArs
      ? Math.min(100, (pocketValuationArs / activePocket.targetAmountArs) * 100)
      : null;

  const activeColorStyle = activePocket
    ? POCKET_COLOR_MAP[activePocket.color] || POCKET_COLOR_MAP.indigo
    : POCKET_COLOR_MAP.indigo;

  return (
    <div className="space-y-3.5 animate-fade-in">
      {/* SELECTOR DE BOLSAS DE DINERO (Pills estilo iOS en mobile, wrap en desktop) */}
      <div className="flex sm:flex-wrap items-center gap-1.5 overflow-x-auto sm:overflow-visible pb-1 scrollbar-none">
        <button
          type="button"
          onClick={() => {
            triggerHaptic(6);
            setSelectedPocketId("ALL");
          }}
          className={`py-2 px-3 rounded-2xl text-xs font-bold shrink-0 transition flex items-center gap-1.5 active:scale-95 border ${
            selectedPocketId === "ALL"
              ? "bg-gradient-to-r from-indigo-600 to-blue-600 text-white shadow-md shadow-indigo-600/25 border-indigo-400/40"
              : "bg-zinc-900/80 hover:bg-zinc-800 text-zinc-400 border-white/[0.08]"
          }`}
        >
          <span>✨</span>
          <span>Todas ({investments.length})</span>
        </button>

        {availablePockets.map((pocket) => {
          const isSel = selectedPocketId === pocket.id;
          const pColor = POCKET_COLOR_MAP[pocket.color] || POCKET_COLOR_MAP.indigo;
          const count = investments.filter(
            (inv) =>
              extractPocketFromNotes(inv.notes, availablePockets).pocket.id ===
              pocket.id
          ).length;

          return (
            <button
              key={pocket.id}
              type="button"
              onClick={() => {
                triggerHaptic(6);
                setSelectedPocketId(pocket.id);
              }}
              className={`py-2 px-3 rounded-2xl text-xs font-bold shrink-0 transition flex items-center gap-1.5 active:scale-95 border ${
                isSel
                  ? `${pColor.tabActive} border-white/20 shadow-md`
                  : "bg-zinc-900/80 hover:bg-zinc-800 text-zinc-300 border-white/[0.08]"
              }`}
            >
              <span>{pocket.icon}</span>
              <span>{pocket.name}</span>
              {count > 0 && (
                <span
                  className={`text-[10px] px-1.5 py-0.2 rounded-full font-mono ${
                    isSel ? "bg-black/25 text-white" : "bg-white/[0.08] text-zinc-400"
                  }`}
                >
                  {count}
                </span>
              )}
            </button>
          );
        })}

        <button
          type="button"
          onClick={() => {
            triggerHaptic(8);
            setPocketToEdit(null);
            setIsPocketModalOpen(true);
          }}
          className="py-2 px-3 rounded-2xl text-xs font-bold shrink-0 transition flex items-center gap-1 bg-white/[0.04] hover:bg-white/[0.08] text-indigo-300 border border-dashed border-indigo-400/30 active:scale-95"
          title="Crear nueva bolsa de dinero"
        >
          <Plus className="w-3.5 h-3.5 stroke-[2.5]" />
          <span>Nueva Bolsa</span>
        </button>
      </div>

      {/* TARJETA PRINCIPAL (Consolidado General o Bolsa Específica) */}
      <section className="super-card rounded-3xl p-4 sm:p-5 relative overflow-hidden">
        {/* Cabecera de la Tarjeta */}
        <div className="flex items-center justify-between gap-2 mb-2">
          <span className="text-[11px] font-bold text-zinc-300 uppercase tracking-wider flex items-center gap-1.5 truncate">
            {activePocket ? (
              <>
                <span className="text-base">{activePocket.icon}</span>
                <span className="truncate text-white font-extrabold">
                  {activePocket.name} ({displayedInvestments.length})
                </span>
              </>
            ) : (
              <>
                <TrendingUp className="w-4 h-4 text-emerald-400 shrink-0" />
                <span className="truncate">
                  {title || (householdId ? "Portafolio Hogar" : "Mi Portafolio")} (
                  {investments.length})
                </span>
              </>
            )}
          </span>
          <div className="flex items-center gap-1.5 shrink-0">
            {activePocket && (
              <button
                type="button"
                onClick={() => {
                  triggerHaptic(6);
                  setPocketToEdit(activePocket);
                  setIsPocketModalOpen(true);
                }}
                className="p-1.5 rounded-full bg-white/[0.05] hover:bg-white/[0.1] text-zinc-300 active:scale-90 transition"
                title="Editar bolsa y meta"
              >
                <Settings2 className="w-3.5 h-3.5" />
              </button>
            )}

            <span className="text-[10px] px-2 py-0.5 rounded-full bg-white/[0.08] text-zinc-300 font-mono font-bold border border-white/[0.1]">
              MEP ${Math.round(mepRate).toLocaleString("es-AR")}
            </span>
            <button
              type="button"
              onClick={handleRefresh}
              disabled={isRefreshing}
              className="p-1.5 rounded-full bg-white/[0.05] hover:bg-white/[0.1] text-zinc-300 active:scale-90 transition disabled:opacity-50"
              title="Actualizar cotizaciones"
            >
              <RefreshCw
                className={`w-3.5 h-3.5 ${
                  isRefreshing ? "animate-spin text-emerald-400" : ""
                }`}
              />
            </button>
          </div>
        </div>

        {/* Valuación (Global o de la Bolsa) */}
        <div className="mt-1">
          <span className="text-[11px] font-medium text-zinc-400 block mb-0.5">
            {activePocket
              ? `Acumulado en ${activePocket.name}`
              : "Valuación Total Estimada"}
          </span>
          <div className="flex items-baseline gap-2 flex-wrap">
            <span className="text-2xl sm:text-3xl font-extrabold text-white tracking-tight font-mono tabular-nums">
              $
              {Math.round(
                activePocket ? pocketValuationArs : totalValuationArs
              ).toLocaleString("es-AR")}
            </span>
            <span className="text-xs sm:text-sm font-bold text-zinc-400 font-mono tabular-nums">
              ≈ u$s{" "}
              {Math.round(
                activePocket ? pocketValuationUsd : totalValuationUsd
              ).toLocaleString("es-AR")}
            </span>
          </div>
        </div>

        {/* Sección de Meta / Objetivo de la Bolsa Activa */}
        {activePocket && activePocket.targetAmountArs ? (
          <div className="mt-3 pt-2.5 border-t border-white/[0.06] space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="text-zinc-300 flex items-center gap-1.5 font-bold">
                <Target className="w-4 h-4 text-indigo-400" />
                <span>Meta: ${activePocket.targetAmountArs.toLocaleString("es-AR")}</span>
              </span>
              <div className="flex items-center gap-2">
                <span className="font-mono font-extrabold text-white text-xs">
                  {targetProgress !== null && targetProgress !== undefined
                    ? `${targetProgress.toLocaleString("es-AR", {
                        minimumFractionDigits: 1,
                        maximumFractionDigits: 1,
                      })}%`
                    : "%"}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    triggerHaptic(6);
                    setPocketForTarget(activePocket);
                    setIsSetTargetModalOpen(true);
                  }}
                  className="text-[10px] text-indigo-300 hover:text-white font-bold px-2 py-0.5 rounded-lg bg-indigo-500/15 border border-indigo-500/30 active:scale-95 transition"
                >
                  Editar Meta
                </button>
              </div>
            </div>
            <div className="w-full h-2.5 rounded-full bg-zinc-800/90 p-0.5 border border-white/[0.08] overflow-hidden shadow-inner">
              <div
                style={{ width: `${Math.min(100, Math.max(3, targetProgress || 0))}%` }}
                className={`h-full ${activeColorStyle.progressBg} rounded-full transition-all duration-500 shadow-sm`}
              />
            </div>
            <div className="flex items-center justify-between text-[11px] text-zinc-400 font-medium pt-0.5">
              <span>
                ${Math.round(pocketValuationArs).toLocaleString("es-AR")} acumulados
              </span>
              <span>
                {pocketValuationArs >= activePocket.targetAmountArs ? (
                  <strong className="text-emerald-400 font-bold">¡Meta alcanzada! 🎉</strong>
                ) : (
                  <span>
                    Faltan{" "}
                    <strong className="text-zinc-200">
                      ${Math.round(activePocket.targetAmountArs - pocketValuationArs).toLocaleString("es-AR")}
                    </strong>
                  </span>
                )}
              </span>
            </div>
          </div>
        ) : activePocket ? (
          <div
            className="mt-3 pt-2.5 border-t border-white/[0.06] flex items-center justify-between p-3 rounded-2xl bg-white/[0.03] hover:bg-white/[0.06] border border-dashed border-white/[0.12] transition-all cursor-pointer group active:scale-[0.99]"
            onClick={() => {
              triggerHaptic(6);
              setPocketForTarget(activePocket);
              setIsSetTargetModalOpen(true);
            }}
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-8 h-8 rounded-xl bg-indigo-500/20 text-indigo-300 flex items-center justify-center shrink-0 border border-indigo-500/30">
                <Target className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <span className="text-xs font-bold text-white block truncate group-hover:text-indigo-300 transition">
                  Fijar objetivo para {activePocket.name}
                </span>
                <span className="text-[10px] text-zinc-400 block truncate">
                  Establecé una meta en pesos y seguí la barra de progreso
                </span>
              </div>
            </div>
            <button
              type="button"
              className="py-1.5 px-3 rounded-xl bg-indigo-600 group-hover:bg-indigo-500 text-white text-xs font-bold shrink-0 shadow-md shadow-indigo-600/25 active:scale-95 transition"
            >
              + Fijar Meta
            </button>
          </div>
        ) : null}

        {/* Rendimiento / P&L (Global o de la Bolsa) */}
        {((!activePocket && summary && summary.totalCostArs > 0) ||
          (activePocket && pocketHasCost)) && (
          <div className="mt-2.5 pt-2.5 border-t border-white/[0.06] flex items-center justify-between text-xs">
            <span className="text-zinc-400 font-medium">Rendimiento:</span>
            <div
              className={`flex items-center gap-1 font-mono font-bold ${
                (activePocket ? pocketGainArs : totalGainLossArs) >= 0
                  ? "text-emerald-400"
                  : "text-rose-400"
              }`}
            >
              {(activePocket ? pocketGainArs : totalGainLossArs) >= 0 ? (
                <ArrowUpRight className="w-3.5 h-3.5" />
              ) : (
                <ArrowDownRight className="w-3.5 h-3.5" />
              )}
              <span>
                {(activePocket ? pocketGainArs : totalGainLossArs) >= 0 ? "+" : ""}$
                {Math.round(
                  activePocket ? pocketGainArs : totalGainLossArs
                ).toLocaleString("es-AR")}
              </span>
              <span className="text-[10px] px-1.5 py-0.2 rounded-md bg-white/[0.08] ml-1">
                {(activePocket ? pocketGainArs : totalGainLossArs) >= 0 ? "+" : ""}
                {(activePocket ? pocketGainPct : totalGainLossPct).toLocaleString("es-AR", {
                  minimumFractionDigits: 1,
                  maximumFractionDigits: 1,
                })}%
              </span>
            </div>
          </div>
        )}

        {/* 2 Botones Concisos para Mobile */}
        <div className="mt-3.5 pt-3 border-t border-white/[0.06] grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => {
              setEditingInvestment(null);
              setDefaultModalAssetType("CEDEAR");
              setIsModalOpen(true);
            }}
            className="min-h-[42px] py-2.5 px-2.5 rounded-2xl bg-indigo-600 hover:bg-indigo-500 text-xs font-bold text-white shadow-lg shadow-indigo-600/30 flex items-center justify-center gap-1.5 active:scale-95 transition"
          >
            <Plus className="w-4 h-4 stroke-[2.5] shrink-0" />
            <span className="truncate">Acción / CEDEAR</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setEditingInvestment(null);
              setDefaultModalAssetType("FCI");
              setIsModalOpen(true);
            }}
            className="min-h-[42px] py-2.5 px-2.5 rounded-2xl bg-emerald-600 hover:bg-emerald-500 text-xs font-bold text-white shadow-lg shadow-emerald-600/25 flex items-center justify-center gap-1.5 active:scale-95 transition"
          >
            <PiggyBank className="w-4 h-4 shrink-0" />
            <span className="truncate">Fondo FCI / PF</span>
          </button>
        </div>
      </section>

      {/* GRÁFICA INTERACTIVA DE EVOLUCIÓN ESTILO BROKER / IOS */}
      <InvestmentEvolutionChart
        investments={investments}
        availablePockets={availablePockets}
        selectedPocketId={selectedPocketId}
        onSelectPocket={(pocketId) => setSelectedPocketId(pocketId)}
        mepRate={mepRate}
      />

      {/* HUB / RESUMEN DE TODAS LAS BOLSAS (Solo visible en vista "Todas") */}
      {selectedPocketId === "ALL" && availablePockets.length > 0 && (
        <section className="space-y-2.5">
          <div className="flex items-center justify-between px-1">
            <div className="flex items-center gap-1.5">
              <Target className="w-3.5 h-3.5 text-indigo-400" />
              <h2 className="text-[11px] font-bold text-zinc-300 uppercase tracking-wider">
                Bolsas de Ahorro e Inversión ({availablePockets.length})
              </h2>
            </div>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => {
                  triggerHaptic(6);
                  setIsPriorityModalOpen(true);
                }}
                className="text-[11px] font-bold text-zinc-300 hover:text-white flex items-center gap-1 transition px-2.5 py-1 rounded-xl bg-white/[0.04] hover:bg-white/[0.08] border border-white/[0.08] active:scale-95 shadow-sm"
                title="Ajustar prioridad y orden de los fondos"
              >
                <ArrowUpDown className="w-3 h-3 text-indigo-400" />
                <span>Prioridad</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  triggerHaptic(8);
                  setPocketToEdit(null);
                  setIsPocketModalOpen(true);
                }}
                className="text-[11px] font-bold text-indigo-400 hover:text-indigo-300 flex items-center gap-1 transition px-2 py-1"
              >
                <Plus className="w-3.5 h-3.5 stroke-[2.5]" />
                <span>Nueva</span>
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2.5">
            {availablePockets.map((pocket) => {
              const pColor = POCKET_COLOR_MAP[pocket.color] || POCKET_COLOR_MAP.indigo;
              const pInvs = investments.filter(
                (inv) =>
                  extractPocketFromNotes(inv.notes, availablePockets).pocket.id ===
                  pocket.id
              );
              const pValArs = pInvs.reduce(
                (acc, i) => acc + (i.totalValuationArs || 0),
                0
              );
              const pValUsd = mepRate > 0 ? pValArs / mepRate : 0;
              const pPct = totalValuationArs > 0 ? (pValArs / totalValuationArs) * 100 : 0;
              const pTargetProg = pocket.targetAmountArs
                ? Math.min(100, (pValArs / pocket.targetAmountArs) * 100)
                : null;

              return (
                <div
                  key={pocket.id}
                  onClick={() => {
                    triggerHaptic(6);
                    setSelectedPocketId(pocket.id);
                  }}
                  className="super-card rounded-2xl p-3.5 border border-white/[0.08] hover:border-white/[0.2] transition-all cursor-pointer group space-y-2 active:scale-[0.98]"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <div
                        className={`w-9 h-9 rounded-xl flex items-center justify-center text-lg ${pColor.badgeBg} border ${pColor.badgeBorder} shrink-0`}
                      >
                        {pocket.icon}
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span className="font-extrabold text-sm text-white block truncate group-hover:text-indigo-300 transition">
                            {pocket.name}
                          </span>
                          {pocket.priority && (
                            <span
                              className="text-[9px] font-mono font-bold px-1.5 py-0.2 rounded-md bg-white/[0.06] text-zinc-400 border border-white/[0.06] shrink-0"
                              title={`Prioridad #${pocket.priority}`}
                            >
                              #{pocket.priority}
                            </span>
                          )}
                        </div>
                        <span className="text-[10px] text-zinc-400 block">
                          {pInvs.length} {pInvs.length === 1 ? "activo" : "activos"} ·{" "}
                          <strong className="text-zinc-300">{Math.round(pPct)}%</strong>{" "}
                          del total
                        </span>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        triggerHaptic(6);
                        setPocketToEdit(pocket);
                        setIsPocketModalOpen(true);
                      }}
                      className="p-1.5 rounded-lg text-zinc-500 hover:text-white hover:bg-white/[0.1] transition shrink-0"
                      title="Editar bolsa"
                    >
                      <Settings2 className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  {/* Monto de la bolsa */}
                  <div className="flex items-baseline justify-between pt-1 border-t border-white/[0.05]">
                    <span className="text-base font-extrabold text-white font-mono tabular-nums">
                      ${Math.round(pValArs).toLocaleString("es-AR")}
                    </span>
                    <span className="text-[11px] font-bold text-zinc-400 font-mono tabular-nums">
                      u$s {Math.round(pValUsd).toLocaleString("es-AR")}
                    </span>
                  </div>

                  {/* Barra de progreso de la meta o botón para fijarla */}
                  {pocket.targetAmountArs ? (
                    <div
                      className="space-y-1 pt-1.5 border-t border-white/[0.05] group/target hover:opacity-90"
                      onClick={(e) => {
                        e.stopPropagation();
                        triggerHaptic(6);
                        setPocketForTarget(pocket);
                        setIsSetTargetModalOpen(true);
                      }}
                      title="Tocar para editar objetivo"
                    >
                      <div className="flex items-center justify-between text-[10px] text-zinc-400">
                        <span className="flex items-center gap-1 font-medium group-hover/target:text-indigo-300 transition">
                          <Target className="w-3 h-3 text-indigo-400" />
                          Meta ${pocket.targetAmountArs.toLocaleString("es-AR")}
                        </span>
                        <span className="font-bold text-white font-mono">
                          {pTargetProg?.toFixed(0)}%
                        </span>
                      </div>
                      <div className="w-full h-1.5 rounded-full bg-zinc-800/80 overflow-hidden">
                        <div
                          style={{
                            width: `${Math.min(100, Math.max(3, pTargetProg || 0))}%`,
                          }}
                          className={`h-full ${pColor.progressBg} rounded-full transition-all duration-300`}
                        />
                      </div>
                    </div>
                  ) : (
                    <div className="pt-1.5 border-t border-white/[0.05]">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          triggerHaptic(6);
                          setPocketForTarget(pocket);
                          setIsSetTargetModalOpen(true);
                        }}
                        className="w-full py-1.5 px-2 rounded-xl bg-white/[0.03] hover:bg-white/[0.07] border border-dashed border-white/[0.12] hover:border-indigo-500/40 text-[10px] font-semibold text-zinc-400 hover:text-indigo-300 flex items-center justify-center gap-1.5 transition active:scale-95"
                      >
                        <Target className="w-3 h-3 text-indigo-400" />
                        <span>Fijar objetivo</span>
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Distribución por Tipo de Activo */}
      {summary &&
        summary.assetTypeBreakdown.length > 0 &&
        totalValuationArs > 0 &&
        selectedPocketId === "ALL" && (
          <section className="super-card rounded-2xl p-3.5 space-y-2">
            <div className="flex items-center justify-between text-[11px] font-bold text-zinc-300 uppercase tracking-wider">
              <span className="flex items-center gap-1.5">
                <PieChart className="w-3.5 h-3.5 text-indigo-400" />
                Distribución Global
              </span>
            </div>

            <div className="w-full h-2 rounded-full overflow-hidden flex bg-zinc-800/80 p-0.5 border border-white/[0.08]">
              {summary.assetTypeBreakdown.map((item, idx) => {
                const bgColors = [
                  "bg-indigo-500",
                  "bg-emerald-500",
                  "bg-purple-500",
                  "bg-amber-500",
                  "bg-blue-500",
                  "bg-cyan-500",
                  "bg-teal-500",
                ];
                const color = bgColors[idx % bgColors.length];
                return (
                  <div
                    key={item.type}
                    style={{ width: `${Math.max(2, item.pct)}%` }}
                    className={`h-full ${color} first:rounded-l-full last:rounded-r-full`}
                  />
                );
              })}
            </div>

            <div className="flex flex-wrap gap-1.5 pt-0.5">
              {summary.assetTypeBreakdown.map((item) => {
                const badgeStyle = TYPE_COLORS[item.type] || TYPE_COLORS.OTRO;
                return (
                  <span
                    key={item.type}
                    className={`text-[10px] font-medium px-2 py-0.5 rounded-full border ${badgeStyle.bg} ${badgeStyle.text} ${badgeStyle.border} flex items-center gap-1`}
                  >
                    <span className="font-bold">{badgeStyle.label}</span>
                    <span className="opacity-75 tabular-nums">
                      {Math.round(item.pct)}%
                    </span>
                  </span>
                );
              })}
            </div>
          </section>
        )}

      {/* Lista de Posiciones */}
      <section className="space-y-2">
        <div className="flex items-center justify-between px-1">
          <h2 className="text-[11px] font-bold text-zinc-400 uppercase tracking-wider flex items-center gap-1.5">
            <span>
              {activePocket ? `Activos en ${activePocket.name}` : "Posiciones"} (
              {displayedInvestments.length})
            </span>
          </h2>
          {activePocket ? (
            <button
              type="button"
              onClick={() => {
                triggerHaptic(6);
                setSelectedPocketId("ALL");
              }}
              className="text-[10px] text-indigo-400 hover:text-indigo-300 font-bold"
            >
              Ver todas las bolsas →
            </button>
          ) : (
            <span className="text-[10px] text-zinc-500">
              Cotizaciones en vivo & manual
            </span>
          )}
        </div>

        {displayedInvestments.length === 0 ? (
          <div className="super-card rounded-2xl p-6 text-center space-y-2">
            <div className="text-3xl mx-auto">
              {activePocket ? activePocket.icon : "💰"}
            </div>
            <p className="text-sm font-semibold text-white">
              {activePocket
                ? `Sin inversiones en ${activePocket.name}`
                : householdId
                ? "Sin inversiones en el portafolio del hogar"
                : "Sin inversiones personales registradas"}
            </p>
            <p className="text-xs text-zinc-400 max-w-xs mx-auto leading-relaxed">
              {activePocket
                ? `Usá los botones de arriba para sumar CEDEARs, Fondos Comunes (FCI), Bonos o Plazos Fijos para este objetivo.`
                : "Usá los botones de arriba para sumar Fondos Comunes (FCI), CEDEARs, Acciones, Bonos o Cripto."}
            </p>
          </div>
        ) : (
          <div className="space-y-2.5">
            {displayedInvestments.map((inv) => {
              const badgeStyle = TYPE_COLORS[inv.assetType] || TYPE_COLORS.OTRO;
              const hasPnl =
                inv.gainLossArs !== null && inv.gainLossPct !== null;
              const isQuickEditing = quickEditId === inv.id;
              const isDirectBalance =
                (inv.assetType === "FCI" ||
                  inv.assetType === "PLAZO_FIJO" ||
                  inv.assetType === "ON" ||
                  inv.assetType === "OTRO") &&
                inv.quantity === 1;

              const { pocket: invPocket, cleanNotes } = extractPocketFromNotes(
                inv.notes,
                availablePockets
              );
              const pocketStyle =
                POCKET_COLOR_MAP[invPocket.color] || POCKET_COLOR_MAP.indigo;

              return (
                <div
                  key={inv.id}
                  className="super-card-subtle rounded-2xl p-3.5 border border-white/[0.08] space-y-2.5"
                >
                  {/* FILA 1: Activo + Badges a la izquierda / Valuación a la derecha (clickeable para ver detalle y rendimientos) */}
                  <div
                    role="button"
                    tabIndex={0}
                    onClick={() => {
                      triggerHaptic(6);
                      setDetailInvestmentId(inv.id);
                    }}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        setDetailInvestmentId(inv.id);
                      }
                    }}
                    className="flex items-start justify-between gap-2 cursor-pointer group/inv rounded-xl -m-1 p-1 hover:bg-white/[0.03] transition"
                    title="Tocar para ver detalle y rendimientos"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div className="w-9 h-9 rounded-xl bg-zinc-800/80 border border-white/[0.08] flex items-center justify-center font-bold text-[11px] text-white font-mono shrink-0">
                        {inv.assetType === "FCI"
                          ? "FCI"
                          : inv.assetType === "PLAZO_FIJO"
                          ? "PF"
                          : inv.ticker.replace(".BA", "").slice(0, 4)}
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="font-bold text-sm text-white truncate max-w-[160px] sm:max-w-[240px]">
                            {inv.assetType === "FCI" ||
                            inv.assetType === "PLAZO_FIJO"
                              ? inv.name
                              : inv.ticker.replace(".BA", "")}
                          </span>
                          <span
                            className={`text-[9px] font-bold px-1.5 py-0.2 rounded-full border ${badgeStyle.bg} ${badgeStyle.text} ${badgeStyle.border}`}
                          >
                            {badgeStyle.label}
                          </span>

                          {/* BADGE DE BOLSA DE DINERO */}
                          <span
                            className={`text-[9px] font-extrabold px-2 py-0.5 rounded-full border flex items-center gap-1 ${pocketStyle.badgeBg} ${pocketStyle.badgeText} ${pocketStyle.badgeBorder}`}
                            title={`Bolsa: ${invPocket.name}`}
                          >
                            <span>{invPocket.icon}</span>
                            <span>{invPocket.name}</span>
                          </span>
                        </div>

                        <div className="flex items-center gap-1.5 mt-0.5 flex-wrap">
                          {inv.assetType !== "FCI" &&
                            inv.assetType !== "PLAZO_FIJO" && (
                              <span className="text-[11px] text-zinc-400 truncate max-w-[160px]">
                                {inv.name}
                              </span>
                            )}
                          {cleanNotes && (
                            <span className="text-[10px] font-medium text-indigo-300/90 bg-indigo-500/10 border border-indigo-500/20 px-1.5 py-0.2 rounded-md inline-flex items-center gap-1">
                              <Building2 className="w-2.5 h-2.5" />
                              {cleanNotes}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    {/* Valuación a la derecha */}
                    <div className="text-right shrink-0">
                      <span className="text-base font-extrabold text-white font-mono tabular-nums block">
                        ${Math.round(inv.totalValuationArs).toLocaleString("es-AR")}
                      </span>
                      <span className="text-[10px] text-zinc-400 font-mono tabular-nums block">
                        ≈ u$s {Math.round(inv.totalValuationUsd).toLocaleString("es-AR")}
                      </span>
                    </div>
                  </div>

                  {/* FILA 2: Detalle de Tenencia / P&L + Acciones */}
                  <div className="flex items-center justify-between gap-2 pt-2 border-t border-white/[0.06]">
                    <div className="text-[11px] text-zinc-400 min-w-0">
                      {isDirectBalance ? (
                        <div className="flex items-center gap-2 flex-wrap">
                          <span>Saldo directo</span>
                          {inv.assetType === "FCI" && (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                handleOpenQuickEdit(inv);
                                handleFetchQuickFciQuote(inv);
                              }}
                              className="text-[10px] font-bold text-emerald-300 hover:text-white px-2 py-0.5 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/30 flex items-center gap-1 transition active:scale-95 shadow-sm"
                              title="Calcular cuántas cuotapartes corresponden al monto ingresado"
                            >
                              <Sparkles className="w-3 h-3 text-emerald-400" />
                              <span>Calcular Cuotapartes</span>
                            </button>
                          )}
                        </div>
                      ) : (
                        <span className="font-mono text-zinc-300">
                          {inv.quantity.toLocaleString("es-AR")}{" "}
                          {inv.assetType === "FCI" ? "cuot." : "nom."} ×{" "}
                          {inv.priceCurrency === "USD" ? "u$s" : "$"}
                          {inv.currentPrice.toLocaleString("es-AR", {
                            maximumFractionDigits: 2,
                          })}
                        </span>
                      )}
                      {hasPnl && (
                        <span
                          className={`ml-2 font-mono font-bold ${
                            (inv.gainLossArs || 0) >= 0
                              ? "text-emerald-400"
                              : "text-rose-400"
                          }`}
                        >
                          {(inv.gainLossPct || 0) >= 0 ? "+" : ""}
                          {(inv.gainLossPct || 0).toLocaleString("es-AR", {
                            minimumFractionDigits: 1,
                            maximumFractionDigits: 1,
                          })}%
                        </span>
                      )}
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => handleOpenQuickEdit(inv)}
                        className={`px-2.5 py-1.5 rounded-xl text-[11px] font-bold border transition active:scale-95 ${
                          isQuickEditing
                            ? "bg-indigo-600 text-white border-indigo-400"
                            : "bg-white/[0.05] hover:bg-white/[0.1] text-zinc-200 border-white/[0.1]"
                        }`}
                      >
                        {isQuickEditing ? "Cerrar" : "Actualizar"}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setEditingInvestment(inv);
                          setIsModalOpen(true);
                        }}
                        className="p-2 rounded-xl text-zinc-400 hover:text-white bg-white/[0.04] active:scale-90 transition"
                        title="Editar"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDelete(inv.id, inv.name)}
                        disabled={deletingId === inv.id}
                        className="p-2 rounded-xl text-zinc-400 hover:text-rose-400 bg-white/[0.04] active:scale-90 transition disabled:opacity-50"
                        title="Eliminar"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  {/* Panel de Actualización Rápida Inline */}
                  {isQuickEditing && (
                    <div className="p-3 rounded-xl bg-zinc-900/95 border border-indigo-500/30 space-y-2.5 animate-fade-in">
                      {/* Selector de Bolsa Inline */}
                      <div className="space-y-1">
                        <label className="text-[10px] font-bold text-zinc-400 uppercase tracking-wider block">
                          Bolsa de Dinero / Destino
                        </label>
                        <div className="flex flex-wrap gap-1">
                          {availablePockets.map((p) => {
                            const isSel = quickPocketId === p.id;
                            const pStyle =
                              POCKET_COLOR_MAP[p.color] || POCKET_COLOR_MAP.indigo;
                            return (
                              <button
                                key={p.id}
                                type="button"
                                onClick={() => {
                                  triggerHaptic(6);
                                  setQuickPocketId(p.id);
                                }}
                                className={`py-1 px-2 rounded-lg text-[10px] font-semibold flex items-center gap-1 border transition ${
                                  isSel
                                    ? `${pStyle.badgeBg} ${pStyle.badgeText} ${pStyle.badgeBorder} font-bold ring-1 ring-white/20`
                                    : "bg-white/[0.03] text-zinc-400 border-white/[0.05]"
                                }`}
                              >
                                <span>{p.icon}</span>
                                <span>{p.name}</span>
                              </button>
                            );
                          })}
                        </div>
                      </div>

                      {/* Si es FCI, permitir alternar entre Cuotapartes + VCP y Saldo Total + botón de VCP oficial */}
                      {inv.assetType === "FCI" && (
                        <div className="space-y-2 pt-1">
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex bg-black/40 p-0.5 rounded-lg border border-white/[0.08]">
                              <button
                                type="button"
                                onClick={() => {
                                  triggerHaptic(6);
                                  setQuickValuationMode("units");
                                }}
                                className={`px-2 py-1 rounded-md text-[10px] font-bold transition ${
                                  quickValuationMode === "units"
                                    ? "bg-emerald-600 text-white"
                                    : "text-zinc-400"
                                }`}
                              >
                                Por Cuotaparte
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  triggerHaptic(6);
                                  setQuickValuationMode("total");
                                  setQuickQuantity("1");
                                }}
                                className={`px-2 py-1 rounded-md text-[10px] font-bold transition ${
                                  quickValuationMode === "total"
                                    ? "bg-emerald-600 text-white"
                                    : "text-zinc-400"
                                }`}
                              >
                                Saldo Total
                              </button>
                            </div>

                            <button
                              type="button"
                              onClick={() => handleFetchQuickFciQuote(inv)}
                              disabled={isLoadingQuickFci}
                              className="px-2.5 py-1 rounded-lg bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-500/35 text-emerald-300 text-[10px] font-bold flex items-center gap-1 active:scale-95 transition disabled:opacity-50"
                            >
                              <RefreshCw
                                className={`w-3 h-3 ${
                                  isLoadingQuickFci ? "animate-spin" : ""
                                }`}
                              />
                              <span>
                                {isLoadingQuickFci
                                  ? "Buscando..."
                                  : "VCP Oficial CAFCI"}
                              </span>
                            </button>
                          </div>

                          {quickFciQuote && quickFciQuote.vcpUnit > 0 && (
                            <div className="space-y-1.5 p-2 rounded-xl bg-emerald-950/40 border border-emerald-500/25 text-[10px]">
                              <div className="flex items-center justify-between gap-1.5">
                                <span className="text-emerald-300 font-bold truncate">
                                  CAFCI ({quickFciQuote.date}):
                                </span>
                                <div className="flex items-center gap-1 shrink-0">
                                  <button
                                    type="button"
                                    onClick={() => {
                                      triggerHaptic(6);
                                      const dep =
                                        parseArNumber(quickManualPrice) ||
                                        inv.totalValuationArs ||
                                        0;
                                      const vcp = quickFciQuote.vcpUnit;
                                      if (
                                        (quickValuationMode === "total" || inv.quantity === 1) &&
                                        dep > 0 &&
                                        vcp > 0
                                      ) {
                                        setQuickQuantity(
                                          formatNumberToAr(dep / vcp, { maxDecimals: 4 })
                                        );
                                      }
                                      setQuickValuationMode("units");
                                      setQuickManualPrice(
                                        formatNumberToAr(vcp, { maxDecimals: 6 })
                                      );
                                    }}
                                    className="px-2 py-0.5 rounded bg-emerald-500/25 text-white font-mono font-bold hover:bg-emerald-500/40 transition active:scale-95"
                                  >
                                    Unit: ${formatNumberToAr(quickFciQuote.vcpUnit, { maxDecimals: 6 })}
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      triggerHaptic(6);
                                      const dep =
                                        parseArNumber(quickManualPrice) ||
                                        inv.totalValuationArs ||
                                        0;
                                      const vcp = quickFciQuote.vcpPer1000;
                                      if (
                                        (quickValuationMode === "total" || inv.quantity === 1) &&
                                        dep > 0 &&
                                        vcp > 0
                                      ) {
                                        setQuickQuantity(
                                          formatNumberToAr(dep / vcp, { maxDecimals: 4 })
                                        );
                                      }
                                      setQuickValuationMode("units");
                                      setQuickManualPrice(
                                        formatNumberToAr(vcp, { maxDecimals: 6 })
                                      );
                                    }}
                                    className="px-2 py-0.5 rounded bg-white/[0.08] text-zinc-200 font-mono font-bold hover:bg-white/[0.15] transition active:scale-95"
                                  >
                                    c/1000: ${formatNumberToAr(quickFciQuote.vcpPer1000, { maxDecimals: 6 })}
                                  </button>
                                </div>
                              </div>

                              {/* Cálculo de Cuotapartes en Vivo */}
                              {(() => {
                                const vcp = quickFciQuote.recommendedVcp || quickFciQuote.vcpUnit;
                                const dep =
                                  quickValuationMode === "total"
                                    ? parseArNumber(quickManualPrice) ||
                                      inv.totalValuationArs ||
                                      0
                                    : (parseArNumber(quickQuantity) || 0) * vcp;
                                const calcQty = dep > 0 && vcp > 0 ? dep / vcp : 0;

                                if (calcQty <= 0) return null;

                                return (
                                  <div className="pt-1 border-t border-emerald-500/20 flex items-center justify-between gap-2">
                                    <span className="text-[10px] text-zinc-300 truncate">
                                      ${Math.round(dep).toLocaleString("es-AR")} ÷ ${formatNumberToAr(vcp, { maxDecimals: 6 })} ={" "}
                                      <strong className="text-emerald-300 font-mono">
                                        {calcQty.toLocaleString("es-AR", {
                                          maximumFractionDigits: 4,
                                        })}{" "}
                                        cuot.
                                      </strong>
                                    </span>
                                    {quickValuationMode === "total" && (
                                      <button
                                        type="button"
                                        onClick={() => {
                                          triggerHaptic(6);
                                          const formattedVcp = formatNumberToAr(vcp, {
                                            maxDecimals: 6,
                                          });
                                          setQuickValuationMode("units");
                                          setQuickQuantity(
                                            formatNumberToAr(calcQty, { maxDecimals: 4 })
                                          );
                                          setQuickManualPrice(formattedVcp);
                                          if (!quickBuyPrice) setQuickBuyPrice(formattedVcp);
                                        }}
                                        className="px-2 py-0.5 rounded-md bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-[10px] shrink-0 active:scale-95 transition"
                                      >
                                        Aplicar Cuotapartes
                                      </button>
                                    )}
                                  </div>
                                );
                              })()}
                            </div>
                          )}
                        </div>
                      )}

                      {(inv.assetType === "FCI" ||
                        inv.assetType === "PLAZO_FIJO" ||
                        inv.assetType === "ON" ||
                        inv.assetType === "OTRO") &&
                      quickValuationMode === "total" ? (
                        <div className="grid grid-cols-2 gap-2">
                          <div>
                            <label className="text-[10px] text-zinc-400 block mb-1">
                              Saldo Actual ({inv.currency === "USD" ? "u$s" : "$"})
                            </label>
                            <FormattedNumberInput
                              maxDecimals={2}
                              value={quickManualPrice}
                              onValueChange={setQuickManualPrice}
                              className="w-full bg-black/50 border border-white/[0.15] rounded-lg px-2.5 py-1.5 text-xs font-mono font-bold text-white focus:outline-none focus:border-indigo-500"
                            />
                          </div>
                          <div>
                            <label className="text-[10px] text-zinc-400 block mb-1">
                              Invertido Inicial
                            </label>
                            <FormattedNumberInput
                              maxDecimals={2}
                              value={quickBuyPrice}
                              onValueChange={setQuickBuyPrice}
                              placeholder="Opcional"
                              className="w-full bg-black/50 border border-white/[0.15] rounded-lg px-2.5 py-1.5 text-xs font-mono text-zinc-200 focus:outline-none focus:border-indigo-500"
                            />
                          </div>
                        </div>
                      ) : (
                        <div className="grid grid-cols-3 gap-2">
                          <div>
                            <label className="text-[10px] text-zinc-400 block mb-1">
                              {inv.assetType === "FCI"
                                ? "Cuotapartes"
                                : "Cantidad"}
                            </label>
                            <FormattedNumberInput
                              maxDecimals={6}
                              value={quickQuantity}
                              onValueChange={setQuickQuantity}
                              className="w-full bg-black/50 border border-white/[0.15] rounded-lg px-2 py-1.5 text-xs font-mono font-bold text-white focus:outline-none focus:border-indigo-500"
                            />
                          </div>
                          <div>
                            <label className="text-[10px] text-zinc-400 block mb-1">
                              {inv.assetType === "FCI"
                                ? "VCP Compra"
                                : "P. Compra"}
                            </label>
                            <FormattedNumberInput
                              maxDecimals={6}
                              value={quickBuyPrice}
                              onValueChange={setQuickBuyPrice}
                              placeholder="Opc."
                              className="w-full bg-black/50 border border-white/[0.15] rounded-lg px-2 py-1.5 text-xs font-mono text-zinc-200 focus:outline-none focus:border-indigo-500"
                            />
                          </div>
                          <div>
                            <label className="text-[10px] text-emerald-300 font-semibold block mb-1">
                              {inv.assetType === "FCI"
                                ? "Valor Cuotaparte"
                                : "P. Actual"}
                            </label>
                            <FormattedNumberInput
                              maxDecimals={6}
                              value={quickManualPrice}
                              onValueChange={setQuickManualPrice}
                              disabled={inv.hasLiveQuote}
                              className="w-full bg-black/50 border border-emerald-500/40 rounded-lg px-2 py-1.5 text-xs font-mono font-bold text-white disabled:opacity-50 focus:outline-none focus:border-emerald-400"
                            />
                          </div>
                        </div>
                      )}

                      <div className="flex items-center gap-2">
                        <input
                          type="text"
                          value={quickNotes}
                          onChange={(e) => setQuickNotes(e.target.value)}
                          placeholder="Fondo Común / Banco / Broker..."
                          className="flex-1 bg-black/50 border border-white/[0.12] rounded-lg px-2.5 py-1.5 text-xs text-white placeholder-zinc-500 focus:outline-none focus:border-indigo-500"
                        />
                        <button
                          type="button"
                          onClick={() => handleSaveQuickEdit(inv)}
                          disabled={isSavingQuick}
                          className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold flex items-center gap-1 shrink-0 active:scale-95 transition disabled:opacity-50"
                        >
                          <Check className="w-3.5 h-3.5" />
                          <span>{isSavingQuick ? "..." : "Guardar"}</span>
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Modal de Agregar / Editar Inversión */}
      <PersonalInvestmentModal
        isOpen={isModalOpen}
        onClose={() => {
          setIsModalOpen(false);
          setEditingInvestment(null);
        }}
        userId={userId}
        householdId={householdId}
        defaultAssetType={defaultModalAssetType}
        defaultPocketId={selectedPocketId !== "ALL" ? selectedPocketId : undefined}
        availablePockets={availablePockets}
        investmentToEdit={editingInvestment}
        onSaved={handleRefresh}
      />

      {/* Modal de Crear / Editar Bolsa de Dinero */}
      <PocketManagerModal
        isOpen={isPocketModalOpen}
        onClose={() => {
          setIsPocketModalOpen(false);
          setPocketToEdit(null);
        }}
        pocketToEdit={pocketToEdit}
        onSavePocket={handleSavePocket}
        onDeletePocket={handleDeletePocket}
      />

      {/* Modal de Fijar Objetivo / Meta */}
      <SetTargetModal
        isOpen={isSetTargetModalOpen}
        onClose={() => {
          setIsSetTargetModalOpen(false);
          setPocketForTarget(null);
        }}
        pocket={pocketForTarget}
        currentAmountArs={
          pocketForTarget
            ? investments
                .filter(
                  (inv) =>
                    extractPocketFromNotes(inv.notes, availablePockets).pocket.id ===
                    pocketForTarget.id
                )
                .reduce((acc, i) => acc + (i.totalValuationArs || 0), 0)
            : 0
        }
        onSaveTarget={handleSaveTarget}
      />

      {/* Modal de Detalle y Rendimientos de la Posición */}
      <InvestmentDetailModal
        isOpen={Boolean(detailInvestmentId)}
        onClose={() => setDetailInvestmentId(null)}
        investment={investments.find((i) => i.id === detailInvestmentId) || null}
        scope={householdId ? "shared" : "personal"}
        totalPortfolioArs={totalValuationArs}
        mepRate={mepRate}
        availablePockets={availablePockets}
        isRefreshingQuotes={isRefreshing}
        onForceRefreshQuotes={handleRefresh}
        onOpenEdit={(target) => {
          setEditingInvestment(target);
          setIsModalOpen(true);
        }}
        onOpenQuickEdit={(target) => {
          handleOpenQuickEdit(target);
        }}
        onFundsAdded={handleRefresh}
      />

      {/* Modal de Prioridad y Reordenamiento de Bolsas */}
      <PocketPriorityModal
        isOpen={isPriorityModalOpen}
        onClose={() => setIsPriorityModalOpen(false)}
        pockets={availablePockets}
        onSaveOrder={handleSaveOrder}
      />
    </div>
  );
}
