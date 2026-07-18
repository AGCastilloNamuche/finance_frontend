import { type CSSProperties, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { getApiErrorMessage } from "../utils/api";
import { getCreditProfile, type CreditProfile as CreditProfileData } from "../utils/financeApi";
import { useToast } from "../components/Toast/useToast";

const currencyFormatter = new Intl.NumberFormat("es-PE", {
  style: "currency",
  currency: "PEN",
});

const formatMoney = (value: string | number | null | undefined) =>
  currencyFormatter.format(Number(value ?? 0) || 0);

function CreditProfile() {
  const [profile, setProfile] = useState<CreditProfileData | null>(null);
  const [loading, setLoading] = useState(true);
  const { show } = useToast();

  useEffect(() => {
    let active = true;
    async function loadProfile() {
      try {
        const data = await getCreditProfile();
        if (active) setProfile(data);
      } catch (error) {
        show({ title: "No se pudo cargar perfil crediticio", message: getApiErrorMessage(error), type: "error" });
      } finally {
        if (active) setLoading(false);
      }
    }
    loadProfile();
    return () => {
      active = false;
    };
  }, [show]);

  if (loading) {
    return <div className="finance-workspace"><div className="inline-empty">Cargando perfil crediticio...</div></div>;
  }

  if (!profile) {
    return <div className="finance-workspace"><div className="inline-empty">No se pudo generar el perfil.</div></div>;
  }

  const scorePercent = Math.max(0, Math.min(100, ((profile.score - 300) / 550) * 100));

  return (
    <div className="finance-workspace">
      <section className="workspace-header">
        <div>
          <p className="eyebrow">Historial crediticio interno</p>
          <h1>Perfil crediticio</h1>
          <p className="page-copy">Indicador educativo basado en tus deudas, puntualidad y utilización registrada.</p>
        </div>
        <Link className="primary-action" to="/debts">Gestionar deudas</Link>
      </section>

      <section className="credit-score-panel">
        <div className="score-ring" style={{ "--score": `${scorePercent}%` } as CSSProperties & Record<"--score", string>}>
          <strong>{profile.score}</strong>
          <span>{profile.score_label}</span>
        </div>
        <div className="credit-metrics-grid">
          <article><span>Deuda activa</span><strong>{formatMoney(profile.metrics.total_balance)}</strong></article>
          <article><span>Utilización estimada</span><strong>{profile.metrics.estimated_utilization_percent}%</strong></article>
          <article><span>Compromiso mensual</span><strong>{formatMoney(profile.metrics.monthly_payment_commitment)}</strong></article>
          <article><span>Deudas vencidas</span><strong>{profile.metrics.overdue_debts}</strong></article>
        </div>
      </section>

      <section className="dashboard-panel">
        <header>
          <div>
            <p className="eyebrow">Recomendaciones</p>
            <h2>Cómo fortalecer tu perfil</h2>
          </div>
        </header>
        <ul className="action-list">
          {profile.recommendations.map((recommendation) => (
            <li key={recommendation}>
              <strong>{recommendation}</strong>
              <span>Basado en la información financiera que registraste.</span>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}

export default CreditProfile;
