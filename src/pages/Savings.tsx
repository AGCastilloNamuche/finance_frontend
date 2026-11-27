import { type FormEvent, useCallback, useEffect, useState } from "react";
import { getApiErrorMessage } from "../utils/api";
import {
  createSavingGoal,
  createSavingGoalContribution,
  getAccounts,
  getSavingGoals,
  type Account,
  type SavingGoal,
  type SavingGuidance,
  type SavingSummary,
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
  const [guidance, setGuidance] = useState<SavingGuidance | null>(null);
  const [summary, setSummary] = useState<SavingSummary | null>(null);
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [loading, setLoading] = useState(true);
  const [goalForm, setGoalForm] = useState({
    name: "",
    goal_type: "EMERGENCY" as SavingGoal["goal_type"],
    target_amount: "",
    target_date: "",
    description: "",
    target_account: "",
    monthly_planned_amount: "",
  });
  const [contributionForm, setContributionForm] = useState({
    goal: "",
    amount: "",
    date: todayInputValue(),
    description: "",
    source_account: "",
  });
  const { show } = useToast();

  const loadGoals = useCallback(async () => {
    setLoading(true);
    try {
      const [data, accountData] = await Promise.all([getSavingGoals(), getAccounts()]);
      setGoals(data.goals);
      setGuidance(data.guidance);
      setSummary(data.summary);
      setAccounts(accountData);
      setGoalForm((current) => ({
        ...current,
        target_account: current.target_account || accountData.find((account) => !account.is_provisional)?.id || "",
      }));
      setContributionForm((current) => ({
        ...current,
        goal: current.goal || data.goals[0]?.id || "",
        source_account: current.source_account || accountData.find(
          (account) => !account.is_provisional && account.id !== data.goals[0]?.target_account,
        )?.id || "",
      }));
    } catch (error) {
      show({ title: "No se pudo cargar metas", message: getApiErrorMessage(error), type: "error" });
    } finally {
      setLoading(false);
    }
  }, [show]);

  const selectedGoal = goals.find((goal) => goal.id === contributionForm.goal) ?? null;

  useEffect(() => {
    const timer = window.setTimeout(() => void loadGoals(), 0);
    return () => window.clearTimeout(timer);
  }, [loadGoals]);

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
        target_account: goalForm.target_account || null,
        monthly_planned_amount: goalForm.monthly_planned_amount || "0",
      });
      setGoalForm({
        name: "",
        goal_type: "PERSONAL",
        target_amount: "",
        target_date: "",
        description: "",
        target_account: accounts.find((account) => !account.is_provisional)?.id || "",
        monthly_planned_amount: "",
      });
      show({ title: "Meta creada", message: "Ya puedes registrar aportes.", type: "success" });
      await loadGoals();
    } catch (error) {
      show({ title: "Error al crear meta", message: getApiErrorMessage(error), type: "error" });
    }
  };

  const handleContribution = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!contributionForm.goal || !contributionForm.source_account || parseMoney(contributionForm.amount) <= 0) return;
    try {
      await createSavingGoalContribution(contributionForm.goal, {
        amount: contributionForm.amount,
        date: contributionForm.date,
        source_account: contributionForm.source_account,
        description: contributionForm.description || null,
      });
      setContributionForm((current) => ({ ...current, amount: "", description: "" }));
      show({ title: "Aporte conciliado", message: "La cuenta bajó y la meta aumentó con el mismo movimiento.", type: "success" });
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
        <strong>{formatMoney(summary?.current_amount)}</strong>
      </section>

      <section className="dashboard-panel savings-overview">
        <div><span>Progreso global</span><strong>{summary?.progress_percent ?? "0.00"}%</strong></div>
        <div className="progress-track"><span style={{ width: `${summary?.progress_percent ?? 0}%` }} /></div>
        <small>{formatMoney(summary?.current_amount)} de {formatMoney(summary?.target_amount)} · {summary?.active_goals ?? 0} metas activas</small>
      </section>

      {guidance ? (
        <section className="dashboard-panel emergency-guidance">
          <div><span>Gastos esenciales mensuales</span><strong>{formatMoney(guidance.essential_monthly)}</strong></div>
          <div><span>Fondo básico (3 meses)</span><strong>{formatMoney(guidance.basic_emergency_target)}</strong></div>
          <div><span>Fondo recomendado (6 meses)</span><strong>{formatMoney(guidance.recommended_emergency_target)}</strong></div>
          <p>{guidance.message}</p>
        </section>
      ) : null}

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
                  <small>Plan mensual {formatMoney(goal.monthly_planned_amount)}</small>
                  <div className="progress-track"><span style={{ width: `${goal.progress_percent}%` }} /></div>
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
          <label>Cuenta destino<select value={goalForm.target_account} onChange={(event) => setGoalForm({ ...goalForm, target_account: event.target.value })}><option value="">Selecciona una cuenta</option>{accounts.filter((account) => !account.is_provisional).map((account) => <option key={account.id} value={account.id}>{account.name}</option>)}</select></label>
          <label>Plan mensual<input type="number" min="0" step="0.01" value={goalForm.monthly_planned_amount} onChange={(event) => setGoalForm({ ...goalForm, monthly_planned_amount: event.target.value })} placeholder="0.00" /></label>
          <button className="primary-action" type="submit" disabled={!goalForm.name.trim() || parseMoney(goalForm.target_amount) <= 0}>Crear meta</button>
        </form>

        <form className="dashboard-panel form-panel" onSubmit={handleContribution}>
          <header><h2>Registrar aporte</h2></header>
          {!goals.length ? <div className="inline-empty">Crea una meta antes de registrar aportes.</div> : null}
          <label>Meta<select value={contributionForm.goal} onChange={(event) => setContributionForm({ ...contributionForm, goal: event.target.value })}>{goals.map((goal) => <option key={goal.id} value={goal.id}>{goal.name}</option>)}</select></label>
          <label>Desde la cuenta<select value={contributionForm.source_account} onChange={(event) => setContributionForm({ ...contributionForm, source_account: event.target.value })}><option value="">Selecciona origen</option>{accounts.filter((account) => !account.is_provisional && account.id !== selectedGoal?.target_account).map((account) => <option key={account.id} value={account.id}>{account.name} · {formatMoney(account.balance)}</option>)}</select></label>
          <label>Monto<input type="number" min="0" step="0.01" value={contributionForm.amount} onChange={(event) => setContributionForm({ ...contributionForm, amount: event.target.value })} placeholder="0.00" /></label>
          <label>Fecha<input type="date" value={contributionForm.date} onChange={(event) => setContributionForm({ ...contributionForm, date: event.target.value })} /></label>
          <label>Detalle<input value={contributionForm.description} onChange={(event) => setContributionForm({ ...contributionForm, description: event.target.value })} placeholder="Opcional" /></label>
          <button
            className="primary-action"
            type="submit"
            disabled={!contributionForm.goal || !contributionForm.source_account || contributionForm.source_account === selectedGoal?.target_account || parseMoney(contributionForm.amount) <= 0}
          >
            Guardar aporte
          </button>
        </form>
      </section>
    </div>
  );
}

export default Savings;
