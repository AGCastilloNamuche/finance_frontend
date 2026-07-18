import type { BudgetLineItem, BudgetSection, MonthlyBudget } from "../../types/budget.types";
import BudgetLineCard from "./BudgetLineCard";

type BudgetCardViewProps = {
  budget: MonthlyBudget;
  month: number;
  year: number;
  openNewLineModal: () => void;
  setDeleteTarget: (target: { item: BudgetLineItem; section: BudgetSection }) => void;
  handleRegisterMovement: (section: BudgetSection, item: BudgetLineItem) => void;
  handleDeleteMovement: (movementId: string) => void;
  availableRealToday: number;
  formatMoney: (val: number) => string;
};

export default function BudgetCardView({
  budget,
  month,
  year,
  openNewLineModal,
  setDeleteTarget,
  handleRegisterMovement,
  handleDeleteMovement,
  availableRealToday,
  formatMoney,
}: BudgetCardViewProps) {
  return (
    <section className="budget-goals-panel" aria-label="Presupuesto por tarjetas">
      <header className="budget-goals-header">
        <div>
          <span>Disponible real hoy</span>
          <strong>{formatMoney(availableRealToday)}</strong>
        </div>
        <button type="button" onClick={openNewLineModal} disabled={Boolean(budget.is_closed)}>
          Nueva línea
        </button>
      </header>

      <div className="budget-goal-grid">
        {budget.sections.flatMap((section) =>
          section.items.map((item, index) => (
            <BudgetLineCard
              key={item.id}
              section={section}
              item={item}
              index={index}
              month={month}
              year={year}
              isBudgetClosed={Boolean(budget.is_closed)}
              compact
              setDeleteTarget={setDeleteTarget}
              handleRegisterMovement={handleRegisterMovement}
              handleDeleteMovement={handleDeleteMovement}
            />
          ))
        )}
      </div>
    </section>
  );
}
