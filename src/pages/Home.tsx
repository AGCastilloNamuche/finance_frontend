import { useEffect, useState } from "react";
import api from "../utils/api";

const summaryCards = [
  { label: "Balance total", value: "$24,850", accent: "positive" },
  { label: "Gastos del mes", value: "$3,120", accent: "warning" },
  { label: "Ahorro proyectado", value: "$1,480", accent: "calm" },
];

type profile = {
  address?: string;
  created_at: string;
  email: string;
  first_name: string;
  id: string;
  last_name: string;
  phone?: string;
};

function Home() {
  const [profile, setProfile] = useState<profile | null>(null);
  const getData = async (): Promise<void> => {
    const { data } = await api.get<profile>("/api/profile/");
    setProfile(data);
  };

  useEffect(() => {
    getData();
  }, []);
  return (
    <div className="home-page">
      <section className="home-hero" aria-labelledby="home-title">
        <div>
          <p className="eyebrow">Panel principal</p>
          <h1 id="home-title">Resumen financiero</h1>
          <p className="page-copy">
            Consulta una vista rápida de tu estado financiero y próximos
            movimientos.
            {profile?.first_name ?? ""}
          </p>
        </div>
      </section>

      <section className="summary-grid" aria-label="Indicadores financieros">
        {summaryCards.map((card) => (
          <article className={`summary-card ${card.accent}`} key={card.label}>
            <span>{card.label}</span>
            <strong>{card.value}</strong>
          </article>
        ))}
      </section>

      <section className="activity-panel" aria-labelledby="activity-title">
        <div>
          <p className="eyebrow">Actividad reciente</p>
          <h2 id="activity-title">Últimos movimientos</h2>
        </div>

        <ul className="activity-list">
          <li>
            <span>Depósito de nómina</span>
            <strong>+$2,800</strong>
          </li>
          <li>
            <span>Pago de tarjeta</span>
            <strong>-$640</strong>
          </li>
          <li>
            <span>Aporte a ahorro</span>
            <strong>-$350</strong>
          </li>
        </ul>
      </section>
    </div>
  );
}

export default Home;
