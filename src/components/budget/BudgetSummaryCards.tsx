import type { BudgetSummary } from "../../types/budget.types";

type BudgetSummaryCardsProps = {
  summary: BudgetSummary | null;
  formatMoney: (amount: string | number | null | undefined) => string;
};

export default function BudgetSummaryCards({
  summary,
  formatMoney,
}: BudgetSummaryCardsProps) {
  if (!summary) return null;

  return (
    <section className="budget-summary-grid control" aria-label="Control financiero mensual">
      <article className="budget-summary-card income">
        <span>Ingreso planificado</span>
        <strong>{formatMoney(summary.income.planned)}</strong>
        <small>Real {formatMoney(summary.income.real)}</small>
      </article>
      <article className="budget-summary-card income-real">
        <span>Ingreso real</span>
        <strong>{formatMoney(summary.income.real)}</strong>
        <small>Esperado {formatMoney(summary.income.planned)}</small>
      </article>
      <article className="budget-summary-card expense">
        <span>Salidas planificadas</span>
        <strong>{formatMoney(summary.expenses.planned)}</strong>
        <small>Real {formatMoney(summary.expenses.real)}</small>
      </article>
      <article className="budget-summary-card bill">
        <span>Salidas reales</span>
        <strong>{formatMoney(summary.expenses.real)}</strong>
        <small>Plan {formatMoney(summary.expenses.planned)}</small>
      </article>
      <article className="budget-summary-card projected">
        <span>Balance proyectado</span>
        <strong>{formatMoney(summary.cash_balance.planned)}</strong>
        <small>Real {formatMoney(summary.cash_balance.real)}</small>
      </article>
      <article className="budget-summary-card available-real">
        <span>Balance real</span>
        <strong>{formatMoney(summary.cash_balance.real)}</strong>
        <small>Proyectado {formatMoney(summary.cash_balance.planned)}</small>
      </article>
      <article className="budget-summary-card reserved">
        <span>Neto financiero plan</span>
        <strong>{formatMoney(summary.net_financial.planned)}</strong>
        <small>Real {formatMoney(summary.net_financial.real)}</small>
      </article>
      <article className="budget-summary-card credit">
        <span>Neto financiero real</span>
        <strong>{formatMoney(summary.net_financial.real)}</strong>
        <small>Plan {formatMoney(summary.net_financial.planned)}</small>
      </article>
    </section>
  );
}
