import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import TablerIcon from "../components/TablerIcon";
import { useToast } from "../components/Toast/useToast";
import {
  getFinancialDashboard,
  type FinancialDashboard,
  type WalletTransaction,
} from "../utils/financeApi";

const currencyFormatter = new Intl.NumberFormat("es-PE", {
  style: "currency",
  currency: "PEN",
});

const dateFormatter = new Intl.DateTimeFormat("es-PE", {
  day: "2-digit",
  month: "short",
});

const parseMoney = (value: string | number | null | undefined) => {
  const amount = Number(value ?? 0);
  return Number.isFinite(amount) ? amount : 0;
};

const formatMoney = (value: string | number | null | undefined) =>
  currencyFormatter.format(parseMoney(value));

const formatDate = (value: string | null | undefined) => {
  if (!value) return "Sin fecha";
  return dateFormatter.format(new Date(`${value}T00:00:00`));
};

const getTransactionSign = (transaction: WalletTransaction) => {
  if (transaction.flow_direction === "income" || transaction.flow_direction === "transfer_in") return "+";
  return "-";
};

function Home() {
  const [dashboard, setDashboard] = useState<FinancialDashboard | null>(null);
  const [loading, setLoading] = useState(true);
  const { show } = useToast();

  useEffect(() => {
    let active = true;

    async function loadDashboard() {
      try {
        const data = await getFinancialDashboard();
        if (active) setDashboard(data);
      } catch {
        if (active) {
          show({
            title: "Error de conexión",
            message: "No se pudo cargar tu tablero financiero.",
            type: "error",
            duration: 5000,
          });
        }
      } finally {
        if (active) setLoading(false);
      }
    }

    loadDashboard();
    return () => {
      active = false;
    };
  }, [show]);

  if (loading) {
    return (
      <div className="finance-dashboard loading-state">
        <div className="spinner" />
        <p>Cargando tablero financiero...</p>
      </div>
    );
  }

  if (!dashboard) {
    return (
      <div className="finance-dashboard empty-state">
        <TablerIcon name="wallet" />
        <h1>Tu tablero todavía no está listo</h1>
        <p>Configura una cuenta para comenzar a conciliar tus movimientos.</p>
        <Link className="primary-action" to="/accounts">Ir a Cuentas</Link>
      </div>
    );
  }

  const summaryCards = [
    {
      label: "Patrimonio neto",
      value: formatMoney(dashboard.net_worth),
      helper: "Cuentas + inversión - deudas",
      icon: "wallet" as const,
    },
    {
      label: "Dinero disponible",
      value: formatMoney(dashboard.accounts_balance),
      helper: dashboard.has_unconverted_currencies ? "Liquidez en PEN; otras monedas separadas" : "Saldo conciliado en cuentas",
      icon: "cash" as const,
    },
    {
      label: "Flujo del mes",
      value: formatMoney(dashboard.monthly.net_income_real),
      helper: `${formatMoney(dashboard.monthly.income_real)} recibido`,
      icon: "arrows-exchange" as const,
    },
    {
      label: "Deuda activa",
      value: formatMoney(dashboard.total_debt),
      helper: `${dashboard.debt_health?.overdue_installments ?? dashboard.credit.critical_debts} cuotas vencidas`,
      icon: "credit-card" as const,
    },
  ];
  const intelligence = dashboard.financial_intelligence;

  return (
    <div className="finance-dashboard">
      <section className={`dashboard-hero ${dashboard.health?.tone ?? "neutral"}`} aria-labelledby="home-title">
        <div>
          <p className="eyebrow">Panel principal</p>
          <h1 id="home-title">Tu sistema financiero</h1>
          <p className="page-copy">
            {dashboard.health?.message ?? "Controla liquidez, deudas, metas e inversión desde una sola vista."}
          </p>
        </div>
        <div className="dashboard-hero-actions">
          <Link to="/budget/monthly" className="secondary-action">Ver planificación</Link>
          <Link to="/accounts" className="primary-action">Registrar movimiento</Link>
        </div>
      </section>

      {dashboard.data_quality && !dashboard.data_quality.is_complete ? (
        <section className="dashboard-data-quality">
          <TablerIcon name="alert-triangle" />
          <div><strong>Hay datos que todavía no están confirmados</strong><p>{dashboard.data_quality.message} Los indicadores pueden cambiar después de revisarlos.</p></div>
          <Link to="/movement-reviews">Revisar ahora</Link>
        </section>
      ) : null}

      <section className="finance-summary-grid" aria-label="Indicadores financieros">
        {summaryCards.map((card) => (
          <article className="finance-summary-card" key={card.label}>
            <span className="finance-card-icon"><TablerIcon name={card.icon} /></span>
            <div>
              <span>{card.label}</span>
              <strong>{card.value}</strong>
              <small>{card.helper}</small>
            </div>
          </article>
        ))}
      </section>

      {intelligence ? (
        <section className={`financial-intelligence-panel ${intelligence.projection.status ?? "neutral"}`} aria-labelledby="financial-analysis-title">
          <header>
            <div>
              <p className="eyebrow">Análisis financiero del mes</p>
              <h2 id="financial-analysis-title">{intelligence.summary.headline}</h2>
              <p>{intelligence.summary.detail}</p>
            </div>
            <span className="analysis-method">
              <TablerIcon name="chart-pie" /> Calculado por Rédito
            </span>
          </header>

          <div className="intelligence-metrics">
            <article>
              <span>Cierre estimado</span>
              <strong>{formatMoney(intelligence.projection.projected_closing_balance)}</strong>
              <small>Con el ritmo y compromisos conocidos</small>
            </article>
            <article>
              <span>Pagos próximos conocidos</span>
              <strong>{formatMoney(intelligence.projection.upcoming_known)}</strong>
              <small>{intelligence.upcoming_payments.length} en los próximos 30 días</small>
            </article>
            <article>
              <span>Cobros recurrentes</span>
              <strong>{intelligence.subscriptions.length}</strong>
              <small>Detectados por frecuencia y monto</small>
            </article>
            <article>
              <span>Revisiones pendientes</span>
              <strong>{intelligence.possible_duplicates.length + intelligence.anomalies.length}</strong>
              <small>Duplicados posibles y gastos anormales</small>
            </article>
          </div>

          <div className="intelligence-detail-grid">
            <div>
              <h3>Qué conviene revisar</h3>
              <ul className="analysis-list">
                {intelligence.recommendations.slice(0, 4).map((recommendation, index) => (
                  <li key={`${recommendation.type}-${index}`} data-priority={recommendation.priority}>
                    <strong>{recommendation.title}</strong>
                    <span>{recommendation.message}</span>
                  </li>
                ))}
              </ul>
            </div>
            <div>
              <h3>Próximos compromisos</h3>
              {intelligence.upcoming_payments.length ? (
                <ul className="analysis-list compact">
                  {intelligence.upcoming_payments.slice(0, 4).map((payment, index) => (
                    <li key={`${payment.source}-${payment.date}-${index}`}>
                      <div><strong>{payment.name}</strong><span>{formatDate(payment.date)} · {payment.category}</span></div>
                      <b>{formatMoney(payment.amount)}</b>
                    </li>
                  ))}
                </ul>
              ) : <p className="inline-empty">No hay pagos conocidos para los próximos 30 días.</p>}
            </div>
          </div>

          <footer>
            <span><TablerIcon name="shield-check" /> {intelligence.method.notice ?? "Cálculo auditable del backend."}</span>
            <nav aria-label="Abrir módulos relacionados">
              <Link to="/accounts">Cuentas</Link>
              <Link to="/budget/monthly">Presupuesto</Link>
              <Link to="/debts">Deudas</Link>
              <Link to="/savings">Metas</Link>
            </nav>
          </footer>
        </section>
      ) : null}

      <section className="dashboard-grid">
        <article className="dashboard-panel">
          <header>
            <div>
              <p className="eyebrow">Flujo mensual</p>
              <h2>Ingresos y salidas</h2>
            </div>
            <Link to="/budget/monthly">Ver presupuesto</Link>
          </header>
          <div className="metric-list">
            <div><span>Ingreso real</span><strong>{formatMoney(dashboard.monthly.income_real)}</strong></div>
            <div><span>Salida real</span><strong>{formatMoney(dashboard.monthly.outflow_real)}</strong></div>
            <div><span>Neto financiero</span><strong>{formatMoney(dashboard.monthly.net_income_real)}</strong></div>
          </div>
        </article>

        <article className="dashboard-panel">
          <header>
            <div>
              <p className="eyebrow">Metas</p>
              <h2>Ahorro planificado</h2>
            </div>
            <Link to="/savings">Abrir metas</Link>
          </header>
          <div className="progress-block">
            <div>
              <strong>{formatMoney(dashboard.saving_goals.current_amount)}</strong>
              <span>de {formatMoney(dashboard.saving_goals.target_amount)}</span>
            </div>
            <div className="progress-track">
              <span style={{ width: `${dashboard.saving_goals.progress_percent}%` }} />
            </div>
          </div>
        </article>

        <article className="dashboard-panel" id="health">
          <header>
            <div>
              <p className="eyebrow">Indicadores verificables</p>
              <h2>Salud de tus deudas</h2>
            </div>
            <Link to="/debts#health">Ver deudas</Link>
          </header>
          <div className="metric-list">
            <div><span>Pagos puntuales</span><strong>{dashboard.debt_health?.on_time_payments ?? 0}</strong></div>
            <div><span>Carga / ingreso</span><strong>{dashboard.debt_health?.debt_burden_percent ?? 0}%</strong></div>
            <div><span>Cobertura</span><strong>{dashboard.debt_health?.coverage_months ?? 0} meses</strong></div>
          </div>
        </article>

        <article className="dashboard-panel">
          <header>
            <div>
              <p className="eyebrow">Agente financiero</p>
              <h2>Pendientes de revisión</h2>
            </div>
            <Link to="/movement-reviews">Revisar movimientos</Link>
          </header>
          <div className="metric-list">
            <div><span>Candidatos</span><strong>{dashboard.agent_review?.pending_candidates ?? 0}</strong></div>
            <div><span>Sin categoría</span><strong>{dashboard.agent_review?.uncategorized_movements ?? 0}</strong></div>
            <div><span>Cuentas sin asociar</span><strong>{dashboard.agent_review?.unmapped_accounts ?? 0}</strong></div>
          </div>
        </article>

        <article className="dashboard-panel">
          <header>
            <div>
              <p className="eyebrow">Siguientes acciones</p>
              <h2>Prioridades</h2>
            </div>
          </header>
          {dashboard.next_actions.length ? (
            <ul className="action-list">
              {dashboard.next_actions.map((action, index) => (
                <li key={`${action.type}-${index}`}>
                  <strong>{action.title}</strong>
                  <span>{action.message}</span>
                </li>
              ))}
            </ul>
          ) : (
            <div className="inline-empty">No hay alertas críticas por ahora.</div>
          )}
        </article>

        <article className="dashboard-panel">
          <header>
            <div>
              <p className="eyebrow">Actividad reciente</p>
              <h2>Últimos movimientos</h2>
            </div>
            <Link to="/accounts">Ver ledger</Link>
          </header>
          {dashboard.recent_transactions.length ? (
            <ul className="transaction-list">
              {dashboard.recent_transactions.map((transaction) => (
                <li key={transaction.id}>
                  <div>
                    <strong>{transaction.category_name}</strong>
                    <span>{transaction.account_name} · {formatDate(transaction.date)}</span>
                  </div>
                  <b>{getTransactionSign(transaction)}{formatMoney(transaction.amount)}</b>
                </li>
              ))}
            </ul>
          ) : (
            <div className="inline-empty">
              Registra tu primer movimiento para activar el historial.
            </div>
          )}
        </article>
      </section>
    </div>
  );
}

export default Home;
