import TablerIcon from "../TablerIcon";
import type { MonthlyBudget } from "../../types/budget.types";

type BudgetView = "board" | "annual";

type BudgetTabsProps = {
  view: BudgetView;
  setView: (view: BudgetView) => void;
  budget: MonthlyBudget | null;
  isLoading: boolean;
  openReplicateModal: () => void;
  handleReopenBudget: () => void;
};

export default function BudgetTabs({
  view,
  setView,
  budget,
  isLoading,
  openReplicateModal,
  handleReopenBudget,
}: BudgetTabsProps) {
  return (
    <section className="budget-commandbar" aria-label="Menú de presupuesto">
      <div className="budget-view-tabs" role="tablist" aria-label="Vista">
        <button
          type="button"
          className={view === "board" ? "active" : ""}
          onClick={() => setView("board")}
        >
          Tarjetas
        </button>
        <button
          type="button"
          className={view === "annual" ? "active" : ""}
          onClick={() => setView("annual")}
        >
          Anual
        </button>
      </div>
      <button
        type="button"
        className="budget-replicate-btn"
        onClick={openReplicateModal}
        disabled={!budget || isLoading}
      >
        <TablerIcon name="copy" size={18} />
        Replicar presupuesto
      </button>
      {budget && view !== "annual" && budget.is_closed ? (
          <button type="button" className="budget-cycle-btn" onClick={handleReopenBudget}>
            Reabrir mes
          </button>
      ) : null}
    </section>
  );
}
