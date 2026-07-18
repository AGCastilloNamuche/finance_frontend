import type {
  BudgetSection,
  DebtBudgetForm,
  ReplicateBudgetForm,
} from "../types/budget.types";

export const MONTHS = [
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

export const getInitialPeriod = () => {
  const today = new Date();
  return {
    year: today.getFullYear(),
    month: today.getMonth() + 1,
  };
};

export const parseMoney = (value: string | number | null | undefined) => {
  const amount = Number(value ?? 0);
  return Number.isFinite(amount) ? amount : 0;
};

export const formatMoney = (value: string | number | null | undefined) =>
  currencyFormatter.format(parseMoney(value));

export const formatBudgetDate = (value: string) =>
  budgetDateFormatter.format(new Date(`${value}T00:00:00`));

export const toDateInputValue = (date: Date) =>
  `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;

export const getDefaultExpenseDate = (year: number, month: number) => {
  const today = new Date();
  if (today.getFullYear() === year && today.getMonth() + 1 === month) {
    return toDateInputValue(today);
  }
  return `${year}-${pad(month)}-01`;
};

export const getDefaultDebtDate = (year: number, month: number) =>
  getDefaultExpenseDate(year, month);

export const createInitialDebtBudgetForm = (
  year: number,
  month: number,
  debtType = "",
): DebtBudgetForm => ({
  debt_type: debtType,
  annual_interest_rate: "",
  tcea: "",
  installment_amount: "",
  insurance_annual_rate: "",
  fee_amount: "",
  total_installments: "",
  disbursement_date: getDefaultDebtDate(year, month),
  first_payment_date: getDefaultDebtDate(year, month),
  generate_schedule: true,
  provider_name: "",
  total_repayment_amount: "",
  tcem: "",
  due_date: getDefaultDebtDate(year, month),
  payment_mode: "SINGLE_PAYMENT",
  payment_frequency: "",
  late_fee_amount: "",
  late_fee_daily_rate: "",
});

export const createReplicateBudgetForm = (
  year: number,
  month: number,
): ReplicateBudgetForm => ({
  source_year: year,
  source_month: month,
  target_year: year,
  scope: "all",
  target_months: [],
  copy_planned_amounts: true,
  copy_categories: true,
  copy_due_dates: true,
  copy_movements: false,
});

export const getTicketKey = (section: BudgetSection, index: number) =>
  `${section.key.slice(0, 3).toUpperCase()}-${String(index + 1).padStart(2, "0")}`;
