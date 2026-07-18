import { useCallback, useEffect, useMemo, useState } from "react";
import {
  getAnnualBudget,
  getBudgetRecommendations,
  getBudgetSectionsSummary,
  getBudgetSummary,
  getExtraPaymentCapacity,
  getMonthlyBudget,
  getBudgetAlerts,
} from "../utils/budgetApi";
import { getApiErrorMessage } from "../utils/api";
import type {
  AnnualBudget,
  BudgetAlert,
  BudgetRecommendationsResponse,
  BudgetSection,
  BudgetSectionSummary,
  BudgetSummary,
  BudgetView,
  ExtraPaymentCapacity,
  MonthlyBudget,
} from "../types/budget.types";

type BudgetPeriod = {
  year: number;
  month: number;
};

const getCurrentPeriod = (): BudgetPeriod => {
  const today = new Date();
  return {
    year: today.getFullYear(),
    month: today.getMonth() + 1,
  };
};

export function useMonthlyBudget() {
  const initialPeriod = useMemo(() => getCurrentPeriod(), []);
  const [selectedYear, setSelectedYear] = useState(initialPeriod.year);
  const [selectedMonth, setSelectedMonth] = useState(initialPeriod.month);
  const [activeTab, setActiveTab] = useState<BudgetView>("board");
  const [selectedSection, setSelectedSection] = useState("");

  const [budget, setBudget] = useState<MonthlyBudget | null>(null);
  const [summary, setSummary] = useState<BudgetSummary | null>(null);
  const [sectionsSummary, setSectionsSummary] = useState<BudgetSectionSummary[]>([]);
  const [recommendations, setRecommendations] =
    useState<BudgetRecommendationsResponse | null>(null);
  const [extraPaymentCapacity, setExtraPaymentCapacity] =
    useState<ExtraPaymentCapacity | null>(null);
  const [yearlySummary, setYearlySummary] = useState<AnnualBudget | null>(null);
  const [alerts, setAlerts] = useState<BudgetAlert[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadBudgetDetails = useCallback(async (budgetId: string) => {
    const [
      summaryResult,
      sectionsResult,
      recommendationsResult,
      capacityResult,
      alertsResult,
    ] = await Promise.allSettled([
      getBudgetSummary(budgetId),
      getBudgetSectionsSummary(budgetId),
      getBudgetRecommendations(budgetId),
      getExtraPaymentCapacity(budgetId),
      getBudgetAlerts(budgetId),
    ]);

    if (summaryResult.status === "fulfilled") {
      setSummary(summaryResult.value);
    } else {
      setSummary(null);
    }

    if (sectionsResult.status === "fulfilled") {
      setSectionsSummary(sectionsResult.value);
    } else {
      setSectionsSummary([]);
    }

    if (recommendationsResult.status === "fulfilled") {
      setRecommendations(recommendationsResult.value);
    } else {
      setRecommendations(null);
    }

    if (capacityResult.status === "fulfilled") {
      setExtraPaymentCapacity(capacityResult.value);
    } else {
      setExtraPaymentCapacity(null);
    }

    if (alertsResult.status === "fulfilled") {
      setAlerts(alertsResult.value);
    } else {
      setAlerts([]);
    }
  }, []);

  const refreshMonthlyBudget = useCallback(
    async (period: BudgetPeriod = { year: selectedYear, month: selectedMonth }) => {
      setLoading(true);
      setError(null);
      try {
        const nextBudget = await getMonthlyBudget(period.year, period.month);
        setBudget(nextBudget);
        await loadBudgetDetails(nextBudget.id);
      } catch (err) {
        setBudget(null);
        setSummary(null);
        setSectionsSummary([]);
        setRecommendations(null);
        setExtraPaymentCapacity(null);
        setError(getApiErrorMessage(err, "No se pudo cargar el presupuesto mensual."));
      } finally {
        setLoading(false);
      }
    },
    [loadBudgetDetails, selectedMonth, selectedYear],
  );

  const refreshBudgetDetails = useCallback(async () => {
    if (!budget) return;
    await loadBudgetDetails(budget.id);
  }, [budget, loadBudgetDetails]);

  const refreshYearlySummary = useCallback(
    async (year: number = selectedYear) => {
      setLoading(true);
      setError(null);
      try {
        const data = await getAnnualBudget(year);
        setYearlySummary(data);
      } catch (err) {
        setYearlySummary(null);
        setError(getApiErrorMessage(err, "No se pudo cargar el resumen anual."));
      } finally {
        setLoading(false);
      }
    },
    [selectedYear],
  );

  useEffect(() => {
    queueMicrotask(() => {
      void refreshMonthlyBudget({ year: selectedYear, month: selectedMonth });
    });
  }, [refreshMonthlyBudget, selectedMonth, selectedYear]);

  useEffect(() => {
    if (activeTab !== "annual") return;
    queueMicrotask(() => {
      void refreshYearlySummary(selectedYear);
    });
  }, [activeTab, refreshYearlySummary, selectedYear]);

  useEffect(() => {
    if (!budget?.sections.length) return;
    queueMicrotask(() => {
      setSelectedSection((current) =>
        budget.sections.some((section) => section.key === current)
          ? current
          : budget.sections[0]?.key ?? "",
      );
    });
  }, [budget]);

  const sections = budget?.sections ?? [];
  const lines = sections.flatMap((section) => section.items);
  const selectedSectionData: BudgetSection | null =
    sections.find((section) => section.key === selectedSection) ?? null;

  return {
    budget,
    setBudget,
    summary,
    lines,
    sections,
    sectionsSummary,
    alerts,
    health: null,
    recommendations,
    extraPaymentCapacity,
    yearlySummary,
    setYearlySummary,
    selectedMonth,
    setSelectedMonth,
    selectedYear,
    setSelectedYear,
    activeTab,
    setActiveTab,
    selectedSection,
    selectedSectionData,
    setSelectedSection,
    loading,
    error,
    refreshBudget: refreshMonthlyBudget,
    refreshMonthlyBudget,
    refreshBudgetDetails,
    refreshYearlySummary,
  };
}
