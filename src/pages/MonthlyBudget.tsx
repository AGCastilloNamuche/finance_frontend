import {
  type ChangeEvent,
  type FormEvent,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { Link, useLocation } from "react-router-dom";
import {
  createDebt,
  getApiErrorMessage,
  getDebtTypes,
  getDebts,
  previewDebtSchedule,
  previewDebtExtraPayment,
  type Debt,
  type DebtExtraPaymentPreviewResponse,
  type DebtSchedulePreviewResponse,
  type DebtType,
} from "../utils/api";
import {
  closeMonthlyBudget,
  deleteBudgetMovement,
  deleteBudgetLineItem,
  getMonthlyBudget,
  registerBudgetMovement,
  replicateMonthlyBudget,
  reopenMonthlyBudget,
  saveMonthlyBudget,
} from "../utils/budgetApi";
import {
  type BudgetModal,
  type BudgetLineItem,
  type BudgetSection,
  type CreditSimulationForm,
  type DebtPaymentStrategy,
  type MovementForm,
  type MovementTarget,
  type MonthlyBudget as MonthlyBudgetData,
  type ReplicateBudgetForm,
  type BudgetAmountBehavior,
} from "../types/budget.types";
import ConfirmDialog from "../components/ConfirmDialog";
import TablerIcon from "../components/TablerIcon";
import { useToast } from "../components/Toast/useToast";
import { useMonthlyBudget } from "../hooks/useMonthlyBudget";
import BudgetHeader from "../components/budget/BudgetHeader";
import BudgetTabs from "../components/budget/BudgetTabs";
// Deleted BudgetAlerts import
import BudgetSummaryCards from "../components/budget/BudgetSummaryCards";
import BudgetCreditCapacity from "../components/budget/BudgetCreditCapacity";
import BudgetCardView from "../components/budget/BudgetCardView";
import BudgetAnnualView from "../components/budget/BudgetAnnualView";
import BudgetMovementModal from "../components/budget/BudgetMovementModal";
import CreditSimulationModal from "../components/budget/CreditSimulationModal";

type BudgetView = "board" | "annual";

type NewItemForm = {
  section: string;
  name: string;
  description: string;
  planned_amount: string;
  actual_amount: string;
  due_date: string;
  priority: "low" | "medium" | "high";
  reminder_enabled: boolean;
  reminder_days_before: string;
  amount_behavior: BudgetAmountBehavior;
};

type DebtBudgetForm = {
  debt_type: string;
  annual_interest_rate: string;
  tcea: string;
  installment_amount: string;
  insurance_annual_rate: string;
  fee_amount: string;
  total_installments: string;
  disbursement_date: string;
  first_payment_date: string;
  generate_schedule: boolean;
  provider_name: string;
  total_repayment_amount: string;
  tcem: string;
  due_date: string;
  payment_mode: "SINGLE_PAYMENT" | "INSTALLMENTS";
  payment_frequency: "" | "DAILY" | "WEEKLY" | "BIWEEKLY" | "MONTHLY";
  late_fee_amount: string;
  late_fee_daily_rate: string;
};

type DeleteItemTarget = {
  item: BudgetLineItem;
  section: BudgetSection;
};

const REPLICATE_OPTION_CARDS = [
  {
    field: "copy_planned_amounts",
    title: "Montos planificados",
    description: "Replica los importes base de cada línea.",
    locked: false,
  },
  {
    field: "copy_categories",
    title: "Categorías",
    description: "Mantiene la clasificación de tus líneas.",
    locked: false,
  },
  {
    field: "copy_due_dates",
    title: "Fechas de vencimiento",
    description: "Ajusta vencimientos al mes destino.",
    locked: false,
  },
  {
    field: "copy_movements",
    title: "Movimientos reales",
    description: "Protegidos: no se copian al replicar.",
    locked: true,
  },
] as const;

const AMOUNT_BEHAVIOR_OPTIONS: Array<{
  value: BudgetAmountBehavior;
  label: string;
}> = [
  { value: "VARIABLE_CAP", label: "Variable / techo" },
  { value: "EXACT", label: "Monto exacto" },
  { value: "MINIMUM", label: "Pago minimo" },
  { value: "SAVING_GOAL", label: "Meta" },
];

const getDefaultAmountBehavior = (sectionKey: string): BudgetAmountBehavior => {
  if (sectionKey === "income") return "INCOME_EXPECTED";
  if (sectionKey === "credit") return "CREDIT_INSTALLMENT";
  if (sectionKey === "saving" || sectionKey === "investment") return "SAVING_GOAL";
  if (sectionKey === "bill" || sectionKey === "expense") return "VARIABLE_CAP";
  return "EXACT";
};

import {
  MONTHS,
    getInitialPeriod,
  parseMoney,
  formatMoney,
  formatBudgetDate,
    getDefaultExpenseDate,
    createInitialDebtBudgetForm,
  createReplicateBudgetForm,
  } from "../utils/budgetHelpers";

function MonthlyBudget() {
  const location = useLocation();
  const {
    budget,
    summary,
    recommendations,
    extraPaymentCapacity,
    selectedMonth: month,
    setSelectedMonth: setMonth,
    selectedYear: year,
    setSelectedYear: setYear,
    activeTab,
    setActiveTab: setView,
    loading: isLoading,
    error,
    refreshBudget,
    refreshYearlySummary,
    yearlySummary: annualBudget,
  } = useMonthlyBudget();
  const view = activeTab as BudgetView;
  const isAnnualLoading = isLoading && view === "annual";
  const initialPeriod = useMemo(() => getInitialPeriod(), []);
  const periodRef = useRef(initialPeriod);
  const automaticCloseStartedRef = useRef(false);
  const processedAlertStateRef = useRef<string | null>(null);
  const [activeModal, setActiveModal] = useState<BudgetModal>(null);
  const [movementTarget, setMovementTarget] = useState<MovementTarget | null>(null);
  const [movementForm, setMovementForm] = useState<MovementForm>({
    amount: "",
    movement_date: "",
    description: "",
  });
  const [movementErrors, setMovementErrors] = useState<
    Partial<Record<keyof MovementForm, string>>
  >({});
  const [isFullMovementPayment, setIsFullMovementPayment] = useState(false);
  const [creditSimulationForm, setCreditSimulationForm] = useState<CreditSimulationForm>({
    debt_id: "",
    amount: "",
    payment_date: "",
  });
  const [creditSimulationErrors, setCreditSimulationErrors] = useState<
    Partial<Record<keyof CreditSimulationForm, string>>
  >({});
  const [creditSimulationPreview, setCreditSimulationPreview] =
    useState<DebtExtraPaymentPreviewResponse | null>(null);
  const [budgetTitle, setBudgetTitle] = useState("");
  const titleInputRef = useRef<HTMLInputElement | null>(null);
  const [isTitleEditing, setIsTitleEditing] = useState(false);
  const [isTitleSaving, setIsTitleSaving] = useState(false);
  const [replicateForm, setReplicateForm] = useState<ReplicateBudgetForm>(() =>
    createReplicateBudgetForm(initialPeriod.year, initialPeriod.month),
  );
  const [newItemForm, setNewItemForm] = useState<NewItemForm>({
    section: "",
    name: "",
    description: "",
    planned_amount: "",
    actual_amount: "",
    due_date: "",
    priority: "medium",
    reminder_enabled: false,
    reminder_days_before: "3",
    amount_behavior: "VARIABLE_CAP",
  });
  const [debtTypes, setDebtTypes] = useState<DebtType[]>([]);
  const [budgetDebts, setBudgetDebts] = useState<Debt[]>([]);
  const [liquidityReserveDraft, setLiquidityReserveDraft] = useState("500.00");
  const [debtSchedulePreview, setDebtSchedulePreview] =
    useState<DebtSchedulePreviewResponse | null>(null);
  const [debtBudgetForm, setDebtBudgetForm] = useState<DebtBudgetForm>(() =>
    createInitialDebtBudgetForm(initialPeriod.year, initialPeriod.month),
  );
  const [isSaving, setIsSaving] = useState(false);
  const [isDebtPreviewing, setIsDebtPreviewing] = useState(false);
  const [isDebtAdviceLoading, setIsDebtAdviceLoading] = useState(false);
  const [isDebtAdviceSaving, setIsDebtAdviceSaving] = useState(false);
  const [isMovementSaving, setIsMovementSaving] = useState(false);
  const [isCreditSimulating, setIsCreditSimulating] = useState(false);
  const [isReplicating, setIsReplicating] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<DeleteItemTarget | null>(null);
  const [isDeletingItem, setIsDeletingItem] = useState(false);
  const { show } = useToast();

  const isBudgetClosed = Boolean(budget?.is_closed);

  const showClosedBudgetWarning = useCallback(() => {
    show({
      title: "Presupuesto cerrado",
      message: "Reabre el mes para modificar líneas o registrar movimientos.",
      type: "warning",
      duration: 4000,
    });
  }, [show]);

  useEffect(() => {
    periodRef.current = { year, month };
  }, [month, year]);

  useEffect(() => {
    if (automaticCloseStartedRef.current) return;
    automaticCloseStartedRef.current = true;

    async function closePreviousMonthAutomatically() {
      const today = new Date();
      const currentYear = today.getFullYear();
      const currentMonth = today.getMonth() + 1;
      const previousDate = new Date(currentYear, currentMonth - 2, 1);
      const previousYear = previousDate.getFullYear();
      const previousMonth = previousDate.getMonth() + 1;

      try {
        const previousBudget = await getMonthlyBudget(previousYear, previousMonth);
        if (previousBudget.is_closed) return;

        const availableReal = Math.max(
          0,
          parseMoney(previousBudget.cash_flow_summary.available.real),
        );
        const carryoverEnabled = availableReal > 0;

        await closeMonthlyBudget(previousBudget.id, {
          carryover_enabled: carryoverEnabled,
          target_month: carryoverEnabled ? currentMonth : null,
          target_year: carryoverEnabled ? currentYear : null,
          allocations: carryoverEnabled
            ? [{ type: "INITIAL_BALANCE", amount: availableReal.toFixed(2) }]
            : [],
        });

        await refreshBudget(periodRef.current);
        show({
          title: "Cierre mensual automático",
          message: `${MONTHS[previousMonth - 1]} ${previousYear} se cerró al finalizar el periodo.`,
          type: "success",
          icon: "success",
          duration: 4500,
        });
      } catch (error) {
        show({
          title: "No se pudo completar el cierre automático",
          message: getApiErrorMessage(
            error,
            "El mes anterior continuará abierto hasta que pueda cerrarse.",
          ),
          type: "error",
          duration: 5000,
        });
      }
    }

    void closePreviousMonthAutomatically();
  }, [refreshBudget, show]);

  useEffect(() => {
    if (!isTitleEditing) return;
    titleInputRef.current?.focus();
    titleInputRef.current?.select();
  }, [isTitleEditing]);

  // Validation States
  const [newItemTouched, setNewItemTouched] = useState({
    name: false,
    planned_amount: false,
    actual_amount: false,
  });

  const openNewLineModal = () => {
    if (isBudgetClosed) {
      showClosedBudgetWarning();
      return;
    }

    setNewItemTouched({
      name: false,
      planned_amount: false,
      actual_amount: false,
    });
    setNewItemForm((current) => ({
      ...current,
      name: "",
      description: "",
      planned_amount: "",
      actual_amount: "",
      due_date: "",
      priority: "medium",
      reminder_enabled: false,
      reminder_days_before: "3",
      amount_behavior: getDefaultAmountBehavior(current.section),
    }));
    setDebtBudgetForm((current) => ({
      ...createInitialDebtBudgetForm(year, month, current.debt_type || debtTypes[0]?.id || ""),
      generate_schedule: current.generate_schedule,
    }));
    setDebtSchedulePreview(null);
    setActiveModal("new-line");
  };

  const openReplicateModal = () => {
    setReplicateForm(createReplicateBudgetForm(year, month));
    setActiveModal("replicate");
  };

  const selectedNewItemSection = useMemo(
    () => budget?.sections.find((section) => section.key === newItemForm.section) ?? null,
    [budget, newItemForm.section],
  );

  const isDebtNewItem = selectedNewItemSection?.key === "credit";

  const selectedDebtType = useMemo(
    () => debtTypes.find((type) => type.id === debtBudgetForm.debt_type) ?? null,
    [debtBudgetForm.debt_type, debtTypes],
  );
  const isMicroLoanNewItem = selectedDebtType?.code === "MICRO_LOAN";

  const shouldGenerateDebtSchedule = Boolean(
    selectedDebtType?.generates_schedule &&
      debtBudgetForm.generate_schedule &&
      !isMicroLoanNewItem,
  );

  const availableReplicateMonths = useMemo(
    () =>
      MONTHS.map((_, index) => index + 1).filter(
        (itemMonth) =>
          replicateForm.target_year !== replicateForm.source_year ||
          itemMonth !== replicateForm.source_month,
      ),
    [
      replicateForm.source_month,
      replicateForm.source_year,
      replicateForm.target_year,
    ],
  );

  const selectedReplicateMonths =
    replicateForm.scope === "all"
      ? availableReplicateMonths
      : replicateForm.target_months.filter((itemMonth) =>
          availableReplicateMonths.includes(itemMonth),
        );

  const newItemFormErrors = useMemo(() => {
    const errors: { name?: string; planned_amount?: string; actual_amount?: string } = {};
    if (!newItemForm.name.trim()) {
      errors.name = "El nombre es obligatorio.";
    }
    const plannedVal = parseMoney(newItemForm.planned_amount);
    if (!newItemForm.planned_amount.trim() || plannedVal <= 0) {
      errors.planned_amount = "El valor debe ser mayor a 0";
    }
    return errors;
  }, [
    newItemForm.name,
    newItemForm.planned_amount,
  ]);

  const hydrateBudget = useCallback((nextBudget: MonthlyBudgetData) => {
    const firstSection = nextBudget.sections[0]?.key ?? "";

    setBudgetTitle(nextBudget.title ?? "");
    setLiquidityReserveDraft(String(nextBudget.minimum_liquidity_reserve ?? "0"));
    setIsTitleEditing(false);
    setNewItemForm((current) => ({
      ...current,
      section: nextBudget.sections.some((section) => section.key === current.section)
        ? current.section
        : firstSection,
      amount_behavior: nextBudget.sections.some((section) => section.key === current.section)
        ? current.amount_behavior
        : getDefaultAmountBehavior(firstSection),
    }));
  }, []);

  useEffect(() => {
    let active = true;

    async function loadDebtTypes() {
      try {
        const types = await getDebtTypes();
        if (!active) return;

        setDebtTypes(types);
        setDebtBudgetForm((current) => ({
          ...current,
          debt_type: current.debt_type || types[0]?.id || "",
        }));
      } catch (error) {
        if (active) {
          show({
            title: "Error al cargar tipos de deuda",
            message: getApiErrorMessage(error, "No se pudo cargar el formulario de deudas."),
            type: "error",
            duration: 5000,
          });
        }
      }
    }

    loadDebtTypes();

    return () => {
      active = false;
    };
  }, [show]);

  useEffect(() => {
    if (!budget) return;
    let active = true;

    async function loadBudgetDebts() {
      setIsDebtAdviceLoading(true);
      try {
        const debts = (await getDebts()).filter(
          (debt) => parseMoney(debt.current_balance) > 0 && debt.installments_count > 0,
        );

        if (!active) return;
        setBudgetDebts(debts);

      } catch (error) {
        if (active) {
          setBudgetDebts([]);

          show({
            title: "Error al analizar créditos",
            message: getApiErrorMessage(error, "No se pudo calcular la capacidad de pago extra."),
            type: "error",
            duration: 5000,
          });
        }
      } finally {
        if (active) setIsDebtAdviceLoading(false);
      }
    }

    loadBudgetDebts();

    return () => {
      active = false;
    };
  }, [budget, show]);

  useEffect(() => {
    queueMicrotask(() => {
      if (budget) {
        hydrateBudget(budget);
      } else {
        setBudgetTitle("");
        setLiquidityReserveDraft("0.00");
      }
    });
  }, [budget, hydrateBudget]);

  useEffect(() => {
    if (error) {
      show({
        title: "Error al cargar presupuesto",
        message: error,
        type: "error",
        duration: 5000,
      });
    }
  }, [error, show]);

  const handlePeriodMove = (offset: number) => {
    const date = new Date(year, month - 1 + offset, 1);
    setYear(date.getFullYear());
    setMonth(date.getMonth() + 1);
  };

  const handleMonthChange = (event: ChangeEvent<HTMLSelectElement>) => {
    setMonth(Number(event.target.value));
  };

  const handleYearChange = (event: ChangeEvent<HTMLInputElement>) => {
    const nextYear = Number(event.target.value);
    if (Number.isFinite(nextYear)) {
      setYear(nextYear);
    }
  };

  const handleNewItemChange = (
    event: ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>,
  ) => {
    const { name, value } = event.target;
    const checked =
      event.target instanceof HTMLInputElement && event.target.type === "checkbox"
        ? event.target.checked
        : undefined;
    setNewItemForm((current) => {
      const nextValue = checked ?? value;
      return {
        ...current,
        [name]: nextValue,
        ...(name === "section"
          ? { amount_behavior: getDefaultAmountBehavior(String(nextValue)) }
          : {}),
      };
    });
    setNewItemTouched((current) => ({
      ...current,
      [name]: true,
    }));
    if (activeModal === "new-line") {
      setDebtSchedulePreview(null);
    }
  };

  const handleDebtBudgetChange = (
    event: ChangeEvent<HTMLInputElement | HTMLSelectElement>,
  ) => {
    const { name, value } = event.target;
    const checked =
      event.target instanceof HTMLInputElement && event.target.type === "checkbox"
        ? event.target.checked
        : undefined;

    setDebtBudgetForm((current) => ({
      ...current,
      [name]: checked ?? value,
    }));
    if (name !== "tcea") {
      setDebtSchedulePreview(null);
    }
  };

  const handlePreviewDebtSchedule = async () => {
    if (
      !shouldGenerateDebtSchedule ||
      parseMoney(newItemForm.planned_amount) <= 0 ||
      Number(debtBudgetForm.total_installments) <= 0 ||
      !debtBudgetForm.disbursement_date ||
      !debtBudgetForm.first_payment_date
    ) {
      show({
        title: "Datos para simular",
        message: "Completa monto, cuotas, desembolso y primera fecha de pago.",
        type: "warning",
        duration: 4000,
      });
      return;
    }

    setIsDebtPreviewing(true);

    try {
      const preview = await previewDebtSchedule({
        principal_amount: newItemForm.planned_amount,
        annual_interest_rate: debtBudgetForm.annual_interest_rate || "0",
        installment_amount: debtBudgetForm.installment_amount || null,
        insurance_annual_rate: debtBudgetForm.insurance_annual_rate || "0",
        fee_amount: debtBudgetForm.fee_amount || "0",
        total_installments: debtBudgetForm.total_installments,
        disbursement_date: debtBudgetForm.disbursement_date,
        first_payment_date: debtBudgetForm.first_payment_date,
      });
      setDebtSchedulePreview(preview);
      setDebtBudgetForm((current) => ({
        ...current,
        installment_amount: current.installment_amount || preview.installment_amount,
        tcea: current.tcea || preview.tcea,
      }));
    } catch (error) {
      setDebtSchedulePreview(null);
      show({
        title: "Error al simular cuota",
        message: getApiErrorMessage(error, "No se pudo simular el cronograma."),
        type: "error",
        duration: 5000,
      });
    } finally {
      setIsDebtPreviewing(false);
    }
  };

  const openCreditSimulationModal = () => {
    if (!budget) return;
    if (!budgetDebts.length) {
      show({
        title: "Sin créditos activos",
        message: "Registra o activa un crédito para simular adelantos.",
        type: "warning",
        duration: 4000,
      });
      return;
    }

    const backendRecommendation =
      budget.debt_advice?.recommendation ??
      recommendations?.recommendations.find(
        (recommendation) => recommendation.type === "EXTRA_DEBT_PAYMENT",
      ) ??
      null;
    const debtId = backendRecommendation?.debt_id ?? budgetDebts[0]?.id ?? "";
    const recommendedAmount = parseMoney(
      backendRecommendation?.amount ??
        extraPaymentCapacity?.extra_payment_capacity ??
        0,
    );

    setCreditSimulationForm({
      debt_id: debtId,
      amount: recommendedAmount > 0 ? recommendedAmount.toFixed(2) : "",
      payment_date: getDefaultExpenseDate(year, month),
    });
    setCreditSimulationErrors({});
    setCreditSimulationPreview(null);
    setActiveModal("credit-simulation");
  };

  const handleCreditSimulationChange = (
    field: keyof CreditSimulationForm,
    value: string,
  ) => {
    setCreditSimulationForm((current) => ({
      ...current,
      [field]: value,
    }));
    setCreditSimulationPreview(null);
    setCreditSimulationErrors((current) => {
      if (!current[field]) return current;
      const next = { ...current };
      delete next[field];
      return next;
    });
  };

  const validateCreditSimulationForm = () => {
    const errors: Partial<Record<keyof CreditSimulationForm, string>> = {};
    const amount = parseMoney(creditSimulationForm.amount);

    if (!creditSimulationForm.debt_id) {
      errors.debt_id = "Selecciona un crédito.";
    }
    if (!creditSimulationForm.amount.trim()) {
      errors.amount = "El monto es obligatorio.";
    } else if (amount <= 0) {
      errors.amount = "El monto debe ser mayor a 0.";
    }
    if (!creditSimulationForm.payment_date) {
      errors.payment_date = "La fecha es obligatoria.";
    }

    setCreditSimulationErrors(errors);
    return Object.keys(errors).length === 0;
  };

  const handleCreditSimulationSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!validateCreditSimulationForm()) return;

    setIsCreditSimulating(true);
    try {
      const preview = await previewDebtExtraPayment(creditSimulationForm.debt_id, {
        amount: parseMoney(creditSimulationForm.amount).toFixed(2),
        payment_date: creditSimulationForm.payment_date,
        strategy_applied: "same-payment",
        notes: "Simulación de adelanto desde presupuesto mensual",
        budget_allocation: null,
      });
      setCreditSimulationPreview(preview);
      show({
        title: "Simulación lista",
        message: "El resultado fue calculado con exito.",
        type: "success",
        icon: "success",
        duration: 3500,
      });
    } catch (error) {
      setCreditSimulationPreview(null);
      show({
        title: "No se pudo simular",
        message: getApiErrorMessage(error, "No se pudo calcular el adelanto del crédito."),
        type: "error",
        duration: 5000,
      });
    } finally {
      setIsCreditSimulating(false);
    }
  };

  const openMovementModal = (section: BudgetSection, item: BudgetLineItem) => {
    if (!budget || isBudgetClosed) {
      show({
        title: "Presupuesto cerrado",
        message: "Reabre el mes para registrar movimientos.",
        type: "warning",
        duration: 4000,
      });
      return;
    }

    setMovementTarget({ section, item });
    setIsFullMovementPayment(false);
    setMovementForm({
      amount: "",
      movement_date: getDefaultExpenseDate(year, month),
      description: "",
    });
    setMovementErrors({});
    setActiveModal("movement");
  };

  useEffect(() => {
    if (!budget) return;
    const state = location.state as
      | { highlightLineId?: string | number | null; action?: string | null }
      | null;
    const highlightLineId = state?.highlightLineId;
    if (!highlightLineId) return;

    const stateKey = `${highlightLineId}-${state?.action ?? ""}`;
    if (processedAlertStateRef.current === stateKey) return;
    processedAlertStateRef.current = stateKey;

    const line = budget.sections
      .flatMap((section) => section.items)
      .find((item) => item.id === String(highlightLineId));
    const section = line
      ? budget.sections.find((item) => item.key === line.section)
      : null;
    if (!line || !section) return;

    if (view === "annual") setView("board");
    setTimeout(() => {
      const el = document.getElementById(`line-${line.id}`);
      if (el) {
        el.scrollIntoView({ behavior: "smooth", block: "center" });
        el.style.transition = "outline 0.3s ease";
        el.style.outline = "2px solid var(--accent)";
        setTimeout(() => {
          el.style.outline = "";
        }, 2000);
      }
    }, 150);

    if (state?.action === "REGISTER_PAYMENT" || state?.action === "REGISTER_INCOME") {
      setTimeout(() => {
        if (isBudgetClosed) return;
        setMovementTarget({ section, item: line });
        setIsFullMovementPayment(false);
        setMovementForm({
          amount: "",
          movement_date: getDefaultExpenseDate(year, month),
          description: "",
        });
        setMovementErrors({});
        setActiveModal("movement");
      }, 250);
    } else if (state?.action === "SIMULATE_EXTRA_PAYMENT") {
      setTimeout(() => {
        const backendRecommendation =
          budget.debt_advice?.recommendation ??
          recommendations?.recommendations.find(
            (recommendation) => recommendation.type === "EXTRA_DEBT_PAYMENT",
          ) ??
          null;
        const debtId = backendRecommendation?.debt_id ?? budgetDebts[0]?.id ?? "";
        const recommendedAmount = parseMoney(
          backendRecommendation?.amount ??
            extraPaymentCapacity?.extra_payment_capacity ??
            0,
        );

        setCreditSimulationForm({
          debt_id: debtId,
          amount: recommendedAmount > 0 ? recommendedAmount.toFixed(2) : "",
          payment_date: getDefaultExpenseDate(year, month),
        });
        setCreditSimulationErrors({});
        setCreditSimulationPreview(null);
        setActiveModal("credit-simulation");
      }, 250);
    }
  }, [
    budget,
    budgetDebts,
    extraPaymentCapacity,
    isBudgetClosed,
    location.state,
    month,
    recommendations,
    setView,
    view,
    year,
  ]);

  const handleMovementFormChange = (
    field: keyof MovementForm,
    value: string,
  ) => {
    setMovementForm((current) => ({
      ...current,
      [field]: value,
    }));
    setMovementErrors((current) => {
      if (!current[field]) return current;
      const next = { ...current };
      delete next[field];
      return next;
    });
  };

  const validateMovementForm = () => {
    const errors: Partial<Record<keyof MovementForm, string>> = {};
    const amount = isFullMovementPayment && movementTarget
      ? parseMoney(movementTarget.item.pending_amount)
      : parseMoney(movementForm.amount);

    if (!isFullMovementPayment && !movementForm.amount.trim()) {
      errors.amount = "El monto es obligatorio.";
    } else if (amount <= 0) {
      errors.amount = "El monto debe ser mayor a 0.";
    }

    if (!movementForm.movement_date) {
      errors.movement_date = "La fecha es obligatoria.";
    }

    setMovementErrors(errors);
    return Object.keys(errors).length === 0;
  };

  const handleTitleSave = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!budget) return;
    if (isBudgetClosed) {
      showClosedBudgetWarning();
      setBudgetTitle(budget.title ?? "");
      setIsTitleEditing(false);
      return;
    }

    const nextTitle = budgetTitle.trim();
    const savedPeriod = { year, month };
    setIsTitleSaving(true);

    try {
      await saveMonthlyBudget({
        year: savedPeriod.year,
        month: savedPeriod.month,
        title: nextTitle || null,
      });
      if (
        periodRef.current.year === savedPeriod.year &&
        periodRef.current.month === savedPeriod.month
      ) {
        await refreshBudget();
        show({
          title: "Título actualizado",
          message: "El nombre del presupuesto fue actualizado.",
          type: "success",
          icon: "success",
          duration: 3000,
        });
      }
    } catch (error) {
      show({
        title: "No se pudo cambiar el título",
        message: getApiErrorMessage(error, "No se pudo actualizar el nombre del presupuesto."),
        type: "error",
        duration: 5000,
      });
    } finally {
      setIsTitleSaving(false);
    }
  };

  const saveDebtAdviceSettings = async (
    reserve: number,
    strategy: DebtPaymentStrategy,
  ) => {
    if (isBudgetClosed) {
      showClosedBudgetWarning();
      return;
    }

    setIsDebtAdviceSaving(true);
    try {
      await saveMonthlyBudget({
        year,
        month,
        minimum_liquidity_reserve: reserve.toFixed(2),
        debt_payment_strategy: strategy,
      });
      await refreshBudget();
    } catch (error) {
      show({
        title: "No se pudo guardar la recomendación",
        message: getApiErrorMessage(error, "No se pudo guardar la reserva o estrategia."),
        type: "error",
        duration: 5000,
      });
    } finally {
      setIsDebtAdviceSaving(false);
    }
  };

  const handleLiquidityReserveBlur = () => {
    if (!budget) return;
    const reserve = Math.max(0, parseMoney(liquidityReserveDraft));
    setLiquidityReserveDraft(reserve.toFixed(2));
    if (reserve === parseMoney(budget.minimum_liquidity_reserve)) return;
    saveDebtAdviceSettings(reserve, budget.debt_payment_strategy);
  };

  const handleDebtStrategyChange = (event: ChangeEvent<HTMLSelectElement>) => {
    if (!budget) return;
    const strategy = event.target.value as DebtPaymentStrategy;
    saveDebtAdviceSettings(Math.max(0, parseMoney(liquidityReserveDraft)), strategy);
  };

  const handleReplicateMonthToggle = (targetMonth: number) => {
    setReplicateForm((current) => ({
      ...current,
      target_months: current.target_months.includes(targetMonth)
        ? current.target_months.filter((monthItem) => monthItem !== targetMonth)
        : [...current.target_months, targetMonth],
    }));
  };

  const handleReplicateBudget = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    if (!selectedReplicateMonths.length) {
      show({
        title: "Selecciona meses destino",
        message: "Elige al menos un mes distinto al presupuesto origen.",
        type: "warning",
        duration: 4000,
      });
      return;
    }

    const targetMonths = [...selectedReplicateMonths];
    const targetYear = replicateForm.target_year;
    setIsReplicating(true);

    try {
      if (!budget) return;
      const response = await replicateMonthlyBudget(budget.id, {
        target_months: targetMonths.map((targetMonth) => ({
          month: targetMonth,
          year: targetYear,
        })),
        copy_planned_amounts: replicateForm.copy_planned_amounts,
        copy_categories: replicateForm.copy_categories,
        copy_due_dates: replicateForm.copy_due_dates,
        copy_movements: false,
      });
      const affectedMonths =
        response.result.totals.created +
        response.result.totals.updated +
        response.result.totals.skipped;

      if (targetYear === year && targetMonths.includes(month)) {
        await refreshBudget();
      }
      if (view === "annual" && targetYear === year) {
        await refreshYearlySummary(targetYear);
      }

      show({
        title: "Presupuesto replicado",
        message: `${affectedMonths} meses actualizados. Se conservaron pagos y cuotas de deuda existentes.`,
        type: "success",
        icon: "success",
        duration: 5000,
      });
      setActiveModal(null);
    } catch (error) {
      show({
        title: "No se pudo replicar",
        message: getApiErrorMessage(error, "No se pudo replicar el presupuesto seleccionado."),
        type: "error",
        duration: 5000,
      });
    } finally {
      setIsReplicating(false);
    }
  };

  const handleCreateItem = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!budget || !newItemForm.section) {
      return;
    }
    if (isBudgetClosed) {
      showClosedBudgetWarning();
      setActiveModal(null);
      return;
    }

    setNewItemTouched({
      name: true,
      planned_amount: true,
      actual_amount: true,
    });

    if (Object.keys(newItemFormErrors).length > 0) {
      return;
    }

    if (isDebtNewItem) {
      if (!debtBudgetForm.debt_type) {
        show({
          title: "Tipo de deuda requerido",
          message: "Selecciona el tipo de deuda para registrar el crédito.",
          type: "warning",
          duration: 4000,
        });
        return;
      }

      if (isMicroLoanNewItem) {
        if (!debtBudgetForm.due_date) {
          show({
            title: "Vencimiento requerido",
            message: "Ingresa la fecha de vencimiento del microprestamo.",
            type: "warning",
            duration: 4000,
          });
          return;
        }
        if (
          debtBudgetForm.total_repayment_amount &&
          parseMoney(debtBudgetForm.total_repayment_amount) < parseMoney(newItemForm.planned_amount)
        ) {
          show({
            title: "Monto invalido",
            message: "El monto total a pagar no puede ser menor al monto desembolsado.",
            type: "warning",
            duration: 4000,
          });
          return;
        }
        if (
          !debtBudgetForm.total_repayment_amount &&
          !debtBudgetForm.tcea &&
          !debtBudgetForm.tcem
        ) {
          show({
            title: "Costo requerido",
            message: "Ingresa el monto total a pagar o una tasa para estimar el microprestamo.",
            type: "warning",
            duration: 4000,
          });
          return;
        }
        if (
          debtBudgetForm.payment_mode === "INSTALLMENTS" &&
          Number(debtBudgetForm.total_installments) <= 0
        ) {
          show({
            title: "Cuotas invalidas",
            message: "El numero de cuotas debe ser mayor a cero.",
            type: "warning",
            duration: 4000,
          });
          return;
        }
      } else if (
        shouldGenerateDebtSchedule &&
        (!debtBudgetForm.first_payment_date || Number(debtBudgetForm.total_installments) <= 0)
      ) {
        show({
          title: "Cronograma incompleto",
          message: "Ingresa la primera fecha de pago y el número de cuotas.",
          type: "warning",
          duration: 4000,
        });
        return;
      }

      setIsSaving(true);

      try {
        await createDebt(isMicroLoanNewItem ? {
          debt_type: debtBudgetForm.debt_type,
          name: newItemForm.name.trim(),
          principal_amount: newItemForm.planned_amount,
          disbursement_date: debtBudgetForm.disbursement_date,
          generate_schedule: true,
          provider_name: debtBudgetForm.provider_name.trim() || undefined,
          total_repayment_amount: debtBudgetForm.total_repayment_amount
            ? parseMoney(debtBudgetForm.total_repayment_amount)
            : undefined,
          tcea: debtBudgetForm.tcea
            ? parseMoney(debtBudgetForm.tcea)
            : undefined,
          tcem: debtBudgetForm.tcem ? parseMoney(debtBudgetForm.tcem) : undefined,
          due_date: debtBudgetForm.due_date,
          payment_mode: debtBudgetForm.payment_mode,
          payment_frequency:
            debtBudgetForm.payment_mode === "INSTALLMENTS"
              ? debtBudgetForm.payment_frequency || undefined
              : undefined,
          total_installments:
            debtBudgetForm.payment_mode === "INSTALLMENTS"
              ? debtBudgetForm.total_installments
              : 1,
          late_fee_amount: debtBudgetForm.late_fee_amount
            ? parseMoney(debtBudgetForm.late_fee_amount)
            : undefined,
          late_fee_daily_rate: debtBudgetForm.late_fee_daily_rate
            ? parseMoney(debtBudgetForm.late_fee_daily_rate)
            : undefined,
        } : {
          debt_type: debtBudgetForm.debt_type,
          name: newItemForm.name.trim(),
          principal_amount: newItemForm.planned_amount,
          annual_interest_rate: debtBudgetForm.annual_interest_rate || "0",
          tcea: debtBudgetForm.tcea || undefined,
          installment_amount: shouldGenerateDebtSchedule
            ? debtBudgetForm.installment_amount || undefined
            : undefined,
          insurance_annual_rate: shouldGenerateDebtSchedule
            ? debtBudgetForm.insurance_annual_rate || "0"
            : undefined,
          fee_amount: shouldGenerateDebtSchedule
            ? debtBudgetForm.fee_amount || "0"
            : undefined,
          total_installments: shouldGenerateDebtSchedule
            ? debtBudgetForm.total_installments
            : "0",
          disbursement_date: debtBudgetForm.disbursement_date,
          first_payment_date: shouldGenerateDebtSchedule
            ? debtBudgetForm.first_payment_date
            : null,
          generate_schedule: shouldGenerateDebtSchedule,
        });
        await refreshBudget();
        setNewItemForm((current) => ({
          section: current.section,
          name: "",
          description: "",
          planned_amount: "",
          actual_amount: "",
          due_date: "",
          priority: "medium",
          reminder_enabled: false,
          reminder_days_before: "3",
          amount_behavior: getDefaultAmountBehavior(current.section),
        }));
        setDebtBudgetForm((current) =>
          createInitialDebtBudgetForm(year, month, current.debt_type),
        );
        setDebtSchedulePreview(null);
        show({
          title: "Deuda registrada",
          message:
            "La deuda quedó registrada y vinculada a Créditos del presupuesto.",
          type: "success",
          icon: "success",
          duration: 4000,
        });
        setActiveModal(null);
      } catch (error) {
        show({
          title: "Error al registrar deuda",
          message: getApiErrorMessage(error, "No se pudo registrar la deuda."),
          type: "error",
          duration: 5000,
        });
      } finally {
        setIsSaving(false);
      }
      return;
    }

    const section = budget.sections.find((item) => item.key === newItemForm.section);
    const order = (section?.items.length ?? 0) + 1;

    setIsSaving(true);

    try {
      await saveMonthlyBudget({
        year,
        month,
        items: [
          {
            section: newItemForm.section,
            name: newItemForm.name.trim(),
            description: newItemForm.description.trim(),
            planned_amount: newItemForm.planned_amount || "0",
            due_date: newItemForm.due_date || null,
            priority: newItemForm.priority,
            reminder_enabled: newItemForm.reminder_enabled,
            reminder_days_before: Number(newItemForm.reminder_days_before) || 0,
            amount_behavior: newItemForm.amount_behavior,
            order,
          },
        ],
      });
      await refreshBudget();
      setNewItemForm((current) => ({
        section: current.section,
        name: "",
        description: "",
        planned_amount: "",
        actual_amount: "",
        due_date: "",
        priority: "medium",
        reminder_enabled: false,
        reminder_days_before: "3",
        amount_behavior: getDefaultAmountBehavior(current.section),
      }));
      show({
        title: "Línea creada",
        message: "La línea de presupuesto ha sido creada exitosamente.",
        type: "success",
        icon: "success",
        duration: 4000,
      });
      setActiveModal(null);
    } catch (error) {
      show({
        title: "Error al crear línea",
        message: getApiErrorMessage(error, "No se pudo crear la línea."),
        type: "error",
        duration: 5000,
      });
    } finally {
      setIsSaving(false);
    }
  };

  const handleSaveMovement = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    if (!budget || !movementTarget) return;

    if (isBudgetClosed) {
      show({
        title: "Presupuesto cerrado",
        message: "Reabre el mes para registrar movimientos.",
        type: "warning",
        duration: 4000,
      });
      return;
    }

    if (!validateMovementForm()) return;

    const amount = isFullMovementPayment
      ? parseMoney(movementTarget.item.pending_amount)
      : parseMoney(movementForm.amount);
    setIsMovementSaving(true);

    try {
      await registerBudgetMovement(movementTarget.item.id, {
        amount: amount.toFixed(2),
        movement_type: movementTarget.section.key,
        movement_date: movementForm.movement_date,
        description:
          (isFullMovementPayment ? "Pago total del monto planificado" : movementForm.description.trim()) ||
          `Registro en ${movementTarget.item.name}`,
      });

      setActiveModal(null);
      setMovementTarget(null);
      setIsFullMovementPayment(false);
      setMovementForm({
        amount: "",
        movement_date: "",
        description: "",
      });
      show({
        title: movementTarget.section.is_income
          ? "Ingreso registrado"
          : movementTarget.section.key === "expense"
            ? "Gasto registrado"
            : movementTarget.section.key === "bill"
              ? "Pago registrado"
              : "Movimiento registrado",
        message: "La pantalla se actualizó con los cálculos del backend.",
        type: "success",
        icon: "success",
        duration: 3000,
      });
      await refreshBudget();
    } catch (error) {
      show({
        title: "Error al registrar movimiento",
        message: getApiErrorMessage(error, "No se pudo registrar el movimiento."),
        type: "error",
        duration: 5000,
      });
    } finally {
      setIsMovementSaving(false);
    }
  };

  const handleDeleteItem = async () => {
    if (!budget || !deleteTarget) return;
    if (isBudgetClosed) {
      showClosedBudgetWarning();
      setDeleteTarget(null);
      return;
    }

    setIsDeletingItem(true);

    try {
      await deleteBudgetLineItem(budget.id, deleteTarget.item.id);
      await refreshBudget();
      setDeleteTarget(null);
      show({
        title: "Línea eliminada",
        message: "La línea fue retirada de tu presupuesto.",
        type: "success",
        icon: "success",
        duration: 3500,
      });
    } catch (error) {
      show({
        title: "No se pudo eliminar",
        message: getApiErrorMessage(error, "No se pudo eliminar esta línea del presupuesto."),
        type: "error",
        duration: 5000,
      });
    } finally {
      setIsDeletingItem(false);
    }
  };

  const handleDeleteMovement = async (movementId: string) => {
    if (!budget) return;
    if (isBudgetClosed) {
      showClosedBudgetWarning();
      return;
    }
    try {
      await deleteBudgetMovement(budget.id, movementId);
      await refreshBudget();
      show({
        title: "Movimiento eliminado",
        message: "El total real y el estado fueron recalculados.",
        type: "success",
        duration: 3000,
      });
    } catch (error) {
      show({
        title: "No se pudo eliminar el movimiento",
        message: getApiErrorMessage(error, "No se pudo retirar el movimiento."),
        type: "error",
        duration: 5000,
      });
    }
  };

  const handleReopenBudget = async () => {
    if (!budget || !window.confirm("¿Confirmas reabrir este mes? Las nuevas modificaciones quedarán auditadas.")) return;
    try {
      await reopenMonthlyBudget(budget.id);
      await refreshBudget();
      show({ title: "Mes reabierto", message: "Ya puedes registrar movimientos nuevamente.", type: "success", duration: 3500 });
    } catch (error) {
      show({ title: "No se pudo reabrir", message: getApiErrorMessage(error, "No se pudo reabrir este presupuesto."), type: "error", duration: 5000 });
    }
  };

  const deleteTargetIsDebt = deleteTarget?.section.key === "credit";
  const deleteTargetIsFixedIncome = Boolean(
    deleteTarget?.item.source_scheduled_transaction && deleteTarget.item.is_fixed_income,
  );
  const deleteTargetIsScheduledIncome = Boolean(
    deleteTarget?.item.source_scheduled_transaction && !deleteTarget.item.is_fixed_income,
  );
  const deleteIsProtected = deleteTargetIsFixedIncome;

  const jumpToAnnualMonth = (targetMonth: number) => {
    setMonth(targetMonth);
    setView("board");
  };

    return (
    <div className="budget-page">
      <BudgetHeader
        visibleBudgetTitle={budgetTitle}
        budgetTitle={budgetTitle}
        budget={budget}


        setBudgetTitle={setBudgetTitle}
        isTitleEditing={isTitleEditing}
        setIsTitleEditing={setIsTitleEditing}
        isTitleSaving={isTitleSaving}
        handleTitleSave={handleTitleSave}
        titleInputRef={titleInputRef}
        month={month}
        year={year}
        isLoading={isLoading}
        handlePeriodMove={handlePeriodMove}
        handleMonthChange={handleMonthChange}
        handleYearChange={handleYearChange}
      />

      <BudgetTabs
        view={view}
        setView={setView}
        budget={budget}
        isLoading={isLoading}
        openReplicateModal={openReplicateModal}
        handleReopenBudget={handleReopenBudget}
      />
      {budget && view !== "annual"
        ? budget.allocations
            .filter((allocation) => allocation.destination === "debt_advance" && allocation.debt)
            .map((allocation) => (
              <section className="budget-pending-advance" key={allocation.id}>
                <div>
                  <strong>Adelanto reservado para confirmar</strong>
                  <p>
                    Reservaste {formatMoney(allocation.amount)}. La deuda no se modifica hasta confirmar el abono.
                  </p>
                </div>
                <Link
                  to={`/debts?source=budget&debt=${allocation.debt}&extra=${allocation.amount}&date=${allocation.payment_date ?? ""}&allocation=${allocation.id}&strategy=same-payment`}
                >
                  Abrir simulador y confirmar
                </Link>
              </section>
            ))
        : null}

      {budget ? (
        <>
          <BudgetSummaryCards summary={summary} formatMoney={formatMoney} />
        
          {budget && view !== "annual" ? (
            <BudgetCreditCapacity
              budget={budget}
              debtAdvice={budget?.debt_advice}
              extraPaymentCapacity={extraPaymentCapacity}
              recommendations={recommendations}
              isDebtAdviceLoading={isDebtAdviceLoading}
              isDebtAdviceSaving={isDebtAdviceSaving}
              liquidityReserveDraft={liquidityReserveDraft}
              setLiquidityReserveDraft={setLiquidityReserveDraft}
              handleLiquidityReserveBlur={handleLiquidityReserveBlur}
              handleDebtStrategyChange={handleDebtStrategyChange}
              formatMoney={formatMoney}
              formatBudgetDate={formatBudgetDate}
              onOpenCreditSimulation={openCreditSimulationModal}
            />
          ) : null}
        </>
      ) : null}

      {isLoading ? (
        <section className="budget-loading">
          <div className="spinner"></div>
          <p>Cargando presupuesto...</p>
        </section>
      ) : null}

      {!isLoading && budget && view === "board" ? (
        <>
          <BudgetCardView
            budget={budget}
            month={month}
            year={year}
            openNewLineModal={openNewLineModal}
            setDeleteTarget={setDeleteTarget}
            handleRegisterMovement={openMovementModal}
            handleDeleteMovement={handleDeleteMovement}
            availableRealToday={Number(budget?.cash_flow_summary?.available?.real ?? 0)}
            formatMoney={formatMoney}
          />
        </>
      ) : null}

      {!isLoading && view === "annual" ? (
        <BudgetAnnualView
          isAnnualLoading={isAnnualLoading}
          annualBudget={annualBudget ?? null}
          month={month}
          jumpToAnnualMonth={jumpToAnnualMonth}
          formatMoney={formatMoney}
        />
      ) : null}

      {activeModal === "movement" && budget && movementTarget ? (
        <BudgetMovementModal
          target={movementTarget}
          form={movementForm}
          errors={movementErrors}
          isSaving={isMovementSaving}
          isBudgetClosed={Boolean(budget.is_closed)}
          isFullPayment={isFullMovementPayment}
          onFullPaymentChange={(checked) => {
            setIsFullMovementPayment(checked);
            setMovementErrors({});
          }}
          onChange={handleMovementFormChange}
          onCancel={() => {
            if (isMovementSaving) return;
            setActiveModal(null);
            setMovementTarget(null);
            setIsFullMovementPayment(false);
            setMovementErrors({});
          }}
          onSubmit={handleSaveMovement}
        />
      ) : null}

      {activeModal === "credit-simulation" ? (
        <CreditSimulationModal
          debts={budgetDebts}
          form={creditSimulationForm}
          errors={creditSimulationErrors}
          preview={creditSimulationPreview}
          isSimulating={isCreditSimulating}
          onChange={handleCreditSimulationChange}
          onCancel={() => {
            if (isCreditSimulating) return;
            setActiveModal(null);
            setCreditSimulationPreview(null);
            setCreditSimulationErrors({});
          }}
          onSubmit={handleCreditSimulationSubmit}
        />
      ) : null}

      {activeModal && activeModal !== "movement" && activeModal !== "close" && activeModal !== "credit-simulation" && budget ? (
        <div className="budget-modal-backdrop" role="presentation">
          <section
            className={`budget-modal${activeModal === "replicate" ? " budget-modal-wide" : ""}`}
            role="dialog"
            aria-modal="true"
            aria-labelledby="budget-modal-title"
          >
            <header className="budget-modal-header">
              <h2 id="budget-modal-title">
                {activeModal === "replicate"
                  ? "Replicar presupuesto"
                  : isDebtNewItem
                    ? "Nueva deuda"
                    : "Nueva línea"}
              </h2>
              <button
                type="button"
                onClick={() => setActiveModal(null)}
                aria-label="Cerrar modal"
              >
                <TablerIcon name="x" />
              </button>
            </header>

            {activeModal === "replicate" ? (
              <form
                className="budget-modal-form budget-replicate-form"
                onSubmit={handleReplicateBudget}
              >
                <div className="budget-replicate-grid">
                  <label>
                    Mes origen
                    <select
                      value={replicateForm.source_month}
                      onChange={(event) =>
                        setReplicateForm((current) => ({
                          ...current,
                          source_month: Number(event.target.value),
                          target_months: [],
                        }))
                      }
                    >
                      {MONTHS.map((label, index) => (
                        <option key={label} value={index + 1}>
                          {label}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label>
                    Año origen
                    <input
                      type="number"
                      min="2000"
                      max="2100"
                      value={replicateForm.source_year}
                      onChange={(event) =>
                        setReplicateForm((current) => ({
                          ...current,
                          source_year: Number(event.target.value),
                          target_months: [],
                        }))
                      }
                    />
                  </label>
                  <label>
                    Año destino
                    <input
                      type="number"
                      min="2000"
                      max="2100"
                      value={replicateForm.target_year}
                      onChange={(event) =>
                        setReplicateForm((current) => ({
                          ...current,
                          target_year: Number(event.target.value),
                          target_months: [],
                        }))
                      }
                    />
                  </label>
                </div>

                <fieldset className="budget-replicate-scope">
                  <legend>Meses destino</legend>
                  <div role="radiogroup" aria-label="Alcance de la réplica">
                    <button
                      type="button"
                      role="radio"
                      aria-checked={replicateForm.scope === "all"}
                      className={replicateForm.scope === "all" ? "active" : ""}
                      onClick={() =>
                        setReplicateForm((current) => ({ ...current, scope: "all" }))
                      }
                    >
                      Todo el año
                    </button>
                    <button
                      type="button"
                      role="radio"
                      aria-checked={replicateForm.scope === "selected"}
                      className={replicateForm.scope === "selected" ? "active" : ""}
                      onClick={() =>
                        setReplicateForm((current) => ({ ...current, scope: "selected" }))
                      }
                    >
                      Elegir meses
                    </button>
                  </div>
                </fieldset>

                {replicateForm.scope === "selected" ? (
                  <div className="budget-replicate-months" aria-label="Meses seleccionados">
                    {MONTHS.map((label, index) => {
                      const itemMonth = index + 1;
                      const isOrigin =
                        replicateForm.target_year === replicateForm.source_year &&
                        itemMonth === replicateForm.source_month;

                      return (
                        <label
                          className={isOrigin ? "disabled" : ""}
                          key={label}
                        >
                          <input
                            type="checkbox"
                            checked={replicateForm.target_months.includes(itemMonth)}
                            onChange={() => handleReplicateMonthToggle(itemMonth)}
                            disabled={isOrigin}
                          />
                          <span>{label}</span>
                        </label>
                      );
                    })}
                  </div>
                ) : (
                  <p className="budget-replicate-count">
                    Se aplicará a {selectedReplicateMonths.length} meses de {replicateForm.target_year}.
                  </p>
                )}

                <p className="budget-replicate-note">
                  Los pagos y movimientos reales nunca se copian.
                </p>
                <fieldset className="budget-replicate-options">
                  <legend>Copiar estructura prevista</legend>
                  <div className="replicate-option-grid">
                    {REPLICATE_OPTION_CARDS.map(({ field, title, description, locked }) => {
                      const checked = locked
                        ? false
                        : Boolean(replicateForm[field as keyof ReplicateBudgetForm]);

                      return (
                    <label
                      key={field}
                      className={`replicate-option-card${checked ? " selected" : ""}${locked ? " is-locked" : ""}`}
                    >
                      <input
                        className="replicate-option-input"
                        type="checkbox"
                        checked={checked}
                        disabled={locked}
                        onChange={(event) =>
                          setReplicateForm((current) => ({
                            ...current,
                            [field]: event.target.checked,
                          }))
                        }
                      />
                      <span className="replicate-option-control" aria-hidden="true" />
                      <span className="replicate-option-copy">
                        <strong>{title}</strong>
                        <small>{description}</small>
                      </span>
                      {locked ? <em>Seguro</em> : null}
                    </label>
                      );
                    })}
                  </div>
                </fieldset>
                <button
                  type="submit"
                  className="budget-panel-action"
                  disabled={isReplicating}
                >
                  <TablerIcon name="copy" size={18} />
                  {isReplicating ? "Replicando..." : "Replicar presupuesto"}
                </button>
              </form>
            ) : null}

            {activeModal === "new-line" ? (
              <form className="budget-modal-form" onSubmit={handleCreateItem}>
                <label>
                  Sección
                  <select
                    name="section"
                    value={newItemForm.section}
                    onChange={handleNewItemChange}
                  >
                    {budget.sections.map((section) => (
                      <option key={section.key} value={section.key}>
                        {section.label}
                      </option>
                    ))}
                  </select>
                </label>
                <label className={newItemTouched.name && newItemFormErrors.name ? "has-error" : ""}>
                  {isDebtNewItem ? "Nombre de deuda" : "Nombre"}
                  <input
                    name="name"
                    value={newItemForm.name}
                    onChange={handleNewItemChange}
                    placeholder={isDebtNewItem ? "Ej. Préstamo personal" : "Ej. Educación"}
                  />
                  {newItemTouched.name && newItemFormErrors.name ? (
                    <p className="field-error">{newItemFormErrors.name}</p>
                  ) : null}
                </label>
                <label className={newItemTouched.planned_amount && newItemFormErrors.planned_amount ? "has-error" : ""}>
                  {isDebtNewItem ? "Monto de deuda" : "Planificado"}
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    name="planned_amount"
                    value={newItemForm.planned_amount}
                    onChange={handleNewItemChange}
                  />
                  {newItemTouched.planned_amount && newItemFormErrors.planned_amount ? (
                    <p className="field-error">{newItemFormErrors.planned_amount}</p>
                  ) : null}
                </label>
                {isDebtNewItem ? (
                  <>
                    <label>
                      Tipo de deuda
                      <select
                        name="debt_type"
                        value={debtBudgetForm.debt_type}
                        onChange={handleDebtBudgetChange}
                        disabled={!debtTypes.length}
                      >
                        {debtTypes.map((type) => (
                          <option key={type.id} value={type.id}>
                            {type.code === "MICRO_LOAN" ? "Microprestamo / prestamo app" : type.name}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label>
                      Desembolso
                      <input
                        type="date"
                        name="disbursement_date"
                        value={debtBudgetForm.disbursement_date}
                        onChange={handleDebtBudgetChange}
                      />
                    </label>
                    {isMicroLoanNewItem ? (
                      <>
                        <label>
                          Entidad / app
                          <input
                            name="provider_name"
                            value={debtBudgetForm.provider_name}
                            onChange={handleDebtBudgetChange}
                            placeholder="Entidad libre"
                          />
                        </label>
                        <label>
                          Monto total a pagar
                          <input
                            type="number"
                            min="0"
                            step="0.01"
                            name="total_repayment_amount"
                            value={debtBudgetForm.total_repayment_amount}
                            onChange={handleDebtBudgetChange}
                            placeholder="0.00"
                          />
                        </label>
                        <div className="budget-debt-grid">
                          <label>
                            TCEA
                            <input
                              type="number"
                              min="0"
                              step="0.0001"
                              name="tcea"
                              value={debtBudgetForm.tcea}
                              onChange={handleDebtBudgetChange}
                              placeholder="0"
                            />
                          </label>
                          <label>
                            TCEM
                            <input
                              type="number"
                              min="0"
                              step="0.0001"
                              name="tcem"
                              value={debtBudgetForm.tcem}
                              onChange={handleDebtBudgetChange}
                              placeholder="0"
                            />
                          </label>
                        </div>
                        <div className="budget-debt-grid">
                          <label>
                            Penalidad fija
                            <input
                              type="number"
                              min="0"
                              step="0.01"
                              name="late_fee_amount"
                              value={debtBudgetForm.late_fee_amount}
                              onChange={handleDebtBudgetChange}
                              placeholder="0.00"
                            />
                          </label>
                          <label>
                            Penalidad diaria
                            <input
                              type="number"
                              min="0"
                              step="0.0001"
                              name="late_fee_daily_rate"
                              value={debtBudgetForm.late_fee_daily_rate}
                              onChange={handleDebtBudgetChange}
                              placeholder="0"
                            />
                          </label>
                        </div>
                        <label>
                          Fecha de vencimiento
                          <input
                            type="date"
                            name="due_date"
                            value={debtBudgetForm.due_date}
                            onChange={handleDebtBudgetChange}
                          />
                        </label>
                        <label>
                          Tipo de pago
                          <select
                            name="payment_mode"
                            value={debtBudgetForm.payment_mode}
                            onChange={handleDebtBudgetChange}
                          >
                            <option value="SINGLE_PAYMENT">Pago unico</option>
                            <option value="INSTALLMENTS">Cuotas</option>
                          </select>
                        </label>
                        {debtBudgetForm.payment_mode === "INSTALLMENTS" ? (
                          <div className="budget-debt-grid">
                            <label>
                              Frecuencia
                              <select
                                name="payment_frequency"
                                value={debtBudgetForm.payment_frequency}
                                onChange={handleDebtBudgetChange}
                              >
                                <option value="">Selecciona</option>
                                <option value="DAILY">Diario</option>
                                <option value="WEEKLY">Semanal</option>
                                <option value="BIWEEKLY">Quincenal</option>
                                <option value="MONTHLY">Mensual</option>
                              </select>
                            </label>
                            <label>
                              Numero de cuotas
                              <input
                                type="number"
                                min="1"
                                step="1"
                                name="total_installments"
                                value={debtBudgetForm.total_installments}
                                onChange={handleDebtBudgetChange}
                              />
                            </label>
                          </div>
                        ) : null}
                      </>
                    ) : (
                      <>
                        <label>
                          TEA
                          <input
                            type="number"
                            min="0"
                            step="0.0001"
                            name="annual_interest_rate"
                            value={debtBudgetForm.annual_interest_rate}
                            onChange={handleDebtBudgetChange}
                            placeholder="0"
                          />
                        </label>
                        <label>
                          TCEA
                          <input
                            type="number"
                            min="0"
                            step="0.0001"
                            name="tcea"
                            value={debtBudgetForm.tcea}
                            onChange={handleDebtBudgetChange}
                            placeholder="Se calcula al simular o puedes editarla"
                          />
                        </label>
                        <div className="budget-debt-grid">
                          <label>
                            Seguro anual
                            <input
                              type="number"
                              min="0"
                              step="0.0001"
                              name="insurance_annual_rate"
                              value={debtBudgetForm.insurance_annual_rate}
                              onChange={handleDebtBudgetChange}
                              placeholder="0"
                            />
                          </label>
                          <label>
                            Cargo por cuota
                            <input
                              type="number"
                              min="0"
                              step="0.01"
                              name="fee_amount"
                              value={debtBudgetForm.fee_amount}
                              onChange={handleDebtBudgetChange}
                              placeholder="0.00"
                            />
                          </label>
                        </div>
                        {selectedDebtType?.generates_schedule ? (
                          <label className="budget-debt-check">
                            <input
                              type="checkbox"
                              name="generate_schedule"
                              checked={debtBudgetForm.generate_schedule}
                              onChange={handleDebtBudgetChange}
                            />
                            <span>Generar cronograma de cuotas</span>
                          </label>
                        ) : null}
                        {shouldGenerateDebtSchedule ? (
                          <>
                        <div className="budget-debt-grid">
                          <label>
                            Cuotas
                            <input
                              type="number"
                              min="1"
                              step="1"
                              name="total_installments"
                              value={debtBudgetForm.total_installments}
                              onChange={handleDebtBudgetChange}
                            />
                          </label>
                          <label>
                            Primera cuota
                            <input
                              type="date"
                              name="first_payment_date"
                              value={debtBudgetForm.first_payment_date}
                              onChange={handleDebtBudgetChange}
                            />
                          </label>
                        </div>
                        <label>
                          Cuota mensual
                          <input
                            type="number"
                            min="0"
                            step="0.01"
                            name="installment_amount"
                            value={debtBudgetForm.installment_amount}
                            onChange={handleDebtBudgetChange}
                            placeholder="Simular o editar"
                          />
                        </label>
                        <button
                          type="button"
                          className="budget-debt-preview-button"
                          onClick={handlePreviewDebtSchedule}
                          disabled={isDebtPreviewing}
                        >
                          <TablerIcon name="calendar" />
                          {isDebtPreviewing ? "Simulando..." : "Simular cuota"}
                        </button>
                        {debtSchedulePreview ? (
                          <div className="budget-debt-preview">
                            <div>
                              <span>Cuota mensual</span>
                              <strong>{formatMoney(debtSchedulePreview.installment_amount)}</strong>
                            </div>
                            <div>
                              <span>TCEA</span>
                              <strong>{debtBudgetForm.tcea || debtSchedulePreview.tcea}%</strong>
                            </div>
                            <div>
                              <span>Seguro/cargos</span>
                              <strong>
                                {formatMoney(
                                  debtSchedulePreview.installments.reduce(
                                    (total, item) =>
                                      total +
                                      parseMoney(item.insurance_amount) +
                                      parseMoney(item.fees_amount),
                                    0,
                                  ),
                                )}
                              </strong>
                            </div>
                          </div>
                        ) : null}
                          </>
                        ) : null}
                      </>
                    )}
                    <p className="budget-debt-hint">
                      Deudas vinculadas a Créditos del presupuesto.
                    </p>
                  </>
                ) : (
                  <p className="budget-debt-hint">
                    Después de crear la línea registra pagos reales desde su tarjeta; cada movimiento conservará fecha y nota.
                  </p>
              )}
                {!isDebtNewItem && !selectedNewItemSection?.is_income ? (
                  <fieldset className="budget-management-fields">
                    <legend>Vencimiento y alerta</legend>
                    <label>
                      Comportamiento del monto
                      <select
                        name="amount_behavior"
                        value={newItemForm.amount_behavior}
                        onChange={handleNewItemChange}
                      >
                        {AMOUNT_BEHAVIOR_OPTIONS.map((option) => (
                          <option key={option.value} value={option.value}>
                            {option.label}
                          </option>
                        ))}
                      </select>
                    </label>
                    <div>
                      <label>
                        Fecha de vencimiento
                        <input
                          type="date"
                          name="due_date"
                          value={newItemForm.due_date}
                          onChange={handleNewItemChange}
                        />
                      </label>
                      <label>
                        Prioridad
                        <select
                          name="priority"
                          value={newItemForm.priority}
                          onChange={handleNewItemChange}
                        >
                          <option value="low">Baja</option>
                          <option value="medium">Media</option>
                          <option value="high">Alta</option>
                        </select>
                      </label>
                    </div>
                    <label className="budget-reminder-toggle">
                      <input
                        type="checkbox"
                        name="reminder_enabled"
                        checked={newItemForm.reminder_enabled}
                        onChange={handleNewItemChange}
                      />
                      Recordarme antes del vencimiento
                    </label>
                    {newItemForm.reminder_enabled ? (
                      <label>
                        Avisar días antes
                        <input
                          type="number"
                          min="0"
                          max="31"
                          name="reminder_days_before"
                          value={newItemForm.reminder_days_before}
                          onChange={handleNewItemChange}
                        />
                      </label>
                    ) : null}
                  </fieldset>
                ) : null}
                {!isDebtNewItem ? (
                  <label>
                  Nota
                  <textarea
                    name="description"
                    value={newItemForm.description}
                    onChange={handleNewItemChange}
                    rows={4}
                  />
                  </label>
                ) : null}
                {isDebtNewItem ? (
                  <p className="budget-debt-hint">
                    El vencimiento y la alerta alta se generan desde cada cuota del cronograma.
                  </p>
                ) : null}
                <button type="submit" className="budget-panel-action" disabled={isSaving}>
                  {isDebtNewItem ? "Registrar deuda" : "Crear línea"}
                </button>
              </form>
            ) : null}

          </section>
        </div>
      ) : null}

      <ConfirmDialog
        cancelLabel={deleteIsProtected ? "Entendido" : "Conservar"}
        confirmLabel="Eliminar"
        description={
          deleteTargetIsDebt
            ? `Eliminar "${deleteTarget?.item.name ?? ""}" retirará esta cuota del presupuesto de ${MONTHS[month - 1]} ${year}.`
            : deleteTargetIsFixedIncome
              ? "Este ingreso mensual es la base de tu presupuesto y no puede eliminarse."
              : deleteTargetIsScheduledIncome
                ? `Eliminar "${deleteTarget?.item.name ?? ""}" retirará este ingreso del presupuesto de ${MONTHS[month - 1]} ${year}.`
                : `Eliminar "${deleteTarget?.item.name ?? ""}" retirará esta línea y sus registros asociados del presupuesto.`
        }
        isBusy={isDeletingItem}
        isOpen={Boolean(deleteTarget)}
        note={
          deleteTargetIsDebt
            ? "La deuda y su cronograma continuarán disponibles en Deudas."
            : deleteTargetIsFixedIncome
              ? "Puedes actualizar sus valores desde la configuración correspondiente."
              : deleteTargetIsScheduledIncome
              ? "La programación del ingreso continuará activa para otros periodos."
              : "Esta acción no se puede deshacer."
        }
        onCancel={() => {
          if (!isDeletingItem) setDeleteTarget(null);
        }}
        onConfirm={deleteIsProtected ? undefined : handleDeleteItem}
        title={deleteIsProtected ? "Ingreso mensual protegido" : "¿Eliminar esta línea?"}
        tone={deleteIsProtected ? "warning" : "danger"}
      />
    </div>
  );
}

export default MonthlyBudget;
