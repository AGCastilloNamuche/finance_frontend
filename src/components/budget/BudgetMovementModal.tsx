import type { FormEvent } from "react";
import type { MovementForm, MovementTarget } from "../../types/budget.types";
import { formatMoney, parseMoney } from "../../utils/budgetFormatters";
import TablerIcon from "../TablerIcon";

type BudgetMovementModalProps = {
  target: MovementTarget;
  form: MovementForm;
  errors: Partial<Record<keyof MovementForm, string>>;
  isSaving: boolean;
  isBudgetClosed: boolean;
  isFullPayment: boolean;
  onFullPaymentChange: (checked: boolean) => void;
  onChange: (field: keyof MovementForm, value: string) => void;
  onCancel: () => void;
  onSubmit: (event: FormEvent<HTMLFormElement>) => void;
};

export default function BudgetMovementModal({
  target,
  form,
  errors,
  isSaving,
  isBudgetClosed,
  isFullPayment,
  onFullPaymentChange,
  onChange,
  onCancel,
  onSubmit,
}: BudgetMovementModalProps) {
  const amount = parseMoney(form.amount);
  const pending = parseMoney(target.item.pending_amount);
  const exceedsPending = amount > 0 && pending > 0 && amount > pending;
  const canPayInFull = target.section.key === "bill" && pending > 0;

  return (
    <div className="budget-modal-backdrop" role="presentation">
      <section
        className="budget-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="budget-movement-modal-title"
      >
        <header className="budget-modal-header">
          <div>
            <h2 id="budget-movement-modal-title">
              {target.section.key === "bill" ? "Registrar pago" : "Registrar movimiento"}
            </h2>
            <p>
              {target.item.name} · Planificado {formatMoney(target.item.planned_amount)}
            </p>
          </div>
          <button type="button" onClick={onCancel} aria-label="Cerrar modal">
            <TablerIcon name="x" />
          </button>
        </header>

        <form className="budget-modal-form" onSubmit={onSubmit}>
          {isBudgetClosed ? (
            <p className="budget-modal-warning">
              Este presupuesto está cerrado. Reabre el mes para registrar movimientos.
            </p>
          ) : null}

          {canPayInFull ? (
            <label className="budget-full-payment-toggle">
              <input
                type="checkbox"
                checked={isFullPayment}
                onChange={(event) => onFullPaymentChange(event.target.checked)}
                disabled={isSaving || isBudgetClosed}
              />
              <span>
                <strong>Pagar la totalidad</strong>
                <small>
                  Registra automáticamente los {formatMoney(pending)} que faltan para
                  completar el monto planificado.
                </small>
              </span>
            </label>
          ) : null}

          {isFullPayment ? (
            <div className="budget-full-payment-summary">
              <span>Monto que se registrará</span>
              <strong>{formatMoney(pending)}</strong>
              <small>
                Ya registrado: {formatMoney(target.item.actual_amount)} · Planificado:{" "}
                {formatMoney(target.item.planned_amount)}
              </small>
            </div>
          ) : (
            <>
              <label className={errors.amount ? "has-error" : ""}>
                Monto real
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  value={form.amount}
                  onChange={(event) => onChange("amount", event.target.value)}
                  placeholder="0.00"
                  disabled={isSaving || isBudgetClosed}
                />
                {errors.amount ? <p className="field-error">{errors.amount}</p> : null}
              </label>

              {exceedsPending ? (
                <p className="budget-modal-warning">
                  El monto ingresado supera el sobrante planificado de{" "}
                  {formatMoney(target.item.pending_amount)}. Se registrará igualmente si
                  confirmas.
                </p>
              ) : null}

              <label className={errors.movement_date ? "has-error" : ""}>
                Fecha del movimiento
                <input
                  type="date"
                  value={form.movement_date}
                  onChange={(event) => onChange("movement_date", event.target.value)}
                  disabled={isSaving || isBudgetClosed}
                />
                {errors.movement_date ? (
                  <p className="field-error">{errors.movement_date}</p>
                ) : null}
              </label>

              <label>
                Nota
                <textarea
                  value={form.description}
                  onChange={(event) => onChange("description", event.target.value)}
                  rows={4}
                  placeholder={`Registro en ${target.item.name}`}
                  disabled={isSaving || isBudgetClosed}
                />
              </label>
            </>
          )}

          <button
            type="submit"
            className="budget-panel-action"
            disabled={isSaving || isBudgetClosed}
          >
            {isSaving
              ? "Registrando..."
              : isFullPayment
                ? "Registrar pago total"
                : "Guardar movimiento"}
          </button>
        </form>
      </section>
    </div>
  );
}
