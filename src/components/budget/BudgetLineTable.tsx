import type { BudgetAmountBehavior, BudgetLineItem, BudgetSection, EditableItemField } from "../../types/budget.types";
import { getProgress, getProgressTone, getItemStatus, getDueStatus, getTicketKey } from "../../utils/budgetHelpers";


type BudgetLineTableProps = {
  selectedSection: BudgetSection | null;
  itemDrafts: Record<string, { name?: string; planned_amount?: string; actual_amount?: string; due_date?: string }>;
  isBudgetClosed: boolean;
  handleDraftChange: (itemId: string, field: "name" | "planned_amount" | "actual_amount" | "due_date", value: string) => void;
  handleListItemBlur: (item: BudgetLineItem, field: EditableItemField) => void;
  handleItemManagementChange: (item: BudgetLineItem, changes: Partial<BudgetLineItem>) => void;
  handleRegisterMovement: (section: BudgetSection, item: BudgetLineItem) => void;
  formatMoney: (val: string | number | null | undefined) => string;
};

const AMOUNT_BEHAVIOR_LABELS: Record<BudgetAmountBehavior, string> = {
  EXACT: "Exacto",
  VARIABLE_CAP: "Variable / techo",
  MINIMUM: "Pago minimo",
  CREDIT_INSTALLMENT: "Cuota credito",
  INCOME_EXPECTED: "Ingreso esperado",
  SAVING_GOAL: "Meta",
};

export default function BudgetLineTable({
  selectedSection,
  itemDrafts,
  isBudgetClosed,
  handleDraftChange,
  handleListItemBlur,
  handleItemManagementChange,
  handleRegisterMovement,
  formatMoney,
}: BudgetLineTableProps) {
  const items = selectedSection?.items ?? [];

  return (
    <div className="budget-table-wrap">
      <table className="budget-table">
        <thead>
          <tr>
            <th>Línea</th>
            <th>Planificado</th>
            <th>Real</th>
            <th>Diferencia</th>
            <th>Estado</th>
            <th>Regla</th>
            <th>Vencimiento</th>
            <th>Prioridad / recordatorio</th>
            <th>Avance</th>
          </tr>
        </thead>
        <tbody>
          {items.map((item, index) => {
            const draft = itemDrafts[item.id];
            const progress = getProgress(item);
            const status = selectedSection ? getItemStatus(selectedSection, item) : null;
            const dueStatus = status && item.due_date ? getDueStatus(item.due_date, status) : null;

            return (
              <tr key={item.id} id={`line-${item.id}`}>
                <td>
                  <span className="table-ticket-key">
                    {selectedSection ? getTicketKey(selectedSection, index) : "PRE-00"}
                  </span>
                  <input
                    value={draft?.name ?? item.name}
                    onChange={(event) => handleDraftChange(item.id, "name", event.target.value)}
                    onBlur={() => handleListItemBlur(item, "name")}
                    disabled={Boolean(item.source_scheduled_transaction) || isBudgetClosed}
                  />
                </td>
                <td>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    value={draft?.planned_amount ?? item.planned_amount}
                    onChange={(event) => handleDraftChange(item.id, "planned_amount", event.target.value)}
                    onBlur={() => handleListItemBlur(item, "planned_amount")}
                    disabled={Boolean(item.source_scheduled_transaction) || isBudgetClosed}
                  />
                </td>
                <td className="budget-real-cell">
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    value={item.actual_amount}
                    disabled
                    title="Se calcula desde el historial de movimientos"
                  />
                  {selectedSection ? (
                    <button
                      type="button"
                      onClick={() => handleRegisterMovement(selectedSection, item)}
                      disabled={isBudgetClosed}
                    >
                      Agregar
                    </button>
                  ) : null}
                </td>
                <td>{formatMoney(item.difference_amount)}</td>
                <td>
                  {status ? (
                    <>
                      <span className={`budget-status-pill ${status.key}`}>{status.label}</span>
                      <small className="table-status-copy">{status.summary}</small>
                    </>
                  ) : null}
                </td>
                <td>
                  <select
                    aria-label={`Regla de monto de ${item.name}`}
                    value={item.amount_behavior ?? "EXACT"}
                    disabled={
                      isBudgetClosed ||
                      Boolean(item.source_scheduled_transaction) ||
                      selectedSection?.key === "credit" ||
                      selectedSection?.is_income
                    }
                    onChange={(event) =>
                      handleItemManagementChange(item, {
                        amount_behavior: event.target.value as BudgetAmountBehavior,
                      })
                    }
                  >
                    {Object.entries(AMOUNT_BEHAVIOR_LABELS).map(([value, label]) => (
                      <option key={value} value={value}>
                        {label}
                      </option>
                    ))}
                  </select>
                </td>
                <td className="budget-date-cell">
                  <input
                    type="date"
                    value={draft?.due_date ?? item.due_date ?? ""}
                    onChange={(event) => handleDraftChange(item.id, "due_date", event.target.value)}
                    onBlur={() => handleListItemBlur(item, "due_date")}
                    disabled={
                      Boolean(item.source_scheduled_transaction) ||
                      selectedSection?.key === "credit" ||
                      isBudgetClosed
                    }
                  />
                  {dueStatus ? (
                    <small className={`due-status ${dueStatus.key}`}>{dueStatus.label}</small>
                  ) : null}
                </td>
                <td className="budget-alert-cell">
                  <select
                    aria-label={`Prioridad de ${item.name}`}
                    value={item.priority}
                    disabled={isBudgetClosed}
                    onChange={(event) =>
                      handleItemManagementChange(item, {
                        priority: event.target.value as "low" | "medium" | "high",
                      })
                    }
                  >
                    <option value="low">Baja</option>
                    <option value="medium">Media</option>
                    <option value="high">Alta</option>
                  </select>
                  <label>
                    <input
                      type="checkbox"
                      checked={item.reminder_enabled}
                      disabled={isBudgetClosed}
                      onChange={(event) =>
                        handleItemManagementChange(item, {
                          reminder_enabled: event.target.checked,
                        })
                      }
                    />
                    Recordar
                  </label>
                  {item.reminder_enabled ? (
                    <input
                      className="reminder-days-input"
                      type="number"
                      min="0"
                      max="31"
                      value={item.reminder_days_before}
                      disabled={isBudgetClosed}
                      onChange={(event) =>
                        handleItemManagementChange(item, {
                          reminder_days_before: Number(event.target.value) || 0,
                        })
                      }
                      aria-label={`Días antes para ${item.name}`}
                    />
                  ) : null}
                </td>
                <td>
                  <span className={`table-progress ${getProgressTone(item)}`}>
                    <i style={{ width: `${progress}%` }} />
                  </span>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
