import type {
  BudgetDebtAdvice,
  BudgetRecommendationsResponse,
  MonthlyBudget,
} from "../../types/budget.types";
import {
  DEBT_STRATEGY_DESCRIPTIONS,
  DEBT_STRATEGY_LABELS,
} from "../../utils/debtRecommendation";
import TablerIcon from "../TablerIcon";

type BudgetRecommendationBoxProps = {
  budget: MonthlyBudget;
  debtAdvice: BudgetDebtAdvice | null | undefined;
  recommendations: BudgetRecommendationsResponse | null;
  isDebtAdviceLoading: boolean;
  formatMoney: (amount: string | number | null | undefined) => string;
  formatBudgetDate: (dateString: string) => string;
  onOpenCreditSimulation: () => void;
};

export default function BudgetRecommendationBox({
  budget,
  debtAdvice,
  recommendations,
  isDebtAdviceLoading,
  formatMoney,
  formatBudgetDate,
  onOpenCreditSimulation,
}: BudgetRecommendationBoxProps) {
  const recommendationItems = recommendations?.recommendations ?? [];
  const projection = debtAdvice?.recommendation ?? null;

  return (
    <div className="budget-advisor-content">
      <article className="monthly-recommendation">
        <header>
          <h3>Recomendación del mes</h3>
          <strong>{DEBT_STRATEGY_LABELS[budget.debt_payment_strategy]}</strong>
        </header>
        <p>{DEBT_STRATEGY_DESCRIPTIONS[budget.debt_payment_strategy]}</p>
        {isDebtAdviceLoading ? (
          <p>Analizando presupuesto y créditos...</p>
        ) : recommendationItems.length ? (
          <ol>
            {recommendationItems
              .slice()
              .sort((first, second) => first.order - second.order)
              .map((recommendation) => (
                <li key={`${recommendation.order}-${recommendation.type}`}>
                  {recommendation.message}
                </li>
              ))}
          </ol>
        ) : (
          <p>El backend no encontró acciones prioritarias para este mes.</p>
        )}
        {!projection ? (
          <button
            type="button"
            className="monthly-recommendation-action"
            onClick={onOpenCreditSimulation}
          >
            <TablerIcon name="target" />
            Simular adelanto
          </button>
        ) : null}
      </article>

      {projection ? (
        <article className="budget-advance-projection">
          <h3>
            Si adelantas {formatMoney(projection.amount)} a {projection.debt_name}
          </h3>
          <div>
            <p>
              <span>Cuotas que reduces</span>
              <strong>{projection.months_saved}</strong>
            </p>
            <p>
              <span>Intereses que ahorras</span>
              <strong>{formatMoney(projection.avoided_interest)}</strong>
            </p>
            <p>
              <span>Nueva fecha estimada de término</span>
              <strong>{formatBudgetDate(projection.projected_end_date)}</strong>
            </p>
          </div>
          <small>
            Proyección calculada por el backend con los datos actuales del crédito.
          </small>
          <button type="button" onClick={onOpenCreditSimulation}>
            <TablerIcon name="target" />
            Simular con backend
          </button>
        </article>
      ) : null}
    </div>
  );
}
