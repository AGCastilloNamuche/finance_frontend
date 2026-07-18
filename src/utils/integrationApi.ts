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
  current_step: OnboardingStep;
  notification_email: string;
  timezone: string;
  whatsapp_opt_in: boolean;
  auto_mode_enabled: boolean;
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
  confidence: string;
  status: "pending" | "needs_review" | "confirmed" | "discarded";
  auto_eligible: boolean;
  account: string | null;
  account_name: string | null;
  category: string | null;
  category_name: string | null;
  transaction: string | null;
  debt: string | null;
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
  candidates: "/api/integrations/candidates/",
  candidate: (id: string) => `/api/integrations/candidates/${id}/`,
  confirmCandidate: (id: string) => `/api/integrations/candidates/${id}/confirm/`,
  discardCandidate: (id: string) => `/api/integrations/candidates/${id}/discard/`,
} as const;

export const getOnboardingProfile = async () => (await api.get<OnboardingProfile>(endpoints.profile)).data;
export const updateOnboardingProfile = async (payload: Partial<OnboardingProfile>) => (await api.patch<OnboardingProfile>(endpoints.profile, payload)).data;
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
export const setAutomaticMode = async (enabled: boolean) => (await api.patch<OnboardingProfile>(endpoints.automation, { auto_mode_enabled: enabled })).data;
export const finalizeOnboarding = async () => {
  const { data } = await api.post<AuthTokens & { success: boolean }>(endpoints.finalize);
  setAuthTokens(data);
  return data;
};
export const getCandidates = async () => (await api.get<{ results: FinancialEventCandidate[] }>(endpoints.candidates)).data.results;
export const getCandidate = async (id: string) => (await api.get<FinancialEventCandidate>(endpoints.candidate(id))).data;
export const updateCandidate = async (id: string, payload: { account?: string; category?: string; remember_mapping?: boolean }) => (
  await api.patch<FinancialEventCandidate>(endpoints.candidate(id), payload)
).data;
export const confirmCandidate = async (id: string, payload: { account?: string; category?: string } = {}) => (
  await api.post<FinancialEventCandidate>(endpoints.confirmCandidate(id), payload)
).data;
export const discardCandidate = async (id: string) => (await api.post<FinancialEventCandidate>(endpoints.discardCandidate(id))).data;
