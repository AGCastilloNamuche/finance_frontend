import type {
  BudgetLineItem,
  BudgetSection,
  BudgetSectionSummary,
  EditableItemField,
  MonthlyBudget,
} from "../../types/budget.types";
import BudgetSectionSidebar from "./BudgetSectionSidebar";
import BudgetLineTable from "./BudgetLineTable";

type BudgetListViewProps = {
  budget: MonthlyBudget;
  sectionsSummary: BudgetSectionSummary[];
  selectedSectionKey: string;
  setSelectedSectionKey: (key: string) => void;
  selectedSection: BudgetSection | null;
  itemDrafts: Record<string, { name?: string; planned_amount?: string; actual_amount?: string; due_date?: string }>;
  isBudgetClosed: boolean;
  handleDraftChange: (itemId: string, field: "name" | "planned_amount" | "actual_amount" | "due_date", value: string) => void;
  handleListItemBlur: (item: BudgetLineItem, field: EditableItemField) => void;
  handleItemManagementChange: (item: BudgetLineItem, changes: Partial<BudgetLineItem>) => void;
  handleRegisterMovement: (section: BudgetSection, item: BudgetLineItem) => void;
  formatMoney: (val: string | number | null | undefined) => string;
};

export default function BudgetListView({
  budget,
  sectionsSummary,
  selectedSectionKey,
  setSelectedSectionKey,
  selectedSection,
  itemDrafts,
  isBudgetClosed,
  handleDraftChange,
  handleListItemBlur,
  handleItemManagementChange,
  handleRegisterMovement,
  formatMoney,
}: BudgetListViewProps) {
  return (
    <section className="budget-list-view" aria-label="Lista de presupuesto">
      <BudgetSectionSidebar
        sections={budget.sections}
        sectionsSummary={sectionsSummary}
        selectedSectionKey={selectedSectionKey}
        setSelectedSectionKey={setSelectedSectionKey}
        formatMoney={formatMoney}
      />
      <BudgetLineTable
        selectedSection={selectedSection}
        itemDrafts={itemDrafts}
        isBudgetClosed={isBudgetClosed}
        handleDraftChange={handleDraftChange}
        handleListItemBlur={handleListItemBlur}
        handleItemManagementChange={handleItemManagementChange}
        handleRegisterMovement={handleRegisterMovement}
        formatMoney={formatMoney}
      />
    </section>
  );
}
