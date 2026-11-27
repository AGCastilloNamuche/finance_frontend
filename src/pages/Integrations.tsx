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
import { useNavigate, useSearchParams } from "react-router-dom";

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
  getCardAccountAssociation,
  getCandidates,
  getFinancialInstitutions,
  getMailboxConnections,
  getOnboardingProfile,
  getTelegramConnection,
  isUsableMailboxConnection,
  MAX_MAILBOX_CONNECTIONS,
  saveBankSelection,
  setAutomationMode,
  updateOnboardingProfile,
  updateCardAccountAssociation,
  startMailboxAuthorization,
  type FinancialInstitution,
  type CardAccountAssociationReview,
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
  const navigate = useNavigate();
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
  const [cardAccountReview, setCardAccountReview] =
    useState<CardAccountAssociationReview>({ available: false });
  const [cardAccountChoice, setCardAccountChoice] =
    useState<"yes" | "partial" | "no" | null>(null);
  const [linkedAccountReferences, setLinkedAccountReferences] = useState<string[]>([]);
  const [associationEditing, setAssociationEditing] = useState(false);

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
        associationData,
      ] =
        await Promise.all([
          getOnboardingProfile(),
          getMailboxConnections(),
          getTelegramConnection(),
          getCandidates(),
          getUserProfile(),
          getFinancialInstitutions(),
          getCardAccountAssociation(),
        ]);
      setProfile(profileData);
      setMailboxes(mailboxData);
      setTelegram(telegramData);
      setCandidates(candidateData);
      setBanks(bankData);
      setCardAccountReview(associationData);
      setCardAccountChoice(
        associationData.status && associationData.status !== "pending"
          ? associationData.status
          : null,
      );
      setLinkedAccountReferences(associationData.linked_account_references || []);
      setAssociationEditing(false);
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

  const saveCardAccountAssociation = async (
    answer: "yes" | "partial" | "no",
  ) => {
    if (answer === "partial") {
      const total = cardAccountReview.account_references?.length || 0;
      if (!linkedAccountReferences.length || linkedAccountReferences.length >= total) {
        show({
          title: "Selección incompleta",
          message: "Para responder parcialmente, selecciona al menos una cuenta, pero no todas.",
          type: "error",
        });
        return;
      }
    }
    setBusy(true);
    try {
      const updated = await updateCardAccountAssociation(
        answer,
        answer === "partial" ? linkedAccountReferences : [],
      );
      setCardAccountReview(updated);
      setCardAccountChoice(answer);
      setLinkedAccountReferences(updated.linked_account_references || []);
      setAssociationEditing(false);
      setProfile(await getOnboardingProfile());
      show({
        title: "Asociación guardada",
        message: "Usaremos esta confirmación para interpretar correctamente las referencias del banco.",
        type: "success",
      });
    } catch (requestError) {
      show({
        title: "No pudimos guardar la respuesta",
        message: getApiErrorMessage(requestError, "Inténtalo nuevamente."),
        type: "error",
      });
    } finally {
      setBusy(false);
    }
  };

  useEffect(() => {
    const timeout = window.setTimeout(() => void load(), 0);
    return () => window.clearTimeout(timeout);
  }, [load]);

  useEffect(() => {
    const backgroundWorkActive =
      profile?.income_reference_status === "pending" ||
      profile?.initial_today_sync_status === "queued" ||
      profile?.initial_today_sync_status === "running" ||
      (cardAccountReview.status === "pending" && !associationEditing);
    if (!backgroundWorkActive) return;
    const interval = window.setInterval(() => {
      void Promise.all([
        getOnboardingProfile(),
        getCardAccountAssociation(),
      ])
        .then(([nextProfile, nextAssociation]) => {
          setProfile(nextProfile);
          setCardAccountReview(nextAssociation);
          if (nextAssociation.status && nextAssociation.status !== "pending") {
            setCardAccountChoice(nextAssociation.status);
            setLinkedAccountReferences(nextAssociation.linked_account_references || []);
          }
        })
        .catch(() => undefined);
    }, 4000);
    return () => window.clearInterval(interval);
  }, [
    associationEditing,
    cardAccountReview.status,
    profile?.income_reference_status,
    profile?.initial_today_sync_status,
  ]);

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
        gmail_connection_unavailable:
          "Google tardó demasiado en responder. Tu configuración está segura; vuelve a conectar el buzón en unos segundos.",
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

  const updateAutomaticMode = async (mode: OnboardingProfile["automation_mode"]) => {
    if (!profile || profile.automation_mode === mode) return;
    setBusy(true);
    setError("");
    try {
      const next = await setAutomationMode(mode);
      setProfile(next);
      show({
        title: mode === "manual" ? "Modo manual activado" : "Automatización actualizada",
        message: mode === "safe_immediate"
          ? "Los movimientos que superen todas las validaciones se registrarán al detectarse."
          : mode === "daily_batch"
            ? "Los movimientos confiables se registrarán en el cierre diario."
            : "El agente pedirá tu confirmación antes de guardar.",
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

  const resolveIncomeReference = async (
    last4: string,
    referenceKind: "account" | "card" | "wallet",
  ) => {
    setBusy(true);
    setError("");
    try {
      const next = await updateOnboardingProfile({
        income_account_last4: last4,
        income_reference_kind: referenceKind,
      });
      setProfile(next);
      show({ title: "Cuenta sueldo asociada", message: `Guardamos únicamente la referencia •${last4}.`, type: "success" });
    } catch (requestError) {
      setError(getApiErrorMessage(requestError, "No pudimos asociar esta referencia."));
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
        <article className="card-hover rounded-3xl p-4  bg-white  border border-gray-100  dark:border-[#3b3b42] dark:bg-[#29292e]">
          <div className="flex items-center gap-4">
            <div className="grid h-12 w-12 bg-[#ffefe2] text-[#ff9f42] dark:bg-[#51444a] place-items-center rounded-2xl shadow-sm shrink-0">
              <IconBrandMailgun size={23} />
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-sm font-[400]! ">Correos configurados</p>
              <p className="truncate text-sm font-bold ">{connectedMailboxes.length} de {mailboxes.length}</p>
              <p className="mt-1 truncate text-[11px] font-[300]! ">
                Con permiso de lectura activo
              </p>
            </div>
          </div>
        </article>

        <article className="card-hover rounded-3xl p-4 shadow-card bg-white  border border-gray-100  dark:border-[#3b3b42] dark:bg-[#29292e]">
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

        <article className="card-hover rounded-3xl p-4 bg-white  border border-gray-100  dark:border-[#3b3b42] dark:bg-[#29292e] shadow-card">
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
            <button
              className="rounded-full cursor-pointer bg-[#e0f4f7] text-[#06bad1] hover:bg-[#b8e6ee] dark:bg-[#31485f] dark:hover:bg-[#30647a] bg-redito-50 px-3 py-2 text-xs font-bold! text-redito-600 hover:bg-redito-100"
              onClick={() => navigate("/movement-reviews")}
              type="button"
            >
              Revisar
            </button>
          </div>
        </article>
      </div>

      <div className="mb-6 flex items-start gap-3 rounded-2xl border border-sky-100 bg-sky-50 px-4 py-3 text-sm text-sky-900 dark:border-sky-400/20 dark:bg-sky-400/10 dark:text-sky-100">
        <IconShieldCheck className="mt-0.5 shrink-0" size={20} />
        <div><strong>Qué lee Rédito</strong><p className="mt-1 text-xs leading-5 opacity-80">Solo usa correos bancarios compatibles para detectar movimientos y documentos. No envía correos, no muestra contraseñas y siempre deja las lecturas dudosas para tu confirmación.</p></div>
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
            className="rounded-4xl bg-white  border border-gray-100  dark:border-[#3b3b42] dark:bg-[#29292e] p-5 shadow-card sm:p-6"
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
                  className="bg-transparent!"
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
                  className="bg-transparent!"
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
                  className="bg-transparent!"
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
                  className="bg-transparent!"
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
                    className="bg-transparent!"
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
            className="rounded-4xl bg-white  border border-gray-100  dark:border-[#3b3b42] dark:bg-[#29292e] shadow-card sm:p-6"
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
                  profile?.automation_mode !== "manual"
                    ? "bg-[#e2f5e8] text-[#28c76f] dark:bg-[#334a4f]"
                    : "bg-[#ebebed] text-[#696c78] dark:bg-[#3c4054] dark:text-[#c4c6cf]",
                ].join(" ")}
              >
                {profile?.automation_mode === "safe_immediate"
                  ? "Seguro inmediato"
                  : profile?.automation_mode === "daily_batch"
                    ? "Lote diario"
                    : "Manual"}
              </span>
            </div>

            <div className="grid gap-3 lg:grid-cols-3">
              <button
                aria-pressed={profile?.automation_mode === "safe_immediate"}
                className={[
                  "flex cursor-pointer items-start gap-3 rounded-2xl border p-4 text-left transition",
                  profile?.automation_mode === "safe_immediate"
                    ? "border-[#28c76f] bg-[#f0fbf4] dark:bg-[#263d34]"
                    : "border-[#e5e7eb] hover:border-[#28c76f] dark:border-[#3b3b42]",
                ].join(" ")}
                disabled={busy || !profile}
                onClick={() => void updateAutomaticMode("safe_immediate")}
                type="button"
              >
                <IconBolt
                  className="mt-0.5 shrink-0 text-[#28c76f]"
                  size={19}
                />
                <span>
                  <strong className="block text-sm">Seguro inmediato</strong>
                  <small className="mt-1 block text-xs leading-5 opacity-70">
                    Registra al instante solo si supera todas las validaciones.
                  </small>
                </span>
              </button>

              <button
                aria-pressed={profile?.automation_mode === "daily_batch"}
                className={[
                  "flex cursor-pointer items-start gap-3 rounded-2xl border p-4 text-left transition",
                  profile?.automation_mode === "daily_batch"
                    ? "border-[#7367f0] bg-[#f4f3ff] dark:bg-[#302f4b]"
                    : "border-[#e5e7eb] hover:border-[#7367f0] dark:border-[#3b3b42]",
                ].join(" ")}
                disabled={busy || !profile}
                onClick={() => void updateAutomaticMode("daily_batch")}
                type="button"
              >
                <IconShieldCheck
                  className="mt-0.5 shrink-0 text-[#7367f0]"
                  size={19}
                />
                <span>
                  <strong className="block text-sm">Lote diario</strong>
                  <small className="mt-1 block text-xs leading-5 opacity-70">
                    Registra los confiables juntos en el cierre diario.
                  </small>
                </span>
              </button>

              <button
                aria-pressed={profile?.automation_mode === "manual"}
                className={[
                  "flex cursor-pointer items-start gap-3 rounded-2xl border p-4 text-left transition",
                  profile?.automation_mode === "manual"
                    ? "border-[#7367f0] bg-[#f4f3ff] dark:bg-[#302f4b]"
                    : "border-[#e5e7eb] hover:border-[#7367f0] dark:border-[#3b3b42]",
                ].join(" ")}
                disabled={busy || !profile}
                onClick={() => void updateAutomaticMode("manual")}
                type="button"
              >
                <IconShieldCheck className="mt-0.5 shrink-0 text-[#7367f0]" size={19} />
                <span>
                  <strong className="block text-sm">Manual</strong>
                  <small className="mt-1 block text-xs leading-5 opacity-70">
                    Solicita tu confirmación antes de guardar.
                  </small>
                </span>
              </button>
            </div>

            <div className="mt-5 flex items-center gap-3 rounded-2xl bg-[#f7f7f9] px-4 py-3 dark:bg-[#2f2f33]">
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

            {profile && (
            <article className="rounded-4xl bg-white  border border-gray-100  dark:border-[#3b3b42] dark:bg-[#29292e] p-5 shadow-card  sm:p-6">
              <h2 className="text-xl font-[400]! text-redito-navy">Cuenta o tarjeta sueldo</h2>
              {profile.initial_today_sync_status !== "not_started" && (
                <p className="mt-2 text-sm opacity-75">
                  {profile.initial_today_sync_status === "queued" && "Sincronización inicial de los movimientos de hoy en cola…"}
                  {profile.initial_today_sync_status === "running" && "Sincronizando por única vez los movimientos de hoy…"}
                  {profile.initial_today_sync_status === "completed" && `Sincronización inicial completada: ${profile.initial_today_sync_summary.candidates ?? 0} movimiento(s) detectado(s).`}
                  {profile.initial_today_sync_status === "failed" && "La sincronización inicial no pudo completarse. Puedes revisar tus movimientos desde Telegram."}
                </p>
              )}
              <p className="mt-2 text-sm opacity-75">
                {profile.income_reference_status === "pending" && "Buscando una referencia inequívoca en los correos del banco seleccionado…"}
                {profile.income_reference_status === "resolved" && `Detectada automáticamente: •${profile.income_account_last4}`}
                {profile.income_reference_status === "provided" && `Ingresada manualmente: •${profile.income_account_last4}`}
                {profile.income_reference_status === "not_found" && "No encontramos una referencia segura. Puedes ingresarla más adelante."}
                {profile.income_reference_status === "needs_review" && "Encontramos varias referencias equivalentes. Elige la correcta; no seleccionaremos una al azar."}
              </p>
              {profile.income_reference_status === "needs_review" && (
                <div className="mt-4 flex flex-wrap gap-2">
                  {profile.income_reference_candidates.map((item) => (
                    <button
                      className="secondary-action"
                      disabled={busy}
                      key={`${item.reference_kind}-${item.last4}`}
                      onClick={() => void resolveIncomeReference(
                        item.last4,
                        item.reference_kind === "unknown" ? "account" : item.reference_kind,
                      )}
                      type="button"
                    >
                      {item.reference_kind === "wallet" ? "Billetera" : item.reference_kind === "card" ? "Tarjeta de débito" : "Cuenta"} •{item.last4}
                    </button>
                  ))}
                </div>
              )}
              {cardAccountReview.available && (
                <div className="mt-5 rounded-2xl border border-[#dedbea] bg-[#faf9ff] p-4 dark:border-[#474552] dark:bg-[#302f36]">
                  {cardAccountReview.status !== "pending" && !associationEditing ? (
                    <div>
                      <h3 className="text-base font-semibold text-redito-navy">
                        Asociación confirmada
                      </h3>
                      <p className="mt-2 text-sm leading-6 opacity-80">
                        {cardAccountReview.status === "no"
                          ? `La tarjeta •${cardAccountReview.card_last4} no está vinculada a las cuentas verificadas de ${cardAccountReview.institution_name}.`
                          : `La tarjeta •${cardAccountReview.card_last4} está vinculada a ${(cardAccountReview.linked_account_references || []).map((value) => `Cuenta •${value}`).join(", ")} en ${cardAccountReview.institution_name}.`}
                      </p>
                      <p className="mt-2 text-xs opacity-65">
                        Confirmado {cardAccountReview.response_source === "telegram" ? "por Telegram" : "en Integraciones"} · {formatDateTime(cardAccountReview.responded_at)}
                      </p>
                      <button
                        className="mt-3 rounded-lg border border-[#7367f0]/40 px-3 py-2 text-xs font-semibold text-[#7367f0] transition hover:bg-[#7367f0]/10"
                        onClick={() => setAssociationEditing(true)}
                        type="button"
                      >
                        Cambiar respuesta
                      </button>
                    </div>
                  ) : (
                    <div>
                      <h3 className="text-base font-semibold text-redito-navy">
                        Confirma la relación entre tarjeta y cuentas
                      </h3>
                      <p className="mt-2 text-sm leading-6 opacity-80">
                        Encontramos {(cardAccountReview.account_references || []).map((value) => `Cuenta •${value}`).join(", ")} verificadas en {cardAccountReview.institution_name}. ¿Pertenecen o están asociadas a tu tarjeta •{cardAccountReview.card_last4}?
                      </p>
                      <div className="mt-4 grid max-w-md grid-cols-3 gap-2">
                        {(["yes", "partial", "no"] as const).map((answer) => {
                          const selected = cardAccountChoice === answer;
                          const partialUnavailable = answer === "partial" && (cardAccountReview.account_references || []).length < 2;
                          return (
                            <button
                              aria-pressed={selected}
                              className={[
                                "h-11 rounded-xl border px-3 text-sm font-semibold transition",
                                selected
                                  ? "border-[#15c7bd] bg-[#15c7bd] text-white shadow-sm"
                                  : "border-[#d4d1df] bg-white/70 hover:border-[#7367f0] dark:border-[#53515d] dark:bg-[#242428]",
                              ].join(" ")}
                              disabled={busy || partialUnavailable}
                              key={answer}
                              onClick={() => {
                                setAssociationEditing(true);
                                setCardAccountChoice(answer);
                                if (answer === "partial") {
                                  setLinkedAccountReferences(cardAccountReview.linked_account_references || []);
                                } else {
                                  void saveCardAccountAssociation(answer);
                                }
                              }}
                              type="button"
                            >
                              {answer === "yes" ? "Sí" : answer === "partial" ? "Parcialmente" : "No"}
                            </button>
                          );
                        })}
                      </div>
                      {cardAccountChoice === "partial" && (
                        <div className="mt-4">
                          <p className="text-sm font-medium">Selecciona las cuentas que sí pertenecen:</p>
                          <div className="mt-2 flex flex-wrap gap-2">
                            {(cardAccountReview.account_references || []).map((value) => {
                              const selected = linkedAccountReferences.includes(value);
                              return (
                                <button
                                  aria-pressed={selected}
                                  className={[
                                    "h-10 rounded-xl border px-4 text-sm font-semibold transition",
                                    selected
                                      ? "border-[#15c7bd] bg-[#15c7bd]/15 text-[#0e8f88]"
                                      : "border-[#d4d1df] dark:border-[#53515d]",
                                  ].join(" ")}
                                  disabled={busy}
                                  key={value}
                                  onClick={() => setLinkedAccountReferences((current) =>
                                    selected
                                      ? current.filter((item) => item !== value)
                                      : [...current, value],
                                  )}
                                  type="button"
                                >
                                  {selected ? "✓ " : ""}Cuenta •{value}
                                </button>
                              );
                            })}
                          </div>
                          <button
                            className="mt-3 h-10 rounded-xl bg-[#15c7bd] px-4 text-sm font-semibold text-white"
                            disabled={busy}
                            onClick={() => void saveCardAccountAssociation("partial")}
                            type="button"
                          >
                            Guardar selección
                          </button>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}
            </article>
          )}
        </div>
      </div>
    </div>
  );
}
