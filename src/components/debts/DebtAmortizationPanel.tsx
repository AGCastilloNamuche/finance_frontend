import { useEffect, useState } from "react";
import {
  getApiErrorMessage,
  simulateDebtAmortization,
  type Debt,
  type DebtAmortizationSimulation,
  type DebtSimulationStrategy,
} from "../../utils/api";

type Props = {
  debt: Debt;
  initialExtra?: string;
};

const money = (value: string | number, currency = "PEN") =>
  new Intl.NumberFormat("es-PE", { style: "currency", currency }).format(Number(value || 0));

const dateLabel = (value: string | null) =>
  value
    ? new Intl.DateTimeFormat("es-PE", { day: "2-digit", month: "short", year: "numeric" }).format(
        new Date(`${value}T00:00:00`),
      )
    : "Por confirmar";

export default function DebtAmortizationPanel({ debt, initialExtra = "" }: Props) {
  const [strategy, setStrategy] = useState<DebtSimulationStrategy>("same-payment");
  const [monthlyExtra, setMonthlyExtra] = useState("");
  const [oneTimeExtra, setOneTimeExtra] = useState(initialExtra);
  const [oneTimePeriod, setOneTimePeriod] = useState(1);
  const [customPayment, setCustomPayment] = useState("");
  const [simulation, setSimulation] = useState<DebtAmortizationSimulation | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    const timer = window.setTimeout(() => setOneTimeExtra(initialExtra), 0);
    return () => window.clearTimeout(timer);
  }, [debt.id, initialExtra]);

  useEffect(() => {
    let active = true;
    const timer = window.setTimeout(async () => {
      setLoading(true);
      setError("");
      try {
        const result = await simulateDebtAmortization(debt.id, {
          strategy,
          monthly_extra: monthlyExtra || 0,
          one_time_extra: oneTimeExtra || 0,
          one_time_period: oneTimePeriod,
          custom_payment: customPayment || 0,
        });
        if (active) setSimulation(result);
      } catch (requestError) {
        if (active) setError(getApiErrorMessage(requestError, "No pudimos calcular este escenario."));
      } finally {
        if (active) setLoading(false);
      }
    }, 250);
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [customPayment, debt.id, debt.updated_at, monthlyExtra, oneTimeExtra, oneTimePeriod, strategy]);

  return (
    <div className="amortization-calculator debt-simulation-v2">
      <header className="amortization-header">
        <div>
          <span className="eyebrow">Simulación calculada por Rédito</span>
          <h3>¿Qué quieres lograr con tu deuda?</h3>
          <p>Compara el cronograma actual antes de solicitar un prepago al banco.</p>
        </div>
      </header>

      <div className="amortization-strategy">
        <button type="button" className={strategy === "same-payment" ? "active" : ""} onClick={() => setStrategy("same-payment")}>
          <strong>Pagar menos intereses</strong><span>Mantiene la cuota y reduce plazo</span>
        </button>
        <button type="button" className={strategy === "reduce-payment" ? "active" : ""} onClick={() => setStrategy("reduce-payment")}>
          <strong>Bajar mi cuota</strong><span>Mantiene el plazo estimado</span>
        </button>
        <button type="button" className={strategy === "custom-payment" ? "active" : ""} onClick={() => setStrategy("custom-payment")}>
          <strong>Probar otra cuota</strong><span>Define cuánto pagarías al mes</span>
        </button>
        <button type="button" className={strategy === "cancel-total" ? "active danger" : "danger"} onClick={() => setStrategy("cancel-total")}>
          <strong>Cancelar hoy</strong><span>{debt.financial_summary.payoff_breakdown.source.startsWith("bank_quote") ? "Usa como base el monto informado por el banco" : "Compara con la liquidación estimada"}</span>
        </button>
      </div>

      {strategy !== "cancel-total" ? (
        <div className="amortization-inputs simulation-inputs-v2">
          {strategy !== "custom-payment" ? (
            <label>Abono extra cada mes<input type="number" min="0" step="0.01" value={monthlyExtra} onChange={(event) => setMonthlyExtra(event.target.value)} placeholder="0.00" /></label>
          ) : (
            <label>Cuota mensual que podrías pagar<input type="number" min="0" step="0.01" value={customPayment} onChange={(event) => setCustomPayment(event.target.value)} placeholder="0.00" /></label>
          )}
          <label>Abono único<input type="number" min="0" step="0.01" value={oneTimeExtra} onChange={(event) => setOneTimeExtra(event.target.value)} placeholder="0.00" /></label>
          <label>Aplicarlo en la cuota<select value={oneTimePeriod} onChange={(event) => setOneTimePeriod(Number(event.target.value))}>
            {Array.from({ length: simulation?.current.months || 1 }, (_, index) => (
              <option key={index + 1} value={index + 1}>Cuota pendiente {index + 1}</option>
            ))}
          </select></label>
          <div className="amortization-quick-actions form-span-2">
            <span>Probar rápido</span>
            {[100, 300, 500, 1000].map((amount) => <button key={amount} type="button" onClick={() => { setStrategy("same-payment"); setOneTimeExtra(String(amount)); }}>{money(amount)}</button>)}
          </div>
        </div>
      ) : null}

      {loading ? <div className="debt-empty-state"><p>Calculando el escenario…</p></div> : null}
      {error ? <div className="amortization-warning">{error}</div> : null}

      {simulation && !loading ? (
        <>
          {!simulation.liquidity.data_complete ? (
            <div className="budget-simulation-origin warning">
              <strong>Resultado orientativo</strong>
              <span>{simulation.liquidity.message} Tienes {simulation.liquidity.pending_candidates} movimientos por revisar.</span>
            </div>
          ) : null}

          {strategy === "cancel-total" && simulation.selected.payoff_source?.startsWith("bank_quote") ? (
            <div className="budget-simulation-origin">
              <strong>{simulation.selected.payoff_source === "bank_quote" ? "Monto oficial del banco" : "Monto proyectado desde la cotización del banco"}</strong>
              <span>Cotización registrada para el {dateLabel(simulation.selected.payoff_quote_date ?? null)}. Confirma el importe actualizado antes de pagar.</span>
            </div>
          ) : null}

          <section className="simulation-outcome">
            <div>
              <span>Resultado seleccionado</span>
              <h4>{simulation.selected.label}</h4>
              <p>{simulation.recommendation}</p>
            </div>
            <strong>{money(simulation.selected.interest_savings, simulation.currency)} de interés ahorrado</strong>
          </section>

          <div className="amortization-summary-grid">
            <article><span>Total pendiente actual</span><strong>{money(simulation.current.total_to_pay, simulation.currency)}</strong></article>
            <article><span>{simulation.selected.payoff_source?.startsWith("bank_quote") ? "Monto de cancelación" : "Total con este escenario"}</span><strong>{money(simulation.selected.total_to_pay, simulation.currency)}</strong></article>
            <article className="success"><span>Meses ahorrados</span><strong>{simulation.selected.months_saved}</strong></article>
            <article><span>Nueva fecha final</span><strong>{dateLabel(simulation.selected.projected_end_date)}</strong></article>
            <article><span>Cuota estimada</span><strong>{money(simulation.selected.monthly_payment, simulation.currency)}</strong></article>
            <article><span>{simulation.selected.payoff_source?.startsWith("bank_quote") ? "Interés desde la cotización" : "Interés pendiente"}</span><strong>{money(simulation.selected.total_interest, simulation.currency)}</strong></article>
          </div>

          <section className={`amortization-liquidity-card ${simulation.liquidity.status}`}>
            <div><span>Dinero disponible</span><strong>{money(simulation.liquidity.available, simulation.currency)}</strong></div>
            <div><span>Cuotas próximas</span><strong>{money(simulation.liquidity.committed_30d, simulation.currency)}</strong></div>
            <div><span>Reserva protegida</span><strong>{money(simulation.liquidity.minimum_reserve, simulation.currency)}</strong></div>
            <div><span>Abono seguro máximo</span><strong>{money(simulation.liquidity.safe_to_use, simulation.currency)}</strong></div>
            <p>{simulation.liquidity.message}</p>
          </section>

          <section className="amortization-comparison">
            <header><div><h4>Comparación verificable</h4><p>Todos los resultados provienen del backend y usan el mismo cronograma.</p></div></header>
            <div className="amortization-schedule-table-wrap"><table className="amortization-schedule-table"><thead><tr><th>Escenario</th><th>Total</th><th>Interés</th><th>Ahorro</th><th>Plazo</th></tr></thead><tbody>
              {simulation.scenarios.map((scenario) => <tr key={scenario.key} className={scenario.key === simulation.selected_strategy ? "selected-row" : ""}>
                <td><strong>{scenario.label}</strong></td><td>{scenario.available === false ? "Ingresa una cuota" : money(scenario.total_to_pay, simulation.currency)}</td><td>{scenario.available === false ? "—" : money(scenario.total_interest, simulation.currency)}</td><td>{scenario.available === false ? "—" : money(scenario.interest_savings, simulation.currency)}</td><td>{scenario.key === "cancel-total" ? "Hoy" : `${scenario.months} meses`}</td>
              </tr>)}
            </tbody></table></div>
          </section>

          {simulation.selected.schedule.length ? (
            <details className="simulation-schedule-details"><summary>Ver nuevo cronograma ({simulation.selected.schedule.length} cuotas)</summary>
              <div className="amortization-schedule-table-wrap"><table className="amortization-schedule-table"><thead><tr><th>Fecha</th><th>Cuota</th><th>Capital</th><th>Interés</th><th>Extra</th><th>Saldo</th></tr></thead><tbody>
                {simulation.selected.schedule.map((row) => <tr key={`${row.installment_number}-${row.due_date}`}><td>{dateLabel(row.due_date)}</td><td>{money(row.payment, simulation.currency)}</td><td>{money(row.principal, simulation.currency)}</td><td>{money(row.interest, simulation.currency)}</td><td>{money(row.extra, simulation.currency)}</td><td>{money(row.ending_balance, simulation.currency)}</td></tr>)}
              </tbody></table></div>
            </details>
          ) : null}

          <div className="amortization-info-note"><strong>Antes de pagar</strong><p>{simulation.assumptions.message}</p></div>
        </>
      ) : null}
    </div>
  );
}
