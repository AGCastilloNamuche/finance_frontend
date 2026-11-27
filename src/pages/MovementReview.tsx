import {
  IconAlertTriangle,
  IconArrowLeft,
  IconCheck,
  IconShieldCheck,
  IconTrash,
} from "@tabler/icons-react";
import { useEffect, useMemo, useState } from "react";
import {
  Link,
  useNavigate,
  useParams,
  useSearchParams,
} from "react-router-dom";

import Autocomplete, {
  type AutocompleteOption,
} from "../components/Autocomplete";
import TablerIcon, { type TablerIconName } from "../components/TablerIcon";
import { useToast } from "../components/Toast/useToast";
import { getApiErrorMessage } from "../utils/api";
import {
  getAccounts,
  getCategories,
  type Account,
  type Category,
} from "../utils/financeApi";
import {
  confirmCandidate,
  discardCandidate,
  getCandidate,
  undoCandidate,
  type FinancialEventCandidate,
} from "../utils/integrationApi";

const kindLabels: Record<FinancialEventCandidate["kind"], string> = {
  deposit: "Depósito",
  payment: "Pago o consumo",
  transfer: "Transferencia",
  credit: "Crédito",
};

const referenceLabels: Record<FinancialEventCandidate["reference_kind"], string> = {
  account: "Cuenta bancaria",
  card: "Tarjeta",
  wallet: "Billetera",
  unknown: "Referencia bancaria",
};

const dateFormatter = new Intl.DateTimeFormat("es-PE", {
  dateStyle: "medium",
  timeStyle: "short",
});

const numeric = (value: string | number | null | undefined) =>
  Number(value ?? 0) || 0;

const money = (value: string | number, currency = "PEN") => {
  try {
    return new Intl.NumberFormat("es-PE", {
      style: "currency",
      currency,
      minimumFractionDigits: 2,
    }).format(numeric(value));
  } catch {
    return `${currency} ${numeric(value).toFixed(2)}`;
  }
};

type CompactSelectorProps = {
  id: string;
  label: string;
  options: AutocompleteOption[];
  placeholder: string;
  value: string;
  onChange: (value: string) => void;
};

function CompactSelector({
  id,
  label,
  options,
  placeholder,
  value,
  onChange,
}: CompactSelectorProps) {
  return (
    <div className="compact-autocomplete movement-review-selector relative min-w-0 focus-within:z-[220] [&_.autocomplete-container]:!gap-1.5 [&_.autocomplete-label]:!text-xs [&_.autocomplete-input]:!h-11 [&_.autocomplete-input]:!min-h-11 [&_.autocomplete-input]:!rounded-xl [&_.autocomplete-input]:!border-slate-200 [&_.autocomplete-input]:!px-3 [&_.autocomplete-input]:!pr-10 [&_.autocomplete-input]:!text-sm [&_.autocomplete-dropdown]:!max-h-48 [&_.autocomplete-dropdown]:!gap-0.5 [&_.autocomplete-dropdown]:!rounded-xl [&_.autocomplete-dropdown]:!p-1 [&_.autocomplete-item]:!min-h-10 [&_.autocomplete-item]:!rounded-lg [&_.autocomplete-item]:!px-3 [&_.autocomplete-item]:!py-2 dark:[&_.autocomplete-input]:!border-white/10">
      <Autocomplete
        id={id}
        label={label}
        options={options}
        placeholder={placeholder}
        value={value}
        onChange={(nextValue) => onChange(String(nextValue))}
      />
    </div>
  );
}

type DetailItemProps = {
  icon: TablerIconName;
  label: string;
  value: string;
};

function DetailItem({ icon, label, value }: DetailItemProps) {
  return (
    <div className="review-detail-item">
      <span className="review-detail-icon">
        <TablerIcon name={icon} size={18} stroke={1.9} />
      </span>
      <span>
        <small>{label}</small>
        <strong>{value}</strong>
      </span>
    </div>
  );
}

