import { useEffect, useMemo, useState } from "react";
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
  const type = transaction.category_type_name?.toLowerCase() ?? "";
  if (type.includes("ingreso")) return "+";
  if (type.includes("egreso") || type.includes("gasto")) return "-";
  return "";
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

  const healthTone = useMemo(() => {
    if (!dashboard) return "neutral";
    if (dashboard.monthly.available_real < 0 || dashboard.credit.critical_debts > 0) return "risk";
    if (dashboard.saving_goals.progress_percent >= 80 && dashboard.portfolio.positions_count > 0) return "strong";
    return "steady";
  }, [dashboard]);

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
        <p>Configura una cuenta, registra movimientos o crea tu presupuesto mensual.</p>
        <Link className="primary-action" to="/budget/monthly">Ir al presupuesto</Link>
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
      label: "Disponible real",
      value: formatMoney(dashboard.monthly.available_real),
      helper: "Flujo del mes actual",
      icon: "cash" as const,
    },
    {
      label: "Portafolio",
      value: formatMoney(dashboard.portfolio.market_value),
      helper: `${dashboard.portfolio.gain_loss_percent}% total`,
      icon: "trending-up" as const,
    },
    {
      label: "Deuda activa",
      value: formatMoney(dashboard.total_debt),
      helper: `${dashboard.credit.critical_debts} alertas críticas`,
      icon: "credit-card" as const,
    },
  ];

  return (
    <div className="finance-dashboard">
      <section className={`dashboard-hero ${healthTone}`} aria-labelledby="home-title">
        <div>
          <p className="eyebrow">Panel principal</p>
          <h1 id="home-title">Tu sistema financiero</h1>
          <p className="page-copy">
            Controla liquidez, deudas, metas e inversión desde una sola vista.
          </p>
        </div>
        <div className="dashboard-hero-actions">
          <Link to="/accounts" className="secondary-action">Agregar cuenta</Link>
          <Link to="/budget/monthly" className="primary-action">Registrar movimiento</Link>
        </div>
      </section>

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
              <span style={{ width: `${Math.min(100, dashboard.saving_goals.progress_percent)}%` }} />
            </div>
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
