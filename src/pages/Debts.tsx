import {
  type ChangeEvent,
  type FormEvent,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { Link, useSearchParams } from "react-router-dom";
import TablerIcon from "../components/TablerIcon";
import { useToast } from "../components/Toast/useToast";
import {
  createDebt,
  createDebtExtraPayment,
  createDebtPayment,
  getApiErrorMessage,
  getDebtInstallments,
  getDebtTypes,
  getDebts,
  importDebtContract,
  previewDebtSchedule,
  previewDebtExtraPayment,
  simulateMicroLoanPayment,
  type Debt,
  type DebtContractImportResponse,
  type DebtCreatePayload,
  type DebtInstallment,
  type DebtSchedulePreviewResponse,
  type DebtType,
  type DebtMicroLoanSimulationResponse,
} from "../utils/api";

type DebtForm = {
  debt_type: string;
  name: string;
  principal_amount: string;
  annual_interest_rate: string;
  tcea: string;
  installment_amount: string;
  insurance_annual_rate: string;
  fee_amount: string;
  total_installments: string;
  disbursement_date: string;
  first_payment_date: string;
  generate_schedule: boolean;

  // Micro loan fields
  provider_name?: string;
  total_repayment_amount?: string;
  contract_interest_amount?: string;
  administrative_fee_amount?: string;
  tax_amount?: string;
  accrued_penalty_amount?: string;
  due_date?: string;
  payment_mode?: "SINGLE_PAYMENT" | "INSTALLMENTS";
  payment_frequency?: "DAILY" | "WEEKLY" | "BIWEEKLY" | "MONTHLY" | "";
  late_fee_amount?: string;
  late_fee_daily_rate?: string;
  late_fee_policy?: "NONE" | "FIXED_DAILY" | "PERCENT_DAILY" | "STEPPED_5_DAY" | "FIXED_EVERY_N_DAYS";
  late_fee_cycle_days?: string;
  moratory_interest_rate?: string;
  contract_breach_fee_amount?: string;
  partial_breach_fee_min_amount?: string;
  partial_breach_fee_max_amount?: string;
  tcem?: string;
};

type PaymentForm = {
  installment: string;
  amount: string;
  payment_date: string;
  notes: string;
};

type CalendarInstallment = DebtInstallment & {
  debtId: string;
  debtName: string;
  debtTypeName: string;
};

type SimulationStrategy = "same-payment" | "reduce-payment" | "custom-payment" | "cancel-total";

type SimulatedInstallment = {
  month: number;
  interest: number;
  regularPayment: number;
  extraPayment: number;
  payment: number;
  principalPay: number;
  balance: number;
};

type SimulationScenario = {
  key: string;
  label: string;
  monthlyPayment: number;
  months: number;
  totalInterest: number;
  savings: number;
  totalToPay: number;
  monthsSaved: number;
  schedule: SimulatedInstallment[];
  note?: string;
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

const QUICK_SIMULATION_AMOUNTS = [100, 300, 500, 1000, 1500];

const currencyFormatter = new Intl.NumberFormat("es-PE", {
  style: "currency",
  currency: "PEN",
});

const percentFormatter = new Intl.NumberFormat("es-PE", {
  maximumFractionDigits: 2,
  minimumFractionDigits: 0,
});

const dateFormatter = new Intl.DateTimeFormat("es-PE", {
  day: "2-digit",
  month: "short",
  year: "numeric",
});

const pad = (value: number) => String(value).padStart(2, "0");

const todayInputValue = () => {
  const today = new Date();
  return `${today.getFullYear()}-${pad(today.getMonth() + 1)}-${pad(today.getDate())}`;
};

const initialDebtForm = (): DebtForm => ({
  debt_type: "",
  name: "",
  principal_amount: "",
  annual_interest_rate: "",
  tcea: "",
  installment_amount: "",
  insurance_annual_rate: "",
  fee_amount: "",
  total_installments: "",
  disbursement_date: todayInputValue(),
  first_payment_date: "",
  generate_schedule: true,

  provider_name: "",
  total_repayment_amount: "",
  contract_interest_amount: "",
  administrative_fee_amount: "",
  tax_amount: "",
  accrued_penalty_amount: "",
  due_date: "",
  payment_mode: "SINGLE_PAYMENT",
  payment_frequency: "",
  late_fee_amount: "",
  late_fee_daily_rate: "",
  late_fee_policy: "PERCENT_DAILY",
  late_fee_cycle_days: "",
  moratory_interest_rate: "",
  contract_breach_fee_amount: "",
  partial_breach_fee_min_amount: "",
  partial_breach_fee_max_amount: "",
  tcem: "",
});

const initialPaymentForm = (): PaymentForm => ({
  installment: "",
  amount: "",
  payment_date: todayInputValue(),
  notes: "",
});

const parseMoney = (value: string | number | null | undefined) => {
  const amount = Number(value ?? 0);
  return Number.isFinite(amount) ? amount : 0;
};

const formatMoney = (value: string | number | null | undefined) =>
  currencyFormatter.format(parseMoney(value));

const formatPercent = (value: string | number | null | undefined) =>
  `${percentFormatter.format(parseMoney(value))}%`;

const formatDate = (value: string | null | undefined) => {
  if (!value) return "Sin fecha";
  return dateFormatter.format(new Date(`${value}T00:00:00`));
};

const formValue = (value: unknown) =>
  value === null || value === undefined ? "" : String(value);

const getDaysBetween = (fromDate: string | null | undefined, toDate: string) => {
  if (!fromDate) return 0;
  const start = new Date(`${fromDate}T00:00:00`);
  const end = new Date(`${toDate}T00:00:00`);
  const days = Math.floor((end.getTime() - start.getTime()) / 86_400_000);
  return Math.max(0, days);
};

const getInstallmentRemaining = (installment: DebtInstallment) =>
  Math.max(
    0,
    parseMoney(installment.total_payment) - parseMoney(installment.paid_amount),
  );

const sortCalendarInstallments = (items: CalendarInstallment[]) =>
  [...items].sort((first, second) => {
    const dateOrder = first.due_date.localeCompare(second.due_date);
    if (dateOrder !== 0) return dateOrder;
    return first.installment_number - second.installment_number;
  });

const toCalendarInstallments = (
  debt: Debt,
  debtInstallments: DebtInstallment[],
): CalendarInstallment[] =>
  debtInstallments.map((installment) => ({
    ...installment,
    debtId: debt.id,
    debtName: debt.name,
    debtTypeName: debt.debt_type_name,
  }));

const getDebtProgress = (debt: Debt) => {
  const principal = parseMoney(debt.principal_amount);
  const current = parseMoney(debt.current_balance);
  if (principal <= 0) return 0;
  return Math.min(100, Math.max(0, Math.round(((principal - current) / principal) * 100)));
};

const isOverdue = (installment: DebtInstallment | null) => {
  if (!installment || getInstallmentRemaining(installment) <= 0) return false;
  return installment.due_date < todayInputValue();
};

const getDebtTone = (debt: Debt) => {
  if (parseMoney(debt.current_balance) <= 0) return "done";
  if (isOverdue(debt.next_installment)) return "risk";
  return "progress";
};

const calculateAccruedInterest = (
  balance: number,
  annualRate: number,
  fromDate: string | null | undefined,
  toDate: string,
) => {
  const days = getDaysBetween(fromDate, toDate);
  const dailyRate = annualRate > 0 ? Math.pow(1 + annualRate, 1 / 360) - 1 : 0;
  const accruedInterest =
    balance > 0 && annualRate > 0
      ? balance * (Math.pow(1 + annualRate, days / 360) - 1)
      : 0;
  const dailyInterest = (balance + accruedInterest) * dailyRate;

  return { accruedInterest, dailyInterest, days };
};

const calculateAccruedScheduledCost = (
  balance: number,
  scheduledAmount: number,
  scheduledBalance: number,
  periodDays: number,
  elapsedDays: number,
) => {
  if (
    balance <= 0 ||
    scheduledAmount <= 0 ||
    scheduledBalance <= 0 ||
    periodDays <= 0 ||
    elapsedDays <= 0
  ) {
    return { accruedAmount: 0, dailyAmount: 0 };
  }

  const periodRate = scheduledAmount / scheduledBalance;
  const dailyRate = Math.pow(1 + periodRate, 1 / periodDays) - 1;
  const accruedAmount = balance * (Math.pow(1 + dailyRate, elapsedDays) - 1);
  const dailyAmount = (balance + accruedAmount) * dailyRate;

  return { accruedAmount, dailyAmount };
};

const getCancellationEstimate = (debt: Debt, debtInstallments: DebtInstallment[]) => {
  const currentBalance = parseMoney(debt.current_balance);
  const annualRate = parseMoney(debt.annual_interest_rate) / 100;
  const orderedInstallments = [...debtInstallments].sort(
    (first, second) => first.due_date.localeCompare(second.due_date),
  );
  const lastPaidInstallment =
    orderedInstallments
      .filter((installment) => parseMoney(installment.paid_amount) > 0)
      .at(-1) ?? null;
  const nextInstallment =
    orderedInstallments.find((installment) => getInstallmentRemaining(installment) > 0) ?? null;
  const accrualStartDate = lastPaidInstallment?.due_date ?? debt.disbursement_date;
  const { accruedInterest, dailyInterest, days } = calculateAccruedInterest(
    currentBalance,
    annualRate,
    accrualStartDate,
    todayInputValue(),
  );
  const insurancePeriodDays = nextInstallment
    ? Math.max(getDaysBetween(accrualStartDate, nextInstallment.due_date), 1)
    : 0;
  const accruedInsurance = calculateAccruedScheduledCost(
    currentBalance,
    parseMoney(nextInstallment?.insurance_amount),
    parseMoney(nextInstallment?.opening_balance),
    insurancePeriodDays,
    days,
  );

  return {
    amount: currentBalance + accruedInterest + accruedInsurance.accruedAmount,
    accruedInterest,
    accruedInsurance: accruedInsurance.accruedAmount,
    dailyInterest,
    dailyIncrease: dailyInterest + accruedInsurance.dailyAmount,
    days,
  };
};

const downloadTextFile = (filename: string, content: string, type = "text/csv;charset=utf-8") => {
  const blob = new Blob([content], { type });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  URL.revokeObjectURL(url);
};

function Debts() {
  const [searchParams] = useSearchParams();
  const [debtTypes, setDebtTypes] = useState<DebtType[]>([]);
  const [debts, setDebts] = useState<Debt[]>([]);
  const [selectedDebtId, setSelectedDebtId] = useState("");
  const [installments, setInstallments] = useState<DebtInstallment[]>([]);
  const [calendarInstallments, setCalendarInstallments] = useState<CalendarInstallment[]>([]);
  const [schedulePreview, setSchedulePreview] = useState<DebtSchedulePreviewResponse | null>(null);
  const [debtForm, setDebtForm] = useState<DebtForm>(() => initialDebtForm());
  const [paymentForm, setPaymentForm] = useState<PaymentForm>(() => initialPaymentForm());
  const [isLoading, setIsLoading] = useState(true);
  const [isInstallmentsLoading, setIsInstallmentsLoading] = useState(false);
  const [isPreviewing, setIsPreviewing] = useState(false);
  const [isCreatingDebt, setIsCreatingDebt] = useState(false);
  const [isImportingContract, setIsImportingContract] = useState(false);
  const [isPaying, setIsPaying] = useState(false);
  const [isApplyingAdvance, setIsApplyingAdvance] = useState(false);
  const { show } = useToast();

  // New UI/UX States
  const [activeTab, setActiveTab] = useState<"schedule" | "simulator" | "tips">("schedule");
  const [scheduleView, setScheduleView] = useState<"table" | "calendar">("table");
  const [calendarYear, setCalendarYear] = useState(() => new Date().getFullYear());
  const [calendarMonth, setCalendarMonth] = useState(() => new Date().getMonth() + 1);
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [showImportModal, setShowImportModal] = useState(false);
  const [showPaymentModal, setShowPaymentModal] = useState(false);
  const [isPayingOffDebt, setIsPayingOffDebt] = useState(false);
  const [showAgendaModal, setShowAgendaModal] = useState(false);
  const [showCancellationTooltip, setShowCancellationTooltip] = useState(false);
  const [calendarViewMode, setCalendarViewMode] = useState<"day" | "week" | "month" | "year">("month");
  const [selectedDateStr, setSelectedDateStr] = useState(() => todayInputValue());

  // Amortization Simulator States
  const [simExtraMonthly, setSimExtraMonthly] = useState("");
  const [simExtraOneTime, setSimExtraOneTime] = useState("");
  const [simExtraOneTimeMonth, setSimExtraOneTimeMonth] = useState("1");
  const [simStrategy, setSimStrategy] = useState<SimulationStrategy>("same-payment");
  const [simCustomPayment, setSimCustomPayment] = useState("");
  const [simLiquidityAfter, setSimLiquidityAfter] = useState("");
  const [showScheduleComparison, setShowScheduleComparison] = useState(false);
  const appliedBudgetSimulationRef = useRef("");

  // Micro loan simulation states
  const [microLoanLateDays, setMicroLoanLateDays] = useState(5);
  const [microLoanSimResult, setMicroLoanSimResult] = useState<DebtMicroLoanSimulationResponse | null>(null);
  const [isSimulatingMicroLoan, setIsSimulatingMicroLoan] = useState(false);
  const [contractImportReview, setContractImportReview] = useState<DebtContractImportResponse | null>(null);

  const budgetSimulationSource = searchParams.get("source") === "budget";
  const budgetSimulationDebtId = searchParams.get("debt") ?? "";
  const budgetSimulationExtra = searchParams.get("extra") ?? "";
  const budgetSimulationLiquidity = searchParams.get("liquidity") ?? "";
  const budgetSimulationDate = searchParams.get("date") ?? "";
  const budgetSimulationAllocation = searchParams.get("allocation") ?? "";

  const selectedDebt = useMemo(
    () => debts.find((debt) => debt.id === selectedDebtId) ?? null,
    [debts, selectedDebtId],
  );

  const isSelectedMicroLoan = useMemo(
    () => selectedDebt?.debt_type_code === "MICRO_LOAN",
    [selectedDebt],
  );

  const selectedDebtType = useMemo(
    () => debtTypes.find((type) => type.id === debtForm.debt_type) ?? null,
    [debtForm.debt_type, debtTypes],
  );

  const isMicroLoan = selectedDebtType?.code === "MICRO_LOAN";

  const shouldGenerateSchedule = Boolean(
    selectedDebtType?.generates_schedule && debtForm.generate_schedule,
  );

  useEffect(() => {
    if (isSelectedMicroLoan && activeTab === "tips") {
      const timer = setTimeout(() => {
        setActiveTab("schedule");
      }, 0);
      return () => clearTimeout(timer);
    }
  }, [isSelectedMicroLoan, activeTab]);

  useEffect(() => {
    const targetDebt = debts.find((debt) => debt.id === budgetSimulationDebtId);
    const simulationKey = `${budgetSimulationDebtId}:${budgetSimulationExtra}:${budgetSimulationLiquidity}`;
    if (
      !budgetSimulationSource ||
      !targetDebt ||
      parseMoney(budgetSimulationExtra) <= 0 ||
      appliedBudgetSimulationRef.current === simulationKey
    ) {
      return;
    }

    appliedBudgetSimulationRef.current = simulationKey;
    setSelectedDebtId(targetDebt.id);
    setActiveTab("simulator");
    setSimStrategy("same-payment");
    setSimExtraMonthly("");
    setSimExtraOneTime(parseMoney(budgetSimulationExtra).toFixed(2));
    setSimExtraOneTimeMonth("1");
    setSimLiquidityAfter(
      parseMoney(budgetSimulationLiquidity) > 0
        ? parseMoney(budgetSimulationLiquidity).toFixed(2)
        : "",
    );
  }, [
    budgetSimulationDebtId,
    budgetSimulationExtra,
    budgetSimulationLiquidity,
    budgetSimulationSource,
    debts,
  ]);

  const installmentOptions = useMemo(
    () =>
      installments
        .filter((installment) => getInstallmentRemaining(installment) > 0)
        .sort((first, second) => first.installment_number - second.installment_number),
    [installments],
  );

  const selectedInstallment = useMemo(
    () => installments.find((installment) => installment.id === paymentForm.installment) ?? null,
    [installments, paymentForm.installment],
  );

  const selectedDebtKpis = useMemo(() => {
    if (!selectedDebt) return null;

    const principal = parseMoney(selectedDebt.principal_amount);
    const currentBalance = parseMoney(selectedDebt.current_balance);
    const paidCapital = Math.max(0, principal - currentBalance);
    const totalPaid = installments.reduce(
      (sum, installment) => sum + parseMoney(installment.paid_amount),
      0,
    );
    const progress = getDebtProgress(selectedDebt);
    const cancellationEstimate = getCancellationEstimate(selectedDebt, installments);
    const nextInstallment =
      selectedDebt.next_installment ??
      installments.find((installment) => getInstallmentRemaining(installment) > 0) ??
      null;

    return {
      principal,
      currentBalance,
      paidCapital,
      totalPaid,
      progress,
      cancellationAmount: cancellationEstimate.amount,
      cancellationInterest: cancellationEstimate.accruedInterest,
      cancellationInsurance: cancellationEstimate.accruedInsurance,
      cancellationDailyInterest: cancellationEstimate.dailyInterest,
      cancellationDailyIncrease: cancellationEstimate.dailyIncrease,
      cancellationDays: cancellationEstimate.days,
      nextInstallment,
      nextPayment: nextInstallment ? getInstallmentRemaining(nextInstallment) : 0,
      paidInstallments: selectedDebt.paid_installments_count,
      totalInstallments: selectedDebt.total_installments,
    };
  }, [installments, selectedDebt]);

  const payoffAmount = useMemo(
    () =>
      parseMoney(selectedDebt?.current_payoff_amount) ||
      selectedDebtKpis?.cancellationAmount ||
      parseMoney(selectedDebt?.current_balance),
    [selectedDebt, selectedDebtKpis],
  );

  const installmentTotals = useMemo(
    () =>
      installments.reduce(
        (totals, installment) => ({
          principal: totals.principal + parseMoney(installment.principal_component),
          interest: totals.interest + parseMoney(installment.interest_component),
          insurance: totals.insurance + parseMoney(installment.insurance_amount),
          fees: totals.fees + parseMoney(installment.fees_amount),
          total: totals.total + parseMoney(installment.total_payment),
          paid: totals.paid + parseMoney(installment.paid_amount),
        }),
        {
          principal: 0,
          interest: 0,
          insurance: 0,
          fees: 0,
          total: 0,
          paid: 0,
        },
      ),
    [installments],
  );

  const calendarDays = useMemo(() => {
    const year = calendarYear;
    const month = calendarMonth;

    const firstDay = new Date(year, month - 1, 1);
    const lastDay = new Date(year, month, 0);
    const daysInMonth = lastDay.getDate();
    const startDayOfWeek = firstDay.getDay(); // 0 is Sunday, 1 is Monday...

    const days: { dateStr: string; dayNum: number; isCurrentMonth: boolean }[] = [];

    // Fill previous month days
    const prevMonthLastDay = new Date(year, month - 1, 0).getDate();
    for (let i = startDayOfWeek - 1; i >= 0; i--) {
      const dayNum = prevMonthLastDay - i;
      const prevMonth = month === 1 ? 12 : month - 1;
      const prevYear = month === 1 ? year - 1 : year;
      days.push({
        dateStr: `${prevYear}-${pad(prevMonth)}-${pad(dayNum)}`,
        dayNum,
        isCurrentMonth: false,
      });
    }

    // Fill current month days
    for (let i = 1; i <= daysInMonth; i++) {
      days.push({
        dateStr: `${year}-${pad(month)}-${pad(i)}`,
        dayNum: i,
        isCurrentMonth: true,
      });
    }

    // Fill next month days
    const totalCells = 42; // standard 6x7 calendar grid
    const nextMonthDays = totalCells - days.length;
    for (let i = 1; i <= nextMonthDays; i++) {
      const nextMonth = month === 12 ? 1 : month + 1;
      const nextYear = month === 12 ? year + 1 : year;
      days.push({
        dateStr: `${nextYear}-${pad(nextMonth)}-${pad(i)}`,
        dayNum: i,
        isCurrentMonth: false,
      });
    }

    return days;
  }, [calendarYear, calendarMonth]);

  const installmentsByDate = useMemo(() => {
    const map: Record<string, CalendarInstallment[]> = {};
    calendarInstallments.forEach((inst) => {
      map[inst.due_date] = [...(map[inst.due_date] ?? []), inst];
    });
    return map;
  }, [calendarInstallments]);

  const weekDays = useMemo(() => {
    const base = new Date(`${selectedDateStr}T00:00:00`);
    const dayOfWeek = base.getDay();
    const startOfWeek = new Date(base);
    startOfWeek.setDate(base.getDate() - dayOfWeek);

    const days = [];
    for (let i = 0; i < 7; i++) {
      const d = new Date(startOfWeek);
      d.setDate(startOfWeek.getDate() + i);
      days.push({
        dateStr: `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`,
        dayNum: d.getDate(),
        dayName: ["Domingo", "Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado"][i],
      });
    }
    return days;
  }, [selectedDateStr]);

  const calendarHeaderTitle = useMemo(() => {
    const base = new Date(`${selectedDateStr}T00:00:00`);
    if (calendarViewMode === "day") {
      return `${base.getDate()} de ${MONTHS[base.getMonth()]}, ${base.getFullYear()}`;
    }
    if (calendarViewMode === "week") {
      const Sunday = new Date(base);
      Sunday.setDate(base.getDate() - base.getDay());
      const Saturday = new Date(Sunday);
      Saturday.setDate(Sunday.getDate() + 6);
      
      if (Sunday.getFullYear() !== Saturday.getFullYear()) {
        return `${Sunday.getDate()} ${MONTHS[Sunday.getMonth()]} ${Sunday.getFullYear()} - ${Saturday.getDate()} ${MONTHS[Saturday.getMonth()]} ${Saturday.getFullYear()}`;
      }
      if (Sunday.getMonth() !== Saturday.getMonth()) {
        return `${Sunday.getDate()} ${MONTHS[Sunday.getMonth()]} - ${Saturday.getDate()} ${MONTHS[Saturday.getMonth()]}, ${Sunday.getFullYear()}`;
      }
      return `${Sunday.getDate()} - ${Saturday.getDate()} de ${MONTHS[Sunday.getMonth()]}, ${Sunday.getFullYear()}`;
    }
    if (calendarViewMode === "month") {
      return `${MONTHS[calendarMonth - 1]} de ${calendarYear}`;
    }
    return `${calendarYear}`;
  }, [calendarViewMode, calendarMonth, calendarYear, selectedDateStr]);

  const simulation = useMemo(() => {
    if (!selectedDebt) return null;

    const balance = parseMoney(selectedDebt.current_balance);
    const annualRate = parseMoney(selectedDebt.annual_interest_rate);
    const monthlyRate = Math.pow(1 + annualRate / 100, 1 / 12) - 1;
    const unpaidInstallments = installmentOptions;
    const remainingMonths = unpaidInstallments.length;
    const cancellationEstimate = getCancellationEstimate(selectedDebt, installments);
    const paidInterest = installments
      .filter(
        (installment) =>
          getInstallmentRemaining(installment) <= 0 && parseMoney(installment.paid_amount) > 0,
      )
      .reduce((sum, installment) => sum + parseMoney(installment.interest_component), 0);

    if (balance <= 0 || remainingMonths <= 0) {
      return {
        standardCuota: 0,
        remainingMonths: 0,
        paidInterest,
        totalInterestStandard: 0,
        lifetimeInterestStandard: paidInterest,
        monthsExtra: 0,
        totalInterestExtra: 0,
        lifetimeInterestExtra: paidInterest,
        interestSavings: 0,
        monthsSaved: 0,
        standardTotal: 0,
        projectedTotal: 0,
        headlineTotal: 0,
        principalAmount: 0,
        principalShare: 0,
        interestShare: 0,
        currentPayment: 0,
        projectedPayment: 0,
        paymentReduction: 0,
        strategyLabel: "Mantener cuota",
        paymentWarning: "",
        selectedScenario: null as SimulationScenario | null,
        scenarioComparisons: [] as SimulationScenario[],
        cancellationAmount: cancellationEstimate.amount,
        cancellationInterest: cancellationEstimate.accruedInterest,
        cancellationInsurance: cancellationEstimate.accruedInsurance,
        cancellationDailyInterest: cancellationEstimate.dailyInterest,
        cancellationDailyIncrease: cancellationEstimate.dailyIncrease,
        cancellationDays: cancellationEstimate.days,
        cancellationMonth: 0,
        cancellationInstallmentNumber: 0,
        cancellationTargetDate: todayInputValue(),
        cancellationProjectedAmount: cancellationEstimate.amount,
        cancellationProjectedBalance: 0,
        cancellationProjectedInterest: cancellationEstimate.accruedInterest,
        cancellationProjectedInsurance: cancellationEstimate.accruedInsurance,
        cancellationProjectedDailyInterest: cancellationEstimate.dailyInterest,
        cancellationProjectedDailyIncrease: cancellationEstimate.dailyIncrease,
        cancellationProjectedDays: cancellationEstimate.days,
        cancellationPreviousPayments: 0,
        cancellationPreviousPaymentsTotal: 0,
        scheduledInsurance: 0,
        scheduledFees: 0,
        penaltyAmount: 0,
        monthlyInterestEstimate: 0,
        liquidityStatus: "",
        liquidityRecommendation: "",
        recommendation: "",
        bankTip: {
          recommendedAmount: 0,
          saveNow: 0,
          saveLater: 0,
          savingsDifference: 0,
          bestMonth: "Mes 1",
        },
        scheduleStandard: [],
        scheduleExtra: [],
      };
    }

    const currentPayment =
      parseMoney(unpaidInstallments[0]?.total_payment) ||
      parseMoney(selectedDebt.installment_amount) ||
      (monthlyRate > 0
        ? (balance * (monthlyRate * Math.pow(1 + monthlyRate, remainingMonths))) /
          (Math.pow(1 + monthlyRate, remainingMonths) - 1)
        : balance / remainingMonths);
    const getSimulatedInstallmentNumber = (period: number) => {
      const scheduledInstallment = unpaidInstallments[period - 1];
      if (scheduledInstallment) return scheduledInstallment.installment_number;

      const lastInstallmentNumber = unpaidInstallments.at(-1)?.installment_number ?? 0;
      return lastInstallmentNumber + period - unpaidInstallments.length;
    };

    const calculatePayment = (principal: number, months: number) => {
      if (principal <= 0 || months <= 0) return 0;
      if (monthlyRate <= 0) return principal / months;
      return (principal * (monthlyRate * Math.pow(1 + monthlyRate, months))) /
        (Math.pow(1 + monthlyRate, months) - 1);
    };

    const simulateScenario = ({
      key,
      label,
      strategy,
      monthlyExtra,
      oneTimeExtra,
      oneTimeMonth,
      customPayment,
      maxMonths,
    }: {
      key: string;
      label: string;
      strategy: Exclude<SimulationStrategy, "cancel-total">;
      monthlyExtra: number;
      oneTimeExtra: number;
      oneTimeMonth: number;
      customPayment?: number;
      maxMonths?: number;
    }): SimulationScenario => {
      let runningBalance = balance;
      let totalInterest = 0;
      const rows: SimulatedInstallment[] = [];
      const ceiling = maxMonths ?? (strategy === "reduce-payment" ? remainingMonths : 360);

      for (let period = 1; period <= ceiling; period++) {
        if (runningBalance <= 0.005) break;

        const interest = runningBalance * monthlyRate;
        const monthsLeft = Math.max(1, remainingMonths - period + 1);
        const regularPayment =
          strategy === "reduce-payment"
            ? calculatePayment(runningBalance, monthsLeft)
            : strategy === "custom-payment" && customPayment
              ? customPayment
              : currentPayment;
        const extraPayment = period === oneTimeMonth ? monthlyExtra + oneTimeExtra : monthlyExtra;
        const principalCapacity = Math.max(0, regularPayment - interest) + extraPayment;
        const principalPay = Math.min(runningBalance, principalCapacity);
        const payment = Math.min(runningBalance + interest, regularPayment + extraPayment);
        const nextBalance = Math.max(0, runningBalance - principalPay);

        totalInterest += interest;
        rows.push({
          month: getSimulatedInstallmentNumber(period),
          interest,
          regularPayment,
          extraPayment,
          payment,
          principalPay,
          balance: nextBalance,
        });

        runningBalance = nextBalance;
        if (principalCapacity <= 0) break;
      }

      return {
        key,
        label,
        monthlyPayment: rows[0]?.regularPayment ?? 0,
        months: rows.length,
        totalInterest,
        savings: 0,
        totalToPay: balance + totalInterest,
        monthsSaved: 0,
        schedule: rows,
      };
    };

    const baseInterest = unpaidInstallments.reduce(
      (sum, installment) => sum + parseMoney(installment.interest_component),
      0,
    );
    const scheduledInsurance = unpaidInstallments.reduce(
      (sum, installment) => sum + parseMoney(installment.insurance_amount),
      0,
    );
    const scheduledFees = unpaidInstallments.reduce(
      (sum, installment) => sum + parseMoney(installment.fees_amount),
      0,
    );
    const noExtraScenario: SimulationScenario = {
      key: "no-extra",
      label: "Sin abono",
      monthlyPayment: currentPayment,
      months: remainingMonths,
      totalInterest: baseInterest,
      savings: 0,
      totalToPay: balance + baseInterest,
      monthsSaved: 0,
      schedule: unpaidInstallments.map((installment) => ({
        month: installment.installment_number,
        interest: parseMoney(installment.interest_component),
        regularPayment: parseMoney(installment.total_payment),
        extraPayment: 0,
        payment: parseMoney(installment.total_payment),
        principalPay: parseMoney(installment.principal_component),
        balance: parseMoney(installment.ending_balance),
      })),
    };

    const oneTimeExtraRaw = parseMoney(simExtraOneTime);
    const oneTimeExtra = Math.min(oneTimeExtraRaw, balance);
    const oneTimeMonth = Number(simExtraOneTimeMonth || 1);
    const cancellationMonth =
      simStrategy === "cancel-total"
        ? Math.min(remainingMonths, Math.max(0, Number(simExtraOneTimeMonth || 0)))
        : 0;
    const cancellationPreviousInstallments =
      cancellationMonth > 0 ? unpaidInstallments.slice(0, cancellationMonth - 1) : [];
    const cancellationPreviousInstallment = cancellationPreviousInstallments.at(-1) ?? null;
    const latestPaidInstallment =
      [...installments]
        .filter((installment) => parseMoney(installment.paid_amount) > 0)
        .sort((first, second) => first.due_date.localeCompare(second.due_date))
        .at(-1) ?? null;
    const cancellationTargetInstallment =
      cancellationMonth > 0 ? unpaidInstallments[cancellationMonth - 1] ?? null : null;
    const cancellationInstallmentNumber = cancellationTargetInstallment?.installment_number ?? 0;
    const cancellationTargetDate =
      cancellationTargetInstallment && cancellationTargetInstallment.due_date > todayInputValue()
        ? cancellationTargetInstallment.due_date
        : todayInputValue();
    const cancellationProjectedBalance = cancellationPreviousInstallment
      ? parseMoney(cancellationPreviousInstallment.ending_balance)
      : balance;
    const cancellationAccrualStartDate =
      cancellationPreviousInstallment?.due_date ??
      latestPaidInstallment?.due_date ??
      selectedDebt.disbursement_date;
    const cancellationProjectionInterest = calculateAccruedInterest(
      cancellationProjectedBalance,
      annualRate / 100,
      cancellationAccrualStartDate,
      cancellationTargetDate,
    );
    const cancellationInsuranceInstallment =
      cancellationTargetInstallment ?? unpaidInstallments[0] ?? null;
    const cancellationInsurancePeriodDays = cancellationInsuranceInstallment
      ? Math.max(
          getDaysBetween(cancellationAccrualStartDate, cancellationInsuranceInstallment.due_date),
          1,
        )
      : 0;
    const cancellationProjectionInsurance = calculateAccruedScheduledCost(
      cancellationProjectedBalance,
      parseMoney(cancellationInsuranceInstallment?.insurance_amount),
      parseMoney(cancellationInsuranceInstallment?.opening_balance),
      cancellationInsurancePeriodDays,
      cancellationProjectionInterest.days,
    );
    const cancellationProjectedAmount =
      cancellationProjectedBalance +
      cancellationProjectionInterest.accruedInterest +
      cancellationProjectionInsurance.accruedAmount;
    const cancellationPreviousInterest = cancellationPreviousInstallments.reduce(
      (sum, installment) => sum + parseMoney(installment.interest_component),
      0,
    );
    const cancellationPreviousPaymentsTotal = cancellationPreviousInstallments.reduce(
      (sum, installment) => sum + parseMoney(installment.total_payment),
      0,
    );
    const cancellationProjectedTotal =
      cancellationPreviousPaymentsTotal + cancellationProjectedAmount;
    const cancellationSchedule: SimulatedInstallment[] = [
      ...cancellationPreviousInstallments.map((installment) => ({
        month: installment.installment_number,
        interest: parseMoney(installment.interest_component),
        regularPayment: parseMoney(installment.total_payment),
        extraPayment: 0,
        payment: parseMoney(installment.total_payment),
        principalPay: parseMoney(installment.principal_component),
        balance: parseMoney(installment.ending_balance),
      })),
      {
        month: cancellationInstallmentNumber,
        interest: cancellationProjectionInterest.accruedInterest,
        regularPayment: 0,
        extraPayment: cancellationProjectedAmount,
        payment: cancellationProjectedAmount,
        principalPay: cancellationProjectedBalance,
        balance: 0,
      },
    ];
    const monthlyExtra =
      simStrategy === "custom-payment" || simStrategy === "cancel-total"
        ? 0
        : parseMoney(simExtraMonthly);
    const customPayment = parseMoney(simCustomPayment);
    const monthlyInterestEstimate = balance * monthlyRate;
    const missingCustomPayment = simStrategy === "custom-payment" && customPayment <= 0;
    const customPaymentIsLow =
      simStrategy === "custom-payment" &&
      customPayment > 0 &&
      customPayment <= monthlyInterestEstimate;

    const samePaymentScenario = simulateScenario({
      key: "same-payment",
      label: "Abono reduciendo plazo",
      strategy: "same-payment",
      monthlyExtra,
      oneTimeExtra,
      oneTimeMonth,
    });
    const reducePaymentScenario = simulateScenario({
      key: "reduce-payment",
      label: "Abono reduciendo cuota",
      strategy: "reduce-payment",
      monthlyExtra,
      oneTimeExtra,
      oneTimeMonth,
      maxMonths: remainingMonths,
    });
    const customScenario =
      missingCustomPayment || customPaymentIsLow
        ? {
            key: "custom-payment",
            label: "Cuota personalizada",
            monthlyPayment: customPayment,
            months: 0,
            totalInterest: 0,
            savings: 0,
            totalToPay: 0,
            monthsSaved: 0,
            schedule: [],
            note: "Ingresa una cuota personalizada válida o selecciona “Misma cuota” para mantener tu cuota actual.",
          }
        : simulateScenario({
            key: "custom-payment",
            label: "Cuota personalizada",
            strategy: "custom-payment",
            monthlyExtra: 0,
            oneTimeExtra,
            oneTimeMonth,
            customPayment,
          });
    const cancellationScenario: SimulationScenario = {
      key: "cancel-total",
      label: cancellationMonth ? `Cancelación total en mes ${cancellationInstallmentNumber}` : "Cancelación total hoy",
      monthlyPayment: 0,
      months: cancellationMonth,
      totalInterest: cancellationPreviousInterest + cancellationProjectionInterest.accruedInterest,
      savings: Math.max(
        0,
        baseInterest - cancellationPreviousInterest - cancellationProjectionInterest.accruedInterest,
      ),
      totalToPay: cancellationProjectedTotal,
      monthsSaved: Math.max(0, remainingMonths - cancellationMonth),
      schedule: cancellationSchedule,
      note: cancellationMonth
        ? `Proyecta ${cancellationPreviousInstallments.length} cuota(s) pagada(s) antes de liquidar el saldo.`
        : "Liquida la deuda hoy e incluye el interés acumulado a la fecha.",
    };

    const scenarioComparisons = [
      noExtraScenario,
      samePaymentScenario,
      reducePaymentScenario,
      customScenario,
      cancellationScenario,
    ].map((scenario) => ({
      ...scenario,
      savings:
        scenario.key === "no-extra"
          ? 0
          : scenario.key === "custom-payment" && !scenario.schedule.length
            ? 0
            : Math.max(0, baseInterest - scenario.totalInterest),
      monthsSaved:
        scenario.key === "no-extra"
          ? 0
          : scenario.key === "custom-payment" && !scenario.schedule.length
            ? 0
            : Math.max(0, remainingMonths - scenario.months),
    }));
    const selectedScenario =
      scenarioComparisons.find((scenario) => scenario.key === simStrategy) ?? samePaymentScenario;
    const lifetimeInterestStandard = paidInterest + baseInterest;
    const lifetimeInterestExtra = paidInterest + selectedScenario.totalInterest;
    const projectedTotal = selectedScenario.totalToPay || noExtraScenario.totalToPay;
    const headlineTotal =
      selectedScenario.key === "cancel-total" ? cancellationProjectedAmount : projectedTotal;
    const chartPrincipal =
      selectedScenario.key === "cancel-total" ? cancellationProjectedBalance : balance;
    const projectedPayment =
      selectedScenario.key === "cancel-total" ? 0 : selectedScenario.monthlyPayment || currentPayment;
    const principalShare = headlineTotal > 0 ? Math.round((chartPrincipal / headlineTotal) * 100) : 0;
    const interestShare = Math.max(0, 100 - principalShare);
    const strategyLabel =
      simStrategy === "same-payment"
        ? "Mantener cuota y reducir plazo"
        : simStrategy === "reduce-payment"
          ? "Reducir cuota y mantener plazo"
          : simStrategy === "custom-payment"
            ? "Cuota personalizada"
            : cancellationMonth
              ? `Cancelación total en mes ${cancellationInstallmentNumber}`
              : "Cancelación total hoy";
    const liquidity = parseMoney(simLiquidityAfter);
    const liquidityStatus = !simLiquidityAfter
      ? ""
      : liquidity >= currentPayment * 2
        ? "Liquidez suficiente"
        : liquidity >= currentPayment
          ? "Liquidez ajustada"
          : "Sin liquidez";
    const liquidityRecommendation = !simLiquidityAfter
      ? "Ingresa tu dinero disponible después del abono para evaluar liquidez."
      : liquidityStatus === "Liquidez suficiente"
        ? "Abono recomendable: conservas margen para tu siguiente cuota."
        : liquidityStatus === "Liquidez ajustada"
          ? "Evalúa un abono menor para no presionar tu flujo mensual."
          : "No recomendable realizar el abono completo sin proteger tu liquidez.";
    const recommendation =
      selectedScenario.key === "same-payment" && selectedScenario.savings > 0
        ? `Este abono es conveniente porque reduce el plazo de ${remainingMonths} a ${selectedScenario.months} meses y genera un ahorro estimado de ${formatMoney(selectedScenario.savings)} en intereses. Mantener la cuota actual permite ahorrar más intereses que reducir la cuota.`
        : selectedScenario.key === "reduce-payment" && currentPayment > projectedPayment
          ? `Reducir cuota mejora tu flujo mensual en ${formatMoney(currentPayment - projectedPayment)}, aunque normalmente ahorra menos intereses que mantener la cuota.`
          : selectedScenario.key === "custom-payment" && selectedScenario.schedule.length
            ? `Tu cuota personalizada proyecta un plazo de ${selectedScenario.months} meses y un ahorro estimado de ${formatMoney(selectedScenario.savings)}. Verifica que no afecte tu liquidez mensual.`
            : selectedScenario.key === "custom-payment"
              ? "Ingresa una cuota personalizada válida o selecciona “Misma cuota” para mantener tu cuota actual."
              : selectedScenario.key === "cancel-total"
                ? `${cancellationMonth ? `Cancelar en el mes ${cancellationInstallmentNumber}` : "Cancelar hoy"} requeriría ${formatMoney(cancellationProjectedAmount)} para liquidar el saldo y evita ${formatMoney(selectedScenario.savings)} de intereses futuros. Solo conviene si no consume tu liquidez ni tu fondo de emergencia.`
                : "Simula un abono para comparar ahorro, plazo y cuota antes de decidir.";
    const recommendedAmount = Math.min(balance, Math.max(100, Math.round((currentPayment * 2) / 100) * 100));
    const saveNow = simulateScenario({
      key: "tip-now",
      label: "Abonar ahora",
      strategy: "same-payment",
      monthlyExtra: 0,
      oneTimeExtra: recommendedAmount,
      oneTimeMonth: 1,
    });
    const saveLater = simulateScenario({
      key: "tip-later",
      label: "Abonar después",
      strategy: "same-payment",
      monthlyExtra: 0,
      oneTimeExtra: recommendedAmount,
      oneTimeMonth: Math.min(4, remainingMonths),
    });

    return {
      standardCuota: currentPayment,
      remainingMonths,
      paidInterest,
      totalInterestStandard: baseInterest,
      lifetimeInterestStandard,
      monthsExtra: selectedScenario.months,
      totalInterestExtra: selectedScenario.totalInterest,
      lifetimeInterestExtra,
      interestSavings: selectedScenario.savings,
      monthsSaved: selectedScenario.monthsSaved,
      standardTotal: noExtraScenario.totalToPay,
      projectedTotal,
      headlineTotal,
      principalAmount: balance,
      principalShare,
      interestShare,
      currentPayment,
      projectedPayment,
      paymentReduction: Math.max(0, currentPayment - projectedPayment),
      strategyLabel,
      paymentWarning: missingCustomPayment || customPaymentIsLow
        ? "Ingresa una cuota personalizada válida o selecciona “Misma cuota” para mantener tu cuota actual."
        : oneTimeExtraRaw > balance
          ? "El abono no puede ser mayor al saldo pendiente, salvo que sea cancelación total."
          : "",
      selectedScenario,
      scenarioComparisons,
      cancellationAmount: cancellationEstimate.amount,
      cancellationInterest: cancellationEstimate.accruedInterest,
      cancellationInsurance: cancellationEstimate.accruedInsurance,
      cancellationDailyInterest: cancellationEstimate.dailyInterest,
      cancellationDailyIncrease: cancellationEstimate.dailyIncrease,
      cancellationDays: cancellationEstimate.days,
      cancellationMonth,
      cancellationInstallmentNumber,
      cancellationTargetDate,
      cancellationProjectedAmount,
      cancellationProjectedBalance,
      cancellationProjectedInterest: cancellationProjectionInterest.accruedInterest,
      cancellationProjectedInsurance: cancellationProjectionInsurance.accruedAmount,
      cancellationProjectedDailyInterest: cancellationProjectionInterest.dailyInterest,
      cancellationProjectedDailyIncrease:
        cancellationProjectionInterest.dailyInterest + cancellationProjectionInsurance.dailyAmount,
      cancellationProjectedDays: cancellationProjectionInterest.days,
      cancellationPreviousPayments: cancellationPreviousInstallments.length,
      cancellationPreviousPaymentsTotal,
      scheduledInsurance,
      scheduledFees,
      penaltyAmount: 0,
      monthlyInterestEstimate,
      liquidityStatus,
      liquidityRecommendation,
      recommendation,
      bankTip: {
        recommendedAmount,
        saveNow: Math.max(0, baseInterest - saveNow.totalInterest),
        saveLater: Math.max(0, baseInterest - saveLater.totalInterest),
        savingsDifference: Math.max(0, saveLater.totalInterest - saveNow.totalInterest),
        bestMonth: `Mes ${unpaidInstallments[0].installment_number}`,
      },
      scheduleStandard: noExtraScenario.schedule,
      scheduleExtra: selectedScenario.schedule,
    };
  }, [
    selectedDebt,
    installments,
    installmentOptions,
    simExtraMonthly,
    simExtraOneTime,
    simExtraOneTimeMonth,
    simStrategy,
    simCustomPayment,
    simLiquidityAfter,
  ]);

  const bankRecommendation = useMemo(() => {
    if (!simulation) return null;

    const reduceTerm =
      simulation.scenarioComparisons.find((scenario) => scenario.key === "same-payment") ?? null;
    const reducePayment =
      simulation.scenarioComparisons.find((scenario) => scenario.key === "reduce-payment") ?? null;
    const noExtra =
      simulation.scenarioComparisons.find((scenario) => scenario.key === "no-extra") ?? null;
    const custom =
      simulation.scenarioComparisons.find((scenario) => scenario.key === "custom-payment") ?? null;
    const recommendedScenario =
      reduceTerm && reducePayment && reduceTerm.savings >= reducePayment.savings
        ? reduceTerm
        : reducePayment ?? reduceTerm ?? custom ?? noExtra;

    return {
      reduceTerm,
      reducePayment,
      noExtra,
      custom,
      recommendedScenario,
      difference: Math.max(0, (reduceTerm?.savings ?? 0) - (reducePayment?.savings ?? 0)),
    };
  }, [simulation]);





  const hydratePaymentForm = useCallback((nextInstallments: DebtInstallment[]) => {
    const nextInstallment =
      nextInstallments.find((installment) => getInstallmentRemaining(installment) > 0) ?? null;

    setPaymentForm((current) => {
      const currentInstallment = nextInstallments.find(
        (installment) =>
          installment.id === current.installment &&
          getInstallmentRemaining(installment) > 0,
      );
      const installment = currentInstallment ?? nextInstallment;

      return {
        ...current,
        installment: installment?.id ?? "",
        amount: installment ? getInstallmentRemaining(installment).toFixed(2) : "",
      };
    });
  }, []);

  const getCalendarInstallments = useCallback(async (nextDebts: Debt[]) => {
    const scheduleRows = await Promise.all(
      nextDebts
        .filter((debt) => debt.generate_schedule || debt.installments_count > 0)
        .map(async (debt) => toCalendarInstallments(debt, await getDebtInstallments(debt.id))),
    );

    return sortCalendarInstallments(scheduleRows.flat());
  }, []);

  const loadDebts = useCallback(
    async (preferredDebtId?: string) => {
      setIsLoading(true);

      try {
        const [nextTypes, nextDebts] = await Promise.all([getDebtTypes(), getDebts()]);
        const nextCalendarInstallments = nextDebts.length
          ? await getCalendarInstallments(nextDebts)
          : [];
        setDebtTypes(nextTypes);
        setDebts(nextDebts);
        setCalendarInstallments(nextCalendarInstallments);
        setDebtForm((current) => ({
          ...current,
          debt_type: current.debt_type || nextTypes[0]?.id || "",
        }));
        if (!nextDebts.length) {
          setInstallments([]);
          setCalendarInstallments([]);
          hydratePaymentForm([]);
        }
        setSelectedDebtId((current) => {
          if (preferredDebtId && nextDebts.some((debt) => debt.id === preferredDebtId)) {
            return preferredDebtId;
          }
          if (nextDebts.some((debt) => debt.id === current)) {
            return current;
          }
          return nextDebts[0]?.id ?? "";
        });
      } catch (error) {
        show({
          title: "Error al cargar deudas",
          message: getApiErrorMessage(error, "No se pudo cargar el módulo de deudas."),
          type: "error",
          duration: 5000,
        });
      } finally {
        setIsLoading(false);
      }
    },
    [getCalendarInstallments, hydratePaymentForm, show],
  );

  useEffect(() => {
    let active = true;

    async function loadInitialDebts() {
      try {
        const [nextTypes, nextDebts] = await Promise.all([getDebtTypes(), getDebts()]);
        const nextCalendarInstallments = nextDebts.length
          ? await getCalendarInstallments(nextDebts)
          : [];
        if (!active) return;

        setDebtTypes(nextTypes);
        setDebts(nextDebts);
        setCalendarInstallments(nextCalendarInstallments);
        setDebtForm((current) => ({
          ...current,
          debt_type: current.debt_type || nextTypes[0]?.id || "",
        }));
        if (!nextDebts.length) {
          setInstallments([]);
          setCalendarInstallments([]);
          hydratePaymentForm([]);
        }
        setSelectedDebtId((current) => {
          if (nextDebts.some((debt) => debt.id === current)) {
            return current;
          }
          return nextDebts[0]?.id ?? "";
        });
      } catch (error) {
        if (active) {
          show({
            title: "Error al cargar deudas",
            message: getApiErrorMessage(error, "No se pudo cargar el módulo de deudas."),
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

    loadInitialDebts();

    return () => {
      active = false;
    };
  }, [getCalendarInstallments, hydratePaymentForm, show]);

  useEffect(() => {
    if (!selectedDebtId) {
      return;
    }

    let active = true;

    async function loadInstallments() {
      setIsInstallmentsLoading(true);

      try {
        const nextInstallments = await getDebtInstallments(selectedDebtId);
        if (active) {
          setInstallments(nextInstallments);
          hydratePaymentForm(nextInstallments);
        }
      } catch (error) {
        if (active) {
          setInstallments([]);
          hydratePaymentForm([]);
          show({
            title: "Error al cargar cuotas",
            message: getApiErrorMessage(error, "No se pudo cargar el cronograma de la deuda."),
            type: "error",
            duration: 5000,
          });
        }
      } finally {
        if (active) {
          setIsInstallmentsLoading(false);
        }
      }
    }

    loadInstallments();

    return () => {
      active = false;
    };
  }, [hydratePaymentForm, selectedDebtId, show]);

  const handleDebtFormChange = (
    event: ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>,
  ) => {
    const { name, value } = event.target;
    const checked =
      event.target instanceof HTMLInputElement && event.target.type === "checkbox"
        ? event.target.checked
        : undefined;

    setDebtForm((current) => ({
      ...current,
      [name]: checked ?? value,
    }));
    if (name !== "tcea") {
      setSchedulePreview(null);
    }
  };


  const handleImportContract = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;

    setIsImportingContract(true);
    try {
      const result = await importDebtContract(file);
      const payload = result.extracted_payload;
      setContractImportReview(result);
      setDebtForm(() => ({
        ...initialDebtForm(),
        debt_type: formValue(payload.debt_type),
        name: formValue(payload.name),
        principal_amount: formValue(payload.principal_amount),
        annual_interest_rate: formValue(payload.annual_interest_rate),
        tcea: formValue(payload.tcea),
        installment_amount: formValue(payload.installment_amount),
        insurance_annual_rate: formValue(payload.insurance_annual_rate),
        fee_amount: formValue(payload.fee_amount),
        total_installments: formValue(payload.total_installments),
        disbursement_date: formValue(payload.disbursement_date) || todayInputValue(),
        first_payment_date: formValue(payload.first_payment_date),
        generate_schedule: payload.generate_schedule !== false,
        provider_name: formValue(payload.provider_name),
        total_repayment_amount: formValue(payload.total_repayment_amount),
        contract_interest_amount: formValue(payload.contract_interest_amount),
        administrative_fee_amount: formValue(payload.administrative_fee_amount),
        tax_amount: formValue(payload.tax_amount),
        accrued_penalty_amount: formValue(payload.accrued_penalty_amount),
        due_date: formValue(payload.due_date),
        payment_mode: (payload.payment_mode as DebtForm["payment_mode"]) || "SINGLE_PAYMENT",
        payment_frequency: (payload.payment_frequency as DebtForm["payment_frequency"]) || "",
        late_fee_amount: formValue(payload.late_fee_amount),
        late_fee_daily_rate: formValue(payload.late_fee_daily_rate),
        late_fee_policy: (payload.late_fee_policy as DebtForm["late_fee_policy"]) || "PERCENT_DAILY",
        late_fee_cycle_days: formValue(payload.late_fee_cycle_days),
        moratory_interest_rate: formValue(payload.moratory_interest_rate),
        contract_breach_fee_amount: formValue(payload.contract_breach_fee_amount),
        partial_breach_fee_min_amount: formValue(payload.partial_breach_fee_min_amount),
        partial_breach_fee_max_amount: formValue(payload.partial_breach_fee_max_amount),
        tcem: formValue(payload.tcem),
      }));
      setSchedulePreview(null);
      setShowImportModal(false);
      setShowCreateModal(true);
      show({
        title: "Contrato leído",
        message: "Revisa los campos extraídos antes de registrar la deuda.",
        type: result.missing_fields.length ? "warning" : "success",
        icon: "upload",
        duration: 5000,
      });
    } catch (error) {
      show({
        title: "Error al importar contrato",
        message: getApiErrorMessage(error, "No se pudo leer el contrato."),
        type: "error",
        duration: 5000,
      });
    } finally {
      setIsImportingContract(false);
      event.target.value = "";
    }
  };

  const handlePreviewSchedule = async () => {
    if (
      !shouldGenerateSchedule ||
      parseMoney(debtForm.principal_amount) <= 0 ||
      Number(debtForm.total_installments) <= 0 ||
      !debtForm.disbursement_date ||
      !debtForm.first_payment_date
    ) {
      show({
        title: "Datos para simular",
        message: "Completa monto, cuotas, desembolso y primera fecha de pago.",
        type: "warning",
        duration: 4000,
      });
      return;
    }

    setIsPreviewing(true);

    try {
      const preview = await previewDebtSchedule({
        principal_amount: debtForm.principal_amount,
        annual_interest_rate: debtForm.annual_interest_rate || "0",
        installment_amount: debtForm.installment_amount || null,
        insurance_annual_rate: debtForm.insurance_annual_rate || "0",
        fee_amount: debtForm.fee_amount || "0",
        total_installments: debtForm.total_installments,
        disbursement_date: debtForm.disbursement_date,
        first_payment_date: debtForm.first_payment_date,
      });
      setSchedulePreview(preview);
      setDebtForm((current) => ({
        ...current,
        installment_amount: current.installment_amount || preview.installment_amount,
        tcea: current.tcea || preview.tcea,
      }));
    } catch (error) {
      setSchedulePreview(null);
      show({
        title: "Error al simular cuota",
        message: getApiErrorMessage(error, "No se pudo simular el cronograma."),
        type: "error",
        duration: 5000,
      });
    } finally {
      setIsPreviewing(false);
    }
  };

  const handlePaymentChange = (
    event: ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>,
  ) => {
    const { name, value } = event.target;
    setPaymentForm((current) => ({
      ...current,
      [name]: value,
    }));
  };

  const handleInstallmentChange = (event: ChangeEvent<HTMLSelectElement>) => {
    const installment = installments.find((item) => item.id === event.target.value) ?? null;
    setPaymentForm((current) => ({
      ...current,
      installment: event.target.value,
      amount: installment ? getInstallmentRemaining(installment).toFixed(2) : "",
    }));
  };

  const handleCreateDebt = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    if (!debtForm.debt_type || !debtForm.name.trim() || parseMoney(debtForm.principal_amount) <= 0) {
      show({
        title: "Datos incompletos",
        message: "Completa el tipo, nombre y monto de la deuda.",
        type: "warning",
        duration: 4000,
      });
      return;
    }

    if (isMicroLoan) {
      if (!debtForm.due_date) {
        show({
          title: "Datos incompletos",
          message: "La fecha de vencimiento es obligatoria para micropréstamos.",
          type: "warning",
          duration: 4000,
        });
        return;
      }
      if (debtForm.total_repayment_amount && parseMoney(debtForm.total_repayment_amount) < parseMoney(debtForm.principal_amount)) {
        show({
          title: "Monto inválido",
          message: "El monto de devolución no puede ser menor al monto prestado.",
          type: "warning",
          duration: 4000,
        });
        return;
      }
      if (debtForm.payment_mode === "INSTALLMENTS" && parseMoney(debtForm.total_installments) <= 0) {
        show({
          title: "Cuotas inválidas",
          message: "El número de cuotas debe ser mayor a cero.",
          type: "warning",
          duration: 4000,
        });
        return;
      }
    } else {
      if (
        shouldGenerateSchedule &&
        (!debtForm.first_payment_date || Number(debtForm.total_installments) <= 0)
      ) {
        show({
          title: "Cronograma incompleto",
          message: "Ingresa la fecha de primera cuota y el número de cuotas.",
          type: "warning",
          duration: 4000,
        });
        return;
      }
    }

    let payload: DebtCreatePayload;

    if (isMicroLoan) {
      payload = {
        debt_type: debtForm.debt_type,
        name: debtForm.name.trim(),
        principal_amount: debtForm.principal_amount,
        disbursement_date: debtForm.disbursement_date,
        generate_schedule: true,
        provider_name: debtForm.provider_name?.trim() || undefined,
        total_repayment_amount: debtForm.total_repayment_amount ? parseMoney(debtForm.total_repayment_amount) : undefined,
        tcea: debtForm.tcea ? parseMoney(debtForm.tcea) : undefined,
        due_date: debtForm.due_date,
        payment_mode: debtForm.payment_mode,
        payment_frequency: debtForm.payment_mode === "INSTALLMENTS" ? (debtForm.payment_frequency || undefined) : undefined,
        total_installments: debtForm.payment_mode === "INSTALLMENTS" ? parseMoney(debtForm.total_installments) : 1,
        late_fee_amount: debtForm.late_fee_amount ? parseMoney(debtForm.late_fee_amount) : undefined,
        late_fee_daily_rate: debtForm.late_fee_daily_rate ? parseMoney(debtForm.late_fee_daily_rate) : undefined,
        contract_interest_amount: debtForm.contract_interest_amount ? parseMoney(debtForm.contract_interest_amount) : undefined,
        administrative_fee_amount: debtForm.administrative_fee_amount ? parseMoney(debtForm.administrative_fee_amount) : undefined,
        tax_amount: debtForm.tax_amount ? parseMoney(debtForm.tax_amount) : undefined,
        accrued_penalty_amount: debtForm.accrued_penalty_amount ? parseMoney(debtForm.accrued_penalty_amount) : undefined,
        late_fee_policy: debtForm.late_fee_policy,
        late_fee_cycle_days: debtForm.late_fee_cycle_days ? Number(debtForm.late_fee_cycle_days) : undefined,
        moratory_interest_rate: debtForm.moratory_interest_rate ? parseMoney(debtForm.moratory_interest_rate) : undefined,
        contract_breach_fee_amount: debtForm.contract_breach_fee_amount ? parseMoney(debtForm.contract_breach_fee_amount) : undefined,
        partial_breach_fee_min_amount: debtForm.partial_breach_fee_min_amount ? parseMoney(debtForm.partial_breach_fee_min_amount) : undefined,
        partial_breach_fee_max_amount: debtForm.partial_breach_fee_max_amount ? parseMoney(debtForm.partial_breach_fee_max_amount) : undefined,
        tcem: debtForm.tcem ? parseMoney(debtForm.tcem) : undefined,
      };
    } else {
      payload = {
        debt_type: debtForm.debt_type,
        name: debtForm.name.trim(),
        principal_amount: debtForm.principal_amount,
        annual_interest_rate: debtForm.annual_interest_rate || "0",
        tcea: debtForm.tcea || undefined,
        total_installments: shouldGenerateSchedule ? debtForm.total_installments : "0",
        installment_amount: shouldGenerateSchedule ? debtForm.installment_amount || undefined : undefined,
        insurance_annual_rate: shouldGenerateSchedule
          ? debtForm.insurance_annual_rate || "0"
          : undefined,
        fee_amount: shouldGenerateSchedule ? debtForm.fee_amount || "0" : undefined,
        disbursement_date: debtForm.disbursement_date,
        first_payment_date: shouldGenerateSchedule ? debtForm.first_payment_date : null,
        generate_schedule: shouldGenerateSchedule,
        contract_interest_amount: debtForm.contract_interest_amount ? parseMoney(debtForm.contract_interest_amount) : undefined,
        administrative_fee_amount: debtForm.administrative_fee_amount ? parseMoney(debtForm.administrative_fee_amount) : undefined,
        tax_amount: debtForm.tax_amount ? parseMoney(debtForm.tax_amount) : undefined,
        accrued_penalty_amount: debtForm.accrued_penalty_amount ? parseMoney(debtForm.accrued_penalty_amount) : undefined,
      };
    }

    setIsCreatingDebt(true);

    try {
      const response = await createDebt(payload);
      setDebtForm((current) => ({
        ...initialDebtForm(),
        debt_type: current.debt_type,
      }));
      setSchedulePreview(null);
      setInstallments(response.installments);
      hydratePaymentForm(response.installments);
      await loadDebts(response.debt.id);
      setShowCreateModal(false);
      setContractImportReview(null);
      show({
        title: "Deuda registrada",
        message: response.message ?? "La deuda fue registrada correctamente.",
        type: "success",
        icon: "success",
        duration: 4000,
      });
    } catch (error) {
      show({
        title: "Error al registrar deuda",
        message: getApiErrorMessage(error, "No se pudo registrar la deuda."),
        type: "error",
        duration: 5000,
      });
    } finally {
      setIsCreatingDebt(false);
    }
  };

  const handleRecordPayment = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!selectedDebt) return;

    if (!isPayingOffDebt && (!installmentOptions.length || !paymentForm.installment)) {
      show({
        title: "Sin cuotas pendientes",
        message: "La deuda seleccionada no tiene cuotas pendientes para pagar.",
        type: "warning",
        duration: 4000,
      });
      return;
    }

    if (
      (isPayingOffDebt ? payoffAmount <= 0 : parseMoney(paymentForm.amount) <= 0) ||
      (!isPayingOffDebt && !paymentForm.payment_date)
    ) {
      show({
        title: "Pago incompleto",
        message: "Ingresa un monto y una fecha de pago.",
        type: "warning",
        duration: 4000,
      });
      return;
    }

    setIsPaying(true);

    try {
      const response = await createDebtPayment(selectedDebt.id, {
        installment: isPayingOffDebt ? null : paymentForm.installment,
        amount: isPayingOffDebt ? payoffAmount.toFixed(2) : paymentForm.amount,
        payment_date: isPayingOffDebt ? todayInputValue() : paymentForm.payment_date,
        payoff: isPayingOffDebt,
        strategy_applied: isPayingOffDebt ? "payoff_total" : null,
        notes: isPayingOffDebt
          ? "Cancelación total de la deuda"
          : paymentForm.notes.trim() || null,
      });
      const nextInstallments = await getDebtInstallments(selectedDebt.id);
      setDebts((current) =>
        current.map((debt) => (debt.id === response.debt.id ? response.debt : debt)),
      );
      setCalendarInstallments((current) =>
        sortCalendarInstallments([
          ...current.filter((item) => item.debtId !== response.debt.id),
          ...toCalendarInstallments(response.debt, nextInstallments),
        ]),
      );
      setInstallments(nextInstallments);
      hydratePaymentForm(nextInstallments);
      setPaymentForm((current) => ({
        ...current,
        notes: "",
        payment_date: todayInputValue(),
      }));
      setShowPaymentModal(false);
      setIsPayingOffDebt(false);
      show({
        title: isPayingOffDebt ? "Deuda cancelada" : "Pago registrado",
        message:
          response.message ??
          (isPayingOffDebt
            ? "La deuda quedó totalmente pagada."
            : "El pago fue registrado correctamente."),
        type: "success",
        icon: "success",
        duration: 4000,
      });
    } catch (error) {
      show({
        title: "Error al registrar pago",
        message: getApiErrorMessage(error, "No se pudo registrar el pago."),
        type: "error",
        duration: 5000,
      });
    } finally {
      setIsPaying(false);
    }
  };

  const buildSimulationCsv = () => {
    if (!simulation) return "";

    const rows = [
      ["Mes", "Cuota", "Interes", "Capital", "Abono extra", "Saldo"],
      ...simulation.scheduleExtra.map((row) => [
        row.month === 0 ? "Hoy" : `Mes ${row.month}`,
        row.payment.toFixed(2),
        row.interest.toFixed(2),
        row.principalPay.toFixed(2),
        row.extraPayment.toFixed(2),
        row.balance.toFixed(2),
      ]),
    ];

    return rows.map((row) => row.join(";")).join("\n");
  };

  const buildScenarioComparisonCsv = () => {
    if (!simulation) return "";

    const rows = [
      [
        "Escenario",
        "Cuota mensual",
        "Plazo restante",
        "Interes pendiente",
        "Interes total desde el inicio",
        "Ahorro estimado",
        "Total a pagar",
        "Meses ahorrados",
      ],
      ...simulation.scenarioComparisons.map((scenario) => {
        const customInvalid = scenario.key === "custom-payment" && Boolean(scenario.note);

        return [
          scenario.label,
          scenario.key === "cancel-total"
            ? "No aplica"
            : customInvalid
              ? "-"
              : scenario.monthlyPayment.toFixed(2),
          scenario.key === "cancel-total"
            ? simulation.cancellationInstallmentNumber
              ? `Mes ${simulation.cancellationInstallmentNumber}`
              : "Hoy"
            : customInvalid
              ? "-"
              : String(scenario.months),
          customInvalid ? "-" : scenario.totalInterest.toFixed(2),
          customInvalid ? "-" : (simulation.paidInterest + scenario.totalInterest).toFixed(2),
          customInvalid ? "-" : scenario.savings.toFixed(2),
          customInvalid ? "-" : scenario.totalToPay.toFixed(2),
          customInvalid ? "-" : String(scenario.monthsSaved),
        ];
      }),
    ];

    return rows.map((row) => row.join(";")).join("\n");
  };

  const handleSimulateMicroLoan = useCallback(async (days?: number) => {
    if (!selectedDebt) return;
    setIsSimulatingMicroLoan(true);
    try {
      const targetDays = days !== undefined ? days : microLoanLateDays;
      const res = await simulateMicroLoanPayment(selectedDebt.id, { late_days: targetDays });
      setMicroLoanSimResult(res);
    } catch (error) {
      show({
        title: "Error en simulación",
        message: getApiErrorMessage(error, "No se pudo simular el pago."),
        type: "error",
      });
    } finally {
      setIsSimulatingMicroLoan(false);
    }
  }, [selectedDebt, microLoanLateDays, show]);

  useEffect(() => {
    if (activeTab === "simulator" && isSelectedMicroLoan && selectedDebt) {
      const timer = setTimeout(() => {
        handleSimulateMicroLoan();
      }, 0);
      return () => clearTimeout(timer);
    }
  }, [activeTab, isSelectedMicroLoan, selectedDebt, handleSimulateMicroLoan]);

  const handleQuickSimulation = (amount: number | "cancel-total") => {
    if (!selectedDebt) return;

    const balance = parseMoney(selectedDebt.current_balance);
    setSimExtraMonthly("");

    if (amount === "cancel-total") {
      setSimStrategy("cancel-total");
      setSimExtraOneTime("");
      setSimExtraOneTimeMonth("0");
      setSimCustomPayment("");
      return;
    }

    setSimStrategy("same-payment");
    setSimExtraOneTimeMonth("1");
    setSimExtraOneTime(Math.min(amount, balance).toFixed(2));
    setSimCustomPayment("");
  };

  const handleApplyExtraPrincipal = async () => {
    if (!selectedDebt || parseMoney(simExtraOneTime) <= 0) return;
    const payload = {
      amount: simExtraOneTime,
      payment_date: budgetSimulationDate || todayInputValue(),
      strategy_applied: "same-payment",
      notes: budgetSimulationSource
        ? "Adelanto confirmado desde recomendación de presupuesto"
        : "Adelanto confirmado desde simulador",
      budget_allocation: budgetSimulationAllocation || null,
    };
    setIsApplyingAdvance(true);
    try {
      const preview = await previewDebtExtraPayment(selectedDebt.id, payload);
      const accepted = window.confirm(
        `Aplicar ${formatMoney(preview.preview.amount)} a capital? Ahorrarías ${formatMoney(preview.preview.avoided_interest)} en intereses y reducirías ${preview.preview.months_saved} cuota(s).`,
      );
      if (!accepted) return;
      const response = await createDebtExtraPayment(selectedDebt.id, payload);
      setInstallments(response.installments);
      hydratePaymentForm(response.installments);
      await loadDebts(selectedDebt.id);
      show({
        title: "Adelanto aplicado",
        message: `Se registró a capital. Ahorro confirmado: ${formatMoney(response.payment.avoided_interest)}; cuotas reducidas: ${response.payment.months_saved}.`,
        type: "success",
        icon: "success",
        duration: 6000,
      });
    } catch (error) {
      show({
        title: "No se pudo aplicar el adelanto",
        message: getApiErrorMessage(error, "No se pudo confirmar el adelanto a capital."),
        type: "error",
        duration: 5000,
      });
    } finally {
      setIsApplyingAdvance(false);
    }
  };

  const handleDownloadSimulationExcel = () => {
    if (!simulation) return;
    downloadTextFile("cronograma-simulado.csv", buildSimulationCsv());
  };

  const handleDownloadScenarioComparison = () => {
    if (!simulation) return;
    downloadTextFile("comparativo-simulacion.csv", buildScenarioComparisonCsv());
    setShowScheduleComparison(true);
  };

  const handleDownloadSimulationPdf = () => {
    show({
      title: "Descargar PDF",
      message: "Se abrirá la impresión del navegador. Elige “Guardar como PDF”.",
      type: "info",
      duration: 4000,
    });
    window.print();
  };

  const handleEmailSimulation = () => {
    if (!selectedDebt || !simulation) return;

    const subject = encodeURIComponent(`Simulación de préstamo - ${selectedDebt.name}`);
    const body = encodeURIComponent(
      [
        `Préstamo: ${selectedDebt.name}`,
        simStrategy === "cancel-total"
          ? `Monto para liquidar ${simulation.cancellationMonth ? `en mes ${simulation.cancellationInstallmentNumber}` : "hoy"}: ${formatMoney(simulation.cancellationProjectedAmount)}`
          : `Total a pagar simulado: ${formatMoney(simulation.projectedTotal)}`,
        simStrategy === "cancel-total" && simulation.cancellationMonth
          ? `Total desembolsado desde hoy, incluyendo cuotas previas: ${formatMoney(simulation.projectedTotal)}`
          : "",
        `Interés ya pagado: ${formatMoney(simulation.paidInterest)}`,
        `Interés pendiente sin cambio: ${formatMoney(simulation.totalInterestStandard)}`,
        `Interés total del crédito según cronograma: ${formatMoney(simulation.lifetimeInterestStandard)}`,
        `Interés total con esta simulación: ${formatMoney(simulation.lifetimeInterestExtra)}`,
        `Ahorro estimado: ${formatMoney(simulation.interestSavings)}`,
        `Nuevo plazo: ${simulation.monthsExtra} meses`,
        `Recomendación: ${simulation.recommendation}`,
      ].filter(Boolean).join("\n"),
    );

    window.location.href = `mailto:?subject=${subject}&body=${body}`;
  };

  const getDaysForMonth = useCallback((year: number, month: number) => {
    const firstDay = new Date(year, month - 1, 1);
    const lastDay = new Date(year, month, 0);
    const daysInMonth = lastDay.getDate();
    const startDayOfWeek = firstDay.getDay();

    const days = [];
    const prevMonthLastDay = new Date(year, month - 1, 0).getDate();
    for (let i = startDayOfWeek - 1; i >= 0; i--) {
      const dayNum = prevMonthLastDay - i;
      const prevMonth = month === 1 ? 12 : month - 1;
      const prevYear = month === 1 ? year - 1 : year;
      days.push({
        dateStr: `${prevYear}-${pad(prevMonth)}-${pad(dayNum)}`,
        dayNum,
        isCurrentMonth: false,
      });
    }
    for (let i = 1; i <= daysInMonth; i++) {
      days.push({
        dateStr: `${year}-${pad(month)}-${pad(i)}`,
        dayNum: i,
        isCurrentMonth: true,
      });
    }
    const totalCells = 42;
    const nextMonthDays = totalCells - days.length;
    for (let i = 1; i <= nextMonthDays; i++) {
      const nextMonth = month === 12 ? 1 : month + 1;
      const nextYear = month === 12 ? year + 1 : year;
      days.push({
        dateStr: `${nextYear}-${pad(nextMonth)}-${pad(i)}`,
        dayNum: i,
        isCurrentMonth: false,
      });
    }
    return days;
  }, []);

  const handleCalendarPrev = () => {
    if (calendarViewMode === "day") {
      const base = new Date(`${selectedDateStr}T00:00:00`);
      base.setDate(base.getDate() - 1);
      const newDateStr = `${base.getFullYear()}-${pad(base.getMonth() + 1)}-${pad(base.getDate())}`;
      setSelectedDateStr(newDateStr);
      setCalendarYear(base.getFullYear());
      setCalendarMonth(base.getMonth() + 1);
    } else if (calendarViewMode === "week") {
      const base = new Date(`${selectedDateStr}T00:00:00`);
      base.setDate(base.getDate() - 7);
      const newDateStr = `${base.getFullYear()}-${pad(base.getMonth() + 1)}-${pad(base.getDate())}`;
      setSelectedDateStr(newDateStr);
      setCalendarYear(base.getFullYear());
      setCalendarMonth(base.getMonth() + 1);
    } else if (calendarViewMode === "month") {
      const nextMonth = calendarMonth === 1 ? 12 : calendarMonth - 1;
      const nextYear = calendarMonth === 1 ? calendarYear - 1 : calendarYear;
      setCalendarMonth(nextMonth);
      setCalendarYear(nextYear);
      setSelectedDateStr(`${nextYear}-${pad(nextMonth)}-01`);
    } else if (calendarViewMode === "year") {
      setCalendarYear((y) => y - 1);
    }
  };

  const handleCalendarNext = () => {
    if (calendarViewMode === "day") {
      const base = new Date(`${selectedDateStr}T00:00:00`);
      base.setDate(base.getDate() + 1);
      const newDateStr = `${base.getFullYear()}-${pad(base.getMonth() + 1)}-${pad(base.getDate())}`;
      setSelectedDateStr(newDateStr);
      setCalendarYear(base.getFullYear());
      setCalendarMonth(base.getMonth() + 1);
    } else if (calendarViewMode === "week") {
      const base = new Date(`${selectedDateStr}T00:00:00`);
      base.setDate(base.getDate() + 7);
      const newDateStr = `${base.getFullYear()}-${pad(base.getMonth() + 1)}-${pad(base.getDate())}`;
      setSelectedDateStr(newDateStr);
      setCalendarYear(base.getFullYear());
      setCalendarMonth(base.getMonth() + 1);
    } else if (calendarViewMode === "month") {
      const nextMonth = calendarMonth === 12 ? 1 : calendarMonth + 1;
      const nextYear = calendarMonth === 12 ? calendarYear + 1 : calendarYear;
      setCalendarMonth(nextMonth);
      setCalendarYear(nextYear);
      setSelectedDateStr(`${nextYear}-${pad(nextMonth)}-01`);
    } else if (calendarViewMode === "year") {
      setCalendarYear((y) => y + 1);
    }
  };

  const openPaymentFromCalendar = (installment: CalendarInstallment) => {
    const remaining = getInstallmentRemaining(installment);
    if (remaining <= 0) return;

    setSelectedDebtId(installment.debtId);
    setInstallments(
      sortCalendarInstallments(
        calendarInstallments.filter((item) => item.debtId === installment.debtId),
      ),
    );
    setPaymentForm((current) => ({
      ...current,
      installment: installment.id,
      amount: remaining.toFixed(2),
      payment_date: todayInputValue(),
    }));
    setShowAgendaModal(false);
    setIsPayingOffDebt(false);
    setShowPaymentModal(true);
  };

  const renderDayView = () => {
    const dayInstallments = installmentsByDate[selectedDateStr] ?? [];
    const hours = ["09:00", "10:00", "11:00", "12:00", "13:00", "14:00", "15:00", "16:00", "17:00"];
    
    return (
      <div className="calendar-day-timeline">
        {hours.map((hour, index) => {
          const dayInstallment = dayInstallments[index] ?? null;
          const showEvent = Boolean(dayInstallment);
          return (
            <div key={hour} className="timeline-row">
              <span className="timeline-hour">{hour}</span>
              <div className="timeline-content-area">
                {showEvent && dayInstallment ? (
                  <div 
                    className={`agenda-card-premium ${getInstallmentRemaining(dayInstallment) <= 0 ? "paid" : "pending"}`}
                    onClick={() => {
                      if (getInstallmentRemaining(dayInstallment) > 0) {
                        openPaymentFromCalendar(dayInstallment);
                      }
                    }}
                  >
                    <header className="agenda-card-header-bar" />
                    <div className="agenda-card-body">
                      <h5>Cuota {dayInstallment.installment_number} - {dayInstallment.debtName}</h5>
                      <p>Vencimiento de cuota programada</p>
                      <div className="agenda-card-meta">
                        <span>{hour} - 10:00</span>
                        <strong>{formatMoney(dayInstallment.total_payment)}</strong>
                      </div>
                    </div>
                  </div>
                ) : null}
              </div>
            </div>
          );
        })}
      </div>
    );
  };

  const renderWeekView = () => {
    return (
      <div className="calendar-week-grid">
        {weekDays.map(day => {
          const dayInstallments = installmentsByDate[day.dateStr] ?? [];
          const isSelected = day.dateStr === selectedDateStr;
          
          return (
            <div 
              key={day.dateStr} 
              className={`week-day-column ${isSelected ? "active" : ""}`}
              onClick={() => {
                setSelectedDateStr(day.dateStr);
                setShowAgendaModal(true);
              }}
            >
              <div className="week-day-header">
                <span className="week-day-name">{day.dayName.substring(0, 3)}</span>
                <span className="week-day-num">{day.dayNum}</span>
              </div>
              
              <div className="week-day-events">
                {dayInstallments.slice(0, 3).map((installment) => {
                  const installmentPaid = getInstallmentRemaining(installment) <= 0;

                  return (
                    <div
                      key={installment.id}
                      className={`week-event-card ${installmentPaid ? "paid-inst" : "unpaid-inst"}`}
                      onClick={(e) => {
                        e.stopPropagation();
                        setSelectedDateStr(day.dateStr);
                        setSelectedDebtId(installment.debtId);
                        setShowAgendaModal(true);
                      }}
                    >
                      <span className="week-event-title">{installment.debtName}</span>
                      <span className="week-event-amount">{formatMoney(installment.total_payment)}</span>
                    </div>
                  );
                })}
                {dayInstallments.length > 3 ? (
                  <span className="week-event-more">+{dayInstallments.length - 3} cuotas</span>
                ) : null}
              </div>
            </div>
          );
        })}
      </div>
    );
  };

  const renderMonthView = () => {
    return (
      <div className="calendar-month-grid-container">
        <div className="calendar-grid-header">
          <div>Dom</div>
          <div>Lun</div>
          <div>Mar</div>
          <div>Mié</div>
          <div>Jue</div>
          <div>Vie</div>
          <div>Sáb</div>
        </div>

        <div className="calendar-grid-cells">
          {calendarDays.map((day, idx) => {
            const dayInstallments = installmentsByDate[day.dateStr] ?? [];
            const hasInstallment = dayInstallments.length > 0;
            const isPaid = hasInstallment && dayInstallments.every((item) => getInstallmentRemaining(item) <= 0);
            const isSelected = day.dateStr === selectedDateStr;

            return (
              <div
                key={idx}
                className={`calendar-cell ${!day.isCurrentMonth ? "other-month" : ""} ${
                  hasInstallment ? "has-installment" : ""
                } ${hasInstallment ? (isPaid ? "paid-inst" : "unpaid-inst") : ""} ${isSelected ? "selected-inst" : ""}`}
                onClick={() => {
                  setSelectedDateStr(day.dateStr);
                  setShowAgendaModal(true);
                }}
              >
                <span className="day-number">{day.dayNum}</span>
                {hasInstallment ? (
                  <div className="calendar-day-events">
                    {dayInstallments.slice(0, 3).map((installment) => {
                      const installmentPaid = getInstallmentRemaining(installment) <= 0;

                      return (
                        <button
                          key={installment.id}
                          type="button"
                          className={`calendar-loan-event ${installmentPaid ? "paid" : "pending"}`}
                          onClick={(event) => {
                            event.stopPropagation();
                            setSelectedDateStr(day.dateStr);
                            setSelectedDebtId(installment.debtId);
                            setShowAgendaModal(true);
                          }}
                          title={`${installment.debtName} - ${formatMoney(installment.total_payment)}`}
                        >
                          <i aria-hidden="true" />
                          <span>{installment.debtName}</span>
                          <strong>{formatMoney(installment.total_payment)}</strong>
                        </button>
                      );
                    })}
                    {dayInstallments.length > 3 ? (
                      <span className="calendar-more-events">+{dayInstallments.length - 3} cuotas</span>
                    ) : null}
                  </div>
                ) : null}
              </div>
            );
          })}
        </div>
      </div>
    );
  };

  const renderYearView = () => {
    const months = Array.from({ length: 12 }, (_, i) => i + 1);
    
    return (
      <div className="calendar-year-grid">
        {months.map(m => {
          const mDays = getDaysForMonth(calendarYear, m);
          
          return (
            <div key={m} className="mini-month-card">
              <h6>{MONTHS[m - 1]}</h6>
              
              <div className="mini-month-grid-header">
                <div>D</div>
                <div>L</div>
                <div>M</div>
                <div>M</div>
                <div>J</div>
                <div>V</div>
                <div>S</div>
              </div>
              
              <div className="mini-month-grid-cells">
                {mDays.map((day, idx) => {
                  const dayInstallments = installmentsByDate[day.dateStr] ?? [];
                  const hasInstallment = dayInstallments.length > 0;
                  const isPaid = hasInstallment && dayInstallments.every((item) => getInstallmentRemaining(item) <= 0);
                  
                  return (
                    <div 
                      key={idx} 
                      className={`mini-day-cell ${!day.isCurrentMonth ? "other-month" : ""} ${hasInstallment ? "has-inst" : ""}`}
                      onClick={() => {
                        setSelectedDateStr(day.dateStr);
                        setCalendarMonth(m);
                        setCalendarViewMode("month");
                        setShowAgendaModal(true);
                      }}
                    >
                      <span>{day.dayNum}</span>
                      {hasInstallment ? (
                        <span className={`mini-dot ${isPaid ? "paid" : "unpaid"}`} />
                      ) : null}
                    </div>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>
    );
  };

  const renderAgendaPanel = () => {
    const agendaInstallments = installmentsByDate[selectedDateStr] ?? [];
    
    return (
      <div className="calendar-agenda-panel">
        <header className="agenda-panel-header">
          <div className="agenda-title-row">
            <h4>Vencimientos</h4>
            <span>{selectedDateStr ? formatDate(selectedDateStr) : "Selecciona día"}</span>
          </div>
          <div className="agenda-nav-arrows">
            <button
              type="button"
              onClick={() => {
                const base = new Date(`${selectedDateStr}T00:00:00`);
                base.setDate(base.getDate() - 1);
                setSelectedDateStr(`${base.getFullYear()}-${pad(base.getMonth() + 1)}-${pad(base.getDate())}`);
                setCalendarYear(base.getFullYear());
                setCalendarMonth(base.getMonth() + 1);
              }}
            >
              &lt;
            </button>
            <button
              type="button"
              onClick={() => {
                const base = new Date(`${selectedDateStr}T00:00:00`);
                base.setDate(base.getDate() + 1);
                setSelectedDateStr(`${base.getFullYear()}-${pad(base.getMonth() + 1)}-${pad(base.getDate())}`);
                setCalendarYear(base.getFullYear());
                setCalendarMonth(base.getMonth() + 1);
              }}
            >
              &gt;
            </button>
            <button
              type="button"
              className="agenda-close-btn"
              onClick={() => setShowAgendaModal(false)}
              aria-label="Cerrar detalle"
            >
              <TablerIcon name="x" />
            </button>
          </div>
        </header>

        <div className="agenda-events-list">
          {agendaInstallments.length ? (
            agendaInstallments.map((agendaInstallment, index) => {
              const isPaid = getInstallmentRemaining(agendaInstallment) <= 0;
              const slotHour = `${pad(9 + index)}:00`;

              return (
                <div className="agenda-event-slot" key={agendaInstallment.id}>
                  <span className="agenda-slot-time">{slotHour}</span>

                  <div
                    className={`agenda-timeline-card ${isPaid ? "paid" : "pending"}`}
                    onClick={() => setSelectedDebtId(agendaInstallment.debtId)}
                  >
                    <header className="agenda-timeline-color-bar" />

                    <div className="agenda-timeline-body">
                      <span className="agenda-timeline-title">
                        {agendaInstallment.debtName}
                      </span>
                      <span className="agenda-timeline-subtitle">
                        Cuota {agendaInstallment.installment_number} · {agendaInstallment.debtTypeName}
                      </span>

                      <div className="agenda-timeline-time-info">
                        <TablerIcon name="calendar" />
                        <span>Vence {formatDate(agendaInstallment.due_date)}</span>
                      </div>

                      <div className="agenda-timeline-amount-row">
                        <span className="amount-label">Cuota mensual</span>
                        <strong className="amount-val">{formatMoney(agendaInstallment.total_payment)}</strong>
                      </div>

                      <div className="agenda-timeline-footer">
                        <span className={`agenda-status-badge ${isPaid ? "paid" : "pending"}`}>
                          {isPaid ? "Pagado" : "Pendiente"}
                        </span>
                        {!isPaid ? (
                          <button
                            type="button"
                            className="agenda-pay-btn"
                            onClick={(event) => {
                              event.stopPropagation();
                              openPaymentFromCalendar(agendaInstallment);
                            }}
                          >
                            Pagar cuota
                          </button>
                        ) : null}
                      </div>
                    </div>
                  </div>
                </div>
              );
            })
          ) : (
            <div className="agenda-empty-state">
              <TablerIcon name="calendar" />
              <p>No hay cuotas programadas para esta fecha.</p>
            </div>
          )}
        </div>
      </div>
    );
  };

  return (
    <div className="debts-page">
      <section className="debts-header mb-5" aria-labelledby="debts-title">
        <div>
          <p className="eyebrow">Deudas</p>
          <h1 id="debts-title">Créditos y cuotas</h1>
          <p className="page-copy">Saldos, cronogramas y pagos del mes.</p>
        </div>
        <Link className="debts-budget-link" to="/budget/monthly">
          <TablerIcon name="wallet" />
          Presupuesto
        </Link>
      </section>

      <div className="debts-workspace">
        {/* SIDEBAR: Lista de deudas registradas */}
        <section className="debt-list-panel" aria-labelledby="debt-list-title">
          <header className="debt-panel-header mb-4">
            <div>
              <h2 id="debt-list-title">Deudas registradas</h2>
              <span>{debts.length} registros</span>
            </div>
            <button
              className="add-debt-btn"
              type="button"
              onClick={() => setShowImportModal(true)}
              title="Subir contrato"
            >
              <TablerIcon name="receipt" />
              Contrato
            </button>
            <button
              className="add-debt-btn"
              type="button"
              onClick={() => {
                setContractImportReview(null);
                setShowCreateModal(true);
              }}
              title="Registrar nueva deuda"
            >
              <TablerIcon name="plus" />
              Nueva
            </button>
          </header>

          {isLoading ? (
            <div className="debt-empty-state">
              <div className="spinner" />
              <p>Cargando deudas...</p>
            </div>
          ) : null}

          {!isLoading && !debts.length ? (
            <div className="debt-empty-state">
              <TablerIcon name="credit-card" />
              <p>Sin deudas registradas.</p>
            </div>
          ) : null}

          {!isLoading && debts.length ? (
            <div className="debt-card-list">
              {debts.map((debt) => {
                const progress = getDebtProgress(debt);
                const tone = getDebtTone(debt);
                const nextAmount = debt.next_installment
                  ? getInstallmentRemaining(debt.next_installment)
                  : 0;

                return (
                  <button
                    className={`debt-card ${tone}${debt.id === selectedDebtId ? " active" : ""}`}
                    key={debt.id}
                    type="button"
                    onClick={() => setSelectedDebtId(debt.id)}
                  >
                    <span className="debt-card-type">{debt.debt_type_name}</span>
                    <span className="debt-card-title-row">
                      <strong>{debt.name}</strong>
                      <em>{tone === "done" ? "Pagada" : tone === "risk" ? "Vencida" : "Activa"}</em>
                    </span>
                    <span className="debt-card-balance">{formatMoney(debt.current_balance)}</span>
                    <span className="debt-card-progress" aria-hidden="true">
                      <i style={{ width: `${progress}%` }} />
                    </span>
                    <span className="debt-card-meta">
                      <small>Cuota {formatMoney(nextAmount)}</small>
                      <small>{progress}%</small>
                    </span>
                  </button>
                );
              })}
            </div>
          ) : null}
        </section>

        {/* WORKSPACE DETALLE */}
        <section className="debt-detail-panel" aria-labelledby="debt-detail-title">
          {selectedDebt ? (
            <>
              <header className="debt-detail-header-premium">
                <div className="debt-meta-left">
                  <span className="debt-detail-tag">{selectedDebt.debt_type_name}</span>
                  <h2 id="debt-detail-title">{selectedDebt.name}</h2>
                </div>
                <div className="debt-meta-right">
                  <button
                    className="record-payment-btn"
                    type="button"
                    onClick={() => {
                      setIsPayingOffDebt(false);
                      setShowPaymentModal(true);
                    }}
                  >
                    <TablerIcon name="cash" />
                    Registrar pago
                  </button>
                  <span className={`debt-status-pill ${getDebtTone(selectedDebt)}`}>
                    {getDebtTone(selectedDebt) === "done"
                      ? "Pagada"
                      : getDebtTone(selectedDebt) === "risk"
                        ? "Vencida"
                        : "Activa"}
                  </span>
                </div>
              </header>

              {isSelectedMicroLoan && selectedDebt.risk_level === "CRITICAL" && (
                <div className="micro-loan-critical-warning" id="critical-risk-warning-banner">
                  <TablerIcon name="alert-triangle" />
                  <div>
                    <strong>Advertencia: Riesgo Crítico</strong>
                    <p>Este micropréstamo tiene una tasa extremadamente alta (TCEM mayor al 12%). Te recomendamos liquidarlo lo antes posible para evitar cargos por mora acumulativos.</p>
                  </div>
                </div>
              )}

              {isSelectedMicroLoan ? (
                <div className="debt-loan-kpi-grid">
                  <article className="debt-loan-kpi-card capital micro-loan-card">
                    <div className="debt-capital-topline">
                      <span>Liquidación total hoy</span>
                      <span>Nivel de riesgo</span>
                    </div>
                    <div className="debt-capital-values">
                      <strong>{formatMoney(selectedDebt.current_payoff_amount)}</strong>
                      <span className={`risk-badge risk-${selectedDebt.risk_level?.toLowerCase()}`}>
                        {selectedDebt.risk_level === "MEDIUM" && "Medio"}
                        {selectedDebt.risk_level === "HIGH" && "Alto"}
                        {selectedDebt.risk_level === "VERY_HIGH" && "Muy Alto"}
                        {selectedDebt.risk_level === "CRITICAL" && "Crítico"}
                      </span>
                    </div>
                    <div className="debt-capital-footnotes">
                      <small>Monto prestado: {formatMoney(selectedDebt.principal_amount)}</small>
                      <small>Monto de devolución: {formatMoney(selectedDebt.total_repayment_amount)}</small>
                      <small>Interés: {formatMoney(selectedDebt.contract_interest_amount)} · Comisión: {formatMoney(selectedDebt.administrative_fee_amount)}</small>
                      <small>IGV/penalidades: {formatMoney(parseMoney(selectedDebt.tax_amount) + parseMoney(selectedDebt.accrued_penalty_amount))}</small>
                    </div>
                  </article>

                  <article className="debt-loan-kpi-card">
                    <span>Estado y vencimiento</span>
                    <strong>
                      {selectedDebt.due_date ? formatDate(selectedDebt.due_date) : "Sin fecha"}
                    </strong>
                    <small>
                      {selectedDebt.overdue_days && selectedDebt.overdue_days > 0 ? (
                        <span className="text-danger font-semibold">
                          ⚠️ {selectedDebt.overdue_days} días de atraso
                        </span>
                      ) : (
                        "Al día / Pendiente"
                      )}
                    </small>
                  </article>

                  <article className="debt-loan-kpi-card next-payment">
                    <span>Penalidad por mora</span>
                    <strong>
                      {formatMoney(selectedDebt.estimated_late_fee)}
                    </strong>
                    <small>
                      Fijo: {formatMoney(selectedDebt.late_fee_amount)} + {percentFormatter.format(Number(selectedDebt.late_fee_daily_rate || 0))}% diario
                    </small>
                  </article>

                  <article className="debt-loan-kpi-card rate">
                    <span>Tasas efectivas</span>
                    <strong>
                      TCEM: {percentFormatter.format(Number(selectedDebt.tcem || 0))}%
                    </strong>
                    <small>
                      TED: {percentFormatter.format(Number(selectedDebt.effective_daily_rate || 0) * 100)}% | TCEA: {formatPercent(selectedDebt.tcea)}
                    </small>
                  </article>
                </div>
              ) : selectedDebtKpis ? (
                <div className="debt-loan-kpi-grid">
                  <article className="debt-loan-kpi-card capital">
                    <div className="debt-capital-topline">
                      <span>Capital pendiente por pagar</span>
                      <span>Capital amortizado</span>
                    </div>
                    <div className="debt-capital-values">
                      <strong>{formatMoney(selectedDebtKpis.currentBalance)}</strong>
                      <b>{formatMoney(selectedDebtKpis.paidCapital)}</b>
                    </div>
                    <span className="debt-capital-progress" aria-hidden="true">
                      <i style={{ width: `${selectedDebtKpis.progress}%` }} />
                    </span>
                    <div className="debt-capital-footnotes">
                      <small>Monto original: {formatMoney(selectedDebtKpis.principal)}</small>
                      <small>Total pagado en cuotas: {formatMoney(selectedDebtKpis.totalPaid)}</small>
                    </div>
                  </article>

                  <article className="debt-loan-kpi-card">
                    <span>Cuotas pagadas</span>
                    <strong>
                      {selectedDebtKpis.paidInstallments} de {selectedDebtKpis.totalInstallments}
                    </strong>
                    <small>
                      {selectedDebtKpis.nextInstallment
                        ? `Siguiente: cuota ${selectedDebtKpis.nextInstallment.installment_number}`
                        : "Cronograma completado"}
                    </small>
                  </article>

                  <article className="debt-loan-kpi-card next-payment">
                    <span>Próximo pago</span>
                    <strong>
                      {selectedDebtKpis.nextInstallment
                        ? formatMoney(selectedDebtKpis.nextPayment)
                        : "Sin pago"}
                    </strong>
                    <small>
                      {selectedDebtKpis.nextInstallment
                        ? formatDate(selectedDebtKpis.nextInstallment.due_date)
                        : "La deuda está al día"}
                    </small>
                  </article>

                  <article className="debt-loan-kpi-card cancellation">
                    <div className="debt-kpi-label-row">
                      <span>Cancelación estimada</span>
                      <button
                        type="button"
                        className="debt-help-trigger"
                        aria-label="¿Qué significa el monto de cancelación?"
                        aria-expanded={showCancellationTooltip}
                        aria-describedby={showCancellationTooltip ? "debt-cancellation-tooltip" : undefined}
                        onClick={() => setShowCancellationTooltip((visible) => !visible)}
                      >
                        ?
                      </button>
                      {showCancellationTooltip ? (
                        <div
                          id="debt-cancellation-tooltip"
                          className="debt-help-tooltip"
                          role="tooltip"
                        >
                          <strong>¿Qué significa el monto de cancelación?</strong>
                          <p>
                            Es el saldo que liquidarías hoy más el interés compensatorio calculado
                            con la TEA y el seguro estimado del periodo. La TCEA sirve para reflejar
                            el costo integral del crédito, pero no reemplaza el desglose de la liquidación.
                          </p>
                        </div>
                      ) : null}
                    </div>
                    <strong>{formatMoney(selectedDebtKpis.cancellationAmount)}</strong>
                    <div className="debt-cancellation-breakdown">
                      <small>
                        Interés TEA: {formatMoney(selectedDebtKpis.cancellationInterest)} · Seguro est.: {formatMoney(selectedDebtKpis.cancellationInsurance)}
                      </small>
                      <small>
                        + {formatMoney(selectedDebtKpis.cancellationDailyIncrease)} aprox. por día · {selectedDebtKpis.cancellationDays} días
                      </small>
                    </div>
                  </article>

                  <article className="debt-loan-kpi-card rate">
                    <span>Tasa del préstamo</span>
                    <strong>{formatPercent(selectedDebt.annual_interest_rate)}</strong>
                    <small>TCEA {formatPercent(selectedDebt.tcea)}</small>
                  </article>
                </div>
              ) : null}

              {/* Pestañas de Análisis (Ocupa el 100% de la zona inferior) */}
              <div className="debt-tabs-section">
                <nav className="debt-tabs-nav" role="tablist">
                  <button
                    type="button"
                    role="tab"
                    aria-selected={activeTab === "schedule"}
                    className={activeTab === "schedule" ? "active" : ""}
                    onClick={() => setActiveTab("schedule")}
                  >
                    Cronograma
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={activeTab === "simulator"}
                    className={activeTab === "simulator" ? "active" : ""}
                    onClick={() => setActiveTab("simulator")}
                  >
                    Simulador
                  </button>
                  {!isSelectedMicroLoan && (
                    <button
                      type="button"
                      role="tab"
                      aria-selected={activeTab === "tips"}
                      className={activeTab === "tips" ? "active" : ""}
                      onClick={() => setActiveTab("tips")}
                    >
                      Ganarle al Banco
                    </button>
                  )}
                </nav>

                <div className="debt-tabs-content">
                  {/* PESTAÑA 1: CRONOGRAMA (TABLA O CALENDARIO) */}
                  {activeTab === "schedule" && (
                    <div className="schedule-tab-pane">
                      <div className="schedule-header-controls">
                        <h3>Cronograma de cuotas</h3>
                        
                        {scheduleView === "calendar" && (
                          <div className="capsule-toggle">
                            <button
                              type="button"
                              className={calendarViewMode === "day" ? "active" : ""}
                              onClick={() => setCalendarViewMode("day")}
                            >
                              Día
                            </button>
                            <button
                              type="button"
                              className={calendarViewMode === "week" ? "active" : ""}
                              onClick={() => setCalendarViewMode("week")}
                            >
                              Semana
                            </button>
                            <button
                              type="button"
                              className={calendarViewMode === "month" ? "active" : ""}
                              onClick={() => setCalendarViewMode("month")}
                            >
                              Mes
                            </button>
                            <button
                              type="button"
                              className={calendarViewMode === "year" ? "active" : ""}
                              onClick={() => setCalendarViewMode("year")}
                            >
                              Año
                            </button>
                          </div>
                        )}

                        <div className="view-toggle-buttons">
                          <button
                            type="button"
                            className={scheduleView === "table" ? "active" : ""}
                            onClick={() => setScheduleView("table")}
                          >
                            Tabla
                          </button>
                          <button
                            type="button"
                            className={scheduleView === "calendar" ? "active" : ""}
                            onClick={() => setScheduleView("calendar")}
                          >
                            Calendario
                          </button>
                        </div>
                      </div>

                      {scheduleView === "table" ? (
                        <div className="debt-installment-table-wrap">
                          {isInstallmentsLoading ? (
                            <div className="debt-empty-state compact">
                              <div className="spinner" />
                              <p>Cargando cuotas...</p>
                            </div>
                          ) : installments.length ? (
                            <table className="debt-installment-table">
                              <thead>
                                <tr>
                                  <th>Próximo vencimiento</th>
                                  <th className="amount-cell">Saldo capital</th>
                                  <th className="amount-cell">Amortización</th>
                                  <th className="amount-cell">Interés</th>
                                  <th className="amount-cell">Seguro desgravamen</th>
                                  <th className="amount-cell">Seg. del bien</th>
                                  <th className="amount-cell">Envío físico de estado de cuenta</th>
                                  <th className="amount-cell">Cuota</th>
                                  <th className="amount-cell">Pagado</th>
                                  <th>Estado</th>
                                </tr>
                              </thead>
                              <tbody>
                                {installments.map((installment) => {
                                  const remaining = getInstallmentRemaining(installment);
                                  const paid = remaining <= 0;

                                  return (
                                    <tr
                                      key={installment.id}
                                      className={paymentForm.installment === installment.id ? "selected-row" : ""}
                                      onClick={() => {
                                        if (!paid) {
                                          setPaymentForm((current) => ({
                                            ...current,
                                            installment: installment.id,
                                            amount: remaining.toFixed(2),
                                          }));
                                          setIsPayingOffDebt(false);
                                          setShowPaymentModal(true);
                                        }
                                      }}
                                      style={{ cursor: paid ? "default" : "pointer" }}
                                    >
                                      <td>
                                        <strong>{formatDate(installment.due_date)}</strong>
                                        <small>Cuota {installment.installment_number}</small>
                                      </td>
                                      <td className="amount-cell">{formatMoney(installment.opening_balance)}</td>
                                      <td className="amount-cell">{formatMoney(installment.principal_component)}</td>
                                      <td className="amount-cell">{formatMoney(installment.interest_component)}</td>
                                      <td className="amount-cell">{formatMoney(installment.insurance_amount)}</td>
                                      <td className="amount-cell">{formatMoney(0)}</td>
                                      <td className="amount-cell">{formatMoney(installment.fees_amount)}</td>
                                      <td className="amount-cell">{formatMoney(installment.total_payment)}</td>
                                      <td className="amount-cell">
                                        <span className={paid ? "paid" : ""}>
                                          {formatMoney(installment.paid_amount)}
                                        </span>
                                      </td>
                                      <td>
                                        <span className={paid ? "status-paid" : "status-pending"}>
                                          {paid ? "Pagado" : "Pendiente"}
                                        </span>
                                      </td>
                                    </tr>
                                  );
                                })}
                              </tbody>
                              <tfoot>
                                <tr>
                                  <td>Totales</td>
                                  <td className="amount-cell">-</td>
                                  <td className="amount-cell">{formatMoney(installmentTotals.principal)}</td>
                                  <td className="amount-cell">{formatMoney(installmentTotals.interest)}</td>
                                  <td className="amount-cell">{formatMoney(installmentTotals.insurance)}</td>
                                  <td className="amount-cell">{formatMoney(0)}</td>
                                  <td className="amount-cell">{formatMoney(installmentTotals.fees)}</td>
                                  <td className="amount-cell">{formatMoney(installmentTotals.total)}</td>
                                  <td className="amount-cell">{formatMoney(installmentTotals.paid)}</td>
                                  <td />
                                </tr>
                              </tfoot>
                            </table>
                          ) : (
                            <div className="debt-empty-state compact">
                              <p>Sin cronograma.</p>
                            </div>
                          )}
                        </div>
                      ) : (
                        /* VISTA CALENDARIO TRABAJADO SEGÚN IMÁGENES */
                        <div className="calendar-workspace-layout">
                          <div className="calendar-main-panel">
                            <div className="calendar-navigation">
                              <div className="calendar-title-selectors">
                                <span className="calendar-nav-month-year">
                                  {calendarHeaderTitle}
                                </span>
                              </div>
                              <div className="calendar-nav-arrows">
                                <button type="button" onClick={handleCalendarPrev}>
                                  <TablerIcon name="chevron-left" />
                                </button>
                                <button type="button" onClick={handleCalendarNext}>
                                  <TablerIcon name="chevron-right" />
                                </button>
                              </div>
                            </div>

                            {calendarViewMode === "day" && renderDayView()}
                            {calendarViewMode === "week" && renderWeekView()}
                            {calendarViewMode === "month" && renderMonthView()}
                            {calendarViewMode === "year" && renderYearView()}

                            {showAgendaModal ? (
                              <div className="calendar-floating-detail" role="dialog" aria-label="Detalle de vencimientos">
                                {renderAgendaPanel()}
                              </div>
                            ) : null}
                          </div>
                        </div>
                      )}
                    </div>
                  )}

                  {/* PESTAÑA 2: SIMULADOR DE MICROPRÉSTAMO */}
                  {activeTab === "simulator" && isSelectedMicroLoan && selectedDebt && (
                    <div className="amortization-calculator micro-loan-simulator">
                      <header className="amortization-header">
                        <div>
                          <h3>Simulador de atraso y penalidad</h3>
                          <p>
                            Simula qué pasa si te atrasas en el pago de este micropréstamo.
                          </p>
                      </div>
                    </header>

                      <div className="amortization-body">
                        <div className="amortization-inputs" style={{ display: 'block' }}>
                          <label style={{ display: 'block', marginBottom: '1.5rem' }}>
                            Días de atraso adicionales a simular:
                            <div style={{ display: 'flex', gap: '1rem', marginTop: '0.5rem', alignItems: 'center' }}>
                              <input
                                type="number"
                                min="1"
                                max="90"
                                value={microLoanLateDays}
                                onChange={(e) => {
                                  const val = Math.max(1, Number(e.target.value));
                                  setMicroLoanLateDays(val);
                                }}
                                style={{ width: '100px' }}
                              />
                              <button
                                type="button"
                                className="record-payment-btn"
                                onClick={() => handleSimulateMicroLoan()}
                                disabled={isSimulatingMicroLoan}
                              >
                                {isSimulatingMicroLoan ? "Simulando..." : "Simular"}
                              </button>
                            </div>
                          </label>

                          {microLoanSimResult && (
                            <div className="micro-loan-sim-results" style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
                              <article className="debt-loan-kpi-card cancellation" style={{ background: 'rgba(239, 68, 68, 0.05)', border: '1px solid rgba(239, 68, 68, 0.2)' }}>
                                <span>Costo adicional por atraso</span>
                                <strong style={{ color: '#ef4444' }}>
                                  {formatMoney(microLoanSimResult.cost_additional_for_delay)}
                                </strong>
                                <small>Penalidad total proyectada: {formatMoney(microLoanSimResult.estimated_late_fee)}</small>
                              </article>

                              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '1rem' }}>
                                <div className="debt-loan-kpi-card">
                                  <span>Pago en fecha</span>
                                  <strong>{formatMoney(microLoanSimResult.amount_if_paid_on_due_date)}</strong>
                                </div>
                                <div className="debt-loan-kpi-card">
                                  <span>Pago hoy (con atraso real)</span>
                                  <strong>{formatMoney(microLoanSimResult.amount_if_paid_today)}</strong>
                                </div>
                                <div className="debt-loan-kpi-card">
                                  <span>Pago proyectado ({microLoanLateDays} días tarde)</span>
                                  <strong>{formatMoney(microLoanSimResult.amount_if_paid_late)}</strong>
                                </div>
                              </div>

                              <div className="budget-simulation-origin" style={{ background: 'rgba(2, 165, 143, 0.05)', borderColor: 'rgba(2, 165, 143, 0.2)', color: 'var(--text)' }}>
                                <strong>💡 Recomendación del Sistema</strong>
                                <p style={{ marginTop: '0.25rem', fontSize: '0.9rem', lineHeight: '1.4' }}>
                                  {microLoanSimResult.recommendation}
                                </p>
                              </div>
                            </div>
                          )}
                        </div>
                      </div>
                    </div>
                  )}

                  {/* PESTAÑA 2: SIMULADOR DE AMORTIZACIÓN (CREDITOS NORMALES) */}
                  {activeTab === "simulator" && !isSelectedMicroLoan && simulation && (
                    <div className="amortization-calculator">
                      <header className="amortization-header">
                        <div>
                          <h3>Simulador de amortización</h3>
                          <p>
                            Prueba abonos extra y mira cuánto interés y tiempo podrías ahorrar.
                          </p>
                        </div>
                        
                      </header>
                      {budgetSimulationSource ? (
                        <div className="budget-simulation-origin">
                          <strong>Recomendación importada desde Presupuesto</strong>
                          <span>
                            El abono y la liquidez protegida fueron precargados. Ajusta el escenario
                            para comparar antes de registrar un pago.
                          </span>
                        </div>
                      ) : null}

                      <div className="amortization-body">
                        <div className="amortization-inputs">
                          <div className="amortization-quick-actions form-span-2">
                            <span>Simular rápido</span>
                            {QUICK_SIMULATION_AMOUNTS.map((amount) => (
                              <button
                                key={amount}
                                type="button"
                                className={
                                  simStrategy === "same-payment" && parseMoney(simExtraOneTime) === amount
                                    ? "active"
                                    : ""
                                }
                                onClick={() => handleQuickSimulation(amount)}
                              >
                                {formatMoney(amount)}
                              </button>
                            ))}
                            <button
                              type="button"
                              className={simStrategy === "cancel-total" ? "active danger" : "danger"}
                              onClick={() => handleQuickSimulation("cancel-total")}
                            >
                              Cancelar total
                            </button>
                          </div>

                          <div className="amortization-strategy form-span-2">
                            <button
                              type="button"
                              className={simStrategy === "same-payment" ? "active" : ""}
                              onClick={() => {
                                setSimStrategy("same-payment");
                                setSimExtraOneTimeMonth((month) => (month === "0" ? "1" : month));
                              }}
                            >
                              <strong>Misma cuota</strong>
                              <span>Reduce plazo</span>
                            </button>
                            <button
                              type="button"
                              className={simStrategy === "reduce-payment" ? "active" : ""}
                              onClick={() => {
                                setSimStrategy("reduce-payment");
                                setSimExtraOneTimeMonth((month) => (month === "0" ? "1" : month));
                              }}
                            >
                              <strong>Reducir cuota</strong>
                              <span>Mantiene plazo</span>
                            </button>
                            <button
                              type="button"
                              className={simStrategy === "custom-payment" ? "active" : ""}
                              onClick={() => {
                                setSimStrategy("custom-payment");
                                setSimExtraOneTimeMonth((month) => (month === "0" ? "1" : month));
                              }}
                            >
                              <strong>Mi cuota</strong>
                              <span>Personalizada</span>
                            </button>
                          </div>
                          <label>
                            Saldo actual
                            <input value={formatMoney(simulation.principalAmount)} disabled />
                          </label>
                          <label>
                            Cuota actual
                            <input value={formatMoney(simulation.currentPayment)} disabled />
                          </label>
                          <label
                            className={
                              simStrategy === "custom-payment" || simStrategy === "cancel-total"
                                ? "is-hidden"
                                : ""
                            }
                          >
                            Abono extra mensual
                            <input
                              type="number"
                              min="0"
                              placeholder="0.00"
                              value={simExtraMonthly}
                              onChange={(e) => setSimExtraMonthly(e.target.value)}
                            />
                          </label>
                          {simStrategy === "custom-payment" ? (
                            <label>
                              Cuota que quieres pagar
                              <input
                                type="number"
                                min="0"
                                placeholder="0.00"
                                value={simCustomPayment}
                                onChange={(e) => setSimCustomPayment(e.target.value)}
                              />
                            </label>
                          ) : null}
                          {simStrategy === "cancel-total" ? (
                            <label>
                              Monto para liquidar
                              <input value={formatMoney(simulation.cancellationProjectedAmount)} disabled />
                            </label>
                          ) : (
                            <label>
                              Abono único
                              <input
                                type="number"
                                min="0"
                                placeholder="0.00"
                                value={simExtraOneTime}
                                onChange={(e) => setSimExtraOneTime(e.target.value)}
                              />
                            </label>
                          )}
                          <label>
                            {simStrategy === "cancel-total" ? "Cancelar la deuda en" : "Aplicar abono único en"}
                            <select
                              value={simExtraOneTimeMonth}
                              onChange={(e) => setSimExtraOneTimeMonth(e.target.value)}
                            >
                              {simStrategy === "cancel-total" ? <option value="0">Hoy</option> : null}
                              {installmentOptions.map((installment, index) => (
                                <option key={installment.id} value={index + 1}>
                                  Mes {installment.installment_number} ({formatDate(installment.due_date)})
                                </option>
                              ))}
                            </select>
                          </label>
                          <label>
                            Tasa anual usada (TEA)
                            <input value={formatPercent(selectedDebt.annual_interest_rate)} disabled />
                          </label>
                          <label className="form-span-2">
                            Dinero disponible después del abono
                            <input
                              type="number"
                              min="0"
                              placeholder="Opcional"
                              value={simLiquidityAfter}
                              onChange={(e) => setSimLiquidityAfter(e.target.value)}
                            />
                          </label>
                          <div className="amortization-liquidity-card form-span-2">
                            <strong>{simulation.liquidityStatus || "Liquidez no evaluada"}</strong>
                            <span>{simulation.liquidityRecommendation}</span>
                          </div>
                          {simulation.paymentWarning ? (
                            <div className="amortization-warning form-span-2">
                              {simulation.paymentWarning}
                            </div>
                          ) : null}
                        </div>

                        <div className="amortization-visual">
                          <div className="amortization-donut-wrap">
                            <div
                              className="amortization-donut"
                              style={{
                                background: `conic-gradient(var(--modern-blue) 0 ${simulation.principalShare}%, rgba(15, 126, 232, 0.18) ${simulation.principalShare}% 100%)`,
                              }}
                              aria-label={`Capital ${simulation.principalShare}%, interés ${simulation.interestShare}%`}
                            >
                              <span />
                            </div>
                            <div className="donut-label left">
                              <strong>{simulation.principalShare}%</strong>
                              <span>Capital</span>
                            </div>
                            <div className="donut-label right">
                              <strong>{simulation.interestShare}%</strong>
                              <span>Interés</span>
                            </div>
                          </div>
                          <span className="amortization-total-title">
                            {simStrategy === "cancel-total"
                              ? simulation.cancellationMonth
                                ? `Monto para cancelar en mes ${simulation.cancellationInstallmentNumber}`
                                : "Monto de cancelación hoy"
                              : "Total a pagar simulado"}
                          </span>
                          <strong className="amortization-total">{formatMoney(simulation.headlineTotal)}</strong>
                          <span className="amortization-total-label">
                            {simStrategy === "cancel-total"
                              ? "Incluye capital pendiente + interés TEA + seguro estimado"
                              : "Incluye capital + intereses del escenario seleccionado"}
                          </span>
                          <span className="amortization-strategy-pill">{simulation.strategyLabel}</span>
                        </div>
                      </div>

                      <div className="amortization-info-note">
                        <strong>Monto de cancelación estimado vs total simulado</strong>
                        <p>
                          El monto de cancelación estimado es lo que liquidarías hoy incluyendo interés TEA y seguro devengado:
                          <b> {formatMoney(simulation.cancellationAmount)}</b>. El total simulado es lo que pagarías si continúas pagando según el nuevo cronograma:
                          <b> {formatMoney(simulation.projectedTotal)}</b>.
                        </p>
                        {simStrategy === "cancel-total" && !simulation.cancellationMonth ? (
                          <p>
                            Si no cancelas hoy, un día adicional incrementaría la liquidación en
                            aproximadamente <b>{formatMoney(simulation.cancellationDailyIncrease)}</b>.
                          </p>
                        ) : null}
                        {simStrategy === "cancel-total" && simulation.cancellationMonth ? (
                          <p>
                            Para cancelar en el mes {simulation.cancellationInstallmentNumber}, se proyectan{" "}
                            <b>
                              {simulation.cancellationPreviousPayments} cuota(s) previa(s) por{" "}
                              {formatMoney(simulation.cancellationPreviousPaymentsTotal)}
                            </b>{" "}
                            y luego una liquidación de{" "}
                            <b>{formatMoney(simulation.cancellationProjectedAmount)}</b> el{" "}
                            {formatDate(simulation.cancellationTargetDate)}. El total desembolsado
                            desde hoy sería <b>{formatMoney(simulation.projectedTotal)}</b>.
                          </p>
                        ) : null}
                        {simStrategy === "cancel-total" ? (
                          <small>
                            Se calcula con TEA y seguro estimado del cronograma. La TCEA muestra el costo
                            integral anual; comisiones, fecha de corte o ajustes propios del banco pueden
                            producir una diferencia final.
                          </small>
                        ) : null}
                      </div>

                      <div className="amortization-summary-grid">
                        <article>
                          <span>Capital pendiente</span>
                          <strong>{formatMoney(simulation.principalAmount)}</strong>
                        </article>
                        <article>
                          <span>Interés ya pagado</span>
                          <strong>{formatMoney(simulation.paidInterest)}</strong>
                          <small>Cuotas canceladas registradas</small>
                        </article>
                        <article>
                          <span>Interés pendiente</span>
                          <strong>{formatMoney(simulation.totalInterestStandard)}</strong>
                          <small>Según cronograma actual</small>
                        </article>
                        <article>
                          <span>Interés total del crédito</span>
                          <strong>{formatMoney(simulation.lifetimeInterestStandard)}</strong>
                          <small>Pagado + pendiente</small>
                        </article>
                        <article>
                          <span>Interés simulado pendiente</span>
                          <strong>{formatMoney(simulation.totalInterestExtra)}</strong>
                          <small>Total con simulación: {formatMoney(simulation.lifetimeInterestExtra)}</small>
                        </article>
                        <article>
                          <span>{simStrategy === "cancel-total" ? "Pago de liquidación" : "Nueva cuota"}</span>
                          <strong>
                            {simStrategy === "cancel-total"
                              ? formatMoney(simulation.cancellationProjectedAmount)
                              : formatMoney(simulation.projectedPayment)}
                          </strong>
                          <small>
                            {simStrategy === "cancel-total"
                              ? `${formatDate(simulation.cancellationTargetDate)} · interés ${formatMoney(simulation.cancellationProjectedInterest)} · seguro est. ${formatMoney(simulation.cancellationProjectedInsurance)} · aprox. ${formatMoney(simulation.cancellationProjectedDailyIncrease)} por día`
                              : simulation.paymentReduction
                              ? `Baja ${formatMoney(simulation.paymentReduction)}`
                              : "Sin reducción de cuota"}
                          </small>
                        </article>
                        <article className="success">
                          <span>Ahorro estimado</span>
                          <strong>{formatMoney(simulation.interestSavings)}</strong>
                        </article>
                        <article>
                          <span>Plazo normal</span>
                          <strong>{simulation.remainingMonths} meses</strong>
                        </article>
                        <article className="success">
                          <span>{simStrategy === "cancel-total" ? "Cancelación proyectada" : "Terminarías en"}</span>
                          <strong>
                            {simStrategy === "cancel-total" && !simulation.cancellationMonth
                              ? "Hoy"
                              : simStrategy === "cancel-total"
                                ? `Mes ${simulation.cancellationInstallmentNumber}`
                                : `${simulation.monthsExtra} meses`}
                          </strong>
                          <small>
                            {simulation.monthsSaved
                              ? `Ahorras ${simulation.monthsSaved} meses`
                              : "Sin reducción de plazo"}
                          </small>
                        </article>
                        <article>
                          <span>Tasa usada</span>
                          <strong>TEA {formatPercent(selectedDebt.annual_interest_rate)}</strong>
                          <small>TCEA registrada {formatPercent(selectedDebt.tcea)}</small>
                        </article>
                        <article>
                          <span>Seguro pendiente</span>
                          <strong>{formatMoney(simulation.scheduledInsurance)}</strong>
                          <small>Mostrado por separado</small>
                        </article>
                        <article>
                          <span>Comisiones pendientes</span>
                          <strong>{formatMoney(simulation.scheduledFees + simulation.penaltyAmount)}</strong>
                          <small>Comisión y penalidad si aplica</small>
                        </article>
                      </div>

                      <section className="amortization-recommendation">
                        <div>
                          <span>Recomendación</span>
                          <p>{simulation.recommendation}</p>
                        </div>
                        <small>
                          Realiza este abono solo si no afecta tu liquidez mensual ni tu fondo de emergencia.
                        </small>
                        {simStrategy === "same-payment" &&
                        simExtraOneTimeMonth === "1" &&
                        parseMoney(simExtraOneTime) > 0 ? (
                          <button
                            type="button"
                            className="debt-action-button"
                            onClick={handleApplyExtraPrincipal}
                            disabled={isApplyingAdvance}
                          >
                            {isApplyingAdvance ? "Confirmando..." : "Confirmar adelanto a capital"}
                          </button>
                        ) : null}
                      </section>

                      <section className="interest-comparison-chart" aria-label="Comparación de intereses">
                        <header>
                          <h4>Interés pendiente vs interés simulado</h4>
                          <span>Ahorro generado: {formatMoney(simulation.interestSavings)}</span>
                        </header>
                        <div className="interest-bar-row">
                          <span>Pendiente actual</span>
                          <i>
                            <b
                              style={{
                                width: `${Math.max(
                                  4,
                                  (simulation.totalInterestStandard /
                                    Math.max(simulation.totalInterestStandard, simulation.totalInterestExtra, simulation.interestSavings, 1)) *
                                    100,
                                )}%`,
                              }}
                            />
                          </i>
                          <strong>{formatMoney(simulation.totalInterestStandard)}</strong>
                        </div>
                        <div className="interest-bar-row simulated">
                          <span>Simulado</span>
                          <i>
                            <b
                              style={{
                                width: `${Math.max(
                                  4,
                                  (simulation.totalInterestExtra /
                                    Math.max(simulation.totalInterestStandard, simulation.totalInterestExtra, simulation.interestSavings, 1)) *
                                    100,
                                )}%`,
                              }}
                            />
                          </i>
                          <strong>{formatMoney(simulation.totalInterestExtra)}</strong>
                        </div>
                        <div className="interest-bar-row saving">
                          <span>Ahorro</span>
                          <i>
                            <b
                              style={{
                                width: `${Math.max(
                                  4,
                                  (simulation.interestSavings /
                                    Math.max(simulation.totalInterestStandard, simulation.totalInterestExtra, simulation.interestSavings, 1)) *
                                    100,
                                )}%`,
                              }}
                            />
                          </i>
                          <strong>{formatMoney(simulation.interestSavings)}</strong>
                        </div>
                      </section>

                      <section className="amortization-comparison">
                        <header>
                          <div>
                            <h4>Comparador de escenarios</h4>
                            <p>Compara cuota, plazo, interés, ahorro y total a pagar automáticamente.</p>
                          </div>
                        </header>
                        <div className="amortization-schedule-table-wrap">
                          <table className="amortization-schedule-table">
                            <thead>
                              <tr>
                                <th>Escenario</th>
                                <th className="amount-cell">Cuota mensual</th>
                                <th className="amount-cell">Plazo restante</th>
                                <th className="amount-cell">Interés pendiente</th>
                                <th className="amount-cell">Interés total desde el inicio</th>
                                <th className="amount-cell">Ahorro estimado</th>
                                <th className="amount-cell">Total a pagar</th>
                                <th className="amount-cell">Meses ahorrados</th>
                              </tr>
                            </thead>
                            <tbody>
                              {simulation.scenarioComparisons.map((scenario) => {
                                const customInvalid = scenario.key === "custom-payment" && Boolean(scenario.note);

                                return (
                                  <tr
                                    key={scenario.key}
                                    className={scenario.key === simStrategy ? "selected-row" : ""}
                                  >
                                    <td>
                                      <strong>{scenario.label}</strong>
                                      {scenario.note ? <small>{scenario.note}</small> : null}
                                    </td>
                                    <td className="amount-cell">
                                      {scenario.key === "cancel-total"
                                        ? "No aplica"
                                        : customInvalid
                                          ? "-"
                                          : formatMoney(scenario.monthlyPayment)}
                                    </td>
                                    <td className="amount-cell">
                                      {scenario.key === "cancel-total"
                                        ? simulation.cancellationInstallmentNumber
                                          ? `Mes ${simulation.cancellationInstallmentNumber}`
                                          : "Hoy"
                                        : customInvalid
                                          ? "-"
                                          : `${scenario.months} meses`}
                                    </td>
                                    <td className="amount-cell">
                                      {customInvalid ? "-" : formatMoney(scenario.totalInterest)}
                                    </td>
                                    <td className="amount-cell">
                                      {customInvalid
                                        ? "-"
                                        : formatMoney(simulation.paidInterest + scenario.totalInterest)}
                                    </td>
                                    <td className="amount-cell">
                                      {customInvalid ? "-" : formatMoney(scenario.savings)}
                                    </td>
                                    <td className="amount-cell">
                                      {customInvalid ? "-" : formatMoney(scenario.totalToPay)}
                                    </td>
                                    <td className="amount-cell">{customInvalid ? "-" : scenario.monthsSaved}</td>
                                  </tr>
                                );
                              })}
                            </tbody>
                          </table>
                        </div>
                      </section>

                      <div className="amortization-export-actions">
                        <button type="button" onClick={handleDownloadSimulationPdf}>
                          Descargar PDF
                        </button>
                        <button type="button" onClick={handleDownloadSimulationExcel}>
                          Descargar Excel
                        </button>
                        <button
                          type="button"
                          onClick={() => setShowScheduleComparison((visible) => !visible)}
                        >
                          {showScheduleComparison ? "Ocultar comparación" : "Comparar original vs simulado"}
                        </button>
                        <button type="button" onClick={handleDownloadScenarioComparison}>
                          Exportar comparativo
                        </button>
                        <button type="button" onClick={handleEmailSimulation}>
                          Enviar por correo
                        </button>
                      </div>

                      <div className="amortization-schedule-preview">
                        <header>
                          <div>
                            <h4>
                              {simStrategy === "cancel-total"
                                ? "Proyección de cancelación total"
                                : "Nuevo cronograma simulado"}
                            </h4>
                            <p>
                              {simStrategy === "cancel-total"
                                ? "Incluye las cuotas previas proyectadas y el pago final de liquidación."
                                : "Primeras cuotas del escenario seleccionado."}
                            </p>
                          </div>
                          <span>{simulation.scheduleExtra.length} cuotas</span>
                        </header>
                        <div className="amortization-schedule-table-wrap">
                          <table className="amortization-schedule-table">
                            <thead>
                              <tr>
                                <th>Mes</th>
                                <th className="amount-cell">
                                  {simStrategy === "cancel-total" ? "Pago" : "Cuota"}
                                </th>
                                <th className="amount-cell">Interés</th>
                                <th className="amount-cell">Capital</th>
                                <th className="amount-cell">
                                  {simStrategy === "cancel-total" ? "Liquidación" : "Extra"}
                                </th>
                                <th className="amount-cell">Saldo</th>
                              </tr>
                            </thead>
                            <tbody>
                              {simulation.scheduleExtra.length ? (
                                simulation.scheduleExtra.slice(0, 8).map((row) => (
                                  <tr key={row.month}>
                                    <td>
                                      {simStrategy === "cancel-total" && row.month === 0
                                        ? "Hoy"
                                        : `Mes ${row.month}`}
                                    </td>
                                    <td className="amount-cell">{formatMoney(row.payment)}</td>
                                    <td className="amount-cell">{formatMoney(row.interest)}</td>
                                    <td className="amount-cell">{formatMoney(row.principalPay)}</td>
                                    <td className="amount-cell">{formatMoney(row.extraPayment)}</td>
                                    <td className="amount-cell">{formatMoney(row.balance)}</td>
                                  </tr>
                                ))
                              ) : (
                                <tr>
                                  <td colSpan={6}>Este escenario no genera cuotas mensuales nuevas.</td>
                                </tr>
                              )}
                            </tbody>
                          </table>
                        </div>
                      </div>

                      {showScheduleComparison ? (
                        <div className="amortization-schedule-preview">
                          <header>
                            <div>
                              <h4>Cronograma original vs simulado</h4>
                              <p>Vista rápida de las primeras cuotas para validar el cambio.</p>
                            </div>
                          </header>
                          <div className="amortization-schedule-table-wrap">
                            <table className="amortization-schedule-table">
                              <thead>
                                <tr>
                                  <th>Mes</th>
                                  <th className="amount-cell">Cuota original</th>
                                  <th className="amount-cell">Interés original</th>
                                  <th className="amount-cell">Cuota simulada</th>
                                  <th className="amount-cell">Interés simulado</th>
                                  <th className="amount-cell">Saldo simulado</th>
                                </tr>
                              </thead>
                              <tbody>
                                {Array.from({
                                  length: Math.max(
                                    1,
                                    Math.min(8, simulation.scheduleStandard.length, simulation.scheduleExtra.length || 1),
                                  ),
                                }).map((_, index) => {
                                  const original = simulation.scheduleStandard[index];
                                  const simulated = simulation.scheduleExtra[index];

                                  return (
                                    <tr key={index + 1}>
                                      <td>Mes {original?.month ?? simulated?.month ?? index + 1}</td>
                                      <td className="amount-cell">{original ? formatMoney(original.payment) : "-"}</td>
                                      <td className="amount-cell">{original ? formatMoney(original.interest) : "-"}</td>
                                      <td className="amount-cell">{simulated ? formatMoney(simulated.payment) : "-"}</td>
                                      <td className="amount-cell">{simulated ? formatMoney(simulated.interest) : "-"}</td>
                                      <td className="amount-cell">{simulated ? formatMoney(simulated.balance) : "-"}</td>
                                    </tr>
                                  );
                                })}
                              </tbody>
                            </table>
                          </div>
                        </div>
                      ) : null}
                    </div>
                  )}

                  {/* PESTAÑA 3: RECOMENDACIONES (GANARLE AL BANCO) */}
                  {activeTab === "tips" && !isSelectedMicroLoan && simulation && bankRecommendation && (
                    <div className="tips-tab-pane">
                      <h3>Estrategias para ganarle al banco</h3>
                      <p className="tab-description">
                        Recomendador inteligente según tu saldo, tasa, cuota y cronograma vigente.
                      </p>

                      <section className="bank-recommender">
                        <header>
                          <span>Mejor movimiento ahora</span>
                          <h4>
                            Abonar en {simulation.bankTip.bestMonth} con reducción de plazo
                          </h4>
                          <p>
                            Si esperas varios meses, el ahorro será menor porque ya habrás pagado más intereses.
                          </p>
                        </header>
                        <div className="bank-recommender-grid">
                          <article>
                            <span>Ahorro si abonas ahora</span>
                            <strong>{formatMoney(simulation.bankTip.saveNow)}</strong>
                            <small>Con abono sugerido de {formatMoney(simulation.bankTip.recommendedAmount)}</small>
                          </article>
                          <article>
                            <span>Ahorro si abonas después</span>
                            <strong>{formatMoney(simulation.bankTip.saveLater)}</strong>
                            <small>Diferencia: {formatMoney(simulation.bankTip.savingsDifference)}</small>
                          </article>
                          <article>
                            <span>Reducir plazo vs reducir cuota</span>
                            <strong>{formatMoney(bankRecommendation.difference)}</strong>
                            <small>Ahorro adicional estimado al mantener la cuota</small>
                          </article>
                          <article>
                            <span>Monto mínimo sugerido</span>
                            <strong>{formatMoney(simulation.bankTip.recommendedAmount)}</strong>
                            <small>Busca que el abono mueva plazo o interés de forma visible</small>
                          </article>
                        </div>
                        <div className="bank-recommender-conclusion">
                          <strong>Opción recomendada</strong>
                          <p>
                            {bankRecommendation.recommendedScenario?.label ?? "Simula un abono"}.
                            {bankRecommendation.reduceTerm && bankRecommendation.reducePayment
                              ? ` Reducir plazo ahorra ${formatMoney(bankRecommendation.reduceTerm.savings)} y reducir cuota ahorra ${formatMoney(bankRecommendation.reducePayment.savings)}.`
                              : " Ingresa un abono para comparar las alternativas."}
                          </p>
                        </div>
                      </section>

                      <div className="tips-grid">
                        <article className="tip-card-premium">
                          <div className="tip-icon-header">
                            <span className="tip-badge">Objetivo ahorro</span>
                            <h4>Prioriza reducción de plazo</h4>
                          </div>
                          <p>
                            Al mantener la cuota actual, cada abono reduce el capital expuesto a intereses durante menos tiempo.
                          </p>
                          <p className="tip-conclusion">
                            <strong>Recomendación:</strong> úsalo cuando tu liquidez mensual está sana.
                          </p>
                        </article>

                        <article className="tip-card-premium">
                          <div className="tip-icon-header">
                            <span className="tip-badge">Objetivo flujo</span>
                            <h4>Reduce cuota si necesitas aire mensual</h4>
                          </div>
                          <p>
                            Esta alternativa baja la obligación mensual, pero normalmente genera menos ahorro de intereses.
                          </p>
                          <p className="tip-conclusion">
                            <strong>Úsalo cuando:</strong> el presupuesto del mes está ajustado o necesitas proteger liquidez.
                          </p>
                        </article>

                        <article className="tip-card-premium">
                          <div className="tip-icon-header">
                            <span className="tip-badge">Validación</span>
                            <h4>Compara contra cancelación hoy</h4>
                          </div>
                          <p>
                            El monto de cancelación es útil para saber cuánto costaría cerrar la deuda en este momento.
                          </p>
                          <p className="tip-conclusion">
                            <strong>Ojo:</strong> no uses todo tu fondo disponible si eso te deja sin margen para emergencias.
                          </p>
                        </article>

                        <article className="tip-card-premium">
                          <div className="tip-icon-header">
                            <span className="tip-badge">Costo real</span>
                            <h4>Revisa seguro, comisiones y TCEA</h4>
                          </div>
                          <p>
                            La tasa TEA explica el interés, pero la TCEA refleja mejor el costo total cuando hay cargos adicionales.
                          </p>
                          <p className="tip-conclusion">
                            <strong>Acción:</strong> compara el cronograma con y sin costos para saber dónde se va cada sol.
                          </p>
                        </article>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            </>
          ) : (
            <div className="debt-empty-state tall">
              <TablerIcon name="credit-card" />
              <p>Selecciona una deuda en el panel izquierdo para ver sus cuotas, calendario y simulaciones.</p>
            </div>
          )}
        </section>
      </div>


      {/* MODAL: Importar contrato */}
      {showImportModal ? (
        <div className="budget-modal-backdrop" onClick={() => setShowImportModal(false)}>
          <section
            className="budget-modal"
            role="dialog"
            aria-modal="true"
            onClick={(e) => e.stopPropagation()}
            aria-labelledby="import-debt-modal-title"
          >
            <header className="budget-modal-header">
              <h2 id="import-debt-modal-title">Subir contrato</h2>
              <button
                type="button"
                onClick={() => setShowImportModal(false)}
                aria-label="Cerrar modal"
              >
                <TablerIcon name="x" />
              </button>
            </header>
            <div className="debt-create-form">
              <label>
                Contrato u hoja resumen PDF
                <input
                  type="file"
                  accept="application/pdf"
                  onChange={handleImportContract}
                  disabled={isImportingContract}
                />
              </label>
              <div className="debt-empty-state compact">
                <TablerIcon name="receipt-2" />
                <p>{isImportingContract ? "Leyendo contrato..." : "El sistema extraerá una propuesta para que la revises antes de registrar."}</p>
              </div>
            </div>
          </section>
        </div>
      ) : null}

      {/* MODAL: Nueva Deuda */}
      {showCreateModal ? (
        <div className="budget-modal-backdrop" onClick={() => setShowCreateModal(false)}>
          <section
            className="budget-modal"
            role="dialog"
            aria-modal="true"
            onClick={(e) => e.stopPropagation()}
            aria-labelledby="new-debt-modal-title"
          >
            <header className="budget-modal-header">
              <h2 id="new-debt-modal-title">Nueva deuda</h2>
              <button
                type="button"
                onClick={() => setShowCreateModal(false)}
                aria-label="Cerrar modal"
              >
                <TablerIcon name="x" />
              </button>
            </header>

            <form className="debt-create-form" onSubmit={handleCreateDebt}>
              {contractImportReview ? (
                <div className="budget-simulation-origin">
                  <strong>Propuesta extraída del contrato</strong>
                  <p>
                    Tipo detectado: {contractImportReview.detected_debt_type.name ?? contractImportReview.detected_debt_type.code} · Confianza {Math.round(contractImportReview.confidence * 100)}%
                  </p>
                  {contractImportReview.warnings.length ? (
                    <p>Advertencias: {contractImportReview.warnings.join(" · ")}</p>
                  ) : null}
                  {contractImportReview.missing_fields.length ? (
                    <p>Completa: {contractImportReview.missing_fields.join(", ")}</p>
                  ) : null}
                </div>
              ) : null}

              <label>
                Tipo de deuda
                <select
                  name="debt_type"
                  value={debtForm.debt_type}
                  onChange={handleDebtFormChange}
                  disabled={!debtTypes.length || isCreatingDebt}
                >
                  {debtTypes.map((type) => (
                    <option key={type.id} value={type.id}>
                      {type.code === "MICRO_LOAN" ? "Micropréstamo / préstamo app" : type.name}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Nombre o entidad
                <input
                  name="name"
                  value={debtForm.name}
                  onChange={handleDebtFormChange}
                  placeholder="Ej. Crédito hipotecario"
                  disabled={isCreatingDebt}
                />
              </label>
              <label>
                Monto principal (Préstamo)
                <input
                  name="principal_amount"
                  type="number"
                  min="0"
                  step="0.01"
                  value={debtForm.principal_amount}
                  onChange={handleDebtFormChange}
                  placeholder="0.00"
                  disabled={isCreatingDebt}
                />
              </label>
              {isMicroLoan ? (
                <>
                  <label>
                    Nombre del Proveedor / App
                    <input
                      name="provider_name"
                      value={debtForm.provider_name || ""}
                      onChange={handleDebtFormChange}
                      placeholder="Ej. Kashin, Apurata, Merite"
                      disabled={isCreatingDebt}
                    />
                  </label>
                  <label>
                    Monto total de devolución (S/)
                    <input
                      name="total_repayment_amount"
                      type="number"
                      min="0"
                      step="0.01"
                      value={debtForm.total_repayment_amount || ""}
                      onChange={handleDebtFormChange}
                      placeholder="Ej. 370.00"
                      disabled={isCreatingDebt}
                    />
                  </label>

                  <div className="debt-form-grid">
                    <label>
                      Interés del contrato (S/)
                      <input
                        name="contract_interest_amount"
                        type="number"
                        min="0"
                        step="0.01"
                        value={debtForm.contract_interest_amount || ""}
                        onChange={handleDebtFormChange}
                        placeholder="0.00"
                        disabled={isCreatingDebt}
                      />
                    </label>
                    <label>
                      Comisión administrativa (S/)
                      <input
                        name="administrative_fee_amount"
                        type="number"
                        min="0"
                        step="0.01"
                        value={debtForm.administrative_fee_amount || ""}
                        onChange={handleDebtFormChange}
                        placeholder="0.00"
                        disabled={isCreatingDebt}
                      />
                    </label>
                    <label>
                      IGV / tributos (S/)
                      <input
                        name="tax_amount"
                        type="number"
                        min="0"
                        step="0.01"
                        value={debtForm.tax_amount || ""}
                        onChange={handleDebtFormChange}
                        placeholder="0.00"
                        disabled={isCreatingDebt}
                      />
                    </label>
                    <label>
                      Penalidad devengada (S/)
                      <input
                        name="accrued_penalty_amount"
                        type="number"
                        min="0"
                        step="0.01"
                        value={debtForm.accrued_penalty_amount || ""}
                        onChange={handleDebtFormChange}
                        placeholder="0.00"
                        disabled={isCreatingDebt}
                      />
                    </label>
                  </div>
                  <label>
                    TCEA (%)
                    <input
                      name="tcea"
                      type="number"
                      min="0"
                      step="0.0001"
                      value={debtForm.tcea}
                      onChange={handleDebtFormChange}
                      placeholder="Ej. 408.82"
                      disabled={isCreatingDebt}
                    />
                  </label>
                  <label>
                    TCEM (%)
                    <input
                      name="tcem"
                      type="number"
                      min="0"
                      step="0.0001"
                      value={debtForm.tcem || ""}
                      onChange={handleDebtFormChange}
                      placeholder="Ej. 14.52"
                      disabled={isCreatingDebt}
                    />
                  </label>
                  <div className="debt-form-grid">
                    <label>
                      Penalidad fija por atraso (S/)
                      <input
                        name="late_fee_amount"
                        type="number"
                        min="0"
                        step="0.01"
                        value={debtForm.late_fee_amount || ""}
                        onChange={handleDebtFormChange}
                        placeholder="Ej. 15.00"
                        disabled={isCreatingDebt}
                      />
                    </label>
                    <label>
                      Tasa penalidad diaria (%)
                      <input
                        name="late_fee_daily_rate"
                        type="number"
                        min="0"
                        step="0.01"
                        value={debtForm.late_fee_daily_rate || ""}
                        onChange={handleDebtFormChange}
                        placeholder="Ej. 1.5"
                        disabled={isCreatingDebt}
                      />
                    </label>
                  </div>

                  <div className="debt-form-grid">
                    <label>
                      Política de mora
                      <select
                        name="late_fee_policy"
                        value={debtForm.late_fee_policy || "PERCENT_DAILY"}
                        onChange={handleDebtFormChange}
                        disabled={isCreatingDebt}
                      >
                        <option value="NONE">Sin mora</option>
                        <option value="FIXED_DAILY">Fijo diario</option>
                        <option value="PERCENT_DAILY">Porcentaje diario</option>
                        <option value="STEPPED_5_DAY">Escalonada cada 5 días</option>
                        <option value="FIXED_EVERY_N_DAYS">Fijo cada N días</option>
                      </select>
                    </label>
                    <label>
                      Ciclo de mora (días)
                      <input
                        name="late_fee_cycle_days"
                        type="number"
                        min="0"
                        step="1"
                        value={debtForm.late_fee_cycle_days || ""}
                        onChange={handleDebtFormChange}
                        placeholder="Ej. 5"
                        disabled={isCreatingDebt}
                      />
                    </label>
                  </div>
                  <label>
                    Fecha de vencimiento
                    <input
                      name="due_date"
                      type="date"
                      value={debtForm.due_date || ""}
                      onChange={handleDebtFormChange}
                      disabled={isCreatingDebt}
                    />
                  </label>
                  <label>
                    Modalidad de pago
                    <select
                      name="payment_mode"
                      value={debtForm.payment_mode || "SINGLE_PAYMENT"}
                      onChange={handleDebtFormChange}
                      disabled={isCreatingDebt}
                    >
                      <option value="SINGLE_PAYMENT">Pago único al vencimiento</option>
                      <option value="INSTALLMENTS">En cuotas</option>
                    </select>
                  </label>
                  {debtForm.payment_mode === "INSTALLMENTS" && (
                    <div className="debt-form-grid">
                      <label>
                        Frecuencia de pago
                        <select
                          name="payment_frequency"
                          value={debtForm.payment_frequency || ""}
                          onChange={handleDebtFormChange}
                          disabled={isCreatingDebt}
                        >
                          <option value="">Selecciona...</option>
                          <option value="DAILY">Diario</option>
                          <option value="WEEKLY">Semanal</option>
                          <option value="BIWEEKLY">Quincenal</option>
                          <option value="MONTHLY">Mensual</option>
                        </select>
                      </label>
                      <label>
                        Número de cuotas
                        <input
                          name="total_installments"
                          type="number"
                          min="1"
                          step="1"
                          value={debtForm.total_installments}
                          onChange={handleDebtFormChange}
                          disabled={isCreatingDebt}
                        />
                      </label>
                    </div>
                  )}
                </>
              ) : (
                <>
                  <label>
                    TEA (%)
                    <input
                      name="annual_interest_rate"
                      type="number"
                      min="0"
                      step="0.0001"
                      value={debtForm.annual_interest_rate}
                      onChange={handleDebtFormChange}
                      placeholder="Ej. 12.5"
                      disabled={isCreatingDebt}
                    />
                  </label>
                  <label>
                    TCEA (%)
                    <input
                      name="tcea"
                      type="number"
                      min="0"
                      step="0.0001"
                      value={debtForm.tcea}
                      onChange={handleDebtFormChange}
                      placeholder="Se calcula al simular o puedes editarla"
                      disabled={isCreatingDebt}
                    />
                  </label>
                  <div className="debt-form-grid">
                    <label>
                      Seguro desgravamen (%)
                      <input
                        name="insurance_annual_rate"
                        type="number"
                        min="0"
                        step="0.0001"
                        value={debtForm.insurance_annual_rate}
                        onChange={handleDebtFormChange}
                        placeholder="0"
                        disabled={isCreatingDebt}
                      />
                    </label>
                    <label>
                      Cargo administrativo fijo
                      <input
                        name="fee_amount"
                        type="number"
                        min="0"
                        step="0.01"
                        value={debtForm.fee_amount}
                        onChange={handleDebtFormChange}
                        placeholder="0.00"
                        disabled={isCreatingDebt}
                      />
                    </label>
                  </div>
                </>
              )}
              <label>
                Fecha de desembolso
                <input
                  name="disbursement_date"
                  type="date"
                  value={debtForm.disbursement_date}
                  onChange={handleDebtFormChange}
                  disabled={isCreatingDebt}
                />
              </label>

              {!isMicroLoan && selectedDebtType?.generates_schedule ? (
                <label className="debt-check-row">
                  <input
                    name="generate_schedule"
                    type="checkbox"
                    checked={debtForm.generate_schedule}
                    onChange={handleDebtFormChange}
                    disabled={isCreatingDebt}
                  />
                  <span>Generar cronograma automático</span>
                </label>
              ) : null}

              {!isMicroLoan && shouldGenerateSchedule ? (
                <>
                  <div className="debt-form-grid">
                    <label>
                      Número de cuotas
                      <input
                        name="total_installments"
                        type="number"
                        min="1"
                        step="1"
                        value={debtForm.total_installments}
                        onChange={handleDebtFormChange}
                        disabled={isCreatingDebt}
                      />
                    </label>
                    <label>
                      Fecha primera cuota
                      <input
                        name="first_payment_date"
                        type="date"
                        value={debtForm.first_payment_date}
                        onChange={handleDebtFormChange}
                        disabled={isCreatingDebt}
                      />
                    </label>
                  </div>
                  <label>
                    Monto cuota mensual
                    <input
                      name="installment_amount"
                      type="number"
                      min="0"
                      step="0.01"
                      value={debtForm.installment_amount}
                      onChange={handleDebtFormChange}
                      placeholder="Dejar vacío para simular cuota"
                      disabled={isCreatingDebt}
                    />
                  </label>
                  <button
                    className="debt-preview-button"
                    type="button"
                    onClick={handlePreviewSchedule}
                    disabled={isPreviewing || isCreatingDebt}
                  >
                    <TablerIcon name="calendar" />
                    {isPreviewing ? "Simulando..." : "Simular cuota"}
                  </button>
                  {schedulePreview ? (
                    <div className="debt-schedule-preview">
                      <div>
                        <span>Cuota mensual</span>
                        <strong>{formatMoney(schedulePreview.installment_amount)}</strong>
                      </div>
                      <div>
                        <span>TCEA</span>
                        <strong>{formatPercent(debtForm.tcea || schedulePreview.tcea)}</strong>
                      </div>
                      <div>
                        <span>Seguros/Cargos</span>
                        <strong>
                          {formatMoney(
                            schedulePreview.installments.reduce(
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

              <button className="debt-action-button" type="submit" disabled={isCreatingDebt}>
                <TablerIcon name="plus" />
                {isCreatingDebt ? "Registrando..." : "Registrar deuda"}
              </button>
            </form>
          </section>
        </div>
      ) : null}

      {/* MODAL: Registrar Pago */}
      {showPaymentModal && selectedDebt ? (
        <div
          className="budget-modal-backdrop"
          onClick={() => {
            if (isPaying) return;
            setShowPaymentModal(false);
            setIsPayingOffDebt(false);
          }}
        >
          <section
            className="budget-modal debt-payment-modal"
            role="dialog"
            aria-modal="true"
            onClick={(e) => e.stopPropagation()}
            aria-labelledby="payment-modal-title"
          >
            <header className="budget-modal-header">
              <h2 id="payment-modal-title">Registrar pago</h2>
              <button
                type="button"
                onClick={() => {
                  setShowPaymentModal(false);
                  setIsPayingOffDebt(false);
                }}
                disabled={isPaying}
                aria-label="Cerrar modal"
              >
                <TablerIcon name="x" />
              </button>
            </header>

            <div className="payment-modal-summary">
              <div>
                <span>Deuda</span>
                <strong>{selectedDebt.name}</strong>
              </div>
              <div>
                <span>Estado</span>
                <strong>{selectedInstallment && getInstallmentRemaining(selectedInstallment) <= 0 ? "Pagado" : "Pendiente"}</strong>
              </div>
            </div>

            <form className="budget-modal-form debt-payment-modal-form" onSubmit={handleRecordPayment}>
              <label className="debt-payoff-toggle form-span-2">
                <input
                  type="checkbox"
                  checked={isPayingOffDebt}
                  onChange={(event) => setIsPayingOffDebt(event.target.checked)}
                  disabled={isPaying || payoffAmount <= 0}
                />
                <span>
                  <strong>Cancelar toda la deuda</strong>
                  <small>Liquida el saldo completo y cierra el cronograma pendiente.</small>
                </span>
              </label>

              {isPayingOffDebt ? (
                <div className="debt-payoff-confirmation form-span-2">
                  <span>Monto total a cancelar hoy</span>
                  <strong>{formatMoney(payoffAmount)}</strong>
                  <small>La fecha del pago será hoy y no necesitas completar otros campos.</small>
                </div>
              ) : (
                <>
              <label className="form-span-2">
                Cuota
                <select
                  name="installment"
                  value={paymentForm.installment}
                  onChange={handleInstallmentChange}
                  disabled={!installmentOptions.length || isPaying}
                >
                  <option value="">Selecciona cuota...</option>
                  {installmentOptions.map((installment) => (
                    <option key={installment.id} value={installment.id}>
                      {`Cuota ${installment.installment_number} (${formatDate(installment.due_date)})`}
                    </option>
                  ))}
                </select>
              </label>

              <div className="payment-status-card">
                <span className={`status-dot ${selectedInstallment && getInstallmentRemaining(selectedInstallment) <= 0 ? "paid" : "pending"}`} />
                <div>
                  <strong>{selectedInstallment ? `Cuota ${selectedInstallment.installment_number}` : "Sin cuota seleccionada"}</strong>
                  <small>
                    {selectedInstallment
                      ? `Vence ${formatDate(selectedInstallment.due_date)}`
                      : "Selecciona una cuota pendiente"}
                  </small>
                </div>
              </div>

              <label>
                Monto (S/)
                <div className="payment-amount-stepper">
                  <button
                    type="button"
                    onClick={() => {
                      const currentVal = Number(paymentForm.amount) || 0;
                      setPaymentForm((curr) => ({
                        ...curr,
                        amount: Math.max(0, currentVal - 10).toFixed(2),
                      }));
                    }}
                    disabled={isPaying}
                  >
                    &lt;
                  </button>
                  <input
                    name="amount"
                    type="number"
                    min="0"
                    step="0.01"
                    value={paymentForm.amount}
                    onChange={handlePaymentChange}
                    disabled={!installmentOptions.length || isPaying}
                  />
                  <button
                    type="button"
                    onClick={() => {
                      const currentVal = Number(paymentForm.amount) || 0;
                      setPaymentForm((curr) => ({
                        ...curr,
                        amount: (currentVal + 10).toFixed(2),
                      }));
                    }}
                    disabled={isPaying}
                  >
                    &gt;
                  </button>
                </div>
              </label>

              <label>
                Fecha de pago
                <input
                  name="payment_date"
                  type="date"
                  value={paymentForm.payment_date}
                  onChange={handlePaymentChange}
                  disabled={!installmentOptions.length || isPaying}
                />
              </label>

              <label className="form-span-2">
                Comprobante / nota
                <input
                  name="notes"
                  type="text"
                  value={paymentForm.notes}
                  onChange={handlePaymentChange}
                  disabled={!installmentOptions.length || isPaying}
                  placeholder="Ej. Transferencia bancaria"
                />
              </label>
                </>
              )}

              <button
                className="debt-action-button form-span-2"
                type="submit"
                disabled={
                  isPaying ||
                  (isPayingOffDebt ? payoffAmount <= 0 : !installmentOptions.length)
                }
              >
                <TablerIcon name="cash" />
                {isPaying
                  ? "Registrando..."
                  : isPayingOffDebt
                    ? "Cancelar deuda completa"
                    : "Guardar Pago"}
              </button>
            </form>
          </section>
        </div>
      ) : null}
    </div>
  );
}

export default Debts;
