import {
  type ChangeEvent,
  type FormEvent,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { Link } from "react-router-dom";
import {
  closeMonthlyBudget,
  createDebt,
  createBudgetMovement,
  deleteBudgetMovement,
  deleteBudgetLineItem,
  getAnnualBudget,
  getApiErrorMessage,
  getDebtInstallments,
  getDebtTypes,
  getDebts,
  getMonthlyBudget,
  previewDebtSchedule,
  replicateMonthlyBudget,
  reopenMonthlyBudget,
  saveMonthlyBudget,
  type AnnualBudget,
  type BudgetLineItem,
  type BudgetSection,
  type Debt,
  type DebtInstallment,
  type DebtSchedulePreviewResponse,
  type DebtType,
  type MonthlyBudget as MonthlyBudgetData,
} from "../utils/api";
import {
  buildMonthlyDebtRecommendation,
  DEBT_STRATEGY_DESCRIPTIONS,
  DEBT_STRATEGY_LABELS,
  type DebtPaymentStrategy,
} from "../utils/debtRecommendation";
import ConfirmDialog from "../components/ConfirmDialog";
import TablerIcon, { type TablerIconName } from "../components/TablerIcon";
import { useToast } from "../components/Toast/useToast";

type BudgetView = "board" | "list" | "annual";
type BudgetModal = "new-line" | "replicate" | "close" | null;

type ItemDraft = {
  name: string;
  description: string;
  planned_amount: string;
  actual_amount: string;
  due_date: string;
  order: number;
};

type EditableItemField = "name" | "planned_amount" | "actual_amount" | "due_date";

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
};

type DebtBudgetForm = {
  debt_type: string;
  annual_interest_rate: string;
  installment_amount: string;
  insurance_annual_rate: string;
  fee_amount: string;
  total_installments: string;
  disbursement_date: string;
  first_payment_date: string;
  generate_schedule: boolean;
};

type CardAmountDraft = {
  planned: string;
  actual: string;
};

type ReplicateBudgetForm = {
  source_year: number;
  source_month: number;
  target_year: number;
  scope: "all" | "selected";
  target_months: number[];
  copy_planned_amounts: boolean;
  copy_categories: boolean;
  copy_due_dates: boolean;
  copy_advisor_settings: boolean;
};

type CloseBudgetForm = {
  opening_balance: string;
  saving: string;
  debt_advance: string;
  debt: string;
};

type DeleteItemTarget = {
  item: BudgetLineItem;
  section: BudgetSection;
};

type BudgetItemStatus = {
  key: "pending" | "partial" | "paid" | "exceeded" | "favorable";
  label: string;
  cardTone: "todo" | "progress" | "done" | "risk";
  summary: string;
};

type DueStatus = {
  key: "scheduled" | "soon" | "overdue" | "settled";
  label: string;
};

const MONTHS = [
  "Enero",
  "Febrero",
  "Marzo",
  "Abril",
  "Mayo",
  "Junio",
  "Julio",
  "Agosto",
  "Setiembre",
  "Octubre",
  "Noviembre",
  "Diciembre",
];

const currencyFormatter = new Intl.NumberFormat("es-PE", {
  style: "currency",
  currency: "PEN",
});

const budgetDateFormatter = new Intl.DateTimeFormat("es-PE", {
  day: "numeric",
  month: "short",
  year: "numeric",
});

const pad = (value: number) => String(value).padStart(2, "0");

const getInitialPeriod = () => {
  const today = new Date();
  return {
    year: today.getFullYear(),
    month: today.getMonth() + 1,
  };
};

const parseMoney = (value: string | number | null | undefined) => {
  const amount = Number(value ?? 0);
  return Number.isFinite(amount) ? amount : 0;
};

const formatMoney = (value: string | number | null | undefined) =>
  currencyFormatter.format(parseMoney(value));

const formatBudgetDate = (value: string) =>
  budgetDateFormatter.format(new Date(`${value}T00:00:00`));

