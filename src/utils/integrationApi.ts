import { api, setAuthTokens, type AuthTokens } from "./api";

export type FinancialInstitution = {
  id: string;
  code: string;
  name: string;
  country_code: string;
  brand_color: string;
  logo_url: string;
  parser_key: string;
};

export type ManualBank = { name: string; sender: string };

export type SelectedBank = {
  id: string;
  institution: string | null;
  institution_detail: FinancialInstitution | null;
  custom_name: string;
  custom_sender: string;
  is_active: boolean;
};

export type OnboardingStep = "budget" | "banks" | "gmail" | "telegram" | "complete";

export type OnboardingProfile = {
  gross_amount: string | null;
  labor_relationship: string | null;
  execution_day: number | null;
  income_institution: string | null;
  income_institution_detail: FinancialInstitution | null;
  income_account_last4: string;
  current_step: OnboardingStep;
  notification_email: string;
  timezone: string;
  whatsapp_opt_in: boolean;
  auto_mode_enabled: boolean;
  automation_mode: "manual" | "safe_immediate" | "daily_batch";
  income_reference_status: "provided" | "pending" | "resolved" | "needs_review" | "not_found";
  income_reference_source: string;
  income_reference_detected_at: string | null;
  income_reference_candidates: Array<{
    last4: string;
    reference_kind: "account" | "card" | "wallet" | "unknown";
    priority: number;
    count: number;
  }>;
  initial_today_sync_status: "not_started" | "queued" | "running" | "completed" | "failed";
  initial_today_sync_started_at: string | null;
  initial_today_sync_completed_at: string | null;
  initial_today_sync_summary: {
    messages?: number;
    candidates?: number;
    pending?: number;
    registered?: number;
  };
  initial_today_sync_error: string;
  ignored_read_count: number;
  daily_summary_time: string;
  completed_at: string | null;
  selected_banks: SelectedBank[];
  gmail_connected: boolean;
  whatsapp_verified: boolean;
  telegram_verified: boolean;
};

export type MailboxConnection = {
  id: string;
  provider: MailboxProvider;
  email: string;
  status: "pending" | "connected" | "error" | "revoked" | "reconnect_required";
  is_mock: boolean;
  scopes: string[];
  sync_mode: "poll" | "push";
  connected_at: string | null;
  revoked_at: string | null;
  watch_expiration: string | null;
  last_synced_at: string | null;
  last_error: string;
};

export type MailboxProvider = "gmail" | "outlook";

export const GMAIL_READONLY_SCOPE = "https://www.googleapis.com/auth/gmail.readonly";
export const OUTLOOK_READONLY_SCOPE = "Mail.Read";
export const MAX_MAILBOX_CONNECTIONS = 2;

export const isUsableMailboxConnection = (connection: MailboxConnection | null | undefined) => Boolean(
  connection
  && connection.status === "connected"
  && !connection.is_mock
  && (
    connection.provider === "gmail"
      ? connection.scopes.includes(GMAIL_READONLY_SCOPE)
      : connection.scopes.some((scope) => scope.toLowerCase() === OUTLOOK_READONLY_SCOPE.toLowerCase())
  ),
);

export const isUsableGmailConnection = (connection: MailboxConnection | null | undefined) => (
  connection?.provider === "gmail" && isUsableMailboxConnection(connection)
);

export type WhatsAppConnection = {
  phone?: string;
  status: "pending" | "connected" | "error" | "disconnected";
  opt_in?: boolean;
  verified_at?: string | null;
};

export type TelegramConnection = {
  status: "pending" | "awaiting_code" | "connected" | "error" | "disconnected";
  telegram_username?: string;
  display_name?: string;
  opt_in?: boolean;
  verified_at?: string | null;
  bot_username?: string;
  agent_active?: boolean;
  last_error?: string;
};

export type CardAccountAssociationReview = {
  available: boolean;
  id?: string;
  institution?: string;
  institution_name?: string;
  card_last4?: string;
  account_references?: string[];
  linked_account_references?: string[];
  status?: "pending" | "yes" | "partial" | "no";
  response_source?: string;
  responded_at?: string | null;
};

