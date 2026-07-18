import type { ChangeEvent, FormEvent } from "react";
import type { Debt } from "../../utils/api";
import type { CloseBudgetForm, MonthlyBudget } from "../../types/budget.types";
import { formatMoney, parseMoney } from "../../utils/budgetFormatters";
import TablerIcon from "../TablerIcon";

type BudgetCloseModalProps = {
  budget: MonthlyBudget;
  budgetDebts: Debt[];
  form: CloseBudgetForm;
  isClosing: boolean;
  onChange: (field: keyof CloseBudgetForm, value: string | boolean) => void;
  onCancel: () => void;
  onSubmit: (event: FormEvent<HTMLFormElement>) => void;
};

export default function BudgetCloseModal({
  budget,
  budgetDebts,
  form,
  isClosing,
  onChange,
  onCancel,
  onSubmit,
}: BudgetCloseModalProps) {
  const hasDebtAdvance = parseMoney(form.debt_advance) > 0;
  const finalBalance = budget.cash_flow_summary.available.real;
  const allocatedAmount = form.carryover_enabled
    ? parseMoney(form.opening_balance) +
      parseMoney(form.saving) +
      parseMoney(form.debt_advance)
    : 0;
  const remainingAmount = parseMoney(finalBalance) - allocatedAmount;

  const handleInputChange =
    (field: keyof CloseBudgetForm) =>
    (event: ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
      const value =
        event.target instanceof HTMLInputElement && event.target.type === "checkbox"
          ? event.target.checked
          : event.target.value;
      onChange(field, value);
    };

  return (
    <div className="budget-modal-backdrop" role="presentation">
      <section
        className="budget-modal budget-close-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="budget-close-modal-title"
      >
        <header className="budget-modal-header budget-close-modal-header">
          <div>
            <span>Cierre mensual</span>
            <h2 id="budget-close-modal-title">
              Cerrar {budget.month_name} {budget.year}
            </h2>
            <p>Saldo final disponible: {formatMoney(finalBalance)}</p>
          </div>
          <button type="button" onClick={onCancel} aria-label="Cerrar modal">
            <TablerIcon name="x" />
          </button>
        </header>

        <form className="budget-modal-form budget-close-form" onSubmit={onSubmit}>
          <p className="budget-close-intro">
            Al cerrar se guarda el resumen final y se bloquean líneas,
            edición, eliminación y movimientos del mes. La propuesta se
            precarga con tu saldo real y puedes editarla antes de confirmar.
          </p>

          <label className="budget-close-toggle">
            <input
              type="checkbox"
              checked={form.carryover_enabled}
              onChange={handleInputChange("carryover_enabled")}
              disabled={isClosing}
            />
            <span>
              <strong>Proyectar saldo al siguiente mes</strong>
              <small>Crear asignaciones de saldo inicial, ahorro o adelanto reservado.</small>
            </span>
          </label>

          {form.carryover_enabled ? (
            <>
              <div className="budget-close-balance">
                <span>
                  <small>Asignado</small>
                  <strong>{formatMoney(allocatedAmount)}</strong>
                </span>
                <span className={remainingAmount < 0 ? "over" : ""}>
                  <small>{remainingAmount < 0 ? "Excede por" : "Sin asignar"}</small>
                  <strong>{formatMoney(Math.abs(remainingAmount))}</strong>
                </span>
              </div>

              <div className="budget-close-grid">
                <label>
                  Como saldo inicial
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    value={form.opening_balance}
                    onChange={handleInputChange("opening_balance")}
                    placeholder="0.00"
                    disabled={isClosing}
                  />
                </label>
                <label>
                  Como ahorro planificado
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    value={form.saving}
                    onChange={handleInputChange("saving")}
                    placeholder="0.00"
                    disabled={isClosing}
                  />
                </label>
                <label>
                  Reservar para adelanto de deuda
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    value={form.debt_advance}
                    onChange={handleInputChange("debt_advance")}
                    placeholder="0.00"
                    disabled={isClosing}
                  />
                </label>
                {hasDebtAdvance ? (
                <label>
                  Crédito a simular después del cierre
                  <select
                    value={form.debt}
                    onChange={handleInputChange("debt")}
                    required
                    disabled={isClosing}
                  >
                    <option value="">Seleccionar deuda</option>
                    {budgetDebts.map((debt) => (
                      <option value={debt.id} key={debt.id}>
                        {debt.name}
                      </option>
                    ))}
                  </select>
                </label>
                ) : null}
              </div>
            </>
          ) : null}

          <small>
            La reserva para deuda no ejecuta el pago; debes confirmarlo
            explícitamente desde Créditos.
          </small>

          <button type="submit" className="budget-panel-action" disabled={isClosing}>
            {isClosing ? "Cerrando..." : "Guardar cierre del mes"}
          </button>
        </form>
      </section>
    </div>
  );
}