const toDateInputValue = (date: Date) =>
  `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;

const getDefaultExpenseDate = (year: number, month: number) => {
  const today = new Date();
  if (today.getFullYear() === year && today.getMonth() + 1 === month) {
    return toDateInputValue(today);
  }
  return `${year}-${pad(month)}-01`;
};

const getDefaultDebtDate = (year: number, month: number) =>
  getDefaultExpenseDate(year, month);

const createInitialDebtBudgetForm = (
  year: number,
  month: number,
  debtType = "",
): DebtBudgetForm => ({
  debt_type: debtType,
  annual_interest_rate: "",
  installment_amount: "",
  insurance_annual_rate: "",
  fee_amount: "",
  total_installments: "",
  disbursement_date: getDefaultDebtDate(year, month),
  first_payment_date: getDefaultDebtDate(year, month),
  generate_schedule: true,
});

const createReplicateBudgetForm = (year: number, month: number): ReplicateBudgetForm => ({
  source_year: year,
  source_month: month,
  target_year: year,
  scope: "all",
  target_months: [],
  copy_planned_amounts: true,
  copy_categories: true,
  copy_due_dates: true,
  copy_advisor_settings: true,
});

const getProgress = (
  plannedValue: string | number | null | undefined,
  actualValue: string | number | null | undefined,
) => {
  const planned = parseMoney(plannedValue);
  const actual = parseMoney(actualValue);
  if (planned <= 0) return actual > 0 ? 100 : 0;
  return Math.min(100, Math.round((actual / planned) * 100));
};

const getProgressTone = (
  plannedValue: string | number | null | undefined,
  actualValue: string | number | null | undefined,
) => {
  const planned = parseMoney(plannedValue);
  const ratio = planned > 0 ? parseMoney(actualValue) / planned : 0;
  if (ratio > 1) return "over";
  if (ratio >= 0.91) return "complete";
  if (ratio > 0.5) return "advanced";
  return "starting";
};

const getTicketKey = (section: BudgetSection, index: number) =>
  `${section.key.slice(0, 3).toUpperCase()}-${String(index + 1).padStart(2, "0")}`;

const getItemStatus = (section: BudgetSection, item: BudgetLineItem): BudgetItemStatus => {
  const planned = parseMoney(item.planned_amount);
  const actual = parseMoney(item.actual_amount);
  const difference = Math.abs(planned - actual);

  if (actual <= 0) {
    return {
      key: "pending",
      label: "Pendiente",
      cardTone: "todo",
      summary: section.is_income ? "Aún no recibido" : "Aún no registrado",
    };
  }

  if (section.is_income) {
    if (planned > 0 && actual > planned) {
      return {
        key: "favorable",
        label: "A favor",
        cardTone: "done",
        summary: `${formatMoney(difference)} adicional`,
      };
    }
    if (planned > 0 && actual < planned) {
      return {
        key: "partial",
        label: "Parcial",
        cardTone: "progress",
        summary: `${formatMoney(difference)} por recibir`,
      };
    }
    return {
      key: "paid",
      label: "Recibido",
      cardTone: "done",
      summary: "Ingreso completado",
    };
  }

  if (planned > 0 && actual > planned) {
    return {
      key: "exceeded",
      label: "Excedido",
      cardTone: "risk",
      summary: `${formatMoney(difference)} sobre plan`,
    };
  }

  if (planned > 0 && actual < planned) {
    if (section.key === "bill" || section.key === "expense") {
      return {
        key: "favorable",
        label: "A favor",
        cardTone: "done",
        summary: `${formatMoney(difference)} disponible`,
      };
    }
    return {
      key: "partial",
      label: "Parcial",
      cardTone: "progress",
      summary: `${formatMoney(difference)} por completar`,
    };
  }

  return {
    key: "paid",
    label: section.key === "saving" || section.key === "investment" ? "Aportado" : "Pagado",
    cardTone: "done",
    summary: section.key === "saving" || section.key === "investment" ? "Meta aportada" : "Pago completado",
  };
};

const getDueStatus = (dueDate: string, status: BudgetItemStatus): DueStatus => {
  if (status.key === "paid") return { key: "settled", label: "Pagado" };

  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const due = new Date(`${dueDate}T00:00:00`);
  const days = Math.ceil((due.getTime() - today.getTime()) / 86_400_000);

  if (days < 0) return { key: "overdue", label: `Vencido hace ${Math.abs(days)} día(s)` };
  if (days === 0) return { key: "soon", label: "Vence hoy" };
  if (days <= 7) return { key: "soon", label: `Vence pronto: ${days} día(s)` };
  return { key: "scheduled", label: `Faltan ${days} día(s)` };
};

const getSectionIcon = (sectionKey: string): TablerIconName => {
  if (sectionKey === "income") return "cash";
  if (sectionKey === "bill") return "receipt";
  if (sectionKey === "expense") return "receipt-2";
  if (sectionKey === "credit") return "credit-card";
  if (sectionKey === "saving") return "pig-money";
  if (sectionKey === "investment") return "target";
  return "wallet";
};

const getActualLabel = (section: BudgetSection) => {
  if (section.is_income) return "Recibido";
  if (section.key === "bill" || section.key === "credit") return "Pagado";
  if (section.key === "expense") return "Gastado";
  if (section.key === "saving" || section.key === "investment") return "Aportado";
  return "Ejecutado";
};

const getRemainingLabel = (section: BudgetSection) => {
  if (section.is_income) return "Por recibir";
  if (section.key === "bill" || section.key === "credit") return "Por pagar";
  if (section.key === "expense") return "Disponible";
  if (section.key === "saving" || section.key === "investment") return "Por completar";
  return "Pendiente";
};

const getCardRecordLabels = (section: BudgetSection) => {
  if (section.is_income) {
    return {
      planned: "Añadir previsto",
      actual: "Añadir recibido",
      button: "Registrar ingreso",
    };
  }
  if (section.key === "bill") {
    return {
      planned: "Añadir previsto",
      actual: "Añadir pago",
      button: "Registrar pago",
    };
  }
  if (section.key === "expense") {
    return {
      planned: "Añadir presupuesto",
      actual: "Añadir gasto",
      button: "Registrar gasto",
    };
  }
  return {
    planned: "Añadir planificado",
    actual: "Añadir real",
    button: "Registrar monto",
  };
};

function MonthlyBudget() {
  const initialPeriod = useMemo(() => getInitialPeriod(), []);
  const [year, setYear] = useState(initialPeriod.year);
  const [month, setMonth] = useState(initialPeriod.month);
  const periodRef = useRef(initialPeriod);
  const pendingListSavesRef = useRef(0);
  const [view, setView] = useState<BudgetView>("board");
  const [budget, setBudget] = useState<MonthlyBudgetData | null>(null);
  const [annualBudget, setAnnualBudget] = useState<AnnualBudget | null>(null);
  const [activeModal, setActiveModal] = useState<BudgetModal>(null);
  const [itemDrafts, setItemDrafts] = useState<Record<string, ItemDraft>>({});
  const [cardAmounts, setCardAmounts] = useState<Record<string, CardAmountDraft>>({});
  const [budgetTitle, setBudgetTitle] = useState("");
  const titleInputRef = useRef<HTMLInputElement | null>(null);
  const [isTitleEditing, setIsTitleEditing] = useState(false);
  const [isTitleSaving, setIsTitleSaving] = useState(false);
  const [replicateForm, setReplicateForm] = useState<ReplicateBudgetForm>(() =>
    createReplicateBudgetForm(initialPeriod.year, initialPeriod.month),
  );
  const [selectedSectionKey, setSelectedSectionKey] = useState("");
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
  });
  const [debtTypes, setDebtTypes] = useState<DebtType[]>([]);
  const [budgetDebts, setBudgetDebts] = useState<Debt[]>([]);
  const [installmentsByDebt, setInstallmentsByDebt] = useState<Record<string, DebtInstallment[]>>({});
  const [liquidityReserveDraft, setLiquidityReserveDraft] = useState("500.00");
  const [debtSchedulePreview, setDebtSchedulePreview] =
    useState<DebtSchedulePreviewResponse | null>(null);
  const [debtBudgetForm, setDebtBudgetForm] = useState<DebtBudgetForm>(() =>
    createInitialDebtBudgetForm(initialPeriod.year, initialPeriod.month),
  );
  const [isLoading, setIsLoading] = useState(true);
  const [isAnnualLoading, setIsAnnualLoading] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [isDebtPreviewing, setIsDebtPreviewing] = useState(false);
  const [isDebtAdviceLoading, setIsDebtAdviceLoading] = useState(false);
  const [isDebtAdviceSaving, setIsDebtAdviceSaving] = useState(false);
  const [isExpenseSaving, setIsExpenseSaving] = useState(false);
  const [isReplicating, setIsReplicating] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<DeleteItemTarget | null>(null);
  const [isDeletingItem, setIsDeletingItem] = useState(false);
  const [isClosing, setIsClosing] = useState(false);
  const [closeForm, setCloseForm] = useState<CloseBudgetForm>({
    opening_balance: "",
    saving: "",
    debt_advance: "",
    debt: "",
  });
  const { show } = useToast();

  useEffect(() => {
    periodRef.current = { year, month };
  }, [month, year]);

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
  const [cardErrors, setCardErrors] = useState<Record<string, { planned?: string; actual?: string }>>({});

  const openNewLineModal = () => {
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

  const openCloseModal = () => {
    setCloseForm({
      opening_balance: "",
      saving: "",
      debt_advance: "",
      debt: budgetDebts[0]?.id ?? "",
    });
    setActiveModal("close");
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

  const shouldGenerateDebtSchedule = Boolean(
    selectedDebtType?.generates_schedule && debtBudgetForm.generate_schedule,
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

  const selectedSection = useMemo(
    () => budget?.sections.find((section) => section.key === selectedSectionKey) ?? null,
    [budget, selectedSectionKey],
  );

  const financialControl = useMemo(() => {
    if (!budget) return null;
    const totalFor = (key: string) => {
      const section = budget.sections.find((item) => item.key === key);
      return {
        planned: parseMoney(section?.planned_total),
        actual: parseMoney(section?.actual_total),
      };
    };
    const income = totalFor("income");
    const bills = totalFor("bill");
    const expenses = totalFor("expense");
    const credits = totalFor("credit");
    const savings = totalFor("saving");
    const investments = totalFor("investment");
    const reserved = {
      planned: savings.planned + investments.planned,
      actual: savings.actual + investments.actual,
    };
    const plannedPayments =
      bills.planned + expenses.planned + credits.planned + reserved.planned;
    const actualPayments =
      bills.actual + expenses.actual + credits.actual + reserved.actual;

    return {
      income,
      bills,
      expenses,
      credits,
      reserved,
      availableProjected: parseMoney(budget.opening_balance) + income.planned - plannedPayments,
      availableReal: parseMoney(budget.opening_balance) + income.actual - actualPayments,
    };
  }, [budget]);

  const debtRecommendation = useMemo(() => {
    if (!budget || !financialControl) return null;
    const pendingCreditPayment = Math.max(
      0,
      financialControl.credits.planned - financialControl.credits.actual,
    );
    const local = buildMonthlyDebtRecommendation({
      debts: budgetDebts,
      installmentsByDebt,
      availableReal: financialControl.availableReal,
      minimumReserve: parseMoney(budget.minimum_liquidity_reserve),
      pendingRegularPayment: pendingCreditPayment,
      strategy: budget.debt_payment_strategy,
    });
    const authoritative = budget.debt_advice.recommendation;
    if (!authoritative) {
      return {
        ...local,
        availableForAdvance: parseMoney(budget.debt_advice.capacity),
      };
    }
    const targetDebt = budgetDebts.find((debt) => debt.id === authoritative.debt_id) ?? null;
    if (!targetDebt) return local;
    const localProjection = local.projection;
    return {
      ...local,
      availableReal: parseMoney(budget.debt_advice.available_real),
      minimumReserve: parseMoney(budget.debt_advice.minimum_reserve),
      availableForAdvance: parseMoney(budget.debt_advice.capacity),
      recommendedAdvance: parseMoney(authoritative.amount),
      maintainedFreeCash: Math.max(
        0,
        parseMoney(budget.debt_advice.capacity) - parseMoney(authoritative.amount),
      ),
      targetDebt,
      projection: {
        debt: targetDebt,
        amount: parseMoney(authoritative.amount),
        standardMonths: localProjection?.standardMonths ?? 0,
        projectedMonths: localProjection?.projectedMonths ?? 0,
        monthsSaved: authoritative.months_saved,
        interestSavings: parseMoney(authoritative.avoided_interest),
        projectedEndDate: authoritative.projected_end_date,
      },
    };
  }, [budget, budgetDebts, financialControl, installmentsByDebt]);

  const simulatorRecommendationLink = useMemo(() => {
    const projection = debtRecommendation?.projection;
    if (!projection) return "/debts";
    const params = new URLSearchParams({
      debt: projection.debt.id,
      extra: projection.amount.toFixed(2),
      liquidity: debtRecommendation.maintainedFreeCash.toFixed(2),
      strategy: "same-payment",
      source: "budget",
    });
    return `/debts?${params.toString()}`;
  }, [debtRecommendation]);

  const hydrateBudget = useCallback((nextBudget: MonthlyBudgetData) => {
    const nextDrafts = nextBudget.sections.reduce<Record<string, ItemDraft>>(
      (drafts, section) => {
        section.items.forEach((item) => {
          drafts[item.id] = {
            name: item.name,
            description: item.description ?? "",
            planned_amount: item.planned_amount,
            actual_amount: item.manual_actual_amount,
            due_date: item.due_date ?? "",
            order: item.order,
          };
        });
        return drafts;
      },
      {},
    );
    const firstSection = nextBudget.sections[0]?.key ?? "";

    setBudget(nextBudget);
    setBudgetTitle(nextBudget.title ?? "");
    setLiquidityReserveDraft(nextBudget.minimum_liquidity_reserve);
    setIsTitleEditing(false);
    setItemDrafts(nextDrafts);
    setCardAmounts({});
    setCardErrors({});
    setSelectedSectionKey((current) =>
      nextBudget.sections.some((section) => section.key === current)
        ? current
        : firstSection,
    );
    setNewItemForm((current) => ({
      ...current,
      section: nextBudget.sections.some((section) => section.key === current.section)
        ? current.section
        : firstSection,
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
        const schedules = await Promise.all(
          debts.map(async (debt) => [debt.id, await getDebtInstallments(debt.id)] as const),
        );
        if (!active) return;
        setBudgetDebts(debts);
        setInstallmentsByDebt(Object.fromEntries(schedules));
      } catch (error) {
        if (active) {
          setBudgetDebts([]);
          setInstallmentsByDebt({});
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
    let active = true;

    async function loadMonthlyBudget() {
      setIsLoading(true);

      try {
        const nextBudget = await getMonthlyBudget(year, month);
        if (!active) return;
        hydrateBudget(nextBudget);
      } catch (error) {
        if (active) {
          setBudget(null);
          show({
            title: "Error al cargar presupuesto",
            message: getApiErrorMessage(error, "No se pudo cargar el presupuesto mensual."),
            type: "error",
            duration: 5000,
          });
        }
      } finally {
        if (active) {
          setIsLoading(false);
        }
      }
    }

    loadMonthlyBudget();

    return () => {
      active = false;
    };
  }, [hydrateBudget, month, year, show]);

  useEffect(() => {
    if (view !== "annual") return;
    let active = true;

    async function loadAnnualBudget() {
      setIsAnnualLoading(true);

      try {
        const data = await getAnnualBudget(year);
        if (active) {
          setAnnualBudget(data);
        }
      } catch (error) {
        if (active) {
          setAnnualBudget(null);
          show({
            title: "Error al cargar resumen anual",
            message: getApiErrorMessage(error, "No se pudo cargar el resumen anual."),
            type: "error",
            duration: 5000,
          });
        }
      } finally {
        if (active) {
          setIsAnnualLoading(false);
        }
      }
    }

    loadAnnualBudget();

    return () => {
      active = false;
    };
  }, [view, year, show]);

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

  const handleDraftChange = (
    itemId: string,
    field: keyof ItemDraft,
    value: string,
  ) => {
    setItemDrafts((current) => ({
      ...current,
      [itemId]: {
        ...current[itemId],
        [field]: field === "order" ? Number(value) : value,
      },
    }));
  };

  const handleListItemBlur = async (
    item: BudgetLineItem,
    field: EditableItemField,
  ) => {
    const draft = itemDrafts[item.id];
    if (!draft) return;

    const originalValue =
      field === "actual_amount"
        ? item.manual_actual_amount
        : field === "due_date"
          ? item.due_date ?? ""
          : item[field];
    const draftValue = draft[field];
    const value =
      field === "name" || field === "due_date"
        ? draftValue.trim()
        : draftValue.trim() || "0";

    if (field === "name" && !value) {
      setItemDrafts((current) => ({
        ...current,
        [item.id]: {
          ...current[item.id],
          name: item.name,
        },
      }));
      show({
        title: "Nombre requerido",
        message: "La línea debe conservar un nombre.",
        type: "warning",
        duration: 3500,
      });
      return;
    }

    const hasChanged =
      field === "name" || field === "due_date"
        ? value !== originalValue
        : parseMoney(value) !== parseMoney(originalValue);
    if (!hasChanged) {
      if (draftValue !== originalValue) {
        setItemDrafts((current) => ({
          ...current,
          [item.id]: {
            ...current[item.id],
            [field]: originalValue,
          },
        }));
      }
      return;
    }

    const fieldUpdate =
      field === "name"
        ? { name: value }
        : field === "due_date"
          ? { due_date: value || null }
        : field === "planned_amount"
          ? { planned_amount: value }
          : { actual_amount: value };
    const savedPeriod = { year, month };

    pendingListSavesRef.current += 1;

    try {
      await saveMonthlyBudget({
        year: savedPeriod.year,
        month: savedPeriod.month,
        items: [{ id: item.id, ...fieldUpdate }],
      });
      setItemDrafts((current) => {
        const currentDraft = current[item.id];
        if (!currentDraft || currentDraft[field] !== draftValue) return current;

        return {
          ...current,
          [item.id]: {
            ...currentDraft,
            [field]: value,
          },
        };
      });
    } catch (error) {
      setItemDrafts((current) => {
        const currentDraft = current[item.id];
        if (!currentDraft || currentDraft[field] !== draftValue) return current;

        return {
          ...current,
          [item.id]: {
            ...currentDraft,
            [field]: originalValue,
          },
        };
      });
      show({
        title: "No se pudo actualizar",
        message: getApiErrorMessage(error, "No se pudo guardar el cambio de esta línea."),
        type: "error",
        duration: 5000,
      });
    } finally {
      pendingListSavesRef.current -= 1;
      if (pendingListSavesRef.current === 0) {
        try {
          const refreshedBudget = await getMonthlyBudget(savedPeriod.year, savedPeriod.month);
          if (
            periodRef.current.year === savedPeriod.year &&
            periodRef.current.month === savedPeriod.month
          ) {
            setBudget(refreshedBudget);
          }
        } catch (error) {
          show({
            title: "No se pudo actualizar el resumen",
            message: getApiErrorMessage(error, "Vuelve a abrir el periodo para actualizar los totales."),
            type: "warning",
            duration: 4000,
          });
        }
      }
    }
  };

  const handleItemManagementChange = async (
    item: BudgetLineItem,
    update: {
      priority?: "low" | "medium" | "high";
      reminder_enabled?: boolean;
      reminder_days_before?: number;
    },
  ) => {
    try {
      const response = await saveMonthlyBudget({
        year,
        month,
        items: [{ id: item.id, ...update }],
      });
      hydrateBudget(response.budget);
    } catch (error) {
      show({
        title: "No se pudo actualizar la alerta",
        message: getApiErrorMessage(error, "No se pudo guardar la configuración de vencimiento."),
        type: "error",
        duration: 5000,
      });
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
    setNewItemForm((current) => ({
      ...current,
      [name]: checked ?? value,
    }));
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
    setDebtSchedulePreview(null);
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

  const handleCardAmountChange = (
    itemId: string,
    field: keyof CardAmountDraft,
    value: string,
  ) => {
    setCardAmounts((current) => ({
      ...current,
      [itemId]: {
        planned: current[itemId]?.planned ?? "",
        actual: current[itemId]?.actual ?? "",
        [field]: value,
      },
    }));

    // Dynamic error clearing/validation as the user types
    const numValue = parseMoney(value);
    const isValid = value.trim() !== "" && numValue > 0;

    setCardErrors((current) => {
      const itemErrors = current[itemId] ? { ...current[itemId] } : {};
      if (isValid) {
        delete itemErrors[field];
      } else {
        itemErrors[field] = "El valor debe ser mayor a 0";
      }
      return {
        ...current,
        [itemId]: itemErrors,
      };
    });
  };

  const handleTitleSave = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!budget) return;

    const nextTitle = budgetTitle.trim();
    const savedPeriod = { year, month };
    setIsTitleSaving(true);

    try {
      const response = await saveMonthlyBudget({
        year: savedPeriod.year,
        month: savedPeriod.month,
        title: nextTitle || null,
      });
      if (
        periodRef.current.year === savedPeriod.year &&
        periodRef.current.month === savedPeriod.month
      ) {
        hydrateBudget(response.budget);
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
    setIsDebtAdviceSaving(true);
    try {
      const response = await saveMonthlyBudget({
        year,
        month,
        minimum_liquidity_reserve: reserve.toFixed(2),
        debt_payment_strategy: strategy,
      });
      hydrateBudget(response.budget);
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
      const response = await replicateMonthlyBudget({
        source_year: replicateForm.source_year,
        source_month: replicateForm.source_month,
        target_year: targetYear,
        target_months: targetMonths,
        copy_planned_amounts: replicateForm.copy_planned_amounts,
        copy_categories: replicateForm.copy_categories,
        copy_due_dates: replicateForm.copy_due_dates,
        copy_advisor_settings: replicateForm.copy_advisor_settings,
      });
      const affectedMonths = response.result.months.filter(
        (item) => !item.skipped_source,
      ).length;

      if (targetYear === year && targetMonths.includes(month)) {
        const refreshedBudget = await getMonthlyBudget(year, month);
        hydrateBudget(refreshedBudget);
      }
      if (view === "annual" && targetYear === year) {
        setAnnualBudget(await getAnnualBudget(year));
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

      if (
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
        const response = await createDebt({
          debt_type: debtBudgetForm.debt_type,
          name: newItemForm.name.trim(),
          principal_amount: newItemForm.planned_amount,
          annual_interest_rate: debtBudgetForm.annual_interest_rate || "0",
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
        const refreshedBudget = await getMonthlyBudget(year, month);
        hydrateBudget(refreshedBudget);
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
        }));
        setDebtBudgetForm((current) =>
          createInitialDebtBudgetForm(year, month, current.debt_type),
        );
        setDebtSchedulePreview(null);
        show({
          title: "Deuda registrada",
          message:
            response.message ??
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
      const response = await saveMonthlyBudget({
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
            order,
          },
        ],
      });
      hydrateBudget(response.budget);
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
      }));
      show({
        title: "Línea creada",
        message: response.message ?? "La línea de presupuesto ha sido creada exitosamente.",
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

  const handleAddCardAmount = async (section: BudgetSection, item: BudgetLineItem) => {
    if (!budget || budget.is_closed || section.key === "credit") return;

    const cardDraft = cardAmounts[item.id] ?? { planned: "", actual: "" };
    const plannedAmount = parseMoney(cardDraft.planned);
    const actualAmount = parseMoney(cardDraft.actual);
    const isPlannedDisabled = Boolean(item.source_scheduled_transaction);

    let hasPlannedError = false;
    let hasActualError = false;

    if (!isPlannedDisabled) {
      if (cardDraft.planned.trim() !== "") {
        if (plannedAmount <= 0) {
          hasPlannedError = true;
        }
      } else {
        if (cardDraft.actual.trim() === "" || actualAmount <= 0) {
          hasPlannedError = true;
        }
      }
    }

    if (cardDraft.actual.trim() !== "") {
      if (actualAmount <= 0) {
        hasActualError = true;
      }
    } else {
      if (isPlannedDisabled || cardDraft.planned.trim() === "" || plannedAmount <= 0) {
        hasActualError = true;
      }
    }

    if (hasPlannedError || hasActualError) {
      setCardErrors((current) => ({
        ...current,
        [item.id]: {
          planned: hasPlannedError ? "El valor debe ser mayor a 0" : undefined,
          actual: hasActualError ? "El valor debe ser mayor a 0" : undefined,
        },
      }));
      return;
    }

    setIsExpenseSaving(true);

    try {
      if (plannedAmount > 0) {
        await saveMonthlyBudget({
          year,
          month,
          items: [
            {
              id: item.id,
              planned_amount: (parseMoney(item.planned_amount) + plannedAmount).toFixed(2),
              order: item.order,
            },
          ],
        });
      }

      if (actualAmount > 0) {
          const response = await createBudgetMovement(budget.id, item.id, {
            amount: actualAmount.toFixed(2),
            date: getDefaultExpenseDate(year, month),
            description: `Registro en ${item.name}`,
          });
          hydrateBudget(response.budget);
      } else {
        const refreshedBudget = await getMonthlyBudget(year, month);
        hydrateBudget(refreshedBudget);
      }

      setCardAmounts((current) => ({
        ...current,
        [item.id]: { planned: "", actual: "" },
      }));
      setCardErrors((current) => {
        const next = { ...current };
        delete next[item.id];
        return next;
      });
      show({
        title: section.is_income
          ? "Ingreso registrado"
          : section.key === "expense"
            ? "Gasto registrado"
            : section.key === "bill"
              ? "Pago registrado"
              : "Monto registrado",
        message: "El registro se actualizó correctamente.",
        type: "success",
        icon: "success",
        duration: 3000,
      });
    } catch (error) {
      show({
        title: "Error al agregar monto",
        message: getApiErrorMessage(error, "No se pudo agregar el monto."),
        type: "error",
        duration: 5000,
      });
    } finally {
      setIsExpenseSaving(false);
    }
  };

  const handleDeleteItem = async () => {
    if (!budget || !deleteTarget) return;

    setIsDeletingItem(true);

    try {
      const response = await deleteBudgetLineItem(budget.id, deleteTarget.item.id);
      hydrateBudget(response.budget);
      setDeleteTarget(null);
      show({
        title: "Línea eliminada",
        message: response.message ?? "La línea fue retirada de tu presupuesto.",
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
    if (!budget || budget.is_closed) return;
    try {
      const response = await deleteBudgetMovement(budget.id, movementId);
      hydrateBudget(response.budget);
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

  const handleCloseBudget = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!budget) return;
    const allocations = [
      { destination: "opening_balance" as const, amount: closeForm.opening_balance },
      { destination: "saving" as const, amount: closeForm.saving },
      { destination: "debt_advance" as const, amount: closeForm.debt_advance, debt: closeForm.debt || null },
    ].filter((allocation) => parseMoney(allocation.amount) > 0);
    setIsClosing(true);
    try {
      const response = await closeMonthlyBudget(budget.id, allocations);
      hydrateBudget(response.budget);
      setActiveModal(null);
      show({
        title: "Mes cerrado",
        message: "Se guardó el resumen final y se bloquearon modificaciones.",
        type: "success",
        icon: "success",
        duration: 5000,
      });
    } catch (error) {
      show({
        title: "No se pudo cerrar el mes",
        message: getApiErrorMessage(error, "Revisa que la distribución no exceda tu saldo final."),
        type: "error",
        duration: 5000,
      });
    } finally {
      setIsClosing(false);
    }
  };

  const handleReopenBudget = async () => {
    if (!budget || !window.confirm("¿Confirmas reabrir este mes? Las nuevas modificaciones quedarán auditadas.")) return;
    try {
      const response = await reopenMonthlyBudget(budget.id);
      hydrateBudget(response.budget);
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

  const renderBudgetCard = (
    section: BudgetSection,
    item: BudgetLineItem,
    index: number,
  ) => {
    const status = getItemStatus(section, item);
    const progress = getProgress(item.planned_amount, item.actual_amount);
    const progressTone = getProgressTone(item.planned_amount, item.actual_amount);
    const isDebtSection = section.key === "credit";
    const actualLabel = getActualLabel(section);
    const remainingLabel = getRemainingLabel(section);
    const recordLabels = getCardRecordLabels(section);
    const dueStatus = item.due_date ? getDueStatus(item.due_date, status) : null;

    return (
      <article
        className={`budget-goal-card section-${section.key} ${status.cardTone}`}
        key={item.id}
      >
        <header className="goal-card-header">
          <span className={`goal-card-icon icon-${section.key}`} aria-hidden="true">
            <TablerIcon name={getSectionIcon(section.key)} />
          </span>
          <div>
            <h2>{item.name}</h2>
            <span>{section.label} - {getTicketKey(section, index)}</span>
            {item.is_fixed_income ? (
              <em className="goal-card-badge">Ingreso fijo</em>
            ) : null}
            <em className={`budget-status-pill ${status.key}`}>{status.label}</em>
          </div>
          <button
            type="button"
            className="goal-card-delete"
            aria-label={`Eliminar ${item.name}`}
            onClick={() => setDeleteTarget({ item, section })}
            disabled={Boolean(budget?.is_closed)}
          >
            <TablerIcon name="trash" size={20} />
          </button>
        </header>

        <strong className="goal-card-amount">
          {formatMoney(item.planned_amount)}
        </strong>

        <div className={`goal-progress ${progressTone}`} aria-hidden="true">
          <span style={{ width: `${progress}%` }} />
        </div>

        <div className="goal-progress-copy">
          <span>
            {actualLabel}{" "}
            <strong>{formatMoney(item.actual_amount)}</strong>
          </span>
          <b>{progress}%</b>
        </div>

        <dl className="goal-card-meta">
          <div>
            <dt>Periodo</dt>
            <dd>{MONTHS[month - 1]} {year}</dd>
          </div>
          <div>
            <dt>{remainingLabel}</dt>
            <dd>
              {formatMoney(
                Math.max(
                  0,
                  parseMoney(item.planned_amount) - parseMoney(item.actual_amount),
                ),
              )}
            </dd>
          </div>
          <div>
            <dt>Variación</dt>
            <dd className={`budget-variance ${status.key}`}>{status.summary}</dd>
          </div>
          {item.due_date && dueStatus ? (
            <div className="goal-deadline">
              <dt>Vencimiento</dt>
              <dd>
                {formatBudgetDate(item.due_date)}
                <small className={`due-status ${dueStatus.key}`}>{dueStatus.label}</small>
              </dd>
            </div>
          ) : null}
          {item.due_date ? (
            <div>
              <dt>Alerta</dt>
              <dd className="goal-reminder">
                {item.reminder_enabled
                  ? `${item.reminder_days_before} día(s) antes`
                  : "Desactivada"}{" "}
                · {item.priority_label}
              </dd>
            </div>
          ) : null}
        </dl>

        {isDebtSection ? (
          <div className="goal-card-debt-panel">
            <span>Cronograma y pagos</span>
            <Link to="/debts">
              <TablerIcon name="credit-card" />
              Gestionar deuda
            </Link>
          </div>
        ) : (
          <div className="goal-card-register">
            <div className="goal-card-register-fields">
              <label htmlFor={`card-planned-${item.id}`} className={cardErrors[item.id]?.planned ? "has-error" : ""}>
                {recordLabels.planned}
                <input
                  id={`card-planned-${item.id}`}
                  type="number"
                  min="0"
                  step="0.01"
                  value={cardAmounts[item.id]?.planned ?? ""}
                  onChange={(event) =>
                    handleCardAmountChange(item.id, "planned", event.target.value)
                  }
                  placeholder="0.00"
                  disabled={Boolean(item.source_scheduled_transaction)}
                  readOnly={Boolean(budget?.is_closed)}
                />
                {cardErrors[item.id]?.planned ? (
                  <p className="field-error">{cardErrors[item.id].planned}</p>
                ) : null}
              </label>
              <label htmlFor={`card-actual-${item.id}`} className={cardErrors[item.id]?.actual ? "has-error" : ""}>
                {recordLabels.actual}
                <input
                  id={`card-actual-${item.id}`}
                  type="number"
                  min="0"
                  step="0.01"
                  value={cardAmounts[item.id]?.actual ?? ""}
                  onChange={(event) =>
                    handleCardAmountChange(item.id, "actual", event.target.value)
                  }
                  placeholder="0.00"
                  disabled={Boolean(budget?.is_closed)}
                />
                {cardErrors[item.id]?.actual ? (
                  <p className="field-error">{cardErrors[item.id].actual}</p>
                ) : null}
              </label>
            </div>
            <button
              type="button"
              onClick={() => handleAddCardAmount(section, item)}
              disabled={isExpenseSaving || Boolean(budget?.is_closed)}
            >
              {recordLabels.button}
            </button>
          </div>
        )}
        <details className="budget-movement-history">
          <summary>
            Movimientos reales <strong>{formatMoney(item.actual_amount)}</strong>
          </summary>
          {item.movements.length ? (
            <ul>
              {item.movements.map((movement) => (
                <li key={`${movement.source}-${movement.id}`}>
                  <div>
                    <strong>{formatMoney(movement.amount)}</strong>
                    <span>{formatBudgetDate(movement.date)} · {movement.description || "Sin nota"}</span>
                  </div>
                  {movement.editable && !budget?.is_closed ? (
                    <button type="button" onClick={() => handleDeleteMovement(movement.id)}>
                      Eliminar
                    </button>
                  ) : null}
                </li>
              ))}
            </ul>
          ) : (
            <p>Sin movimientos registrados.</p>
          )}
        </details>
      </article>
    );
  };
  const visibleBudgetTitle =
    budget?.title?.trim() || `Presupuesto ${MONTHS[month - 1]} ${year}`;

  return (
    <div className="budget-page">
      <section className="budget-header" aria-labelledby="budget-title">
        <div className="budget-title-block">
          <p className="eyebrow">Presupuesto mensual</p>
          <form className="budget-inline-title" onSubmit={handleTitleSave}>
            {isTitleEditing ? (
              <input
                ref={titleInputRef}
                id="budget-title"
                className="budget-title-input"
                value={budgetTitle}
                onChange={(event) => setBudgetTitle(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key !== "Escape") return;
                  setBudgetTitle(budget?.title ?? "");
                  setIsTitleEditing(false);
                }}
                disabled={isTitleSaving}
                aria-label="Título del presupuesto"
              />
            ) : (
              <>
                <h1 id="budget-title">{visibleBudgetTitle}</h1>
                <button
                  type="button"
                  className="budget-title-edit"
                  onClick={() => {
                    setBudgetTitle(visibleBudgetTitle);
                    setIsTitleEditing(true);
                  }}
                  disabled={!budget || isLoading || Boolean(budget?.is_closed)}
                  aria-label="Editar título del presupuesto"
                  title="Editar título"
                >
                  <TablerIcon name="pencil" size={18} />
                </button>
              </>
            )}
            {isTitleSaving ? <span className="budget-title-saving">Guardando...</span> : null}
          </form>
          <p className="page-copy">
            {budget
              ? `${budget.month_name} ${budget.year}`
              : `${MONTHS[month - 1]} ${year}`}
          </p>
          {budget ? (
            <span className={`budget-lifecycle ${budget.lifecycle_status}`}>
              {budget.is_closed ? "Cerrado" : budget.lifecycle_status === "reopened" ? "Reabierto" : "Abierto"}
            </span>
          ) : null}
        </div>

        <div className="period-control" aria-label="Periodo del presupuesto">
          <button type="button" onClick={() => handlePeriodMove(-1)}>
            <TablerIcon name="chevron-left" />
          </button>
          <select value={month} onChange={handleMonthChange} aria-label="Mes">
            {MONTHS.map((label, index) => (
              <option key={label} value={index + 1}>
                {label}
              </option>
            ))}
          </select>
          <input
            type="number"
            min="2000"
            max="2100"
            value={year}
            onChange={handleYearChange}
            aria-label="Año"
          />
          <button type="button" onClick={() => handlePeriodMove(1)}>
            <TablerIcon name="chevron-right" />
          </button>
        </div>
      </section>

      <section className="budget-commandbar" aria-label="Menú de presupuesto">
        <div className="budget-view-tabs" role="tablist" aria-label="Vista">
          <button
            type="button"
            className={view === "board" ? "active" : ""}
            onClick={() => setView("board")}
          >
            Tarjetas
          </button>
          <button
            type="button"
            className={view === "list" ? "active" : ""}
            onClick={() => setView("list")}
          >
            Lista
          </button>
          <button
            type="button"
            className={view === "annual" ? "active" : ""}
            onClick={() => setView("annual")}
          >
            Anual
          </button>
        </div>
        <button
          type="button"
          className="budget-replicate-btn"
          onClick={openReplicateModal}
          disabled={!budget || isLoading}
        >
          <TablerIcon name="copy" size={18} />
          Replicar presupuesto
        </button>
        {budget && view !== "annual" ? (
          budget.is_closed ? (
            <button type="button" className="budget-cycle-btn" onClick={handleReopenBudget}>
              Reabrir mes
            </button>
          ) : (
            <button type="button" className="budget-cycle-btn close" onClick={openCloseModal}>
              Cerrar mes
            </button>
          )
        ) : null}
      </section>

      {budget && view !== "annual" && budget.alerts.length ? (
        <section className="budget-alert-center" aria-label="Alertas del mes">
          <header>
            <h2>Alertas del mes</h2>
            <span>{budget.alerts.length}</span>
          </header>
          <div>
            {budget.alerts.map((alert) => (
              <article className={alert.severity} key={alert.key}>
                <strong>{alert.title}</strong>
                <p>{alert.message}</p>
              </article>
            ))}
          </div>
        </section>
      ) : null}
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

      {financialControl ? (
        <>
          <section className="budget-summary-grid control" aria-label="Control financiero mensual">
            <article className="budget-summary-card income">
              <span>Ingreso planificado</span>
              <strong>{formatMoney(financialControl.income.planned)}</strong>
              <small>Esperado en el mes</small>
            </article>
            <article className="budget-summary-card income-real">
              <span>Ingreso real</span>
              <strong>{formatMoney(financialControl.income.actual)}</strong>
              <small>Recibido a la fecha</small>
            </article>
            <article className="budget-summary-card bill">
              <span>Gastos fijos</span>
              <strong>{formatMoney(financialControl.bills.planned)}</strong>
              <small>Pagado {formatMoney(financialControl.bills.actual)}</small>
            </article>
            <article className="budget-summary-card expense">
              <span>Gastos variables</span>
              <strong>{formatMoney(financialControl.expenses.planned)}</strong>
              <small>Real {formatMoney(financialControl.expenses.actual)}</small>
            </article>
            <article className="budget-summary-card credit">
              <span>Deudas / créditos</span>
              <strong>{formatMoney(financialControl.credits.planned)}</strong>
              <small>Pagado {formatMoney(financialControl.credits.actual)}</small>
            </article>
            <article className="budget-summary-card reserved">
              <span>Ahorro / inversión</span>
              <strong>{formatMoney(financialControl.reserved.planned)}</strong>
              <small>Reservado real {formatMoney(financialControl.reserved.actual)}</small>
            </article>
            <article className="budget-summary-card available-real">
              <span>Disponible real</span>
              <strong>{formatMoney(financialControl.availableReal)}</strong>
              <small>Ingreso real - pagos reales</small>
            </article>
            <article className="budget-summary-card projected">
              <span>Disponible proyectado</span>
              <strong>{formatMoney(financialControl.availableProjected)}</strong>
              <small>Al cierre del mes</small>
            </article>
          </section>
        
          {budget && debtRecommendation && view !== "annual" ? (
            <section className="budget-debt-advisor" aria-label="Capacidad de pago extra">
              <header className="budget-debt-advisor-header">
                <div>
                  <span>Integración con créditos</span>
                  <h2>Capacidad de pago extra</h2>
                  <p>
                    Protege tu liquidez antes de adelantar capital y compara el ahorro estimado.
                  </p>
                </div>
                <div className="budget-advisor-settings">
                  <label>
                    Reserva mínima sugerida
                    <input
                      type="number"
                      min="0"
                      step="0.01"
                      value={liquidityReserveDraft}
                      onChange={(event) => setLiquidityReserveDraft(event.target.value)}
                      onBlur={handleLiquidityReserveBlur}
                      disabled={isDebtAdviceSaving || budget.is_closed}
                    />
                  </label>
                  <label>
                    Estrategia
                    <select
                      value={budget.debt_payment_strategy}
                      onChange={handleDebtStrategyChange}
                      disabled={isDebtAdviceSaving || budget.is_closed}
                    >
                      {(Object.keys(DEBT_STRATEGY_LABELS) as DebtPaymentStrategy[]).map(
                        (strategy) => (
                          <option key={strategy} value={strategy}>
                            {DEBT_STRATEGY_LABELS[strategy]}
                          </option>
                        ),
                      )}
                    </select>
                  </label>
                </div>
              </header>

              <div className="budget-capacity-grid">
                <article>
                  <span>Disponible real</span>
                  <strong>{formatMoney(debtRecommendation.availableReal)}</strong>
                </article>
                <article>
                  <span>Reserva mínima</span>
                  <strong>{formatMoney(debtRecommendation.minimumReserve)}</strong>
                </article>
                <article>
                  <span>Cuotas pendientes del mes</span>
                  <strong>{formatMoney(debtRecommendation.pendingRegularPayment)}</strong>
                </article>
                <article className="advance">
                  <span>Disponible para adelantar</span>
                  <strong>{formatMoney(debtRecommendation.availableForAdvance)}</strong>
                </article>
              </div>

              <div className="budget-advisor-content">
                <article className="monthly-recommendation">
                  <header>
                    <h3>Recomendación del mes</h3>
                    <strong>{DEBT_STRATEGY_LABELS[budget.debt_payment_strategy]}</strong>
                  </header>
                  <p>{DEBT_STRATEGY_DESCRIPTIONS[budget.debt_payment_strategy]}</p>
                  {isDebtAdviceLoading ? (
                    <p>Analizando créditos y cronogramas...</p>
                  ) : (
                    <ol>
                      <li>Reservar {formatMoney(debtRecommendation.minimumReserve)} como colchón.</li>
                      <li>
                        {debtRecommendation.pendingRegularPayment > 0
                          ? `Separar ${formatMoney(debtRecommendation.pendingRegularPayment)} para cuotas pendientes de este mes.`
                          : "Tus cuotas registradas de este mes ya no consumen capacidad adicional."}
                      </li>
                      <li>
                        {debtRecommendation.projection
                          ? `Adelantar ${formatMoney(debtRecommendation.recommendedAdvance)} a ${debtRecommendation.projection.debt.name}.`
                          : debtRecommendation.targetDebt
                            ? "No adelantar deuda este mes hasta proteger la reserva y las cuotas pendientes."
                            : "No hay créditos con cronograma pendiente para adelantar."}
                      </li>
                      <li>
                        Mantener {formatMoney(debtRecommendation.maintainedFreeCash)} libre después del adelanto sugerido.
                      </li>
                    </ol>
                  )}
                </article>

                {debtRecommendation.projection ? (
                  <article className="budget-advance-projection">
                    <h3>
                      Si adelantas {formatMoney(debtRecommendation.projection.amount)} a{" "}
                      {debtRecommendation.projection.debt.name}
                    </h3>
                    <div>
                      <p>
                        <span>Cuotas que reduces</span>
                        <strong>{debtRecommendation.projection.monthsSaved}</strong>
                      </p>
                      <p>
                        <span>Intereses que ahorras</span>
                        <strong>{formatMoney(debtRecommendation.projection.interestSavings)}</strong>
                      </p>
                      <p>
                        <span>Nueva fecha estimada de término</span>
                        <strong>{formatBudgetDate(debtRecommendation.projection.projectedEndDate)}</strong>
                      </p>
                    </div>
                    <small>
                      Estimación con la TEA registrada, manteniendo la cuota actual y aplicando un abono único.
                    </small>
                    <Link to={simulatorRecommendationLink}>
                      <TablerIcon name="target" />
                      Ver en simulador de amortización
                    </Link>
                  </article>
                ) : null}
              </div>
            </section>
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
          <section className="budget-goals-panel" aria-label="Presupuesto por tarjetas">
            <header className="budget-goals-header">
              <div>
                <span>Disponible real hoy</span>
                <strong>{formatMoney(financialControl?.availableReal ?? 0)}</strong>
              </div>
              <button
                type="button"
                onClick={openNewLineModal}
                disabled={budget.is_closed}
              >
                Nueva línea
              </button>
            </header>

            <div className="budget-goal-grid">
              {budget.sections.flatMap((section) =>
                section.items.map((item, index) =>
                  renderBudgetCard(section, item, index),
                ),
              )}
            </div>
          </section>
        </>
      ) : null}

      {!isLoading && budget && view === "list" ? (
        <section className="budget-list-view" aria-label="Lista de presupuesto">
          <div className="budget-section-rail" role="tablist" aria-label="Secciones">
            {budget.sections.map((section) => (
              <button
                type="button"
                key={section.key}
                className={`section-${section.key}${section.key === selectedSectionKey ? " active" : ""}`}
                onClick={() => setSelectedSectionKey(section.key)}
              >
                <span>{section.label}</span>
                <strong>{formatMoney(section.planned_total)}</strong>
                <small>Real {formatMoney(section.actual_total)}</small>
              </button>
            ))}
          </div>

          <div className="budget-table-wrap">
            <table className="budget-table">
              <thead>
                <tr>
                  <th>Línea</th>
                  <th>Planificado</th>
                  <th>Real</th>
                  <th>Diferencia</th>
                  <th>Estado</th>
                  <th>Vencimiento</th>
                  <th>Prioridad / recordatorio</th>
                  <th>Avance</th>
                </tr>
              </thead>
              <tbody>
                {(selectedSection?.items ?? []).map((item, index) => {
                  const draft = itemDrafts[item.id];
                  const progress = getProgress(item.planned_amount, item.actual_amount);
                  const status = selectedSection
                    ? getItemStatus(selectedSection, item)
                    : null;
                  const dueStatus =
                    status && item.due_date ? getDueStatus(item.due_date, status) : null;

                  return (
                    <tr key={item.id}>
                      <td>
                        <span className="table-ticket-key">
                          {selectedSection
                            ? getTicketKey(selectedSection, index)
                            : "PRE-00"}
                        </span>
                        <input
                          value={draft?.name ?? item.name}
                          onChange={(event) =>
                            handleDraftChange(item.id, "name", event.target.value)
                          }
                          onBlur={() => handleListItemBlur(item, "name")}
                          disabled={Boolean(item.source_scheduled_transaction) || budget.is_closed}
                        />
                      </td>
                      <td>
                        <input
                          type="number"
                          min="0"
                          step="0.01"
                          value={draft?.planned_amount ?? item.planned_amount}
                          onChange={(event) =>
                            handleDraftChange(
                              item.id,
                              "planned_amount",
                              event.target.value,
                            )
                          }
                          onBlur={() => handleListItemBlur(item, "planned_amount")}
                          disabled={Boolean(item.source_scheduled_transaction) || budget.is_closed}
                        />
                      </td>
                      <td>
                        <input
                          type="number"
                          min="0"
                          step="0.01"
                          value={item.actual_amount}
                          disabled
                          title="Se calcula desde el historial de movimientos"
                        />
                      </td>
                      <td>{formatMoney(item.difference)}</td>
                      <td>
                        {status ? (
                          <>
                            <span className={`budget-status-pill ${status.key}`}>
                              {status.label}
                            </span>
                            <small className="table-status-copy">{status.summary}</small>
                          </>
                        ) : null}
                      </td>
                      <td className="budget-date-cell">
                        <input
                          type="date"
                          value={draft?.due_date ?? item.due_date ?? ""}
                          onChange={(event) =>
                            handleDraftChange(item.id, "due_date", event.target.value)
                          }
                          onBlur={() => handleListItemBlur(item, "due_date")}
                          disabled={
                            Boolean(item.source_scheduled_transaction) ||
                            selectedSection?.key === "credit" ||
                            budget.is_closed
                          }
                        />
                        {dueStatus ? (
                          <small className={`due-status ${dueStatus.key}`}>
                            {dueStatus.label}
                          </small>
                        ) : null}
                      </td>
                      <td className="budget-alert-cell">
                        <select
                          aria-label={`Prioridad de ${item.name}`}
                          value={item.priority}
                          disabled={budget.is_closed}
                          onChange={(event) =>
                            handleItemManagementChange(item, {
                              priority: event.target.value as "low" | "medium" | "high",
                            })
                          }
                        >
                          <option value="low">Baja</option>
                          <option value="medium">Media</option>
                          <option value="high">Alta</option>
                        </select>
                        <label>
                          <input
                            type="checkbox"
                            checked={item.reminder_enabled}
                            disabled={budget.is_closed}
                            onChange={(event) =>
                              handleItemManagementChange(item, {
                                reminder_enabled: event.target.checked,
                              })
                            }
                          />
                          Recordar
                        </label>
                        {item.reminder_enabled ? (
                          <input
                            className="reminder-days-input"
                            type="number"
                            min="0"
                            max="31"
                            value={item.reminder_days_before}
                            disabled={budget.is_closed}
                            onChange={(event) =>
                              handleItemManagementChange(item, {
                                reminder_days_before: Number(event.target.value) || 0,
                              })
                            }
                            aria-label={`Días antes para ${item.name}`}
                          />
                        ) : null}
                      </td>
                      <td>
                        <span className={`table-progress ${getProgressTone(item.planned_amount, item.actual_amount)}`}>
                          <i style={{ width: `${progress}%` }} />
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      ) : null}

      {!isLoading && view === "annual" ? (
        <section className="annual-budget-view" aria-label="Resumen anual">
          {isAnnualLoading ? (
            <div className="budget-loading inline">
              <div className="spinner"></div>
              <p>Cargando resumen anual...</p>
            </div>
          ) : null}

          {annualBudget ? (
            <>
              <div className="annual-total-grid">
                <article>
                  <span>Ingreso anual</span>
                  <strong>{formatMoney(annualBudget.totals.income.planned)}</strong>
                  <small>Real {formatMoney(annualBudget.totals.income.actual)}</small>
                </article>
                <article>
                  <span>Balance anual</span>
                  <strong>
                    {formatMoney(annualBudget.totals.cash_balance.planned)}
                  </strong>
                  <small>
                    Real {formatMoney(annualBudget.totals.cash_balance.actual)}
                  </small>
                </article>
                <article>
                  <span>Neto anual</span>
                  <strong>{formatMoney(annualBudget.totals.net_income.planned)}</strong>
                  <small>Real {formatMoney(annualBudget.totals.net_income.actual)}</small>
                </article>
              </div>

              <div className="annual-month-grid">
                {annualBudget.months.map((item) => (
                  <button
                    type="button"
                    className={`${item.month === month ? "active " : ""}${item.health_tone}`}
                    key={item.month}
                    onClick={() => jumpToAnnualMonth(item.month)}
                  >
                    <span>{item.month_name}</span>
                    <strong>{formatMoney(item.cash_balance.planned)}</strong>
                    <small>Neto {formatMoney(item.net_income.planned)}</small>
                    <em>
                      {item.lifecycle_status === "closed"
                        ? "Cerrado"
                        : item.health_tone === "future"
                          ? "Futuro"
                          : item.budget_id
                            ? "Abierto"
                            : "Sin abrir"}
                    </em>
                  </button>
                ))}
              </div>
            </>
          ) : null}
        </section>
      ) : null}

      {activeModal && budget ? (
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
                  : activeModal === "close"
                    ? `Cerrar ${budget.month_name} ${budget.year}`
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

            {activeModal === "close" ? (
              <form className="budget-modal-form budget-close-form" onSubmit={handleCloseBudget}>
                <p>
                  Al cerrar se guardará un resumen final y se bloquearán líneas y movimientos.
                  Distribuye solo el saldo que quieras proyectar al siguiente mes.
                </p>
                <label>
                  Como saldo inicial
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    value={closeForm.opening_balance}
                    onChange={(event) => setCloseForm((current) => ({ ...current, opening_balance: event.target.value }))}
                    placeholder="0.00"
                  />
                </label>
                <label>
                  Como ahorro planificado
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    value={closeForm.saving}
                    onChange={(event) => setCloseForm((current) => ({ ...current, saving: event.target.value }))}
                    placeholder="0.00"
                  />
                </label>
                <label>
                  Reservar para adelanto de deuda
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    value={closeForm.debt_advance}
                    onChange={(event) => setCloseForm((current) => ({ ...current, debt_advance: event.target.value }))}
                    placeholder="0.00"
                  />
                </label>
                {parseMoney(closeForm.debt_advance) > 0 ? (
                  <label>
                    Crédito a simular después del cierre
                    <select
                      value={closeForm.debt}
                      onChange={(event) => setCloseForm((current) => ({ ...current, debt: event.target.value }))}
                      required
                    >
                      <option value="">Seleccionar deuda</option>
                      {budgetDebts.map((debt) => (
                        <option value={debt.id} key={debt.id}>{debt.name}</option>
                      ))}
                    </select>
                  </label>
                ) : null}
                <small>
                  La reserva para deuda no ejecuta el pago; debes confirmarlo explícitamente en el simulador.
                </small>
                <button type="submit" className="budget-panel-action" disabled={isClosing}>
                  {isClosing ? "Cerrando..." : "Guardar cierre del mes"}
                </button>
              </form>
            ) : null}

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
                  {[
                    ["copy_planned_amounts", "Montos planificados"],
                    ["copy_categories", "Categorías"],
                    ["copy_due_dates", "Fechas de vencimiento"],
                    ["copy_advisor_settings", "Reserva y estrategia"],
                  ].map(([field, label]) => (
                    <label key={field}>
                      <input
                        type="checkbox"
                        checked={replicateForm[field as keyof ReplicateBudgetForm] as boolean}
                        onChange={(event) =>
                          setReplicateForm((current) => ({
                            ...current,
                            [field]: event.target.checked,
                          }))
                        }
                      />
                      {label}
                    </label>
                  ))}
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
                    placeholder={isDebtNewItem ? "Ej. Préstamo personal BCP" : "Ej. Educación"}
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
                            {type.name}
                          </option>
                        ))}
                      </select>
                    </label>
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
                    <label>
                      Desembolso
                      <input
                        type="date"
                        name="disbursement_date"
                        value={debtBudgetForm.disbursement_date}
                        onChange={handleDebtBudgetChange}
                      />
                    </label>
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
                              <strong>{debtSchedulePreview.tcea}%</strong>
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