export type TelegramStartResponse = TelegramConnection & {
  bot_url: string;
  connect_expires_at: string;
};

export type FinancialEventCandidate = {
  id: string;
  institution: string | null;
  institution_name: string | null;
  kind: "deposit" | "payment" | "transfer" | "credit";
  direction: "incoming" | "outgoing";
  amount: string;
  currency: string;
  counterparty: string;
  description: string;
  occurred_at: string;
  account_hint: string;
  reference_kind: "account" | "card" | "wallet" | "unknown";
  confidence: string;
  status: "pending" | "needs_review" | "confirmed" | "discarded" | "reverted";
  auto_eligible: boolean;
  account: string | null;
  account_name: string | null;
  category: string | null;
  category_name: string | null;
  transaction: string | null;
  debt: string | null;
  is_credit_card_payment: boolean;
  is_internal_transfer?: boolean;
  source_account_hint?: string;
  destination_account_hint?: string;
  destination_account?: string | null;
  destination_account_name?: string | null;
  recipient_name: string;
  destination_institution: string | null;
  destination_institution_name: string | null;
  destination_reference_hint: string;
  destination_reference_kind: "account" | "card" | "wallet" | "unknown";
  ownership_status: "own" | "third_party" | "uncertain" | "unknown";
  ownership_reason: string;
  parse_source: "rules" | "ai";
  parser_model: string;
  parser_version: string;
  parse_reason: string;
  parse_evidence: string[];
  registration_source: string;
  reverted_at: string | null;
  suggested_source_account: string | null;
  suggested_target_account: string | null;
  suggested_category: string | null;
  suggested_category_name: string;
  classification_reason: string;
  field_confidence: {
    amount: number;
    date: number;
    account: number;
    category: number;
  };
  data_warnings: string[];
};

const endpoints = {
  profile: "/api/onboarding/profile/",
  banks: "/api/onboarding/banks/",
  finalize: "/api/onboarding/finalize/",
  institutions: "/api/integrations/financial-institutions/",
  gmailAuthorize: "/api/integrations/gmail/authorize/",
  gmailConnection: "/api/integrations/gmail/connection/",
  outlookAuthorize: "/api/integrations/outlook/authorize/",
  mailboxes: "/api/integrations/mailboxes/",
  mailbox: (id: string) => `/api/integrations/mailboxes/${id}/`,
  whatsappStart: "/api/integrations/whatsapp/start/",
  whatsappVerify: "/api/integrations/whatsapp/verify/",
  whatsappConnection: "/api/integrations/whatsapp/connection/",
  telegramStart: "/api/integrations/telegram/start/",
  telegramVerify: "/api/integrations/telegram/verify/",
  telegramConnection: "/api/integrations/telegram/connection/",
  automation: "/api/integrations/automation/",
  cardAccountAssociation: "/api/integrations/card-account-association/",
  candidates: "/api/integrations/candidates/",
  candidate: (id: string) => `/api/integrations/candidates/${id}/`,
  confirmCandidate: (id: string) => `/api/integrations/candidates/${id}/confirm/`,
  discardCandidate: (id: string) => `/api/integrations/candidates/${id}/discard/`,
  undoCandidate: (id: string) => `/api/integrations/candidates/${id}/undo/`,
} as const;