export default function MovementReview() {
  const { candidateId = "" } = useParams();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const returnPath =
    searchParams.get("from") === "list" ? "/movement-reviews" : "/settings";
  const { show } = useToast();
  const [candidate, setCandidate] =
    useState<FinancialEventCandidate | null>(null);
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [accountId, setAccountId] = useState("");
  const [targetAccountId, setTargetAccountId] = useState("");
  const [categoryId, setCategoryId] = useState("");
  const [detail, setDetail] = useState("");
  const [ownershipStatus, setOwnershipStatus] = useState<"own" | "third_party" | "">("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    Promise.all([getCandidate(candidateId), getAccounts(), getCategories()])
      .then(([candidateData, accountData, categoryData]) => {
        setCandidate(candidateData);
        setAccounts(accountData);
        setCategories(categoryData);
        setDetail(
          candidateData.description
          || candidateData.counterparty
          || kindLabels[candidateData.kind],
        );
        setOwnershipStatus(
          candidateData.ownership_status === "own" || candidateData.ownership_status === "third_party"
            ? candidateData.ownership_status
            : "",
        );
        setAccountId(
          candidateData.suggested_source_account
          || candidateData.account
          || "",
        );
        setTargetAccountId(candidateData.suggested_target_account || "");
        const desiredType =
          candidateData.direction === "incoming" ? "ingreso" : "egreso";
        setCategoryId(
          candidateData.category
          || candidateData.suggested_category
          || categoryData.find((item) =>
            item.type_name.toLowerCase().includes(desiredType),
          )?.id
          || "",
        );
      })
      .catch((requestError) =>
        setError(
          getApiErrorMessage(
            requestError,
            "No pudimos cargar este movimiento.",
          ),
        ),
      );
  }, [candidateId]);

  const confidence = useMemo(
    () => Math.round(Number(candidate?.confidence || 0) * 100),
    [candidate],
  );
  const isIncoming = candidate?.direction === "incoming";
  const selectedAccount = accounts.find((account) => account.id === accountId);
  const selectedTarget = accounts.find(
    (account) => account.id === targetAccountId,
  );
  const selectedCategory = categories.find(
    (category) => category.id === categoryId,
  );
  const accountOptions = useMemo<AutocompleteOption[]>(
    () =>
      accounts.map((account) => ({
        value: account.id,
        label: account.name,
        description: `${account.display_institution} · ${account.display_reference} · ${money(account.balance, account.currency)}`,
      })),
    [accounts],
  );
  const sourceAccountOptions = useMemo<AutocompleteOption[]>(
    () =>
      accounts
        .filter(
          (account) =>
            !account.account_type_name
              .toLowerCase()
              .includes("tarjeta de crédito"),
        )
        .map((account) => ({
          value: account.id,
          label: account.name,
          description: `${account.display_institution} · ${account.display_reference} · ${money(account.balance, account.currency)}`,
        })),
    [accounts],
  );
  const creditAccountOptions = useMemo<AutocompleteOption[]>(
    () =>
      accounts
        .filter((account) =>
          account.account_type_name
            .toLowerCase()
            .includes("tarjeta de crédito"),
        )
        .map((account) => ({
          value: account.id,
          label: account.name,
          description: `${account.display_institution} · ${account.display_reference}`,
        })),
    [accounts],
  );
  const categoryOptions = useMemo<AutocompleteOption[]>(() => {
    if (!candidate) return [];
    const desiredType =
      candidate.direction === "incoming" ? "ingreso" : "egreso";
    return categories
      .filter((category) => {
        const type = category.type_name.toLowerCase();
        return (
          type.includes(desiredType)
          || type.includes("transferencia")
          || category.id === categoryId
        );
      })
      .sort((left, right) => {
        if (left.id === candidate.suggested_category) return -1;
        if (right.id === candidate.suggested_category) return 1;
        return left.name.localeCompare(right.name, "es");
      })
      .map((category) => ({
        value: category.id,
        label: category.name,
        description: `${category.type_name}${category.description ? ` · ${category.description}` : ""}`,
      }));
  }, [candidate, categories, categoryId]);

  const confirm = async () => {
    const isCardPayment = Boolean(candidate?.is_credit_card_payment);
    if (candidate?.kind === "transfer" && candidate.ownership_status === "uncertain" && !ownershipStatus) {
      setError("Indica si el destino es una cuenta propia u otra persona.");
      return;
    }
    if (!accountId || (isCardPayment ? !targetAccountId : !categoryId)) {
      setError(
        isCardPayment
          ? "Selecciona la cuenta desde la que pagaste y la tarjeta cuya deuda disminuyó."
          : "Selecciona una cuenta y una categoría.",
      );
      return;
    }
    if (!detail.trim()) {
      setError("Escribe el detalle que se guardará en el movimiento.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      await confirmCandidate(
        candidateId,
        isCardPayment
          ? {
              source_account: accountId,
              target_account: targetAccountId,
              description: detail.trim(),
            }
          : {
              account: accountId,
              category: categoryId,
              description: detail.trim(),
              remember_mapping: Boolean(candidate?.account_hint),
              reference_kind: candidate?.reference_kind,
              ownership_status: ownershipStatus || undefined,
            },
      );
      show({
        title: isCardPayment
          ? "Pago de tarjeta registrado"
          : "Movimiento registrado",
        message: isCardPayment
          ? "Disminuimos el saldo de la cuenta de origen y la deuda de la tarjeta. No lo contamos como un gasto nuevo."
          : `Guardamos el movimiento como ${selectedCategory?.name || "movimiento financiero"}.`,
        type: "success",
      });
      navigate(returnPath, { replace: true });
    } catch (requestError) {
      setError(
        getApiErrorMessage(
          requestError,
          "No pudimos registrar el movimiento.",
        ),
      );
    } finally {
      setBusy(false);
    }
  };

  const discard = async () => {
    setBusy(true);
    try {
      await discardCandidate(candidateId);
      navigate(returnPath, { replace: true });
    } catch (requestError) {
      setError(
        getApiErrorMessage(
          requestError,
          "No pudimos descartar el movimiento.",
        ),
      );
    } finally {
      setBusy(false);
    }
  };

  const undo = async () => {
    setBusy(true);
    setError("");
    try {
      await undoCandidate(candidateId);
      show({ title: "Movimiento deshecho", message: "Restauramos los saldos de todos los apuntes relacionados.", type: "success" });
      navigate(returnPath, { replace: true });
    } catch (requestError) {
      setError(getApiErrorMessage(requestError, "No pudimos deshacer el movimiento."));
    } finally {
      setBusy(false);
    }
  };

  if (!candidate && !error) {
    return <div className="inline-empty">Cargando movimiento...</div>;
  }

  return (
    <div className="page-stack movement-review-page">
      <Link className="review-back" to={returnPath}>
        <IconArrowLeft size={18} />{" "}
        {returnPath === "/movement-reviews"
          ? "Volver a movimientos pendientes"
          : "Volver a Integraciones"}
      </Link>
      {error && (
        <div className="onboarding-inline-error" role="alert">
          {error}
        </div>
      )}
      {candidate && (
        <section className="movement-review-card">
          <div className="review-accent-bar" aria-hidden="true" />
          <header className="review-hero">
            <div className="review-hero-copy">
              <span className="eyebrow">REVISIÓN SEGURA</span>
              <h1>
                {candidate.kind === "credit"
                  ? "Crédito detectado"
                  : "Confirma este movimiento"}
              </h1>
              <p>
                Rédito ya extrajo y clasificó los datos. Revisa el efecto antes
                de modificar tus saldos.
              </p>
            </div>
            <div className="review-amount-panel">
              <span
                className={`review-flow-icon ${isIncoming ? "is-income" : "is-outflow"}`}
              >
                <TablerIcon
                  name={isIncoming ? "arrow-down-left" : "arrow-up-right"}
                  size={22}
                  stroke={2.2}
                />
              </span>
              <span>
                <small>{isIncoming ? "Ingreso detectado" : "Salida detectada"}</small>
                <strong>
                  {isIncoming ? "+" : "−"} {money(candidate.amount, candidate.currency)}
                </strong>
              </span>
              <span className="review-confidence">
                <IconShieldCheck size={20} />
                <strong>{confidence}%</strong>
                <small>confianza</small>
              </span>
            </div>
          </header>

          <div className="review-detail-grid">
            <DetailItem
              icon="building-bank"
              label="Institución"
              value={candidate.institution_name || "Banco manual"}
            />
            <DetailItem
              icon="receipt-2"
              label="Tipo"
              value={`${kindLabels[candidate.kind]} · ${isIncoming ? "Ingreso" : "Salida"}`}
            />
            <DetailItem
              icon="calendar"
              label="Fecha bancaria"
              value={dateFormatter.format(new Date(candidate.occurred_at))}
            />
            <DetailItem
              icon={candidate.reference_kind === "card" ? "credit-card" : "wallet"}
              label={referenceLabels[candidate.reference_kind]}
              value={
                candidate.account_hint
                  ? `•••• ${candidate.account_hint.slice(-4)}`
                  : "Sin referencia"
              }
            />
          </div>

          <div className="review-extracted-grid">
            <div>
              <small>Comercio o contraparte</small>
              <strong>
                {candidate.counterparty || "No identificado por el banco"}
              </strong>
            </div>
            <div>
              <small>Descripción extraída</small>
              <p>{candidate.description || "Sin descripción adicional"}</p>
            </div>
          </div>

          {candidate.data_warnings?.length ? (
            <div className="credit-review-warning">
              <IconAlertTriangle size={24} />
              <div>
                <strong>Confirma estos datos antes de registrar</strong>
                {candidate.data_warnings.map((warning) => <p key={warning}>{warning}</p>)}
                <small>Confianza de categoría: {Math.round((candidate.field_confidence?.category ?? 0) * 100)}%</small>
              </div>
            </div>
          ) : null}

          <div className="review-extracted-grid">
            <div>
              <small>Interpretación</small>
              <strong>{candidate.parse_source === "ai" ? "Interpretado por IA" : "Interpretado por reglas"}</strong>
              <p>{candidate.parse_reason || candidate.ownership_reason}</p>
            </div>
            <div>
              <small>Destino extraído</small>
              <strong>{candidate.recipient_name || "Destinatario no identificado"}</strong>
              <p>
                {candidate.destination_institution_name || "Institución por confirmar"}
                {candidate.destination_reference_hint ? ` · •••• ${candidate.destination_reference_hint}` : ""}
              </p>
            </div>
          </div>

          {candidate.kind === "transfer" && candidate.ownership_status === "uncertain" ? (
            <div className="credit-review-warning">
              <IconAlertTriangle size={24} />
              <div>
                <strong>¿A quién pertenece la cuenta destino?</strong>
                <p>{candidate.ownership_reason}</p>
                <div className="flex gap-3 pt-2">
                  <button className="secondary-action" type="button" onClick={() => setOwnershipStatus("own")}>Cuenta propia</button>
                  <button className="secondary-action" type="button" onClick={() => setOwnershipStatus("third_party")}>Otra persona</button>
                </div>
              </div>
            </div>
          ) : null}

          {candidate.kind === "credit" ? (
            <div className="credit-review-warning">
              <IconAlertTriangle size={24} />
              <div>
                <strong>Este crédito no se registrará automáticamente.</strong>
                <p>
                  Completa tasa, cuotas, fechas, seguros y cargos en el
                  formulario de deudas.
                </p>
                <Link to={`/debts?candidate=${candidate.id}`}>
                  Continuar en Deudas
                </Link>
              </div>
            </div>
          ) : candidate.is_credit_card_payment ? (
            <>
              <div className="credit-review-warning">
                <IconAlertTriangle size={24} />
                <div>
                  <strong>Esto es un pago de tarjeta, no una compra nueva.</strong>
                  <p>
                    El dinero sale de una cuenta bancaria y reduce la deuda de
                    la tarjeta. No se sumará nuevamente a tus gastos.
                  </p>
                </div>
              </div>
              <div className="review-editor-grid">
                <div className="review-fields">
                  <CompactSelector
                    id="review-source-account"
                    label="El pago salió de"
                    options={sourceAccountOptions}
                    placeholder="Busca la cuenta de origen"
                    value={accountId}
                    onChange={setAccountId}
                  />
                  <CompactSelector
                    id="review-target-account"
                    label="La deuda disminuye en"
                    options={creditAccountOptions}
                    placeholder="Busca la tarjeta de crédito"
                    value={targetAccountId}
                    onChange={setTargetAccountId}
                  />
                  <label className="review-detail-field">
                    Detalle que se guardará
                    <textarea
                      maxLength={240}
                      onChange={(event) => setDetail(event.target.value)}
                      value={detail}
                    />
                    <small>{detail.length}/240 caracteres</small>
                  </label>
                </div>
                <aside className="review-effect-card">
                  <span className="review-effect-icon">
                    <TablerIcon name="arrows-exchange" size={22} />
                  </span>
                  <small>Efecto al registrar</small>
                  <strong>Transferencia entre tus cuentas</strong>
                  <p>
                    − {money(candidate.amount, candidate.currency)} de{" "}
                    {selectedAccount?.name || "la cuenta de origen"}
                  </p>
                  <p>
                    Reduce la deuda de{" "}
                    {selectedTarget?.name || "la tarjeta seleccionada"}.
                  </p>
                </aside>
              </div>
            </>
          ) : (
            <div className="review-editor-grid">
              <div className="review-fields">
                <CompactSelector
                  id="review-account"
                  label="Cuenta afectada"
                  options={accountOptions}
                  placeholder="Busca una cuenta"
                  value={accountId}
                  onChange={setAccountId}
                />
                <CompactSelector
                  id="review-category"
                  label="Categoría"
                  options={categoryOptions}
                  placeholder="Busca una categoría"
                  value={categoryId}
                  onChange={setCategoryId}
                />
                <label className="review-detail-field">
                  Detalle que se guardará
                  <textarea
                    maxLength={240}
                    onChange={(event) => setDetail(event.target.value)}
                    value={detail}
                  />
                  <small>{detail.length}/240 caracteres</small>
                </label>
              </div>
              <aside className="review-effect-card">
                <span className="review-effect-icon">
                  <TablerIcon name="chart-pie" size={22} />
                </span>
                <small>Clasificación sugerida por Rédito</small>
                <strong>
                  {selectedCategory?.name
                    || candidate.suggested_category_name
                    || "Por clasificar"}
                </strong>
                <p>{candidate.classification_reason}</p>
                <div className="review-balance-preview"><span><small>Cuenta que se actualizará</small><b>{selectedAccount?.name || "Sin seleccionar"}</b></span><span><small>Monto que se registrará</small><b>{money(candidate.amount, candidate.currency)}</b></span></div>
              </aside>
            </div>
          )}

          <footer>
            {candidate.status === "confirmed" ? (
              <button className="danger-action" disabled={busy} onClick={undo} type="button">
                <TablerIcon name="arrows-exchange" size={18} /> Deshacer registro
              </button>
            ) : (
            <button
              className="danger-action"
              disabled={busy}
              onClick={discard}
              type="button"
            >
              <IconTrash size={18} /> No, descartar
            </button>
            )}
            {candidate.status !== "confirmed" && candidate.kind !== "credit" && (
              <button
                className="primary-action"
                disabled={busy}
                onClick={confirm}
                type="button"
              >
                <IconCheck size={18} />
                {busy ? "Registrando..." : "Sí, registrar"}
              </button>
            )}
          </footer>
        </section>
      )}
    </div>
  );
}
