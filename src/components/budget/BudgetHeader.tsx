import type { ChangeEvent, FormEvent, RefObject } from "react";
import type { MonthlyBudget } from "../../types/budget.types";
import TablerIcon from "../TablerIcon";

const MONTHS = [
  "Enero",
  "Febrero",
  "Marzo",
  "Abril",
  "Mayo",
  "Junio",
  "Julio",
  "Agosto",
  "Setiembre",
  "Octubre",
  "Noviembre",
  "Diciembre",
];

type BudgetHeaderProps = {
  budget: MonthlyBudget | null;
  visibleBudgetTitle: string;
  budgetTitle: string;
  setBudgetTitle: (title: string) => void;
  isTitleEditing: boolean;
  setIsTitleEditing: (editing: boolean) => void;
  isTitleSaving: boolean;
  handleTitleSave: (e: FormEvent<HTMLFormElement>) => void;
  titleInputRef: RefObject<HTMLInputElement | null>;
  month: number;
  year: number;
  isLoading: boolean;
  handlePeriodMove: (offset: number) => void;
  handleMonthChange: (e: ChangeEvent<HTMLSelectElement>) => void;
  handleYearChange: (e: ChangeEvent<HTMLInputElement>) => void;
};

export default function BudgetHeader({
  budget,
  visibleBudgetTitle,
  budgetTitle,
  setBudgetTitle,
  isTitleEditing,
  setIsTitleEditing,
  isTitleSaving,
  handleTitleSave,
  titleInputRef,
  month,
  year,
  isLoading,
  handlePeriodMove,
  handleMonthChange,
  handleYearChange,
}: BudgetHeaderProps) {
  return (
    <section className="budget-header" aria-labelledby="budget-title">
      <div className="budget-title-block">
        <p className="eyebrow">Presupuesto mensual</p>
        <form className="budget-inline-title" onSubmit={handleTitleSave}>
          {isTitleEditing ? (
            <input
              ref={titleInputRef}
              id="budget-title"
              className="budget-title-input"
              value={budgetTitle}
              onChange={(event) => setBudgetTitle(event.target.value)}
              onKeyDown={(event) => {
                if (event.key !== "Escape") return;
                setBudgetTitle(budget?.title ?? "");
                setIsTitleEditing(false);
              }}
              disabled={isTitleSaving}
              aria-label="Título del presupuesto"
            />
          ) : (
            <>
              <h1 id="budget-title">{visibleBudgetTitle}</h1>
              <button
                type="button"
                className="budget-title-edit"
                onClick={() => {
                  setBudgetTitle(visibleBudgetTitle);
                  setIsTitleEditing(true);
                }}
                disabled={!budget || isLoading || Boolean(budget?.is_closed)}
                aria-label="Editar título del presupuesto"
                title="Editar título"
              >
                <TablerIcon name="pencil" size={18} />
              </button>
            </>
          )}
          {isTitleSaving ? <span className="budget-title-saving">Guardando...</span> : null}
        </form>
        <p className="page-copy">
          {budget
            ? `${budget.month_name} ${budget.year}`
            : `${MONTHS[month - 1]} ${year}`}
        </p>
        {budget ? (
          <span className={`budget-lifecycle ${budget.lifecycle_status}`}>
            {budget.is_closed ? "Cerrado" : budget.lifecycle_status === "reopened" ? "Reabierto" : "Abierto"}
          </span>
        ) : null}
      </div>

      <div className="period-control" aria-label="Periodo del presupuesto">
        <button type="button" onClick={() => handlePeriodMove(-1)}>
          <TablerIcon name="chevron-left" />
        </button>
        <select value={month} onChange={handleMonthChange} aria-label="Mes">
          {MONTHS.map((label, index) => (
            <option key={label} value={index + 1}>
              {label}
            </option>
          ))}
        </select>
        <input
          type="number"
          min="2000"
          max="2100"
          value={year}
          onChange={handleYearChange}
          aria-label="Año"
        />
        <button type="button" onClick={() => handlePeriodMove(1)}>
          <TablerIcon name="chevron-right" />
        </button>
      </div>
    </section>
  );
}
