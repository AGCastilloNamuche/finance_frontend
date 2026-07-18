import type { FormEvent } from "react";
import type { Debt, DebtExtraPaymentPreviewResponse } from "../../utils/api";
import type { CreditSimulationForm } from "../../types/budget.types";
import { formatBudgetDate, formatMoney, parseMoney } from "../../utils/budgetFormatters";
import TablerIcon from "../TablerIcon";

type CreditSimulationModalProps = {
  debts: Debt[];
  form: CreditSimulationForm;
  errors: Partial<Record<keyof CreditSimulationForm, string>>;
  preview: DebtExtraPaymentPreviewResponse | null;
  isSimulating: boolean;
  onChange: (field: keyof CreditSimulationForm, value: string) => void;
  onCancel: () => void;
  onSubmit: (event: FormEvent<HTMLFormElement>) => void;
};

export default function CreditSimulationModal({
  debts,
  form,
  errors,
  preview,
  isSimulating,
  onChange,
  onCancel,
  onSubmit,
}: CreditSimulationModalProps) {
  const selectedDebt = debts.find((debt) => debt.id === form.debt_id) ?? null;
  const amount = parseMoney(form.amount);

  return (
    <div className="budget-modal-backdrop" role="presentation">
      <section
        className="budget-modal credit-simulation-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="credit-simulation-modal-title"
      >
        <header className="budget-modal-header credit-simulation-header">
          <div>
            <span>Simulación backend</span>
            <h2 id="credit-simulation-modal-title">Simular adelanto de crédito</h2>
            <p>El ahorro e impacto se calculan con el backend de créditos.</p>
          </div>
          <button type="button" onClick={onCancel} aria-label="Cerrar modal">
            <TablerIcon name="x" />
          </button>
        </header>

        <form className="budget-modal-form credit-simulation-form" onSubmit={onSubmit}>
          <label className={errors.debt_id ? "has-error" : ""}>
            Crédito
            <select
              value={form.debt_id}
              onChange={(event) => onChange("debt_id", event.target.value)}
              disabled={isSimulating}
            >
              <option value="">Seleccionar crédito</option>
              {debts.map((debt) => (
                <option key={debt.id} value={debt.id}>
                  {debt.name} · saldo {formatMoney(debt.current_balance)}
                </option>
              ))}
            </select>
            {errors.debt_id ? <p className="field-error">{errors.debt_id}</p> : null}
          </label>

          <div className="credit-simulation-grid">
            <label className={errors.amount ? "has-error" : ""}>
              Monto a adelantar
              <input
                type="number"
                min="0"
                step="0.01"
                value={form.amount}
                onChange={(event) => onChange("amount", event.target.value)}
                placeholder="0.00"
                disabled={isSimulating}
              />
              {errors.amount ? <p className="field-error">{errors.amount}</p> : null}
            </label>

            <label className={errors.payment_date ? "has-error" : ""}>
              Fecha de pago
              <input
                type="date"
                value={form.payment_date}
                onChange={(event) => onChange("payment_date", event.target.value)}
                disabled={isSimulating}
              />
              {errors.payment_date ? (
                <p className="field-error">{errors.payment_date}</p>
              ) : null}
            </label>
          </div>

          {selectedDebt ? (
            <div className="credit-simulation-context">
              <span>Saldo actual</span>
              <strong>{formatMoney(selectedDebt.current_balance)}</strong>
              <small>
                {amount > parseMoney(selectedDebt.current_balance)
                  ? "El backend limitará o rechazará montos superiores al saldo según sus reglas."
                  : "Puedes editar el monto antes de simular."}
              </small>
            </div>
          ) : null}

          {preview ? (
            <section className="credit-simulation-result" aria-label="Resultado de simulación">
              <article>
                <span>Adelanto validado</span>
                <strong>{formatMoney(preview.preview.amount)}</strong>
              </article>
              <article>
                <span>Intereses evitados</span>
                <strong>{formatMoney(preview.preview.avoided_interest)}</strong>
              </article>
              <article>
                <span>Cuotas reducidas</span>
                <strong>{preview.preview.months_saved}</strong>
              </article>
              <article>
                <span>Cuotas restantes</span>
                <strong>{preview.preview.remaining_installments}</strong>
              </article>
              <article className="wide">
                <span>Nueva fecha estimada de término</span>
                <strong>{formatBudgetDate(preview.preview.projected_end_date)}</strong>
              </article>
              <article className="wide">
                <span>Fecha anterior estimada</span>
                <strong>{formatBudgetDate(preview.preview.previous_end_date)}</strong>
              </article>
            </section>
          ) : null}

          <button type="submit" className="budget-panel-action" disabled={isSimulating}>
            <TablerIcon name="target" size={18} />
            {isSimulating ? "Simulando..." : "Simular"}
          </button>
        </form>
      </section>
    </div>
  );
}
