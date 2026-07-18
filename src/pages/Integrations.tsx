import {
  IconBolt,
  IconBrandMailgun,
  IconBrandTelegram,
  IconClock,
  IconDeviceFloppy,
  IconMailExclamation,
  IconShieldCheck,
  IconUser,
} from "@tabler/icons-react";
import { type FormEvent, useCallback, useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";

import AuthInput from "../components/AuthInput";
import IntegrationBanksCard from "../components/IntegrationBanksCard";
import MailboxConnectionsCard from "../components/MailboxConnectionsCard";
import { useToast } from "../components/Toast/useToast";
import {
  getApiErrorMessage,
  getUserProfile,
  updateUserProfile,
  type UpdateUserProfilePayload,
  type UserData,
} from "../utils/api";
import {
  getEmailFieldError,
  getRequiredFieldError,
} from "../utils/formValidation";
import {
  disconnectMailbox,
  disconnectTelegram,
  getCandidates,
  getFinancialInstitutions,
  getMailboxConnections,
  getOnboardingProfile,
  getTelegramConnection,
  isUsableMailboxConnection,
  MAX_MAILBOX_CONNECTIONS,
  saveBankSelection,
  setAutomaticMode,
  startMailboxAuthorization,
  type FinancialInstitution,
  type FinancialEventCandidate,
  type ManualBank,
  type MailboxConnection,
  type MailboxProvider,
  type OnboardingProfile,
  type TelegramConnection,
} from "../utils/integrationApi";
import { getPhoneFieldError } from "../utils/phoneValidation";

const formatDateTime = (value?: string | null) => {
  if (!value) return "Aún no sincronizado";
  return new Intl.DateTimeFormat("es-PE", {
    dateStyle: "short",
    timeStyle: "short",
  }).format(new Date(value));
};

type ProfileForm = UpdateUserProfilePayload;
type ProfileField = keyof ProfileForm;

const emptyProfileForm: ProfileForm = {
  first_name: "",
  last_name: "",
  email: "",
  phone: "",
  address: "",
};

const untouchedProfileFields: Record<ProfileField, boolean> = {
  first_name: false,
  last_name: false,
  email: false,
  phone: false,
  address: false,
};

const userToProfileForm = (user: UserData): ProfileForm => ({
  first_name: user.first_name || "",
  last_name: user.last_name || "",
  email: user.email || "",
  phone: user.phone || "",
  address: user.address || "",
});

const getBankSelection = (profile: OnboardingProfile) => {
  const activeBanks = profile.selected_banks.filter((bank) => bank.is_active);
  return {
    institutionIds: activeBanks.flatMap((bank) =>
      bank.institution ? [bank.institution] : [],
    ),
    manualBanks: activeBanks.flatMap((bank) =>
      !bank.institution && bank.custom_name && bank.custom_sender
        ? [{ name: bank.custom_name, sender: bank.custom_sender }]
        : [],
    ),
  };
};

const getBankSelectionSignature = (
  institutionIds: string[],
  manualBanks: ManualBank[],
) =>
  JSON.stringify({
    institutionIds: [...institutionIds].sort(),
    manualBanks: manualBanks
      .map((bank) => ({
        name: bank.name.trim(),
        sender: bank.sender.trim().toLowerCase(),
      }))
      .sort((left, right) =>
        `${left.sender}-${left.name}`.localeCompare(
          `${right.sender}-${right.name}`,
        ),
      ),
  });

export default function Integrations() {
  const { show } = useToast();
  const [searchParams, setSearchParams] = useSearchParams();
  const [profile, setProfile] = useState<OnboardingProfile | null>(null);
  const [mailboxes, setMailboxes] = useState<MailboxConnection[]>([]);
  const [telegram, setTelegram] = useState<TelegramConnection | null>(null);
  const [candidates, setCandidates] = useState<FinancialEventCandidate[]>([]);
  const [banks, setBanks] = useState<FinancialInstitution[]>([]);
  const [selectedBankIds, setSelectedBankIds] = useState<string[]>([]);
  const [manualBanks, setManualBanks] = useState<ManualBank[]>([]);
  const [savedBankSelection, setSavedBankSelection] = useState("");
  const [busy, setBusy] = useState(false);
  const [banksSaving, setBanksSaving] = useState(false);
  const [profileSaving, setProfileSaving] = useState(false);
  const [profileForm, setProfileForm] = useState<ProfileForm>(emptyProfileForm);
  const [savedProfileForm, setSavedProfileForm] =
    useState<ProfileForm>(emptyProfileForm);
  const [profileTouched, setProfileTouched] = useState(untouchedProfileFields);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    setError("");
    try {
      const [
        profileData,
        mailboxData,
        telegramData,
        candidateData,
        userData,
        bankData,
      ] =
        await Promise.all([
          getOnboardingProfile(),
          getMailboxConnections(),
          getTelegramConnection(),
          getCandidates(),
          getUserProfile(),
          getFinancialInstitutions(),
        ]);
      setProfile(profileData);
      setMailboxes(mailboxData);
      setTelegram(telegramData);
      setCandidates(candidateData);
      setBanks(bankData);
      const bankSelection = getBankSelection(profileData);
      setSelectedBankIds(bankSelection.institutionIds);
      setManualBanks(bankSelection.manualBanks);
      setSavedBankSelection(
        getBankSelectionSignature(
          bankSelection.institutionIds,
          bankSelection.manualBanks,
        ),
      );
      const nextProfileForm = userToProfileForm(userData);
      setProfileForm(nextProfileForm);
      setSavedProfileForm(nextProfileForm);
      setProfileTouched(untouchedProfileFields);
    } catch (requestError) {
      setError(
        getApiErrorMessage(
          requestError,
          "No pudimos cargar tus integraciones.",
        ),
      );
    }
  }, []);

  useEffect(() => {
    const timeout = window.setTimeout(() => void load(), 0);
    return () => window.clearTimeout(timeout);
  }, [load]);

  useEffect(() => {
    const mailboxStatus =
      searchParams.get("mailbox_status") || searchParams.get("gmail_status");
    if (!mailboxStatus) return;
    const provider = (searchParams.get("provider") || "gmail") as MailboxProvider;
    const mailboxError =
      searchParams.get("mailbox_error") || searchParams.get("gmail_error");
    const providerLabel = provider === "outlook" ? "Outlook" : "Gmail";
    const timeout = window.setTimeout(() => {
      setSearchParams({}, { replace: true });
      if (mailboxStatus === "connected") {
        void load().then(() =>
          show({
            title: `${providerLabel} vinculado`,
            message: `El agente ya está atento a este buzón de ${providerLabel}.`,
            type: "success",
          }),
        );
        return;
      }
      const messages: Record<string, string> = {
        permission_denied: "Cancelaste el permiso de Google.",
        scope_incomplete:
          "Falta el permiso gmail.readonly. Reconecta y acepta el acceso solicitado.",
        refresh_token_missing:
          "Google no entregó acceso offline. Reconecta la cuenta.",
        state_invalid_or_expired:
          "La sesión de Google venció. Inicia una conexión nueva.",
        gmail_not_configured:
          "La integración real de Gmail aún no está configurada en el servidor.",
        outlook_not_configured:
          "La integración de Outlook aún no está configurada en el servidor.",
        mailbox_limit_reached:
          "Ya alcanzaste el máximo de 2 correos conectados.",
        duplicate_mailbox: "Ese correo ya está conectado.",
        token_exchange_failed: `${providerLabel} no pudo completar la conexión.`,
      };
      setError(
        messages[mailboxError || ""] ||
          `No pudimos conectar ${providerLabel}.`,
      );
    }, 0);
    return () => window.clearTimeout(timeout);
  }, [load, searchParams, setSearchParams, show]);

  const profileFieldErrors: Record<ProfileField, string> = {
    first_name: getRequiredFieldError(profileForm.first_name),
    last_name: getRequiredFieldError(profileForm.last_name),
    email: getEmailFieldError(profileForm.email),
    phone: getPhoneFieldError(profileForm.phone),
    address: getRequiredFieldError(profileForm.address),
  };
  const profileIsDirty = (Object.keys(profileForm) as ProfileField[]).some(
    (field) => profileForm[field] !== savedProfileForm[field],
  );

  const getVisibleProfileError = (field: ProfileField) =>
    profileTouched[field] ? profileFieldErrors[field] : "";

  const markProfileFieldAsTouched = (field: ProfileField) => {
    setProfileTouched((current) => ({ ...current, [field]: true }));
  };

  const handleProfileFieldChange = (field: ProfileField, value: string) => {
    setProfileForm((current) => ({ ...current, [field]: value }));
  };

  const handleProfileSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setProfileTouched({
      first_name: true,
      last_name: true,
      email: true,
      phone: true,
      address: true,
    });
    if (Object.values(profileFieldErrors).some(Boolean)) return;

    setProfileSaving(true);
    setError("");
    try {
      const updatedUser = await updateUserProfile({
        first_name: profileForm.first_name.trim(),
        last_name: profileForm.last_name.trim(),
        email: profileForm.email.trim().toLowerCase(),
        phone: profileForm.phone.trim(),
        address: profileForm.address.trim(),
      });
      const nextProfileForm = userToProfileForm(updatedUser);
      setProfileForm(nextProfileForm);
      setSavedProfileForm(nextProfileForm);
      setProfileTouched(untouchedProfileFields);
      show({
        title: "Perfil actualizado",
        message: "Tus datos personales se guardaron correctamente.",
        type: "success",
      });
    } catch (requestError) {
      setError(
        getApiErrorMessage(
          requestError,
          "No pudimos actualizar tus datos personales.",
        ),
      );
    } finally {
      setProfileSaving(false);
    }
  };

  const updateAutomaticMode = async (enabled: boolean) => {
    if (!profile || profile.auto_mode_enabled === enabled) return;
    setBusy(true);
    setError("");
    try {
      const next = await setAutomaticMode(enabled);
      setProfile(next);
      show({
        title: enabled ? "Modo automático activado" : "Modo manual activado",
        message: enabled
          ? "Tus movimientos confiables se registrarán en el cierre diario de las 10:00 p. m."
          : "El agente volverá a pedir tu confirmación antes de guardar.",
        type: "success",
      });
    } catch (requestError) {
      setError(
        getApiErrorMessage(
          requestError,
          "No pudimos cambiar el modo automático.",
        ),
      );
    } finally {
      setBusy(false);
    }
  };

  const saveBanks = async () => {
    setBanksSaving(true);
    setError("");
    try {
      const nextProfile = await saveBankSelection(
        selectedBankIds,
        manualBanks,
      );
      const nextSelection = getBankSelection(nextProfile);
      setProfile(nextProfile);
      setSelectedBankIds(nextSelection.institutionIds);
      setManualBanks(nextSelection.manualBanks);
      setSavedBankSelection(
        getBankSelectionSignature(
          nextSelection.institutionIds,
          nextSelection.manualBanks,
        ),
      );
      show({
        title: "Bancos actualizados",
        message:
          "El agente solo procesará remitentes de los bancos que seleccionaste.",
        type: "success",
      });
    } catch (requestError) {
      setError(
        getApiErrorMessage(
          requestError,
          "No pudimos guardar tus bancos permitidos.",
        ),
      );
    } finally {
      setBanksSaving(false);
    }
  };

  const connectMailbox = async (provider: MailboxProvider) => {
    if (mailboxes.length >= MAX_MAILBOX_CONNECTIONS) {
      setError("Puedes conectar como máximo 2 correos.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      const authorization = await startMailboxAuthorization(provider);
      window.location.assign(authorization.authorization_url);
    } catch (requestError) {
      setError(
        getApiErrorMessage(
          requestError,
          `No pudimos iniciar la conexión con ${
            provider === "outlook" ? "Outlook" : "Gmail"
          }.`,
        ),
      );
      setBusy(false);
    }
  };

  const removeMailbox = async (connection: MailboxConnection) => {
    setBusy(true);
    setError("");
    try {
      await disconnectMailbox(connection.id);
      await load();
      show({
        title: "Correo desconectado",
        message: `${connection.email} dejó de ser leído por el agente.`,
        type: "success",
      });
    } catch (requestError) {
      setError(
        getApiErrorMessage(
          requestError,
          "No pudimos desconectar el correo.",
        ),
      );
    } finally {
      setBusy(false);
    }
  };

  const removeTelegram = async () => {
    setBusy(true);
    setError("");
    try {
      await disconnectTelegram();
      await load();
      show({
        title: "Telegram desconectado",
        message: "El agente dejó de enviar alertas por Telegram.",
        type: "success",
      });
    } catch (requestError) {
      setError(
        getApiErrorMessage(requestError, "No pudimos desconectar Telegram."),
      );
    } finally {
      setBusy(false);
    }
  };

  const pending = candidates.filter(
    (item) => item.status === "pending" || item.status === "needs_review",
  ).length;
  const connectedMailboxes = mailboxes.filter(isUsableMailboxConnection);
  const mailboxReady = connectedMailboxes.length > 0;
  const telegramReady = telegram?.status === "connected";
  const lastSyncedMailbox = connectedMailboxes
    .filter((item) => item.last_synced_at)
    .sort((left, right) =>
      String(right.last_synced_at).localeCompare(String(left.last_synced_at)),
  )[0];
  const lastSync = formatDateTime(lastSyncedMailbox?.last_synced_at);
  const bankSelectionIsDirty =
    getBankSelectionSignature(selectedBankIds, manualBanks) !==
    savedBankSelection;

  return (
    //   <section className="settings-main-grid">
    //     <div className="settings-column">
    //       <article className="settings-card">
    //         <header className="settings-card-heading">
    //           <div>
    //             <span className="settings-heading-icon"><IconUser size={19} /></span>
    //             <div><small>CUENTA</small><h2>Perfil</h2><p>Datos de tu cuenta Rédito</p></div>
    //           </div>
    //           <span className="settings-tag"><IconCheck size={13} /> Verificado</span>
    //         </header>
    //         <div className="settings-profile-grid">
    //           <label>
    //             <span>Nombre completo</span>
    //             <span className="settings-readonly-field"><IconUser size={16} />{fullName}</span>
    //           </label>
    //           <label>
    //             <span>Correo de acceso</span>
    //             <span className="settings-readonly-field"><IconAt size={16} />{user?.email || profile?.notification_email || "Sin correo"}</span>
    //           </label>
    //           <label>
    //             <span>Teléfono</span>
    //             <span className="settings-readonly-field"><IconPhone size={16} />{user?.phone || "Sin registrar"}</span>
    //           </label>
    //           <label>
    //             <span>Presupuesto base</span>
    //             <span className="settings-readonly-field"><IconCoins size={16} />{formatCurrency(profile?.gross_amount)}</span>
    //           </label>
    //         </div>
    //       </article>

    //       <article className="settings-card">
    //         <header className="settings-card-heading">
    //           <div>
    //             <span className="settings-heading-icon"><IconBrandGmail size={19} /></span>
    //             <div><small>INTEGRACIONES</small><h2>Sincronización de correo</h2><p>Lectura segura de movimientos bancarios</p></div>
    //           </div>
    //           <span className={`settings-tag${gmailReady ? " is-success" : " is-muted"}`}>{gmailReady ? "Conectado" : "Pendiente"}</span>
    //         </header>
    //         <div className="settings-connection-row">
    //           <div className="settings-connection-copy">
    //             <strong>{gmailReady ? gmail?.email : "Gmail no vinculado"}</strong>
    //             <span><IconClock size={14} />{gmailReady ? `Última sincronización: ${lastSync}` : "No se están leyendo correos nuevos"}</span>
    //           </div>
    //           {gmailReady ? (
    //             <button className="settings-text-action danger" disabled={busy} onClick={removeGmail} type="button">Desconectar</button>
    //           ) : (
    //             <button className="settings-text-action" disabled={busy} onClick={connectGmail} type="button">{gmail?.status === "reconnect_required" ? "Reconectar" : "Conectar Gmail"}</button>
    //           )}
    //         </div>
    //         <div className="settings-privacy-note">
    //           <IconShieldCheck size={17} />
    //           <p><strong>Solo datos financieros.</strong> Rédito limita el procesamiento a remitentes bancarios seleccionados y no conserva el cuerpo del correo.</p>
    //         </div>
    //       </article>

    //       <article className="settings-card settings-banks-card">
    //         <header className="settings-card-heading">
    //           <div>
    //             <span className="settings-heading-icon"><IconBuildingBank size={19} /></span>
    //             <div><small>REMITENTES PERMITIDOS</small><h2>Tus bancos</h2><p>{configuredBanks} {configuredBanks === 1 ? "institución configurada" : "instituciones configuradas"}</p></div>
    //           </div>
    //           <span className="settings-tag">{configuredBanks} activos</span>
    //         </header>
    //         <BankMultiSelect banks={banks} selectedIds={selectedIds} manualBanks={manualBanks} onSelectedIdsChange={setSelectedIds} onManualBanksChange={setManualBanks} />
    //         <button className="primary-action settings-save-action" disabled={busy || (!selectedIds.length && !manualBanks.length)} onClick={saveBanks} type="button">
    //           Guardar bancos
    //         </button>
    //       </article>
    //     </div>

    //     <div className="settings-column">
    //       <article className="settings-card settings-automation-card">
    //         <header className="settings-card-heading">
    //           <div>
    //             <span className="settings-heading-icon"><IconRobot size={19} /></span>
    //             <div><small>COMPORTAMIENTO DEL AGENTE</small><h2>Registro de gastos</h2><p>Elige cómo debe actuar tu agente</p></div>
    //           </div>
    //           <span className={`settings-tag${profile?.auto_mode_enabled ? " is-success" : ""}`}>{profile?.auto_mode_enabled ? "Automático" : "Manual"}</span>
    //         </header>

    //         <div className="settings-mode-options">
    //           <button
    //             aria-pressed={Boolean(profile?.auto_mode_enabled)}
    //             className={profile?.auto_mode_enabled ? "is-selected" : ""}
    //             disabled={busy}
    //             onClick={() => void updateAutomaticMode(true)}
    //             type="button"
    //           >
    //             <span className="settings-mode-icon"><IconBolt size={19} /></span>
    //             <span><strong>Registro automático</strong><small>Guarda movimientos confiables y te envía un resumen.</small></span>
    //             <span className="settings-mode-check"><IconCheck size={14} /></span>
    //           </button>
    //           <button
    //             aria-pressed={!profile?.auto_mode_enabled}
    //             className={!profile?.auto_mode_enabled ? "is-selected" : ""}
    //             disabled={busy}
    //             onClick={() => void updateAutomaticMode(false)}
    //             type="button"
    //           >
    //             <span className="settings-mode-icon"><IconShieldCheck size={19} /></span>
    //             <span><strong>Confirmación previa</strong><small>Espera tu aprobación por Telegram antes de registrar.</small></span>
    //             <span className="settings-mode-check"><IconCheck size={14} /></span>
    //           </button>
    //         </div>

    //         <div className="settings-summary-row">
    //           <span><IconClock size={17} /></span>
    //           <div><strong>Resumen diario</strong><small>{profile?.daily_summary_time?.slice(0, 5) || "21:00"} · zona horaria {profile?.timezone || "America/Lima"}</small></div>
    //           <span className="settings-static-switch is-on" aria-label="Resumen diario activo"><span /></span>
    //         </div>
    //         <div className="settings-future-channel"><IconBrandWhatsapp size={15} /> WhatsApp permanecerá disponible como integración futura.</div>
    //       </article>

    //       <article className="settings-card" id="pending">
    //         <header className="settings-card-heading">
    //           <div>
    //             <span className="settings-heading-icon"><IconFileSpreadsheet size={19} /></span>
    //             <div><small>BANDEJA DEL AGENTE</small><h2>Movimientos recientes</h2><p>{pending} pendientes · {confirmed} confirmados</p></div>
    //           </div>
    //           <a className="settings-card-link" href="#pending">{candidates.length ? `${candidates.length} detectados` : "Ver todos"}</a>
    //         </header>
    //         {candidates.length ? (
    //           <div className="settings-candidate-list">
    //             {candidates.slice(0, 5).map((candidate) => (
    //               <a className="settings-candidate-row" href={`/movement-review/${candidate.id}`} key={candidate.id}>
    //                 <span className={`candidate-kind ${candidate.direction}`}>{candidate.kind.slice(0, 1).toUpperCase()}</span>
    //                 <div>
    //                   <strong>{candidate.institution_name || "Banco manual"} · {candidate.description}</strong>
    //                   <small>{formatDateTime(candidate.occurred_at)} · {candidate.status.replace("_", " ")}</small>
    //                 </div>
    //                 <b>{candidate.direction === "incoming" ? "+" : "−"} S/ {candidate.amount}</b>
    //                 <IconChevronRight size={16} />
    //               </a>
    //             ))}
    //           </div>
    //         ) : (
    //           <div className="settings-empty-state"><IconFileSpreadsheet size={22} /><span><strong>Sin movimientos detectados</strong><small>Los nuevos eventos bancarios aparecerán aquí.</small></span></div>
    //         )}
    //       </article>

    //       <article className="settings-card settings-upcoming-card">
    //         <header className="settings-card-heading">
    //           <div>
    //             <span className="settings-heading-icon"><IconCloudUpload size={19} /></span>
    //             <div><small>MIGRACIÓN</small><h2>Importar gastos</h2><p>Carga movimientos desde una hoja de cálculo</p></div>
    //           </div>
    //           <span className="settings-tag is-muted">Próximamente</span>
    //         </header>
    //         <div className="settings-upload-preview">
    //           <IconCloudUpload size={24} />
    //           <span><strong>CSV o Excel</strong><small>La importación masiva estará disponible en una próxima versión.</small></span>
    //         </div>
    //       </article>

    //       <article className="settings-memory-card">
    //         <span><IconBrain size={22} /></span>
    //         <div>
    //           <small>MEMORIA DEL AGENTE</small>
    //           <h2>Aprende de tus correcciones</h2>
    //           <p>Las asociaciones confirmadas ayudan a clasificar mejor los próximos movimientos sin guardar el contenido de tus correos.</p>
    //         </div>
    //         <span className="settings-memory-count">{confirmed}</span>
    //       </article>
    //     </div>
    //   </section>
    // </div>
    <div>
      {/* HERO */}
      <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-end mb-6">
        <div className="">
          <h1 className="text-3xl font-[400]! tracking-tight text-redito-navy sm:text-4xl!">
            Configuración
          </h1>
          <p className="mt-2! max-w-3xl text-sm! leading-6">
            Administra tu perfil, correos bancarios, bancos permitidos y el
            comportamiento del agente financiero.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-2 rounded-full  bg-[#e2f5e8] px-3 py-2 text-xs font-semibold text-[#28c76f] dark:bg-[#334a4f] ">
            <span
              className={[
                "h-2 w-2 rounded-full",
                mailboxReady && telegramReady ? "bg-[#29c76f]" : "bg-yellow-500",
              ].join(" ")}
            ></span>
            {mailboxReady && telegramReady
              ? "Agente operativo"
              : "Configuración pendiente"}
          </span>
          <span className="inline-flex items-center gap-2 rounded-full bg-[#e8e7fd] dark:bg-[#393c64] px-3 py-2 text-xs font-semibold text-[#7367f0]">
            Última sincronización:{" "}
            {lastSyncedMailbox?.last_synced_at ? lastSync : "pendiente"}
          </span>
        </div>
      </div>

      {/* STATUS CARDS */}
      <div className="mb-6 grid gap-4 md:grid-cols-3">
        <article className="card-hover rounded-3xl  bg-white dark:bg-[#1e1e22] p-4 shadow-card">
          <div className="flex items-center gap-4">
            <div className="grid h-12 w-12 bg-[#ffefe2] text-[#ff9f42] dark:bg-[#51444a] place-items-center rounded-2xl shadow-sm shrink-0">
              <IconBrandMailgun size={23} />
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-sm font-[400]! ">Total de correo</p>
              <p className="truncate text-sm font-bold ">1</p>
              <p className="mt-1 truncate text-[11px] font-[300]! ">
                Sincronizados
              </p>
            </div>
          </div>
        </article>

        <article className="card-hover rounded-3xl bg-white dark:bg-[#1e1e22] p-4 shadow-card">
          <div className="flex items-center gap-4">
            <div className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-[#e0f4f7] dark:bg-[#31485f] shadow-sm text-sky-500">
              <IconBrandTelegram />
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-sm font-[400]!">Agente Telegram</p>
              <p className="truncate text-sm font-bold! text-redito-navy">
                {telegramReady
                  ? telegram.display_name || `@${telegram.telegram_username}`
                  : "Sin vincular"}
              </p>
              <p className="mt-1 truncate text-[11px]! font-[300]!">
                {telegramReady
                  ? "Códigos y alertas interactivas activos"
                  : "Vincúlalo desde el onboarding"}
              </p>
            </div>
            {telegramReady ? (
              <button
                className="rounded-full bg-[#e2f5e8] text-[#28c76f] hover:bg-[#b0e7c2] dark:bg-[#334a4f] dark:hover:bg-[#356858] px-3 py-2 text-xs font-bold! text-redito-600 hover:bg-redito-100 cursor-pointer"
                disabled={busy}
                onClick={removeTelegram}
                type="button"
              >
                Desconectar
              </button>
            ) : (
              <span className="settings-dot" aria-label="Desconectado" />
            )}
          </div>
        </article>

        <article className="card-hover rounded-3xl  bg-white dark:bg-[#1e1e22] p-4 shadow-card">
          <div className="flex items-center gap-4">
            <div className="grid h-12 w-12 shrink-0 shadow-sm place-items-center rounded-2xl bg-[#ebebed] dark:bg-[#3c4054] text-[#808390]">
              <IconMailExclamation size={23} />
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-sm font-[400]!">Revisión pendiente</p>
              <p className="text-sm font-bold text-redito-navy">
                {pending} {pending === 1 ? "movimiento" : "movimientos"}
              </p>
              <p className="mt-1 truncate text-[11px]! font-[300]!">
                Créditos y eventos ambiguos requieren revisión.
              </p>
            </div>
            <button className="rounded-full cursor-pointer bg-[#e0f4f7] text-[#06bad1] hover:bg-[#b8e6ee] dark:bg-[#31485f] dark:hover:bg-[#30647a] bg-redito-50 px-3 py-2 text-xs font-bold! text-redito-600 hover:bg-redito-100">
              Revisar
            </button>
          </div>
        </article>

        {/* <article className="settings-status-card">
           <span className={`settings-status-icon gmail${gmailReady ? " is-connected" : ""}`}><IconBrandGmail size={23} /></span>
           <div>
             <small>Gmail bancario</small>
             <strong>{gmailReady ? gmail?.email : gmail?.status === "reconnect_required" ? "Requiere reconexión" : "Sin conexión"}</strong>
             <p>{gmailReady ? `${gmail?.sync_mode === "push" ? "Push activo" : "Revisión cada 15 min"} · ${lastSync}` : "Conecta el buzón para detectar movimientos"}</p>
           </div>
           {gmailReady ? (
             <button className="settings-status-action" disabled={busy} onClick={removeGmail} type="button">Desconectar</button>
           ) : (
             <button className="settings-status-action is-primary" disabled={busy} onClick={connectGmail} type="button">{gmail?.status === "reconnect_required" ? "Reconectar" : "Conectar"}</button>
           )}
       </article> */}
      </div>

      {error && (
        <div
          className="mb-6 rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 dark:border-red-900/60 dark:bg-red-950/30 dark:text-red-200"
          role="alert"
        >
          {error}
        </div>
      )}

      {/* GRID PRINCIPAL */}
      <div className="grid gap-6 xl:grid-cols-[1.08fr_.92fr]">
        <div className="space-y-6">
          {/* PERFIL  */}
          <article
            id="perfil"
            className="rounded-4xl bg-white dark:bg-[#1e1e22] p-5 shadow-card sm:p-6"
          >
            <div className="mb-6 flex items-start justify-between gap-4">
              <div className="flex items-center gap-4">
                <div className="grid h-12 w-12 place-items-center shadow-sm rounded-2xl bg-[#e8e7fd] dark:bg-[#393c64] text-[#7367f0]">
                  <IconUser />
                </div>
                <div>
                  <h2 className="text-xl font-[400]! text-redito-navy">
                    Perfil
                  </h2>
                  <p className="text-sm font-[300]">
                    Actualiza tu información personal.
                  </p>
                </div>
              </div>
              <span className="hidden rounded-full bg-[#e2f5e8] text-[#28c76f] dark:bg-[#334a4f] px-3 py-1.5 text-xs font-bold! sm:inline-flex">
                Verificado
              </span>
            </div>

            <form
              className="grid gap-4"
              noValidate
              onSubmit={handleProfileSubmit}
            >
              <div className="grid gap-4 sm:grid-cols-2">
                <AuthInput
                  compact
                  id="profile-first-name"
                  name="first_name"
                  label="Nombre"
                  autoComplete="given-name"
                  placeholder="Tu nombre"
                  value={profileForm.first_name}
                  error={getVisibleProfileError("first_name")}
                  disabled={profileSaving}
                  onBlur={() => markProfileFieldAsTouched("first_name")}
                  onChange={(event) =>
                    handleProfileFieldChange("first_name", event.target.value)
                  }
                />

                <AuthInput
                  compact
                  id="profile-last-name"
                  name="last_name"
                  label="Apellido"
                  autoComplete="family-name"
                  placeholder="Tu apellido"
                  value={profileForm.last_name}
                  error={getVisibleProfileError("last_name")}
                  disabled={profileSaving}
                  onBlur={() => markProfileFieldAsTouched("last_name")}
                  onChange={(event) =>
                    handleProfileFieldChange("last_name", event.target.value)
                  }
                />

                <AuthInput
                  compact
                  id="profile-email"
                  name="email"
                  label="Correo electrónico"
                  type="email"
                  autoComplete="email"
                  placeholder="hola@correo.com"
                  value={profileForm.email}
                  error={getVisibleProfileError("email")}
                  disabled={true}
                  onBlur={() => markProfileFieldAsTouched("email")}
                  onChange={(event) =>
                    handleProfileFieldChange("email", event.target.value)
                  }
                />

                <AuthInput
                  compact
                  id="profile-phone"
                  name="phone"
                  label="Teléfono"
                  type="tel"
                  autoComplete="tel"
                  inputMode="tel"
                  placeholder="+51 999 999 999"
                  value={profileForm.phone}
                  error={getVisibleProfileError("phone")}
                  disabled={true}
                  onBlur={() => markProfileFieldAsTouched("phone")}
                  onChange={(event) =>
                    handleProfileFieldChange("phone", event.target.value)
                  }
                />

                <div className="sm:col-span-2">
                  <AuthInput
                    compact
                    id="profile-address"
                    name="address"
                    label="Dirección"
                    autoComplete="street-address"
                    placeholder="Ciudad o dirección"
                    value={profileForm.address}
                    error={getVisibleProfileError("address")}
                    disabled={profileSaving}
                    onBlur={() => markProfileFieldAsTouched("address")}
                    onChange={(event) =>
                      handleProfileFieldChange("address", event.target.value)
                    }
                  />
                </div>
              </div>

              <div className="flex flex-col gap-3 pt-4  sm:flex-row sm:items-center sm:justify-between">
                <p className="text-[11px]! leading-5 opacity-65">
                  Estos datos también identifican tus alertas y resúmenes.
                </p>
                <button
                  className="inline-flex min-h-10 shrink-0 cursor-pointer items-center justify-center gap-2 rounded-xl bg-[#7367f0] px-4 text-xs font-bold! text-white transition hover:bg-[#6559dc] disabled:cursor-not-allowed disabled:opacity-50"
                  disabled={profileSaving || !profileIsDirty}
                  type="submit"
                >
                  <IconDeviceFloppy size={16} />
                  {profileSaving ? "Guardando..." : "Guardar cambios"}
                </button>
              </div>
            </form>
          </article>

          <IntegrationBanksCard
            banks={banks}
            dirty={bankSelectionIsDirty}
            manualBanks={manualBanks}
            onManualBanksChange={setManualBanks}
            onSave={() => void saveBanks()}
            onSelectedIdsChange={setSelectedBankIds}
            saving={banksSaving}
            selectedIds={selectedBankIds}
          />
        </div>

        <div className="space-y-6">
          <article
            id="automatizacion"
            className="rounded-4xl bg-white p-5 shadow-card dark:bg-[#1e1e22] sm:p-6"
          >
            <div className="mb-6 flex items-start justify-between gap-4">
              <div className="flex items-center gap-4">
                <div className="grid h-12 w-12 place-items-center rounded-2xl bg-[#e2f5e8] text-[#28c76f] shadow-sm dark:bg-[#334a4f]">
                  <IconBolt />
                </div>
                <div>
                  <h2 className="text-xl font-[400]! text-redito-navy">
                    Registro de movimientos
                  </h2>
                  <p className="text-sm font-[300]">
                    Decide cómo debe actuar tu agente.
                  </p>
                </div>
              </div>
              <span
                className={[
                  "rounded-full px-3 py-1.5 text-xs font-bold!",
                  profile?.auto_mode_enabled
                    ? "bg-[#e2f5e8] text-[#28c76f] dark:bg-[#334a4f]"
                    : "bg-[#ebebed] text-[#696c78] dark:bg-[#3c4054] dark:text-[#c4c6cf]",
                ].join(" ")}
              >
                {profile?.auto_mode_enabled ? "Automático" : "Manual"}
              </span>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <button
                aria-pressed={Boolean(profile?.auto_mode_enabled)}
                className={[
                  "flex cursor-pointer items-start gap-3 rounded-2xl border p-4 text-left transition",
                  profile?.auto_mode_enabled
                    ? "border-[#28c76f] bg-[#f0fbf4] dark:bg-[#263d34]"
                    : "border-[#e5e7eb] hover:border-[#28c76f] dark:border-[#3b3b42]",
                ].join(" ")}
                disabled={busy || !profile}
                onClick={() => void updateAutomaticMode(true)}
                type="button"
              >
                <IconBolt
                  className="mt-0.5 shrink-0 text-[#28c76f]"
                  size={19}
                />
                <span>
                  <strong className="block text-sm">Automático</strong>
                  <small className="mt-1 block text-xs leading-5 opacity-70">
                    Registra una sola vez las transacciones confiables del día.
                  </small>
                </span>
              </button>

              <button
                aria-pressed={Boolean(profile && !profile.auto_mode_enabled)}
                className={[
                  "flex cursor-pointer items-start gap-3 rounded-2xl border p-4 text-left transition",
                  profile && !profile.auto_mode_enabled
                    ? "border-[#7367f0] bg-[#f4f3ff] dark:bg-[#302f4b]"
                    : "border-[#e5e7eb] hover:border-[#7367f0] dark:border-[#3b3b42]",
                ].join(" ")}
                disabled={busy || !profile}
                onClick={() => void updateAutomaticMode(false)}
                type="button"
              >
                <IconShieldCheck
                  className="mt-0.5 shrink-0 text-[#7367f0]"
                  size={19}
                />
                <span>
                  <strong className="block text-sm">Manual</strong>
                  <small className="mt-1 block text-xs leading-5 opacity-70">
                    Solicita tu confirmación antes de guardar.
                  </small>
                </span>
              </button>
            </div>

            <div className="mt-5 flex items-center gap-3 rounded-2xl bg-[#f7f7f9] px-4 py-3 dark:bg-[#29292e]">
              <IconClock className="shrink-0 text-[#7367f0]" size={20} />
              <div>
                <strong className="block text-sm">Resumen diario</strong>
                <span className="text-xs opacity-70">
                  {(profile?.daily_summary_time || "22:00").slice(0, 5)} ·{" "}
                  {profile?.timezone || "America/Lima"} · sin duplicados
                </span>
              </div>
            </div>
          </article>

           {/* CORREOS  */}
          <MailboxConnectionsCard
            busy={busy}
            mailboxes={mailboxes}
            onConnect={(provider) => void connectMailbox(provider)}
            onDisconnect={(connection) => void removeMailbox(connection)}
          />
        </div>
      </div>
    </div>
  );
}
