import type { ChangeEvent, FocusEvent } from "react";
import type {
  BudgetDebtAdvice,
  BudgetRecommendationsResponse,
  ExtraPaymentCapacity,
  MonthlyBudget,
} from "../../types/budget.types";
import { DEBT_STRATEGY_LABELS, type DebtPaymentStrategy } from "../../utils/debtRecommendation";
import BudgetRecommendationBox from "./BudgetRecommendationBox";

type BudgetCreditCapacityProps = {
  budget: MonthlyBudget;
  debtAdvice: BudgetDebtAdvice | null | undefined;
  extraPaymentCapacity: ExtraPaymentCapacity | null;
  recommendations: BudgetRecommendationsResponse | null;
  isDebtAdviceLoading: boolean;
  isDebtAdviceSaving: boolean;
  liquidityReserveDraft: string;
  setLiquidityReserveDraft: (val: string) => void;
  handleLiquidityReserveBlur: (e: FocusEvent<HTMLInputElement>) => void;
  handleDebtStrategyChange: (e: ChangeEvent<HTMLSelectElement>) => void;
  formatMoney: (amount: string | number | null | undefined) => string;
  formatBudgetDate: (dateString: string) => string;
  onOpenCreditSimulation: () => void;
};

export default function BudgetCreditCapacity({
  budget,
  debtAdvice,
  extraPaymentCapacity,
  recommendations,
  isDebtAdviceLoading,
  isDebtAdviceSaving,
  liquidityReserveDraft,
  setLiquidityReserveDraft,
  handleLiquidityReserveBlur,
  handleDebtStrategyChange,
  formatMoney,
  formatBudgetDate,
  onOpenCreditSimulation,
}: BudgetCreditCapacityProps) {
  if (!debtAdvice && !extraPaymentCapacity) return null;

  return (
    <section className="budget-debt-advisor" aria-label="Capacidad de pago extra">
      <header className="budget-debt-advisor-header">
        <div>
          <span>Integración con créditos</span>
          <h2>Capacidad de pago extra</h2>
          <p>Protege tu liquidez antes de adelantar capital y compara el ahorro estimado.</p>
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
              disabled={isDebtAdviceSaving || Boolean(budget?.is_closed)}
            />
          </label>
          <label>
            Estrategia
            <select
              value={budget.debt_payment_strategy}
              onChange={handleDebtStrategyChange}
              disabled={isDebtAdviceSaving || Boolean(budget?.is_closed)}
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
          <strong>{formatMoney(extraPaymentCapacity?.available_real ?? debtAdvice?.available_real)}</strong>
        </article>
        <article>
          <span>Reserva mínima</span>
          <strong>{formatMoney(extraPaymentCapacity?.minimum_reserve ?? debtAdvice?.minimum_reserve)}</strong>
        </article>
        <article>
          <span>Cuotas pendientes del mes</span>
          <strong>{formatMoney(debtAdvice?.pending_regular_payment)}</strong>
        </article>
        <article className="advance">
          <span>Disponible para adelantar</span>
          <strong>{formatMoney(extraPaymentCapacity?.extra_payment_capacity ?? debtAdvice?.capacity)}</strong>
        </article>
      </div>

      <BudgetRecommendationBox
        budget={budget}
        debtAdvice={debtAdvice}
        recommendations={recommendations}
        isDebtAdviceLoading={isDebtAdviceLoading}
        formatMoney={formatMoney}
        formatBudgetDate={formatBudgetDate}
        onOpenCreditSimulation={onOpenCreditSimulation}
      />
    </section>
  );
}