export const getOnboardingProfile = async () => (await api.get<OnboardingProfile>(endpoints.profile)).data;
export const updateOnboardingProfile = async (
  payload: Partial<OnboardingProfile> & { income_reference_kind?: "account" | "card" | "wallet" },
) => (await api.patch<OnboardingProfile>(endpoints.profile, payload)).data;
export const getCardAccountAssociation = async () => (
  await api.get<CardAccountAssociationReview>(endpoints.cardAccountAssociation)
).data;
export const updateCardAccountAssociation = async (
  status: "yes" | "partial" | "no",
  accountReferences: string[] = [],
) => (
  await api.patch<CardAccountAssociationReview>(endpoints.cardAccountAssociation, {
    status,
    account_references: accountReferences,
  })
).data;
export const getFinancialInstitutions = async (country?: string) => (
  await api.get<FinancialInstitution[]>(endpoints.institutions, { params: country ? { country } : undefined })
).data;
export const saveBankSelection = async (institutionIds: string[], customBanks: ManualBank[]) => (
  await api.put<OnboardingProfile>(endpoints.banks, { institution_ids: institutionIds, custom_banks: customBanks })
).data;
export const startGmailAuthorization = async (returnPath: "/onboarding" | "/settings" = "/onboarding") => (
  await api.post<{ authorization_url: string; state: string }>(endpoints.gmailAuthorize, { return_path: returnPath })
).data;
export const getGmailConnection = async () => (await api.get<MailboxConnection>(endpoints.gmailConnection)).data;
export const disconnectGmail = async () => { await api.delete(endpoints.gmailConnection); };
export const getMailboxConnections = async () => (
  await api.get<MailboxConnection[]>(endpoints.mailboxes)
).data;
export const startMailboxAuthorization = async (
  provider: MailboxProvider,
  returnPath: "/settings" = "/settings",
) => (
  await api.post<{ authorization_url: string; state: string }>(
    provider === "gmail" ? endpoints.gmailAuthorize : endpoints.outlookAuthorize,
    { return_path: returnPath },
  )
).data;
export const disconnectMailbox = async (id: string) => {
  await api.delete(endpoints.mailbox(id));
};
export const startWhatsAppVerification = async (phone: string) => (
  await api.post<{ status: string; phone: string; debug_code?: string }>(endpoints.whatsappStart, { phone, opt_in: true })
).data;
export const verifyWhatsApp = async (code: string) => (await api.post<WhatsAppConnection>(endpoints.whatsappVerify, { code })).data;
export const getWhatsAppConnection = async () => (await api.get<WhatsAppConnection>(endpoints.whatsappConnection)).data;
export const startTelegramConnection = async () => (
  await api.post<TelegramStartResponse>(endpoints.telegramStart, { opt_in: true })
).data;
export const verifyTelegram = async (code: string) => (
  await api.post<TelegramConnection & { welcome_sent?: boolean }>(endpoints.telegramVerify, { code })
).data;
export const getTelegramConnection = async () => (
  await api.get<TelegramConnection>(endpoints.telegramConnection)
).data;
export const disconnectTelegram = async () => { await api.delete(endpoints.telegramConnection); };
export const setAutomationMode = async (automationMode: OnboardingProfile["automation_mode"]) => (
  await api.patch<OnboardingProfile>(endpoints.automation, { automation_mode: automationMode })
).data;
export const finalizeOnboarding = async () => {
  const { data } = await api.post<AuthTokens & { success: boolean }>(endpoints.finalize);
  setAuthTokens(data);
  return data;
};
export const getCandidates = async () => (await api.get<{ results: FinancialEventCandidate[] }>(endpoints.candidates)).data.results;
export const getCandidate = async (id: string) => (await api.get<FinancialEventCandidate>(endpoints.candidate(id))).data;
export const updateCandidate = async (id: string, payload: { account?: string; category?: string; remember_mapping?: boolean; ownership_status?: "own" | "third_party" }) => (
  await api.patch<FinancialEventCandidate>(endpoints.candidate(id), payload)
).data;
export const confirmCandidate = async (
  id: string,
  payload: {
    account?: string;
    category?: string;
    remember_mapping?: boolean;
    reference_kind?: FinancialEventCandidate["reference_kind"];
    source_account?: string;
    target_account?: string;
    description?: string;
    ownership_status?: "own" | "third_party";
  } = {},
) => (
  await api.post<FinancialEventCandidate>(endpoints.confirmCandidate(id), payload)
).data;
export const discardCandidate = async (id: string) => (await api.post<FinancialEventCandidate>(endpoints.discardCandidate(id))).data;
export const undoCandidate = async (id: string) => (await api.post<FinancialEventCandidate>(endpoints.undoCandidate(id))).data;
