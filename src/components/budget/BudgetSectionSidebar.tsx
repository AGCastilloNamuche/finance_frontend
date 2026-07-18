import type { BudgetSection, BudgetSectionSummary } from "../../types/budget.types";

type BudgetSectionSidebarProps = {
  sections: BudgetSection[];
  sectionsSummary: BudgetSectionSummary[];
  selectedSectionKey: string;
  setSelectedSectionKey: (key: string) => void;
  formatMoney: (val: string | number | null | undefined) => string;
};

export default function BudgetSectionSidebar({
  sections,
  sectionsSummary,
  selectedSectionKey,
  setSelectedSectionKey,
  formatMoney,
}: BudgetSectionSidebarProps) {
  return (
    <div className="budget-section-rail" role="tablist" aria-label="Secciones">
      {sections.map((section) => (
        (() => {
          const summary =
            sectionsSummary.find((item) => item.section === section.label) ?? null;
          return (
            <button
              type="button"
              key={section.key}
              className={`section-${section.key}${section.key === selectedSectionKey ? " active" : ""}`}
              onClick={() => setSelectedSectionKey(section.key)}
            >
              <span>{section.label}</span>
              <strong>{formatMoney(summary?.planned_amount ?? section.planned_total)}</strong>
              <small>Real {formatMoney(summary?.actual_amount ?? section.actual_total)}</small>
            </button>
          );
        })()
      ))}
    </div>
  );
}
