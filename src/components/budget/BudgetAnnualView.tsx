import type { YearlyBudgetSummary } from "../../types/budget.types";

type BudgetAnnualViewProps = {
  isAnnualLoading: boolean;
  annualBudget: YearlyBudgetSummary | null;
  month: number;
  jumpToAnnualMonth: (targetMonth: number) => void;
  formatMoney: (val: string | number | null | undefined) => string;
};

export default function BudgetAnnualView({
  isAnnualLoading,
  annualBudget,
  month,
  jumpToAnnualMonth,
  formatMoney,
}: BudgetAnnualViewProps) {
  return (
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
              <strong>{formatMoney(annualBudget.totals.cash_balance.planned)}</strong>
              <small>Real {formatMoney(annualBudget.totals.cash_balance.actual)}</small>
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
  );
}
