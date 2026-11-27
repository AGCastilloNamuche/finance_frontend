import { type FormEvent, useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import BudgetAnnualView from "../components/budget/BudgetAnnualView";
import TablerIcon from "../components/TablerIcon";
import { useToast } from "../components/Toast/useToast";
import type { AnnualBudget, BudgetSection, MonthlyBudget as MonthlyBudgetData } from "../types/budget.types";
import { getApiErrorMessage } from "../utils/api";
import { getAnnualBudget, getMonthlyBudget, saveMonthlyBudget } from "../utils/budgetApi";

const monthNames = [
  "Enero", "Febrero", "Marzo", "Abril", "Mayo", "Junio",
  "Julio", "Agosto", "Septiembre", "Octubre", "Noviembre", "Diciembre",
];

const money = new Intl.NumberFormat("es-PE", {
  style: "currency",
  currency: "PEN",
  maximumFractionDigits: 2,
});

const numberValue = (value: string | number | null | undefined) => Number(value ?? 0) || 0;
const formatMoney = (value: string | number | null | undefined) => money.format(numberValue(value));

type NewLineForm = {
  section: string;
  name: string;
  planned_amount: string;
  due_date: string;
};

function MonthlyBudget() {
  const today = useMemo(() => new Date(), []);
  const [year, setYear] = useState(today.getFullYear());
  const [month, setMonth] = useState(today.getMonth() + 1);
  const [view, setView] = useState<"month" | "annual">("month");
  const [budget, setBudget] = useState<MonthlyBudgetData | null>(null);
  const [annual, setAnnual] = useState<AnnualBudget | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [showNewLine, setShowNewLine] = useState(false);
  const [form, setForm] = useState<NewLineForm>({
    section: "",
    name: "",
    planned_amount: "",
    due_date: "",
  });
  const { show } = useToast();

  const loadMonth = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const next = await getMonthlyBudget(year, month);
      setBudget(next);
      setForm((current) => ({
        ...current,
        section: current.section || next.sections[0]?.id || "",
      }));
    } catch (requestError) {
      setBudget(null);
      setError(getApiErrorMessage(requestError, "No se pudo cargar el presupuesto."));
    } finally {
      setLoading(false);
    }
  }, [month, year]);

  useEffect(() => {
    const timer = window.setTimeout(() => void loadMonth(), 0);
    return () => window.clearTimeout(timer);
  }, [loadMonth]);

  useEffect(() => {
    if (view !== "annual") return;
    void getAnnualBudget(year)
      .then(setAnnual)
      .catch((requestError) => {
        setAnnual(null);
        setError(getApiErrorMessage(requestError, "No se pudo cargar el resumen anual."));
      });
  }, [view, year]);

  const changeMonth = (delta: number) => {
    const target = new Date(year, month - 1 + delta, 1);
    setYear(target.getFullYear());
    setMonth(target.getMonth() + 1);
  };

  const handleCreateLine = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!form.section || !form.name.trim() || numberValue(form.planned_amount) < 0) return;
    setSaving(true);
    try {
      await saveMonthlyBudget({
        year,
        month,
        items: [{
          section: form.section,
          name: form.name.trim(),
          planned_amount: form.planned_amount,
          due_date: form.due_date || null,
        }],
      });
      setForm({
        section: budget?.sections[0]?.id || "",
        name: "",
        planned_amount: "",
        due_date: "",
      });
      setShowNewLine(false);
      await loadMonth();
      show({
        title: "Plan actualizado",
        message: "La línea aparecerá cuando tenga planificación o movimientos conciliados.",
        type: "success",
      });
    } catch (requestError) {
      show({
        title: "No se pudo guardar",
        message: getApiErrorMessage(requestError),
        type: "error",
      });
    } finally {
      setSaving(false);
    }
  };

  const visibleSections = useMemo(
    () => (budget?.sections ?? []).filter((section) => section.items.length > 0),
    [budget],
  );

  const compact = budget?.compact_summary ?? budget?.cash_flow_summary?.compact;

  return (
    <div className="ledger-budget-page">
      <section className="ledger-budget-header">
        <div>
          <p className="eyebrow">Plan mensual conciliado</p>
          <h1>Presupuesto de {monthNames[month - 1]} {year}</h1>
          <p className="page-copy">
            Tú planificas; Rédito calcula lo recibido y pagado desde Cuentas y movimientos.
          </p>
        </div>
        <div className="ledger-budget-actions">
          <button type="button" className="compact-icon-button" onClick={() => changeMonth(-1)} aria-label="Mes anterior">
            <TablerIcon name="chevron-left" />
          </button>
          <button type="button" className="compact-period-button" onClick={() => {
            setYear(today.getFullYear());
            setMonth(today.getMonth() + 1);
          }}>
            Mes actual
          </button>
          <button type="button" className="compact-icon-button" onClick={() => changeMonth(1)} aria-label="Mes siguiente">
            <TablerIcon name="chevron-right" />
          </button>
        </div>
      </section>

      <div className="ledger-budget-tabs" role="tablist" aria-label="Vista de presupuesto">
        <button type="button" className={view === "month" ? "active" : ""} onClick={() => setView("month")}>
          Vista mensual
        </button>
        <button type="button" className={view === "annual" ? "active" : ""} onClick={() => setView("annual")}>
          Vista anual
        </button>
      </div>

      {error ? <div className="budget-alert error">{error}</div> : null}

      {view === "annual" ? (
        <BudgetAnnualView
          isAnnualLoading={loading}
          annualBudget={annual}
          month={month}
          jumpToAnnualMonth={(targetMonth) => {
            setMonth(targetMonth);
            setView("month");
          }}
          formatMoney={formatMoney}
        />
      ) : loading ? (
        <div className="budget-loading"><div className="spinner" /><p>Conciliando tu mes...</p></div>
      ) : budget ? (
        <>
          {compact ? <section className="ledger-budget-summary" aria-label="Resumen del mes">
            <article className="income">
              <span>Ingreso</span>
              <strong>{formatMoney(compact.income.received)}</strong>
              <small>
                Plan {formatMoney(compact.income.planned)} · Por recibir {formatMoney(compact.income.pending)}
              </small>
              <em>Adicional recibido {formatMoney(compact.income.excess)}</em>
            </article>
            <article className="outflow">
              <span>Salidas</span>
              <strong>{formatMoney(compact.outflow.paid)}</strong>
              <small>
                Plan {formatMoney(compact.outflow.planned)} · Pendiente {formatMoney(compact.outflow.pending)}
              </small>
            </article>
            <article className="available">
              <span>Disponible real</span>
              <strong>{formatMoney(compact.available_real)}</strong>
              <small>Saldo conciliado en tus cuentas</small>
            </article>
            <article className="projected">
              <span>Saldo proyectado</span>
              <strong>{formatMoney(compact.projected_end_balance)}</strong>
              <small>Al finalizar el mes</small>
            </article>
          </section> : (
            <div className="budget-alert error">
              El backend no devolvió el resumen conciliado. Recarga el servicio para aplicar la versión financiera nueva.
            </div>
          )}

          {budget.alerts.length ? (
            <section className="ledger-budget-alerts">
              {budget.alerts.slice(0, 3).map((alert, index) => (
                <article key={alert.id ?? `${alert.type}-${index}`}>
                  <TablerIcon name={alert.priority === "CRITICAL" ? "alert-triangle" : "bell"} />
                  <div><strong>{alert.title}</strong><span>{alert.message}</span></div>
                </article>
              ))}
            </section>
          ) : null}

          <section className={`ledger-budget-safety ${budget.debt_advice.data_complete === false ? "incomplete" : ""}`}>
            <div>
              <span>Disponible protegido para decisiones</span>
              <strong>{formatMoney(budget.debt_advice.capacity)}</strong>
              <small>Después de gastos pendientes y reserva mínima.</small>
            </div>
            <div>
              <span>Salidas aún pendientes</span>
              <strong>{formatMoney(budget.debt_advice.pending_outflow)}</strong>
              <small>Obligaciones planificadas que todavía no se han pagado.</small>
            </div>
            {budget.debt_advice.blocked_reason ? (
              <p><TablerIcon name="alert-triangle" /> {budget.debt_advice.blocked_reason}</p>
            ) : budget.debt_advice.recommendation ? (
              <p><TablerIcon name="bulb" /> Puedes evaluar {formatMoney(budget.debt_advice.recommendation.amount)} para {budget.debt_advice.recommendation.debt_name}. Simula antes de pagar.</p>
            ) : (
              <p><TablerIcon name="shield-check" /> Tu presupuesto no recomienda un prepago en este momento.</p>
            )}
          </section>

          <section className="ledger-budget-toolbar">
            <div>
              <strong>Plan del mes</strong>
              <span>Los importes reales no se editan aquí.</span>
            </div>
            <div>
              <Link to="/accounts" className="secondary-action compact-action">
                <TablerIcon name="list-details" /> Ver movimientos
              </Link>
              <button type="button" className="primary-action compact-action" onClick={() => setShowNewLine((current) => !current)}>
                <TablerIcon name={showNewLine ? "x" : "plus"} /> {showNewLine ? "Cerrar" : "Agregar plan"}
              </button>
            </div>
          </section>

          {showNewLine ? (
            <form className="ledger-budget-new-line" onSubmit={handleCreateLine}>
              <label>
                Sección
                <select value={form.section} onChange={(event) => setForm({ ...form, section: event.target.value })}>
                  {budget.sections.map((section) => <option key={section.id} value={section.id}>{section.label}</option>)}
                </select>
              </label>
              <label>
                Concepto
                <input value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} placeholder="Ej. Alquiler" />
              </label>
              <label>
                Plan mensual
                <input type="number" min="0" step="0.01" value={form.planned_amount} onChange={(event) => setForm({ ...form, planned_amount: event.target.value })} placeholder="0.00" />
              </label>
              <label>
                Vence
                <input type="date" value={form.due_date} onChange={(event) => setForm({ ...form, due_date: event.target.value })} />
              </label>
              <button className="primary-action compact-action" type="submit" disabled={saving || !form.name.trim()}>
                {saving ? "Guardando..." : "Guardar plan"}
              </button>
            </form>
          ) : null}

          <section className="ledger-budget-sections">
            {visibleSections.length ? visibleSections.map((section: BudgetSection) => (
              <article className="ledger-budget-section" key={section.id}>
                <header>
                  <div>
                    <span>{section.label}</span>
                    <small>{section.items.length} concepto{section.items.length === 1 ? "" : "s"}</small>
                  </div>
                  <div>
                    <strong>{formatMoney(section.actual_total)}</strong>
                    <small>de {formatMoney(section.planned_total)}</small>
                  </div>
                </header>
                <div className="ledger-budget-lines">
                  {section.items.map((item) => {
                    const progress = item.progress_percent || 0;
                    return (
                      <div className="ledger-budget-line" key={item.id}>
                        <div className="ledger-budget-line-main">
                          <span className="ledger-line-icon"><TablerIcon name={section.is_income ? "arrow-down-left" : "arrow-up-right"} /></span>
                          <div>
                            <strong>{item.name}</strong>
                            <small>
                              {item.movements.length
                                ? `${item.movements.length} movimiento${item.movements.length === 1 ? "" : "s"} conciliado${item.movements.length === 1 ? "" : "s"}`
                                : "Aún sin movimientos"}
                            </small>
                          </div>
                        </div>
                        <div className="ledger-budget-line-value">
                          <strong>{formatMoney(item.actual_amount)}</strong>
                          <small>Plan {formatMoney(item.planned_amount)}</small>
                        </div>
                        <div className="ledger-budget-progress" aria-label={`${progress}% conciliado`}>
                          <span style={{ width: `${progress}%` }} />
                        </div>
                        <span className={`ledger-budget-status ${item.financial_status.toLowerCase()}`}>
                          {numberValue(item.pending_amount) > 0
                            ? `${formatMoney(item.pending_amount)} pendiente`
                            : item.financial_status.replaceAll("_", " ").toLowerCase()}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </article>
            )) : (
              <div className="ledger-budget-empty">
                <TablerIcon name="calendar-dollar" />
                <h2>Tu mes está limpio</h2>
                <p>Agrega una planificación o confirma un movimiento del agente para crear la primera línea.</p>
              </div>
            )}
          </section>

          {budget.debt_advice.recommendation ? (
            <aside className="ledger-budget-debt-link">
              <div>
                <TablerIcon name="bulb" />
                <span>El backend encontró un margen para deuda después de proteger gastos y reserva.</span>
              </div>
              <Link to={`/debts?debt=${budget.debt_advice.recommendation.debt_id}&extra=${budget.debt_advice.recommendation.amount}`}>Simular amortización</Link>
            </aside>
          ) : null}

          <p className="ledger-budget-close-note">
            <TablerIcon name="lock" /> El cierre se ejecuta automáticamente al iniciar el siguiente mes.
          </p>
        </>
      ) : null}
    </div>
  );
}

export default MonthlyBudget;
