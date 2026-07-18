import { useState } from "react";
import { Link } from "react-router-dom";
import type { BudgetLineItem, BudgetSection } from "../../types/budget.types";
import TablerIcon from "../TablerIcon";
import {
  MONTHS,
  budgetStatusMap,
  formatBudgetDate,
  formatMoney,
  getActualLabel,
  getDueStatus,
  getItemStatus,
  getProgress,
  getRemainingLabel,
  getSectionIcon,
  getTicketKey,
  parseMoney,
} from "../../utils/budgetHelpers";

type BudgetLineCardProps = {
  section: BudgetSection;
  item: BudgetLineItem;
  index: number;
  month: number;
  year: number;
  isBudgetClosed: boolean;
  compact?: boolean;
  setDeleteTarget: (target: { item: BudgetLineItem; section: BudgetSection }) => void;
  handleRegisterMovement: (section: BudgetSection, item: BudgetLineItem) => void;
  handleDeleteMovement: (movementId: string) => void;
};

const PROBLEM_STATUSES = new Set([
  "VENCIDO",
  "VENCE_PRONTO",
  "EXCEDIDO",
  "PARCIAL",
  "PENDIENTE",
]);

export default function BudgetLineCard({
  section,
  item,
  index,
  month,
  year,
  isBudgetClosed,
  compact = false,
  setDeleteTarget,
  handleRegisterMovement,
  handleDeleteMovement,
}: BudgetLineCardProps) {
  const [showMovements, setShowMovements] = useState(false);
  const plannedAmount = parseMoney(item.planned_amount);
  const actualAmount = parseMoney(item.actual_amount);
  const isFlexibleExpense =
    !section.is_income && (section.key === "bill" || section.key === "expense");
  const isFlexibleUnderPlan = isFlexibleExpense && actualAmount < plannedAmount;
  const status = isFlexibleUnderPlan
    ? {
        key: "favorable" as const,
        label: actualAmount > 0 ? "Dentro del plan" : "Sin consumo",
        cardTone: "done" as const,
        summary: `${formatMoney(plannedAmount - actualAmount)} sobrante`,
      }
    : getItemStatus(section, item);
  const statusMeta = isFlexibleUnderPlan
    ? budgetStatusMap.A_FAVOR
    : budgetStatusMap[item.financial_status];
  const progress = getProgress(item);
  const dueStatus = item.due_date ? getDueStatus(item.due_date, status) : null;
  const actualLabel = getActualLabel(section);
  const remainingLabel = getRemainingLabel(section);
  const movementCount = item.movements?.length ?? 0;
  const hasAlert = Boolean(item.alert_message);
  const isProblem =
    !isFlexibleUnderPlan && (PROBLEM_STATUSES.has(item.financial_status) || hasAlert);
  const showPriority =
    isProblem && (item.priority === "high" || item.reminder_enabled);
  const showVariation = isFlexibleUnderPlan ||
    parseMoney(item.difference_amount) !== 0 ||
    parseMoney(item.actual_amount) > parseMoney(item.planned_amount) ||
    item.financial_status === "EXCEDIDO" ||
    item.financial_status === "A_FAVOR";
  const cardClasses = [
    "budget-goal-card",
    "budget-goal-card-compact",
    compact ? "is-compact" : "",
    `section-${section.key}`,
    status.cardTone,
    statusMeta.chipClass,
  ]
    .filter(Boolean)
    .join(" ");

  return (
    <section className={cardClasses} id={`line-${item.id}`}>
      <header className="goal-card-header compact">
        <span className="goal-card-icon" aria-hidden="true">
          <TablerIcon name={getSectionIcon(section.key)} />
        </span>

        <div className="goal-card-title">
          <div>
            <h2>{item.name}</h2>
            <span className={`budget-status-chip ${statusMeta.chipClass}`}>
              {status.label}
            </span>
          </div>
          <p>
            {section.label} · {getTicketKey(section, index)}
            {item.is_fixed_income ? " · Fijo" : ""}
          </p>
        </div>

        <details className="goal-card-menu">
          <summary aria-label={`Opciones de ${item.name}`}>
            <TablerIcon name="dots-vertical" size={18} stroke={2.2} />
          </summary>
          <div>
            {movementCount > 0 ? (
              <button type="button" onClick={() => setShowMovements(true)}>
                Ver movimientos
              </button>
            ) : null}
            <button
              type="button"
              onClick={() => setDeleteTarget({ item, section })}
              disabled={isBudgetClosed}
            >
              Eliminar
            </button>
          </div>
        </details>
      </header>

      <div className="goal-card-summary compact">
        <strong className="goal-card-amount">{formatMoney(item.planned_amount)}</strong>
        <b>{progress}%</b>
      </div>

      <div
        className={`goal-card-progress compact ${statusMeta.progressClass}`}
        aria-label={`Avance ${progress}%`}
      >
        <span style={{ width: `${progress}%` }} />
      </div>

      <dl className="goal-card-detail-grid">
        <div>
          <dt>{actualLabel}</dt>
          <dd>{formatMoney(item.actual_amount)}</dd>
        </div>
        <div>
          <dt>
            {isFlexibleExpense
              ? actualAmount > plannedAmount
                ? "Exceso"
                : "Sobrante"
              : remainingLabel}
          </dt>
          <dd>
            {formatMoney(
              isFlexibleExpense
                ? Math.abs(parseMoney(item.pending_amount))
                : item.pending_amount,
            )}
          </dd>
        </div>
        <div>
          <dt>Periodo</dt>
          <dd>
            {MONTHS[month - 1]} {year}
          </dd>
        </div>
        {item.due_date ? (
          <div>
            <dt>{isFlexibleExpense ? "Fecha prevista" : "Vence"}</dt>
            <dd>{formatBudgetDate(item.due_date)}</dd>
          </div>
        ) : null}
        {!isFlexibleUnderPlan && isProblem && dueStatus && dueStatus.key !== "settled" ? (
          <div>
            <dt>Estado fecha</dt>
            <dd className={`due-status ${dueStatus.key}`}>{dueStatus.label}</dd>
          </div>
        ) : null}
        {showVariation ? (
          <div>
            <dt>Variación</dt>
            <dd className={`budget-variance ${status.key}`}>{status.summary}</dd>
          </div>
        ) : null}
        {hasAlert && !isFlexibleUnderPlan ? (
          <div className="wide">
            <dt>Alerta</dt>
            <dd className="text-danger">{item.alert_message}</dd>
          </div>
        ) : null}
        {showPriority ? (
          <div>
            <dt>Prioridad</dt>
            <dd>
              {item.priority_label}
              {item.reminder_enabled
                ? ` · ${item.reminder_days_before} día(s)`
                : ""}
            </dd>
          </div>
        ) : null}
      </dl>

      <p className={`goal-card-status-copy ${isProblem ? "is-problem" : ""}`}>
        {status.summary}
      </p>

      {section.key === "credit" ? (
        <div className="goal-card-debt-panel compact">
          <span>Cronograma y pagos</span>
          <Link to="/debts">Gestionar crédito</Link>
        </div>
      ) : (
        <button
          type="button"
          className="goal-card-action compact"
          onClick={() => handleRegisterMovement(section, item)}
          disabled={isBudgetClosed}
        >
          {section.is_income ? "Registrar ingreso" : "Registrar pago"}
        </button>
      )}

      <div className="goal-card-movement-summary">
        <div>
          <span>Movimientos reales</span>
          <strong>{formatMoney(item.actual_amount)}</strong>
        </div>
        <button
          type="button"
          onClick={() => setShowMovements((current) => !current)}
          disabled={movementCount === 0}
        >
          {movementCount > 0
            ? `${movementCount} mov. · ${showMovements ? "Ocultar" : "Ver detalle"}`
            : "Sin movimientos"}
        </button>
      </div>

      {showMovements && movementCount > 0 ? (
        <ul className="goal-card-movement-list">
          {item.movements.map((movement) => (
            <li key={`${movement.source}-${movement.id}`}>
              <div>
                <strong>{formatMoney(movement.amount)}</strong>
                <span>
                  {formatBudgetDate(movement.date)} · {movement.description || "Sin nota"}
                </span>
              </div>
              {movement.editable && !isBudgetClosed ? (
                <button
                  type="button"
                  onClick={() => handleDeleteMovement(movement.id)}
                >
                  Eliminar
                </button>
              ) : null}
            </li>
          ))}
        </ul>
      ) : null}
    </section>
  );
}
