import { type FormEvent, useEffect, useMemo, useState } from "react";
import { getApiErrorMessage } from "../utils/api";
import {
  createSavingGoal,
  createSavingGoalContribution,
  getSavingGoals,
  type SavingGoal,
} from "../utils/financeApi";
import { useToast } from "../components/Toast/useToast";

const currencyFormatter = new Intl.NumberFormat("es-PE", {
  style: "currency",
  currency: "PEN",
});

const todayInputValue = () => new Date().toISOString().slice(0, 10);
const parseMoney = (value: string | number | null | undefined) => Number(value ?? 0) || 0;
const formatMoney = (value: string | number | null | undefined) => currencyFormatter.format(parseMoney(value));

function Savings() {
  const [goals, setGoals] = useState<SavingGoal[]>([]);
  const [loading, setLoading] = useState(true);
  const [goalForm, setGoalForm] = useState({
    name: "",
    goal_type: "EMERGENCY" as SavingGoal["goal_type"],
    target_amount: "",
    target_date: "",
    description: "",
  });
  const [contributionForm, setContributionForm] = useState({
    goal: "",
    amount: "",
    date: todayInputValue(),
    description: "",
  });
  const { show } = useToast();

  const totals = useMemo(() => {
    const target = goals.reduce((sum, goal) => sum + parseMoney(goal.target_amount), 0);
    const current = goals.reduce((sum, goal) => sum + parseMoney(goal.current_amount), 0);
    return { target, current, percent: target ? Math.min(100, (current / target) * 100) : 0 };
  }, [goals]);

  const loadGoals = async () => {
    setLoading(true);
    try {
      const data = await getSavingGoals();
      setGoals(data);
      setContributionForm((current) => ({ ...current, goal: current.goal || data[0]?.id || "" }));
    } catch (error) {
      show({ title: "No se pudo cargar metas", message: getApiErrorMessage(error), type: "error" });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadGoals();
  }, []);

  const handleCreateGoal = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!goalForm.name.trim() || parseMoney(goalForm.target_amount) <= 0) return;
    try {
      await createSavingGoal({
        name: goalForm.name.trim(),
        goal_type: goalForm.goal_type,
        target_amount: goalForm.target_amount,
        target_date: goalForm.target_date || null,
        description: goalForm.description || null,
        priority: goalForm.goal_type === "EMERGENCY" ? "high" : "medium",
      });
      setGoalForm({ name: "", goal_type: "PERSONAL", target_amount: "", target_date: "", description: "" });
      show({ title: "Meta creada", message: "Ya puedes registrar aportes.", type: "success" });
      await loadGoals();
    } catch (error) {
      show({ title: "Error al crear meta", message: getApiErrorMessage(error), type: "error" });
    }
  };

  const handleContribution = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!contributionForm.goal || parseMoney(contributionForm.amount) <= 0) return;
    try {
      await createSavingGoalContribution(contributionForm.goal, {
        amount: contributionForm.amount,
        date: contributionForm.date,
        description: contributionForm.description || null,
      });
      setContributionForm((current) => ({ ...current, amount: "", description: "" }));
      show({ title: "Aporte registrado", message: "Tu progreso fue actualizado.", type: "success" });
      await loadGoals();
    } catch (error) {
      show({ title: "Error al registrar aporte", message: getApiErrorMessage(error), type: "error" });
    }
  };

  return (
    <div className="finance-workspace">
      <section className="workspace-header">
        <div>
          <p className="eyebrow">Ahorro inteligente</p>
          <h1>Metas y fondo de emergencia</h1>
          <p className="page-copy">Separa reservas, objetivos personales y ahorro mensual con progreso medible.</p>
        </div>
        <strong>{formatMoney(totals.current)}</strong>
      </section>

      <section className="dashboard-panel savings-overview">
        <div><span>Progreso global</span><strong>{totals.percent.toFixed(1)}%</strong></div>
        <div className="progress-track"><span style={{ width: `${totals.percent}%` }} /></div>
        <small>{formatMoney(totals.current)} de {formatMoney(totals.target)}</small>
      </section>

      <section className="workspace-grid">
        <article className="dashboard-panel wide-panel">
          <header><h2>Metas activas</h2></header>
          {loading ? <div className="inline-empty">Cargando...</div> : goals.length ? (
            <div className="goal-grid">
              {goals.map((goal) => (
                <article className="goal-card" key={goal.id}>
                  <span>{goal.goal_type === "EMERGENCY" ? "Fondo de emergencia" : goal.goal_type === "RESERVE" ? "Reserva" : "Meta"}</span>
                  <h3>{goal.name}</h3>
                  <strong>{formatMoney(goal.current_amount)}</strong>
                  <small>de {formatMoney(goal.target_amount)} · {goal.progress_percent}%</small>
                  <div className="progress-track"><span style={{ width: `${Math.min(100, goal.progress_percent)}%` }} /></div>
                </article>
              ))}
            </div>
          ) : (
            <div className="inline-empty">Crea tu fondo de emergencia para empezar con una base sólida.</div>
          )}
        </article>

        <form className="dashboard-panel form-panel" onSubmit={handleCreateGoal}>
          <header><h2>Nueva meta</h2></header>
          <label>Nombre<input value={goalForm.name} onChange={(event) => setGoalForm({ ...goalForm, name: event.target.value })} placeholder="Ej. Fondo de emergencia" /></label>
          <label>Tipo<select value={goalForm.goal_type} onChange={(event) => setGoalForm({ ...goalForm, goal_type: event.target.value as SavingGoal["goal_type"] })}><option value="EMERGENCY">Fondo de emergencia</option><option value="PERSONAL">Meta personal</option><option value="RESERVE">Reserva mensual</option></select></label>
          <label>Monto objetivo<input type="number" min="0" step="0.01" value={goalForm.target_amount} onChange={(event) => setGoalForm({ ...goalForm, target_amount: event.target.value })} placeholder="0.00" /></label>
          <label>Fecha objetivo<input type="date" value={goalForm.target_date} onChange={(event) => setGoalForm({ ...goalForm, target_date: event.target.value })} /></label>
          <button className="primary-action" type="submit" disabled={!goalForm.name.trim() || parseMoney(goalForm.target_amount) <= 0}>Crear meta</button>
        </form>

        <form className="dashboard-panel form-panel" onSubmit={handleContribution}>
          <header><h2>Registrar aporte</h2></header>
          <label>Meta<select value={contributionForm.goal} onChange={(event) => setContributionForm({ ...contributionForm, goal: event.target.value })}>{goals.map((goal) => <option key={goal.id} value={goal.id}>{goal.name}</option>)}</select></label>
          <label>Monto<input type="number" min="0" step="0.01" value={contributionForm.amount} onChange={(event) => setContributionForm({ ...contributionForm, amount: event.target.value })} placeholder="0.00" /></label>
          <label>Fecha<input type="date" value={contributionForm.date} onChange={(event) => setContributionForm({ ...contributionForm, date: event.target.value })} /></label>
          <label>Detalle<input value={contributionForm.description} onChange={(event) => setContributionForm({ ...contributionForm, description: event.target.value })} placeholder="Opcional" /></label>
          <button
            className="primary-action"
            type="submit"
            disabled={!contributionForm.goal || parseMoney(contributionForm.amount) <= 0}
          >
            Guardar aporte
          </button>
        </form>
      </section>
    </div>
  );
}

export default Savings;
