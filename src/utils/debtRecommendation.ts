import type { Debt, DebtInstallment } from "./api";

export type DebtPaymentStrategy = "avalanche" | "snowball" | "liquidity" | "mixed";

export const DEBT_STRATEGY_LABELS: Record<DebtPaymentStrategy, string> = {
  avalanche: "Avalancha",
  snowball: "Bola de nieve",
  liquidity: "Liquidez",
  mixed: "Mixta",
};

export const DEBT_STRATEGY_DESCRIPTIONS: Record<DebtPaymentStrategy, string> = {
  avalanche: "Prioriza el crédito con mayor tasa para reducir intereses.",
  snowball: "Prioriza el crédito con menor saldo para cerrarlo antes.",
  liquidity: "Usa solo una parte del excedente y mantiene más efectivo libre.",
  mixed: "Balancea ahorro de intereses y efectivo disponible.",
};

export type DebtAdvanceProjection = {
  debt: Debt;
  amount: number;
  standardMonths: number;
  projectedMonths: number;
  monthsSaved: number;
  interestSavings: number;
  projectedEndDate: string;
};

export type MonthlyDebtRecommendation = {
  availableReal: number;
  minimumReserve: number;
  pendingRegularPayment: number;
  availableForAdvance: number;
  recommendedAdvance: number;
  maintainedFreeCash: number;
  targetDebt: Debt | null;
  projection: DebtAdvanceProjection | null;
};

const amount = (value: string | number | null | undefined) => {
  const parsed = Number(value ?? 0);
  return Number.isFinite(parsed) ? parsed : 0;
};

const outstanding = (installment: DebtInstallment) =>
  Math.max(0, amount(installment.total_payment) - amount(installment.paid_amount));

const addMonths = (dateValue: string, months: number) => {
  const date = new Date(`${dateValue}T00:00:00`);
  const expectedDay = date.getDate();
  date.setDate(1);
  date.setMonth(date.getMonth() + months);
  date.setDate(Math.min(expectedDay, new Date(date.getFullYear(), date.getMonth() + 1, 0).getDate()));
  return [
    date.getFullYear(),
    String(date.getMonth() + 1).padStart(2, "0"),
    String(date.getDate()).padStart(2, "0"),
  ].join("-");
};

export const simulateOneTimeAdvance = (
  debt: Debt,
  installments: DebtInstallment[],
  extraAmount: number,
): DebtAdvanceProjection | null => {
  const balance = amount(debt.current_balance);
  const pending = installments
    .filter((installment) => outstanding(installment) > 0)
    .sort((first, second) => first.due_date.localeCompare(second.due_date));
  if (balance <= 0 || extraAmount <= 0 || !pending.length) return null;

  const annualRate = amount(debt.annual_interest_rate) / 100;
  const monthlyRate = annualRate > 0 ? Math.pow(1 + annualRate, 1 / 12) - 1 : 0;
  const regularPayment =
    amount(pending[0].total_payment) || amount(debt.installment_amount);
  if (regularPayment <= 0) return null;

  const standardInterest = pending.reduce(
    (total, installment) => total + amount(installment.interest_component),
    0,
  );
  let runningBalance = balance;
  let projectedInterest = 0;
  let projectedMonths = 0;

  for (let period = 1; period <= 360 && runningBalance > 0.005; period += 1) {
    const interest = runningBalance * monthlyRate;
    const extraPayment = period === 1 ? Math.min(extraAmount, runningBalance) : 0;
    const principalPayment =
      Math.max(0, regularPayment - interest) + extraPayment;
    if (principalPayment <= 0) return null;

    projectedInterest += interest;
    runningBalance = Math.max(0, runningBalance - Math.min(runningBalance, principalPayment));
    projectedMonths = period;
  }

  const projectedEndDate =
    pending[projectedMonths - 1]?.due_date ??
    addMonths(pending[0].due_date, Math.max(0, projectedMonths - 1));

  return {
    debt,
    amount: Math.min(extraAmount, balance),
    standardMonths: pending.length,
    projectedMonths,
    monthsSaved: Math.max(0, pending.length - projectedMonths),
    interestSavings: Math.max(0, standardInterest - projectedInterest),
    projectedEndDate,
  };
};

export const buildMonthlyDebtRecommendation = ({
  debts,
  installmentsByDebt,
  availableReal,
  minimumReserve,
  pendingRegularPayment,
  strategy,
}: {
  debts: Debt[];
  installmentsByDebt: Record<string, DebtInstallment[]>;
  availableReal: number;
  minimumReserve: number;
  pendingRegularPayment: number;
  strategy: DebtPaymentStrategy;
}): MonthlyDebtRecommendation => {
  const eligibleDebts = debts.filter(
    (debt) =>
      amount(debt.current_balance) > 0 &&
      (installmentsByDebt[debt.id] ?? []).some((installment) => outstanding(installment) > 0),
  );
  const availableForAdvance = Math.max(
    0,
    availableReal - minimumReserve - pendingRegularPayment,
  );
  const orderedDebts = [...eligibleDebts].sort((first, second) => {
    if (strategy === "snowball" || strategy === "liquidity") {
      return amount(first.current_balance) - amount(second.current_balance);
    }
    const rateOrder = amount(second.annual_interest_rate) - amount(first.annual_interest_rate);
    return rateOrder || amount(first.current_balance) - amount(second.current_balance);
  });
  const targetDebt = orderedDebts[0] ?? null;
  const allocationRatio =
    strategy === "liquidity" ? 0.35 : strategy === "mixed" ? 0.6 : 1;
  const recommendedAdvance = targetDebt
    ? Math.min(
        amount(targetDebt.current_balance),
        Math.floor(availableForAdvance * allocationRatio * 100) / 100,
      )
    : 0;
  const projection =
    targetDebt && recommendedAdvance > 0
      ? simulateOneTimeAdvance(
          targetDebt,
          installmentsByDebt[targetDebt.id] ?? [],
          recommendedAdvance,
        )
      : null;

  return {
    availableReal,
    minimumReserve,
    pendingRegularPayment,
    availableForAdvance,
    recommendedAdvance,
    maintainedFreeCash: Math.max(0, availableForAdvance - recommendedAdvance),
    targetDebt,
    projection,
  };
};
