import { IconAlertTriangle, IconArrowLeft, IconCheck, IconShieldCheck, IconTrash } from "@tabler/icons-react";
import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";

import { useToast } from "../components/Toast/useToast";
import { getApiErrorMessage } from "../utils/api";
import { getAccounts, getCategories, type Account, type Category } from "../utils/financeApi";
import { confirmCandidate, discardCandidate, getCandidate, type FinancialEventCandidate } from "../utils/integrationApi";

export default function MovementReview() {
  const { candidateId = "" } = useParams();
  const navigate = useNavigate();
  const { show } = useToast();
  const [candidate, setCandidate] = useState<FinancialEventCandidate | null>(null);
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [accountId, setAccountId] = useState("");
  const [categoryId, setCategoryId] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    Promise.all([getCandidate(candidateId), getAccounts(), getCategories()])
      .then(([candidateData, accountData, categoryData]) => {
        setCandidate(candidateData);
        setAccounts(accountData);
        setCategories(categoryData);
        setAccountId(candidateData.account || accountData[0]?.id || "");
        const desiredType = candidateData.direction === "incoming" ? "ingreso" : "egreso";
        setCategoryId(candidateData.category || categoryData.find((item) => item.type_name.toLowerCase().includes(desiredType))?.id || "");
      })
      .catch((requestError) => setError(getApiErrorMessage(requestError, "No pudimos cargar este movimiento.")));
  }, [candidateId]);

  const confidence = useMemo(() => Math.round(Number(candidate?.confidence || 0) * 100), [candidate]);

  const confirm = async () => {
    if (!accountId || !categoryId) {
      setError("Selecciona una cuenta y una categoría.");
      return;
    }
    setBusy(true);
    try {
      await confirmCandidate(candidateId, { account: accountId, category: categoryId });
      show({ title: "Movimiento registrado", message: "El saldo y tu historial fueron actualizados.", type: "success" });
      navigate("/integrations", { replace: true });
    } catch (requestError) {
      setError(getApiErrorMessage(requestError, "No pudimos registrar el movimiento."));
    } finally {
      setBusy(false);
    }
  };

  const discard = async () => {
    setBusy(true);
    try {
      await discardCandidate(candidateId);
      navigate("/integrations", { replace: true });
    } catch (requestError) {
      setError(getApiErrorMessage(requestError, "No pudimos descartar el movimiento."));
    } finally {
      setBusy(false);
    }
  };

  if (!candidate && !error) return <div className="inline-empty">Cargando movimiento...</div>;

  return (
    <div className="page-stack movement-review-page">
      <Link className="review-back" to="/integrations"><IconArrowLeft size={18} /> Volver a Integraciones</Link>
      {error && <div className="onboarding-inline-error" role="alert">{error}</div>}
      {candidate && (
        <section className="movement-review-card">
          <header><div><span className="eyebrow">REVISIÓN SEGURA</span><h1>{candidate.kind === "credit" ? "Crédito detectado" : "Confirma este movimiento"}</h1><p>Compara los datos extraídos antes de modificar tu información financiera.</p></div><span className="review-confidence"><IconShieldCheck size={22} /><strong>{confidence}%</strong> confianza</span></header>
          <div className="review-summary">
            <div><small>Monto</small><strong>{candidate.direction === "incoming" ? "+" : "−"} S/ {candidate.amount}</strong></div>
            <div><small>Banco</small><strong>{candidate.institution_name || "Banco manual"}</strong></div>
            <div><small>Tipo</small><strong>{candidate.kind}</strong></div>
            <div><small>Cuenta detectada</small><strong>{candidate.account_hint ? `••${candidate.account_hint}` : "Sin identificar"}</strong></div>
          </div>
          <div className="review-description"><small>Descripción extraída</small><p>{candidate.description}</p></div>

          {candidate.kind === "credit" ? (
            <div className="credit-review-warning"><IconAlertTriangle size={24} /><div><strong>Este crédito no se registrará automáticamente.</strong><p>Completa tasa, cuotas, fechas, seguros y cargos en el formulario de deudas.</p><Link to={`/debts?candidate=${candidate.id}`}>Continuar en Deudas</Link></div></div>
          ) : (
            <div className="review-fields">
              <label>Cuenta<select onChange={(event) => setAccountId(event.target.value)} value={accountId}><option value="">Selecciona una cuenta</option>{accounts.map((account) => <option key={account.id} value={account.id}>{account.name} · S/ {account.balance}</option>)}</select></label>
              <label>Categoría<select onChange={(event) => setCategoryId(event.target.value)} value={categoryId}><option value="">Selecciona una categoría</option>{categories.map((category) => <option key={category.id} value={category.id}>{category.name} · {category.type_name}</option>)}</select></label>
            </div>
          )}

          <footer><button className="danger-action" disabled={busy} onClick={discard} type="button"><IconTrash size={18} /> No, descartar</button>{candidate.kind !== "credit" && <button className="primary-action" disabled={busy} onClick={confirm} type="button"><IconCheck size={18} /> Sí, registrar</button>}</footer>
        </section>
      )}
    </div>
  );
}
