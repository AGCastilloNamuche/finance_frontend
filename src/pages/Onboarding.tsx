import { IconBrandGmail, IconBrandTelegram, IconCheck, IconChevronLeft, IconExternalLink, IconLock, IconMail, IconRefresh, IconShieldCheck } from "@tabler/icons-react";
import { type FormEvent, useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";

import AuthInput from "../components/AuthInput";
import AuthShell, { type AuthVariant } from "../components/AuthShell";
import Autocomplete, { type AutocompleteOption } from "../components/Autocomplete";
import BankMultiSelect from "../components/BankMultiSelect";
import { useToast } from "../components/Toast/useToast";
import { clearAllTokens, getApiErrorMessage, getLaborRelationships, type LaborRelationship } from "../utils/api";
import {
  finalizeOnboarding,
  getFinancialInstitutions,
  getGmailConnection,
  getOnboardingProfile,
  getTelegramConnection,
  isUsableGmailConnection,
  saveBankSelection,
  startGmailAuthorization,
  startTelegramConnection,
  updateOnboardingProfile,
  verifyTelegram,
  type FinancialInstitution,
  type ManualBank,
  type MailboxConnection,
  type OnboardingProfile,
  type OnboardingStep,
  type TelegramConnection,
} from "../utils/integrationApi";

const gmailErrorMessages: Record<string, string> = {
  permission_denied: "Cancelaste el permiso de Google. Puedes intentarlo nuevamente cuando estés listo.",
  scope_incomplete: "Google no concedió el permiso de lectura de Gmail. Marca el permiso solicitado para continuar.",
  refresh_token_missing: "Google no entregó acceso offline. Vuelve a conectar la cuenta y acepta el consentimiento.",
  state_invalid_or_expired: "La sesión de conexión venció o ya fue utilizada. Inicia la conexión nuevamente.",
  session_invalid: "No pudimos asociar la autorización a tu sesión. Inicia sesión e inténtalo otra vez.",
  gmail_not_configured: "La conexión real de Gmail aún no está configurada en el servidor.",
  gmail_connection_unavailable: "Google tardó demasiado en responder. Tu configuración está segura; inicia la conexión nuevamente en unos segundos.",
  token_exchange_failed: "Google no pudo completar la conexión. Inténtalo nuevamente.",
};

const steps: Array<{ id: Exclude<OnboardingStep, "complete">; label: string; variant: AuthVariant }> = [
  { id: "budget", label: "Presupuesto", variant: "budget" },
  { id: "banks", label: "Bancos", variant: "banks" },
  { id: "gmail", label: "Gmail", variant: "gmail" },
  { id: "telegram", label: "Telegram", variant: "telegram" },
];

const content = {
  budget: {
    title: "Configura tu presupuesto base",
    description: "Cuéntanos cómo recibes tus ingresos para preparar un presupuesto realista desde el primer mes.",
    story: "Tu punto de partida financiero, claro desde el primer día.",
    role: "Calculamos tu ingreso disponible sin mezclarlo con movimientos bancarios reales.",
  },
  banks: {
    title: "¿Qué bancos utilizas?",
    description: "Selecciona uno o varios. El agente solo procesará remitentes asociados con esta lista.",
    story: "Todos tus bancos, una sola vista y siempre bajo tu control.",
    role: "Los bancos manuales se revisan antes de guardar cualquier movimiento.",
  },
  gmail: {
    title: "Vincula tu correo bancario",
    description: "Conecta Gmail para detectar depósitos, pagos, transferencias y créditos de los bancos seleccionados.",
    story: "Del correo a un movimiento ordenado, sin guardar tus mensajes.",
    role: "Procesamos el contenido de forma temporal y conservamos únicamente los datos financieros extraídos.",
  },
  telegram: {
    title: "Activa tu agente por Telegram",
    description: "Vincula el bot de Rédito para recibir códigos, alertas y confirmar cada movimiento sin trámites comerciales.",
    story: "Tus movimientos llegan a una conversación privada y siempre quedan bajo tu control.",
    role: "Telegram permite probar el agente completo sin plantillas, pagos ni verificación empresarial.",
  },
} as const;

function OnboardingProgress({ current }: { current: Exclude<OnboardingStep, "complete"> }) {
  const currentIndex = steps.findIndex((item) => item.id === current);
  return (
    <ol className="onboarding-progress" aria-label="Progreso de configuración">
      {steps.map((step, index) => (
        <li className={index < currentIndex ? "is-complete" : index === currentIndex ? "is-current" : ""} key={step.id}>
          <span>{index < currentIndex ? <IconCheck size={13} /> : index + 1}</span>
          <small>{step.label}</small>
        </li>
      ))}
    </ol>
  );
}

export default function Onboarding() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const { show } = useToast();
  const [gmailConnection, setGmailConnection] = useState<MailboxConnection | null>(null);
  const [telegramConnection, setTelegramConnection] = useState<TelegramConnection | null>(null);
  const [currentStep, setCurrentStep] = useState<Exclude<OnboardingStep, "complete">>("budget");
  const [relationships, setRelationships] = useState<LaborRelationship[]>([]);
  const [banks, setBanks] = useState<FinancialInstitution[]>([]);
  const [relationship, setRelationship] = useState("");
  const [grossAmount, setGrossAmount] = useState("");
  const [executionDay, setExecutionDay] = useState("25");
  const [incomeInstitution, setIncomeInstitution] = useState("");
  const [incomeAccountLast4, setIncomeAccountLast4] = useState("");
  const [selectedBankIds, setSelectedBankIds] = useState<string[]>([]);
  const [manualBanks, setManualBanks] = useState<ManualBank[]>([]);
  const [verificationCode, setVerificationCode] = useState("");
  const [telegramBotUrl, setTelegramBotUrl] = useState("");
  const [telegramConsent, setTelegramConsent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const relationshipOptions = useMemo<AutocompleteOption[]>(() => relationships.map((item) => ({
    value: item.id,
    label: item.name,
    description: item.description,
  })), [relationships]);

  const bankOptions = useMemo<AutocompleteOption[]>(() => banks.map((bank) => ({
    value: bank.id,
    label: bank.name,
    description: bank.code,
  })), [banks]);

  const hydrate = useCallback((nextProfile: OnboardingProfile) => {
    if (nextProfile.current_step !== "complete") setCurrentStep(nextProfile.current_step);
    if (nextProfile.gross_amount) setGrossAmount(String(nextProfile.gross_amount));
    if (nextProfile.labor_relationship) setRelationship(String(nextProfile.labor_relationship));
    if (nextProfile.execution_day) setExecutionDay(String(nextProfile.execution_day));
    if (nextProfile.income_institution) setIncomeInstitution(String(nextProfile.income_institution));
    setIncomeAccountLast4(nextProfile.income_account_last4 || "");
    setSelectedBankIds(Array.from(new Set([
      ...nextProfile.selected_banks.flatMap((item) => item.institution ? [item.institution] : []),
      ...(nextProfile.income_institution ? [String(nextProfile.income_institution)] : []),
    ])));
    setManualBanks(nextProfile.selected_banks.flatMap((item) => item.custom_sender ? [{ name: item.custom_name, sender: item.custom_sender }] : []));
    setTelegramConsent(nextProfile.telegram_verified);
  }, []);

  useEffect(() => {
    let active = true;
    Promise.all([getOnboardingProfile(), getLaborRelationships(), getFinancialInstitutions(), getGmailConnection(), getTelegramConnection()])
      .then(([profileData, relationshipData, bankData, gmailData, telegramData]) => {
        if (!active) return;
        hydrate(profileData);
        setRelationships(relationshipData);
        setBanks(bankData);
        setGmailConnection(gmailData);
        setTelegramConnection(telegramData);
      })
      .catch((requestError) => setError(getApiErrorMessage(requestError, "No pudimos recuperar tu configuración.")))
      .finally(() => active && setLoading(false));
    return () => { active = false; };
  }, [hydrate]);

  useEffect(() => {
    const gmailStatus = searchParams.get("gmail_status");
    const gmailError = searchParams.get("gmail_error");
    if (!gmailStatus) return;
    const timeout = window.setTimeout(() => {
      setBusy(true);
      setError("");
      if (gmailStatus !== "connected") {
        setError(gmailErrorMessages[gmailError || ""] || "No pudimos vincular Gmail.");
        setSearchParams({}, { replace: true });
        setBusy(false);
        return;
      }
      Promise.all([getGmailConnection(), getOnboardingProfile()])
        .then(([connection, nextProfile]) => {
          if (!isUsableGmailConnection(connection)) {
            throw new Error("Google no devolvió una conexión real con gmail.readonly.");
          }
          setGmailConnection(connection);
          hydrate(nextProfile);
          setCurrentStep("telegram");
          setSearchParams({}, { replace: true });
          show({ title: "Gmail vinculado", message: `${connection.email} quedó conectado con acceso de solo lectura.`, type: "success" });
        })
        .catch((requestError) => setError(getApiErrorMessage(requestError, "No pudimos vincular Gmail.")))
        .finally(() => setBusy(false));
    }, 0);
    return () => window.clearTimeout(timeout);
  }, [hydrate, searchParams, setSearchParams, show]);

  useEffect(() => {
    if (currentStep !== "telegram" || !telegramConnection || !["pending", "awaiting_code"].includes(telegramConnection.status)) return;
    const interval = window.setInterval(() => {
      void getTelegramConnection()
        .then((connection) => {
          setTelegramConnection((previous) => {
            if (connection.status === "awaiting_code" && previous?.status !== "awaiting_code") {
              show({
                title: "Bot vinculado",
                message: "Telegram envió tu código de seis dígitos.",
                type: "success",
              });
            }
            return connection;
          });
        })
        .catch(() => undefined);
    }, 2500);
    return () => window.clearInterval(interval);
  }, [currentStep, show, telegramConnection]);

  const goBack = () => {
    const index = steps.findIndex((item) => item.id === currentStep);
    if (index > 0) setCurrentStep(steps[index - 1].id);
  };

  const saveBudget = async (event: FormEvent) => {
    event.preventDefault();
    const amount = Number(grossAmount);
    const day = Number(executionDay);
    if (!relationship || !Number.isFinite(amount) || amount <= 0 || day < 1 || day > 31 || !incomeInstitution) {
      setError("Completa tu relación laboral, ingreso, día de pago y el banco de tu cuenta de ingresos.");
      return;
    }
    if (incomeAccountLast4 && !/^\d{4}$/.test(incomeAccountLast4)) {
      setError("Si deseas identificar tu cuenta con los últimos dígitos, ingresa exactamente 4 números.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      const next = await updateOnboardingProfile({
        gross_amount: amount.toFixed(2),
        labor_relationship: relationship,
        execution_day: day,
        income_institution: incomeInstitution,
        income_account_last4: incomeAccountLast4,
      });
      setSelectedBankIds((current) => (
        current.includes(incomeInstitution)
          ? current
          : [...current, incomeInstitution]
      ));
      hydrate(next);
      setCurrentStep("banks");
    } catch (requestError) {
      setError(getApiErrorMessage(requestError, "No pudimos guardar tu presupuesto."));
    } finally {
      setBusy(false);
    }
  };

  const saveBanks = async () => {
    if (!selectedBankIds.length && !manualBanks.length) {
      setError("Selecciona al menos un banco.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      const next = await saveBankSelection(selectedBankIds, manualBanks);
      hydrate(next);
      setCurrentStep("gmail");
    } catch (requestError) {
      setError(getApiErrorMessage(requestError, "No pudimos guardar tus bancos."));
    } finally {
      setBusy(false);
    }
  };

  const connectGmail = async () => {
    setBusy(true);
    setError("");
    try {
      const authorization = await startGmailAuthorization("/onboarding");
      window.location.assign(authorization.authorization_url);
    } catch (requestError) {
      setError(getApiErrorMessage(requestError, "No pudimos iniciar la conexión con Gmail."));
      setBusy(false);
    }
  };

  const connectTelegram = async () => {
    if (!telegramConsent) {
      setError("Acepta recibir alertas financieras para vincular Telegram.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      const response = await startTelegramConnection();
      setTelegramConnection(response);
      setTelegramBotUrl(response.bot_url);
      window.open(response.bot_url, "_blank", "noopener,noreferrer");
      show({ title: "Telegram abierto", message: "Confirma la vinculación en el bot de Rédito para recibir tu código.", type: "success" });
    } catch (requestError) {
      setError(getApiErrorMessage(requestError, "No pudimos iniciar la conexión con Telegram."));
    } finally {
      setBusy(false);
    }
  };

  const complete = async () => {
    if (telegramConnection?.status !== "connected" && !/^\d{6}$/.test(verificationCode)) {
      setError("Escribe el código de seis dígitos enviado por el bot de Telegram.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      if (telegramConnection?.status !== "connected") {
        const connection = await verifyTelegram(verificationCode);
        setTelegramConnection(connection);
      }
      await finalizeOnboarding();
      show({ title: "¡Todo listo!", message: "Tu agente financiero ya está configurado.", type: "success", duration: 4500 });
      navigate("/home", { replace: true });
    } catch (requestError) {
      setError(getApiErrorMessage(requestError, "No pudimos finalizar tu configuración."));
    } finally {
      setBusy(false);
    }
  };

  const logout = () => {
    clearAllTokens();
    navigate("/login", { replace: true });
  };

  if (loading) {
    return <div className="onboarding-loading"><div className="spinner" /><p>Preparando tu configuración segura...</p></div>;
  }

  const activeContent = content[currentStep];
  const variant = steps.find((item) => item.id === currentStep)?.variant || "budget";
  const gmailReady = isUsableGmailConnection(gmailConnection);
  const footer = (
    <span>
      Tus cambios se guardan automáticamente. <button className="onboarding-logout-link" onClick={logout} type="button">Cerrar sesión</button>
    </span>
  );

  return (
    <AuthShell
      description={activeContent.description}
      footer={footer}
      logoTo="/onboarding"
      story={activeContent.story}
      storyAuthor="Rédito te acompaña"
      storyRole={activeContent.role}
      title={activeContent.title}
      titleId="onboarding-title"
      variant={variant}
      visualBanks={banks}
    >
      <OnboardingProgress current={currentStep} />
      {error && <div className="onboarding-inline-error" role="alert">{error}</div>}

      {currentStep === "budget" && (
        <form className="auth-form onboarding-step-form" onSubmit={saveBudget} noValidate>
          <Autocomplete
            id="labor-relationship"
            label="Tipo de relación laboral"
            options={relationshipOptions}
            value={relationship}
            onChange={(value) => setRelationship(String(value))}
            placeholder="Busca tu tipo de contrato..."
            required
          />
          <div className="auth-field-grid">
            <AuthInput icon="cash" id="gross-amount" label="Ingreso bruto mensual (S/)" name="gross_amount" inputMode="decimal" min="0" onChange={(event) => setGrossAmount(event.target.value)} placeholder="Ej. 3500.00" step="0.01" type="number" value={grossAmount} />
            <AuthInput 
              icon="calendar"
              id="execution-day" 
              label="Día de pago" 
              name="execution_day" 
              inputMode="numeric" 
              max="31" min="1" 
              onChange={(event) => setExecutionDay(event.target.value)} 
              placeholder="Ej. 25" 
              type="number" 
              value={executionDay} />
          </div>
          <div className="auth-field-grid">
            <Autocomplete
              id="income-institution"
              label="Banco de tu cuenta de ingresos"
              options={bankOptions}
              value={incomeInstitution}
              onChange={(value) => setIncomeInstitution(String(value))}
              placeholder="Busca BCP, Interbank..."
              required
            />
            <AuthInput
              icon="credit-card"
              id="income-account-last4"
              inputMode="numeric"
              label="Últimos 4 dígitos (opcional)"
              maxLength={4}
              name="income_account_last4"
              onChange={(event) => setIncomeAccountLast4(event.target.value.replace(/\D/g, "").slice(0, 4))}
              placeholder="Ej. 4178"
              type="text"
              value={incomeAccountLast4}
            />
          </div>
          <p className="onboarding-field-hint">
            Los 4 dígitos son opcionales. Si los omites, después de conectar Gmail Rédito intentará identificar una única cuenta o tarjeta de débito del banco seleccionado; si hay dudas te pedirá elegir y nunca inventará una referencia.
          </p>
          <button className="primary-action" disabled={busy} type="submit">{busy ? "Guardando..." : "Continuar con mis bancos"}</button>
        </form>
      )}

      {currentStep === "banks" && (
        <div className="auth-form onboarding-step-form">
          <BankMultiSelect banks={banks} selectedIds={selectedBankIds} manualBanks={manualBanks} onSelectedIdsChange={setSelectedBankIds} onManualBanksChange={setManualBanks} />
          <div className="onboarding-trust-note"><IconShieldCheck size={19} /><span><strong>Catálogo verificado</strong>La disponibilidad de automatización y los remitentes válidos se administran desde Rédito.</span></div>
          <div className="onboarding-actions"><button className="secondary-action" onClick={goBack} type="button"><IconChevronLeft size={17} /> Atrás</button><button className="primary-action" disabled={busy} onClick={saveBanks} type="button">{busy ? "Guardando..." : "Continuar"}</button></div>
        </div>
      )}

      {currentStep === "gmail" && (
        <div className="auth-form onboarding-step-form">
          {gmailReady && (
            <div className="gmail-connection-summary" role="status">
              <IconShieldCheck size={22} />
              <span>
                <strong>{gmailConnection?.email}</strong>
                Conexión correcta · solo lectura · sincronización {gmailConnection?.sync_mode === "push" ? "inmediata" : "cada 5 minutos"}
              </span>
            </div>
          )}
          <div className="gmail-permission-card mb-2">
            <div><IconBrandGmail size={24} /><span><strong>Acceso de solo lectura</strong>Google concede acceso al buzón completo; Rédito limita el procesamiento a los remitentes bancarios elegidos.</span></div>
            <div><IconMail size={21} /><span><strong>Solo datos financieros</strong>No guardamos el cuerpo, HTML ni conversaciones personales.</span></div>
            <div><IconLock size={21} /><span><strong>Revocable cuando quieras</strong>Puedes desconectar Gmail desde Integraciones.</span></div>
          </div>
         
          <div className="onboarding-actions">
            <button className="secondary-action" onClick={goBack} type="button"><IconChevronLeft size={17} /> Atrás</button>
            {gmailReady ? (
              <button className="primary-action gmail-action" disabled={busy} onClick={() => setCurrentStep("telegram")} type="button"><IconCheck size={19} /> Continuar a Telegram</button>
            ) : (
              <button className="primary-action gmail-action" disabled={busy} onClick={connectGmail} type="button"><IconBrandGmail size={19} />{busy ? "Abriendo Google..." : gmailConnection?.status === "reconnect_required" ? "Reconectar Gmail" : "Continuar con Gmail"}</button>
            )}
          </div>
        </div>
      )}

      {currentStep === "telegram" && (
        <div className="auth-form onboarding-step-form">
          <div className="telegram-connect-card">
            <span className="telegram-connect-icon"><IconBrandTelegram size={29} /></span>
            <div>
              <strong>{telegramConnection?.status === "connected" ? "Telegram vinculado" : telegramConnection?.status === "awaiting_code" ? "Código enviado por Telegram" : "Conecta el bot privado de Rédito"}</strong>
              <p>{telegramConnection?.status === "connected" ? `Agente activo${telegramConnection.telegram_username ? ` · @${telegramConnection.telegram_username}` : ""}` : "Pulsa el botón y confirma la vinculación en Telegram. Nunca solicitaremos tu contraseña."}</p>
            </div>
          </div>
          {telegramConnection?.status !== "connected" && (
            <>
              <label className="agent-consent"><input checked={telegramConsent} onChange={(event) => setTelegramConsent(event.target.checked)} type="checkbox" /><span>Acepto recibir códigos, alertas financieras, botones de confirmación y el resumen diario de Rédito.</span></label>
              <button className="secondary-action telegram-code-action" disabled={busy || !telegramConsent} onClick={connectTelegram} type="button"><IconBrandTelegram size={19} /> {telegramConnection?.status === "pending" ? "Generar un enlace nuevo" : "Vincular con Telegram"} <IconExternalLink size={16} /></button>
              {telegramBotUrl && <a className="telegram-deep-link" href={telegramBotUrl} rel="noreferrer" target="_blank">Abrir nuevamente el bot <IconExternalLink size={15} /></a>}
              {telegramConnection?.status === "pending" && <div className="telegram-waiting"><IconRefresh size={17} /> Esperando tu confirmación en Telegram…</div>}
              {telegramConnection?.status === "awaiting_code" && <AuthInput icon="key" id="telegram-code" label="Código enviado por Telegram" maxLength={6} name="verification_code" onChange={(event) => setVerificationCode(event.target.value.replace(/\D/g, ""))} placeholder="000000" value={verificationCode} />}
            </>
          )}
          <div className="onboarding-actions"><button className="secondary-action" onClick={goBack} type="button"><IconChevronLeft size={17} /> Atrás</button><button className="primary-action" disabled={busy} onClick={complete} type="button">{busy ? "Finalizando..." : "Activar mi agente"}</button></div>
        </div>
      )}
    </AuthShell>
  );
}
