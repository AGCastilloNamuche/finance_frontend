import axios, {
    AxiosError,
    type AxiosInstance,
    type AxiosRequestConfig,
    type InternalAxiosRequestConfig,
} from "axios";
import { getCookie, removeCookie, setCookie } from "./useCookie";
import type { Account } from "./financeApi";

const environment = (import.meta.env.VITE_ENVIRONMENT || "LOCAL").trim();
const API_BASE_URL =
    environment === "PRD"
        ? import.meta.env.VITE_API_BASE_URL_PRD
        : import.meta.env.VITE_API_BASE_URL_LOCAL;

const ACCESS_TOKEN_KEY = "__access";
const REFRESH_TOKEN_KEY = "__refresh";
const CSRF_TOKEN_KEY = "__zcachex";
const USER_DATA_KEY = "user_data";

let accessTokenMemory: string | null = null;

export const AUTH_ENDPOINTS = {
    csrf: "/api/auth/csrf/",
    login: "/api/auth/login/",
    register: "/api/auth/register/",
    refresh: "/api/auth/refresh/",
    passwordReset: "/api/auth/password-reset/",
} as const;

export const USER_PROFILE_ENDPOINT = "/api/profile/";

export type LoginPayload = {
    email: string;
    password: string;
};

export type SignupPayload = {
    first_name: string;
    last_name: string;
    phone: string;
    address: string;
    email: string;
    password: string;
};

export type AuthTokens = {
    access: string;
    refresh: string;
    csrfToken?: string;
    user?: UserData;
};

type AuthTokenFields = {
    access?: string;
    accessToken?: string;
    token?: string;
    refresh?: string;
    refreshToken?: string;
    csrf?: string;
    csrf_token?: string;
    csrfToken?: string;
};

type AuthResponse = AuthTokenFields & {
    data?: AuthTokenFields;
    tokens?: AuthTokenFields;
    user?: UserData;
};

type ApiErrorResponse = {
    detail?: string;
    message?: string;
    error?: string;
    non_field_errors?: string[];
    errors?: Record<string, string | string[]> | string[];
    [field: string]: unknown;
};

type RetryableRequestConfig = AxiosRequestConfig & {
    _retry?: boolean;
};

type FailedRequest = {
    resolve: (token: string) => void;
    reject: (error: unknown) => void;
};

export type UserData = {
    id: number | string;
    first_name: string;
    last_name: string;
    email: string;
    phone: string;
    address: string;
    is_wallets?: boolean;
}

export type UpdateUserProfilePayload = Pick<
    UserData,
    "first_name" | "last_name" | "email" | "phone" | "address"
>;

let isRefreshing = false;
let failedQueue: FailedRequest[] = [];

export const getAccessToken = (): string | null => accessTokenMemory || getCookie<string>(ACCESS_TOKEN_KEY);

export const getRefreshToken = (): string | null => getCookie<string>(REFRESH_TOKEN_KEY);

export const hasAuthTokens = (): boolean => Boolean(getAccessToken() && getRefreshToken());

const getCsrfToken = (): string | null => getCookie<string>(CSRF_TOKEN_KEY);

const setAccessToken = (token: string): void => {
    accessTokenMemory = token;
    setCookie<string>(ACCESS_TOKEN_KEY, token);
};

const setRefreshToken = (token: string): void => setCookie<string>(REFRESH_TOKEN_KEY, token);

const setCsrfToken = (token: string): void => setCookie<string>(CSRF_TOKEN_KEY, token);

export const getUserData = (): UserData | null => getCookie<UserData>(USER_DATA_KEY);

const setUserData = (userData: UserData): void => {
    setCookie<UserData>(USER_DATA_KEY, userData);
    if (typeof window !== "undefined") {
        window.dispatchEvent(
            new CustomEvent<UserData>("redito:user-data-updated", {
                detail: userData,
            }),
        );
    }
};

export const setAuthTokens = ({ access, refresh, csrfToken, user }: AuthTokens): void => {
    setAccessToken(access);
    setRefreshToken(refresh);

    if (csrfToken) setCsrfToken(csrfToken)
    if (user) setUserData(user);
};

export const clearAllTokens = (): void => {
    accessTokenMemory = null;
    removeCookie(ACCESS_TOKEN_KEY);
    removeCookie(REFRESH_TOKEN_KEY);
    removeCookie(CSRF_TOKEN_KEY);
};

const isAuthEndpoint = (url: string | undefined): boolean => {
    if (!url) return false;

    return Object.values(AUTH_ENDPOINTS).some((endpoint) =>
        url.includes(endpoint),
    );
};

const isUnsafeMethod = (method?: string): boolean => {
    return ["post", "put", "patch", "delete"].includes(
        method?.toLowerCase() || "",
    );
};

const processQueue = (error: unknown, token: string | null = null): void => {
    failedQueue.forEach((request) => {
        if (error) {
            request.reject(error);
            return;
        }

        request.resolve(token as string);
    });

    failedQueue = [];
};

const redirectToLogin = (): void => {
    if (typeof window === "undefined") return;

    if (window.location.pathname !== "/login") {
        window.location.href = "/login";
    }
};

const resolveAuthData = (response: AuthResponse): AuthTokenFields => {
    return response.tokens || response.data || response;
};

const normalizeAuthTokens = (
    response: AuthResponse,
    options: { requireRefresh: boolean },
): AuthTokens => {
    const data = resolveAuthData(response);
    const access = data.access || data.accessToken || data.token;
    const refresh =
        data.refresh ||
        data.refreshToken ||
        (options.requireRefresh ? undefined : getRefreshToken() || undefined);
    const csrfToken = data.csrfToken || data.csrf_token || data.csrf;

    if (!access) {
        throw new Error("No se recibio access token.");
    }

    if (!refresh) {
        throw new Error("No se recibio refresh token.");
    }

    return { access, refresh, csrfToken };
};

export const api: AxiosInstance = axios.create({
    baseURL: API_BASE_URL,
    withCredentials: true,
    timeout: 30000,
    headers: {
        "Content-Type": "application/json",
        Accept: "application/json",
    },
});

api.interceptors.request.use(
    (config: InternalAxiosRequestConfig) => {
        const url = config.url;

        if (!isAuthEndpoint(url)) {
            const access = getAccessToken();

            if (access) {
                config.headers.Authorization = `Bearer ${access}`;
            }
        }

        if (isUnsafeMethod(config.method)) {
            const csrfToken = getCsrfToken();

            if (csrfToken) {
                config.headers["X-CSRFToken"] = csrfToken;
            }
        }

        return config;
    },
    (error: AxiosError) => Promise.reject(error),
);

api.interceptors.response.use(
    (response) => response,
    async (error: AxiosError) => {
        const originalRequest = error.config as RetryableRequestConfig | undefined;
        const status = error.response?.status;

        if (!originalRequest || isAuthEndpoint(originalRequest.url)) {
            return Promise.reject(error);
        }

        if (status === 401 && !originalRequest._retry) {
            originalRequest._retry = true;

            if (isRefreshing) {
                return new Promise<string>((resolve, reject) => {
                    failedQueue.push({ resolve, reject });
                }).then((newAccessToken) => {
                    originalRequest.headers = {
                        ...originalRequest.headers,
                        Authorization: `Bearer ${newAccessToken}`,
                    };

                    return api(originalRequest);
                });
            }

            isRefreshing = true;

            try {
                const newAccessToken = await refreshAccessToken();
                processQueue(null, newAccessToken);
                originalRequest.headers = {
                    ...originalRequest.headers,
                    Authorization: `Bearer ${newAccessToken}`,
                };

                return api(originalRequest);
            } catch (refreshError) {
                processQueue(refreshError, null);
                clearAllTokens();
                redirectToLogin();

                return Promise.reject(refreshError);
            } finally {
                isRefreshing = false;
            }
        }

        if (status === 401 || status === 403) {
            clearAllTokens();
            redirectToLogin();
        }

        return Promise.reject(error);
    },
);

export const login = async (payload: LoginPayload): Promise<AuthTokens> => {
    const response = await api.post<AuthResponse>(AUTH_ENDPOINTS.login, payload);
    const tokens = normalizeAuthTokens(response.data, { requireRefresh: true });
    const { data } = response;
    setAuthTokens({ ...tokens, user: data?.user });

    return tokens;
};

export const signup = async (payload: SignupPayload): Promise<AuthTokens> => {

    const response = await api.post<AuthResponse>(AUTH_ENDPOINTS.register, payload);

    const tokens = normalizeAuthTokens(response.data, { requireRefresh: true });
    const { data } = response;
    setAuthTokens({ ...tokens, user: data.user });

    return tokens;
};

export const getUserProfile = async (): Promise<UserData> => {
    const { data } = await api.get<UserData>(USER_PROFILE_ENDPOINT);
    setUserData(data);
    return data;
};

export const updateUserProfile = async (
    payload: UpdateUserProfilePayload,
): Promise<UserData> => {
    const { data } = await api.patch<UserData>(USER_PROFILE_ENDPOINT, payload);
    setUserData(data);
    return data;
};

export const requestPasswordReset = async (email: string): Promise<void> => {
    const csrfResponse = await api.get<{ csrfToken?: string }>(AUTH_ENDPOINTS.csrf);
    if (csrfResponse.data.csrfToken) {
        setCsrfToken(csrfResponse.data.csrfToken);
    }
    await api.post(AUTH_ENDPOINTS.passwordReset, { email });
};

export const refreshAccessToken = async (): Promise<string> => {
    const refresh = getRefreshToken();

    if (!refresh) {
        throw new Error("No se encontro refresh token.");
    }

    if (!getCsrfToken()) {
        const csrfResponse = await api.get<{ csrfToken?: string }>(AUTH_ENDPOINTS.csrf);
        if (csrfResponse.data.csrfToken) {
            setCsrfToken(csrfResponse.data.csrfToken);
        }
    }

    const response = await api.post<AuthResponse>(AUTH_ENDPOINTS.refresh, {
        refresh,
    });
    const tokens = normalizeAuthTokens(response.data, { requireRefresh: false });

    setAuthTokens(tokens);

    return tokens.access;
};

export const getApiErrorMessage = (
    error: unknown,
    fallback = "No se pudo completar la solicitud.",
): string => {
    const isTechnicalMessage = (value: string): boolean =>
        /\b(FOR UPDATE|Traceback|IntegrityError|OperationalError|ProgrammingError|DatabaseError|SELECT|INSERT|UPDATE|DELETE FROM)\b/i.test(value) ||
        /<!doctype html|<html[\s>]|django urls|urlconf|debug\s*=\s*true/i.test(value);

    const cleanMessage = (value: unknown): string | null => {
        if (typeof value !== "string") return null;

        const trimmed = value.trim();
        if (!trimmed) return null;
        if (isTechnicalMessage(trimmed)) return null;

        const errorDetailMatch = trimmed.match(/ErrorDetail\(string=(['"])(.*?)\1,\s*code=/);
        if (errorDetailMatch?.[2]) {
            return isTechnicalMessage(errorDetailMatch[2]) ? null : errorDetailMatch[2];
        }

        return trimmed.length <= 800 ? trimmed : null;
    };

    if (axios.isAxiosError<ApiErrorResponse>(error)) {
        const data = error.response?.data;

        if (typeof data === "string") {
            return cleanMessage(data) ?? fallback;
        }

        const detail = cleanMessage(data?.detail);
        if (detail) return detail;

        const message = cleanMessage(data?.message);
        if (message) return message;

        const apiError = cleanMessage(data?.error);
        if (apiError) return apiError;

        const nonFieldError = cleanMessage(data?.non_field_errors?.[0]);
        if (nonFieldError) return nonFieldError;

        if (Array.isArray(data?.errors) && data.errors.length) {
            return cleanMessage(data.errors[0]) ?? fallback;
        }

        const firstFieldError = data?.errors
            ? Object.values(data.errors).find(Boolean)
            : null;

        if (Array.isArray(firstFieldError)) {
            return cleanMessage(firstFieldError[0]) ?? fallback;
        }

        const fieldError = cleanMessage(firstFieldError);
        if (fieldError) return fieldError;

        if (data && typeof data === "object") {
            const reservedFields = new Set([
                "detail",
                "message",
                "error",
                "non_field_errors",
                "errors",
            ]);
            const directFieldError = Object.entries(data).find(
                ([field, value]) => !reservedFields.has(field) && Boolean(value),
            )?.[1];

            if (Array.isArray(directFieldError)) {
                return cleanMessage(directFieldError[0]) ?? fallback;
            }

            const directMessage = cleanMessage(directFieldError);
            if (directMessage) return directMessage;
        }
    }

    if (error instanceof Error) {
        return cleanMessage(error.message) ?? fallback;
    }

    return fallback;
};

export const WALLET_ENDPOINTS = {
    laborRelationships: "/api/wallets/labor-relationships/",
    onboarding: "/api/wallets/onboarding/",
} as const;

export type LaborRelationship = {
    id: string;
    name: string;
    description: string;
};

export type OnboardingPayload = {
    gross_amount: number;
    labor_relationship: string;
    execution_day: number;
};

export type OnboardingResponse = AuthTokens & {
    success: boolean;
    message: string;
    account: {
        id: string;
        name: string;
        balance: string;
    };
    scheduled_transaction: {
        id: string;
        name: string;
        gross_amount: string;
        net_amount: string;
        next_execution_date: string;
    };
};

export const getLaborRelationships = async (): Promise<LaborRelationship[]> => {
    const response = await api.get<LaborRelationship[]>(WALLET_ENDPOINTS.laborRelationships);
    return response.data;
};

export const submitOnboarding = async (payload: OnboardingPayload): Promise<OnboardingResponse> => {
    const response = await api.post<OnboardingResponse>(WALLET_ENDPOINTS.onboarding, payload);
    const { data } = response;
    const tokens = normalizeAuthTokens(data, { requireRefresh: true });
    setAuthTokens({ ...tokens, user: data.user });
    return data;
};

export const DEBT_ENDPOINTS = {
    types: "/api/debts/types/",
    preview: "/api/debts/preview/",
    list: "/api/debts/",
    importContract: "/api/debts/import-contract/",
    documentCandidates: "/api/debts/document-candidates/",
    documentCandidate: (candidateId: string) => `/api/debts/document-candidates/${candidateId}/`,
    unlockDocument: (candidateId: string) => `/api/debts/document-candidates/${candidateId}/unlock/`,
    confirmDocument: (candidateId: string) => `/api/debts/document-candidates/${candidateId}/confirm/`,
    reconcileDocument: (candidateId: string) => `/api/debts/document-candidates/${candidateId}/reconcile/`,
    discardDocument: (candidateId: string) => `/api/debts/document-candidates/${candidateId}/discard/`,
    creditCardStatements: "/api/debts/credit-card-statements/",
    detail: (debtId: string) => `/api/debts/${debtId}/`,
    paymentAccounts: "/api/debts/payment-accounts/",
    installments: (debtId: string) => `/api/debts/${debtId}/installments/`,
    payments: (debtId: string) => `/api/debts/${debtId}/payments/`,
    extraPaymentPreview: (debtId: string) => `/api/debts/${debtId}/extra-payment/preview/`,
    extraPayment: (debtId: string) => `/api/debts/${debtId}/extra-payment/`,
    simulateMicroLoan: (debtId: string) => `/api/debts/${debtId}/simulate-micro-loan-payment/`,
    amortizationSimulation: (debtId: string) => `/api/debts/${debtId}/amortization-simulation/`,
    payoffQuote: (debtId: string) => `/api/debts/${debtId}/payoff-quote/`,
} as const;

export type MoneyString = string;

export type DebtType = {
    id: string;
    code?: string | null;
    name: string;
    description: string | null;
    generates_schedule: boolean;
};

export type DebtInstallment = {
    id: string;
    installment_number: number;
    due_date: string;
    opening_balance: MoneyString;
    principal_component: MoneyString;
    interest_component: MoneyString;
    fees_amount: MoneyString;
    insurance_amount: MoneyString;
    total_payment: MoneyString;
    ending_balance: MoneyString;
    paid_amount: MoneyString;
    paid_date: string | null;
    remaining_amount: MoneyString;
    payment_status: "paid" | "pending" | "overdue";
    budget_line_item_id: string | null;
};

export type Debt = {
    id: string;
    debt_type: string;
    debt_type_name: string;
    debt_type_code?: string;
    status: string;
    status_name: string;
    name: string;
    account: string | null;
    principal_amount: MoneyString;
    current_balance: MoneyString;
    annual_interest_rate: MoneyString;
    tcea: MoneyString;
    monthly_effective_rate: MoneyString;
    installment_amount: MoneyString;
    total_installments: number;
    disbursement_date: string;
    first_payment_date: string | null;
    generate_schedule: boolean;
    insurance_annual_rate: MoneyString;
    fee_amount: MoneyString;
    costs_estimated: boolean;
    schedule_generated_at: string | null;
    payoff_quote_amount: MoneyString | null;
    payoff_quote_date: string | null;
    installments_count: number;
    paid_installments_count: number;
    next_installment: DebtInstallment | null;
    created_at: string;
    updated_at: string;

    // Micro loan fields
    provider_name?: string | null;
    total_repayment_amount?: MoneyString | null;
    contract_interest_amount?: MoneyString | null;
    administrative_fee_amount?: MoneyString | null;
    tax_amount?: MoneyString | null;
    accrued_penalty_amount?: MoneyString | null;
    effective_daily_rate?: MoneyString | null;
    day_count_basis?: number;
    late_fee_amount?: MoneyString;
    late_fee_daily_rate?: MoneyString;
    late_fee_policy?: "NONE" | "FIXED_DAILY" | "PERCENT_DAILY" | "STEPPED_5_DAY" | "FIXED_EVERY_N_DAYS";
    late_fee_cycle_days?: number;
    moratory_interest_rate?: MoneyString;
    contract_breach_fee_amount?: MoneyString | null;
    partial_breach_fee_min_amount?: MoneyString | null;
    partial_breach_fee_max_amount?: MoneyString | null;
    due_date?: string | null;
    payment_mode?: "SINGLE_PAYMENT" | "INSTALLMENTS";
    payment_frequency?: "DAILY" | "WEEKLY" | "BIWEEKLY" | "MONTHLY" | null;
    risk_level?: "MEDIUM" | "HIGH" | "VERY_HIGH" | "CRITICAL";
    finance_cost?: MoneyString;
    overdue_days?: number;
    estimated_late_fee?: MoneyString;
    current_payoff_amount?: MoneyString;
    tcem?: MoneyString | null;
    credit_card_summary?: CreditCardSummary | null;
    financial_summary: DebtFinancialSummary;
    schedule_summary: DebtScheduleSummary;
};

export type DebtFinancialSummary = {
    principal: MoneyString;
    current_balance: MoneyString;
    capital_amortized: MoneyString;
    progress_percent: MoneyString;
    next_payment: MoneyString;
    next_payment_date: string | null;
    payoff_amount: MoneyString;
    payoff_breakdown: {
        principal: MoneyString;
        accrued_interest: MoneyString;
        accrued_insurance: MoneyString;
        fees: MoneyString;
        accrual_days: number;
        source: "bank_quote" | "bank_quote_projection" | "system_estimate";
        quote_date: string | null;
        official_adjustment: MoneyString;
        daily_cost: MoneyString;
        accrued_since_reference: MoneyString;
        reference_date: string | null;
    };
};

export type DebtScheduleSummary = {
    principal: MoneyString;
    interest: MoneyString;
    insurance: MoneyString;
    fees: MoneyString;
    total: MoneyString;
    paid: MoneyString;
};

export type DebtPortfolioSummary = {
    currency: string;
    active_debts: number;
    active_balance: MoneyString;
    original_principal: MoneyString;
    capital_amortized: MoneyString;
    progress_percent: MoneyString;
    upcoming_30d: MoneyString;
    overdue_installments: number;
    pending_documents: number;
    data_complete: boolean;
};

export type CreditCardSummary = {
    statement_id: string | null;
    statement_total: MoneyString;
    identified_billed_amount: MoneyString;
    unidentified_billed_amount: MoneyString;
    payments_applied: MoneyString;
    credits_applied: MoneyString;
    billed_pending: MoneyString;
    unbilled_debt: MoneyString;
    total_debt: MoneyString;
    period_start: string | null;
    period_end: string | null;
    due_date: string | null;
    minimum_payment: MoneyString;
    status: string | null;
};

export type DebtDocumentFields = {
    institution_name?: string;
    card_last4?: string;
    period_start?: string;
    period_end?: string;
    due_date?: string;
    statement_total?: MoneyString;
    minimum_payment?: MoneyString;
    tea?: MoneyString;
    tcea?: MoneyString;
    credit_limit?: MoneyString;
    currency?: string;
    _debt_type_code?: string;
    name?: string;
    principal_amount?: MoneyString;
    annual_interest_rate?: MoneyString;
    disbursement_date?: string;
    first_payment_date?: string;
    total_installments?: number | string;
    installment_amount?: MoneyString;
    generate_schedule?: boolean;
    _evidence?: string[];
    _classification?: "loan_document" | "credit_card_statement" | "unknown" | "not_financial";
    _classification_reason?: string;
};

export type DebtSimulationStrategy =
    | "no-extra"
    | "same-payment"
    | "reduce-payment"
    | "custom-payment"
    | "cancel-total";

export type DebtSimulationRow = {
    installment_number: number;
    due_date: string;
    payment: MoneyString;
    principal: MoneyString;
    interest: MoneyString;
    insurance: MoneyString;
    fees: MoneyString;
    extra: MoneyString;
    ending_balance: MoneyString;
};

export type DebtSimulationScenario = {
    key: DebtSimulationStrategy;
    label: string;
    monthly_payment: MoneyString;
    months: number;
    total_interest: MoneyString;
    total_insurance: MoneyString;
    total_fees: MoneyString;
    total_to_pay: MoneyString;
    interest_savings: MoneyString;
    months_saved: number;
    projected_end_date: string | null;
    schedule: DebtSimulationRow[];
    available?: boolean;
    payoff_source?: "bank_quote" | "bank_quote_projection" | "system_estimate";
    payoff_quote_date?: string | null;
};

export type DebtAmortizationSimulation = {
    currency: string;
    debt: {
        id: string;
        name: string;
        balance: MoneyString;
        tea: MoneyString;
        tcea: MoneyString;
        costs_estimated: boolean;
    };
    current: DebtSimulationScenario;
    selected_strategy: DebtSimulationStrategy;
    selected: DebtSimulationScenario;
    scenarios: DebtSimulationScenario[];
    liquidity: {
        currency: string;
        available: MoneyString;
        committed_30d: MoneyString;
        minimum_reserve: MoneyString;
        safe_to_use: MoneyString;
        after_extra: MoneyString;
        status: "not-evaluated" | "risky" | "incomplete" | "healthy";
        message: string;
        data_complete: boolean;
        pending_candidates: number;
        unmapped_accounts: number;
        has_unconverted_currencies: boolean;
    };
    recommendation: string;
    assumptions: {
        uses_tea: boolean;
        includes_insurance: boolean;
        includes_fixed_fees: boolean;
        official_quote_required: boolean;
        message: string;
    };
};

export type DebtDocumentCandidate = {
    id: string;
    institution: string | null;
    institution_name: string;
    statement: string | null;
    debt: string | null;
    document_type: "credit_card_statement" | "credit_card" | "loan" | "other_debt";
    status: "locked" | "pending" | "needs_input" | "confirmed" | "discarded" | "needs_review";
    filename: string;
    encrypted: boolean;
    extracted_fields: DebtDocumentFields;
    missing_fields: string[];
    parse_source: string;
    confidence: MoneyString;
    created_at: string;
    updated_at: string;
};

export type CreditCardStatementLine = {
    id: string;
    kind: "purchase" | "charge" | "credit" | "unidentified";
    amount: MoneyString;
    description: string;
    occurred_at: string;
    transaction: string | null;
};

export type CreditCardStatement = {
    id: string;
    debt: string;
    account: string;
    institution_name: string;
    card_last4: string;
    period_start: string;
    period_end: string;
    due_date: string;
    statement_total: MoneyString;
    minimum_payment: MoneyString;
    payments_applied: MoneyString;
    credits_applied: MoneyString;
    identified_billed_amount: MoneyString;
    unidentified_billed_amount: MoneyString;
    billed_pending: MoneyString;
    tea: MoneyString | null;
    tcea: MoneyString | null;
    credit_limit: MoneyString | null;
    currency: string;
    status: string;
    lines: CreditCardStatementLine[];
};

export type DebtCreatePayload = {
    debt_type: string;
    name: string;
    principal_amount: number | string;
    annual_interest_rate?: number | string;
    installment_amount?: number | string;
    insurance_annual_rate?: number | string;
    fee_amount?: number | string;
    total_installments?: number | string;
    disbursement_date: string;
    first_payment_date?: string | null;
    generate_schedule?: boolean;
    mark_past_installments_paid?: boolean;

    // Micro loan fields
    provider_name?: string;
    total_repayment_amount?: number | string;
    contract_interest_amount?: number | string;
    administrative_fee_amount?: number | string;
    tax_amount?: number | string;
    accrued_penalty_amount?: number | string;
    effective_daily_rate?: number | string;
    day_count_basis?: number;
    late_fee_amount?: number | string;
    late_fee_daily_rate?: number | string;
    late_fee_policy?: "NONE" | "FIXED_DAILY" | "PERCENT_DAILY" | "STEPPED_5_DAY" | "FIXED_EVERY_N_DAYS";
    late_fee_cycle_days?: number | string;
    moratory_interest_rate?: number | string;
    contract_breach_fee_amount?: number | string;
    partial_breach_fee_min_amount?: number | string;
    partial_breach_fee_max_amount?: number | string;
    due_date?: string | null;
    payment_mode?: "SINGLE_PAYMENT" | "INSTALLMENTS";
    payment_frequency?: "DAILY" | "WEEKLY" | "BIWEEKLY" | "MONTHLY" | null;
    risk_level?: "MEDIUM" | "HIGH" | "VERY_HIGH" | "CRITICAL";
    tcem?: number | string;
    tcea?: number | string;
};

export type DebtPayment = {
    id: string;
    debt: string;
    installment: string | null;
    amount: MoneyString;
    principal_amount: MoneyString;
    interest_amount: MoneyString;
    payment_date: string;
    payment_kind: "regular" | "extra_principal";
    avoided_interest: MoneyString;
    months_saved: number;
    previous_end_date: string | null;
    projected_end_date: string | null;
    strategy_applied: string | null;
    notes: string | null;
    account: string | null;
    transaction: string | null;
    created_at: string;
};

export type DebtPaymentPayload = {
    installment?: string | null;
    amount: number | string;
    payment_date: string;
    payoff?: boolean;
    strategy_applied?: string | null;
    notes?: string | null;
    budget_allocation?: string | null;
    account: string;
};

export type DebtListResponse = {
    success: boolean;
    results: Debt[];
    summary: DebtPortfolioSummary;
};

export type DebtCreateResponse = {
    success: boolean;
    message: string;
    debt: Debt;
    installments: DebtInstallment[];
};

export type DebtPaymentResponse = {
    success: boolean;
    message: string;
    payment: DebtPayment;
    debt: Debt;
};

export type DebtSchedulePreviewPayload = {
    principal_amount: number | string;
    annual_interest_rate?: number | string;
    tcea?: number | string;
    installment_amount: number | string;
    insurance_annual_rate?: number | string;
    fee_amount?: number | string;
    total_installments: number | string;
    disbursement_date: string;
    first_payment_date: string;
    day_count_basis?: 360 | 365;
};

export type DebtSchedulePreviewItem = {
    installment_number: number;
    due_date: string;
    days: number;
    opening_balance: MoneyString;
    principal_component: MoneyString;
    interest_component: MoneyString;
    insurance_amount: MoneyString;
    fees_amount: MoneyString;
    cost_component: MoneyString;
    total_payment: MoneyString;
    ending_balance: MoneyString;
};

export type DebtSchedulePreviewResponse = {
    success: boolean;
    monthly_effective_rate: MoneyString;
    installment_amount: MoneyString;
    tcea: MoneyString;
    total_to_pay: MoneyString;
    finance_cost: MoneyString;
    day_count_basis: 360 | 365;
    rate_source: "provided_tea" | "provided_tcea" | "provided_tea_and_tcea" | "inferred_from_payments";
    costs_estimated: boolean;
    calculation_message: string;
    installments: DebtSchedulePreviewItem[];
};

export type DebtContractImportResponse = {
    success: boolean;
    detected_debt_type: {
        code: string;
        id?: string;
        name?: string;
        generates_schedule?: boolean;
    };
    extracted_payload: Partial<DebtCreatePayload> & Record<string, unknown>;
    confidence: number;
    warnings: string[];
    raw_summary: string;
    missing_fields: string[];
};

export type BudgetAmountSummary = {
    planned: MoneyString;
    actual: MoneyString;
    difference: MoneyString;
};

export type BudgetLineItem = {
    id: string;
    section: string;
    section_name: string;
    name: string;
    description: string | null;
    category: string | null;
    category_name: string | null;
    planned_amount: MoneyString;
    manual_actual_amount: MoneyString;
    expense_record_amount: MoneyString;
    actual_amount: MoneyString;
    difference: MoneyString;
    due_date: string | null;
    priority: "low" | "medium" | "high";
    priority_label: string;
    reminder_enabled: boolean;
    reminder_days_before: number;
    order: number;
    source_scheduled_transaction: string | null;
    is_fixed_income: boolean;
    movements: BudgetMovement[];
};

export type BudgetMovement = {
    id: string;
    source: "budget_movement" | "debt_payment";
    kind: string;
    amount: MoneyString;
    date: string;
    description: string | null;
    editable: boolean;
};

export type BudgetAlert = {
    key: string;
    severity: "danger" | "warning" | "positive";
    title: string;
    message: string;
    item_id: string | null;
};

export type BudgetDebtAdvice = {
    strategy: "avalanche" | "snowball" | "liquidity" | "mixed";
    available_real: MoneyString;
    minimum_reserve: MoneyString;
    capacity: MoneyString;
    recommendation: null | {
        debt_id: string;
        debt_name: string;
        amount: MoneyString;
        avoided_interest: MoneyString;
        months_saved: number;
        projected_end_date: string;
    };
};

export type BudgetSection = {
    id: string;
    key: string;
    label: string;
    is_income: boolean;
    include_in_net_income: boolean;
    allows_expense_records: boolean;
    planned_total: MoneyString;
    actual_total: MoneyString;
    difference: MoneyString;
    items: BudgetLineItem[];
};

export type BudgetSummary = {
    sections: Array<BudgetAmountSummary & {
        id: string;
        key: string;
        label: string;
    }>;
    total_income?: BudgetAmountSummary;
    total_outflow?: BudgetAmountSummary;
    balance?: BudgetAmountSummary;
    net_income?: BudgetAmountSummary;
};

export type MonthlyBudget = {
    id: string;
    year: number;
    month: number;
    month_name: string;
    title: string | null;
    notes: string | null;
    minimum_liquidity_reserve: MoneyString;
    debt_payment_strategy: "avalanche" | "snowball" | "liquidity" | "mixed";
    lifecycle_status: "open" | "closed" | "reopened";
    is_closed: boolean;
    closed_at: string | null;
    closing_summary: Record<string, string> | null;
    opening_balance: MoneyString;
    alerts: BudgetAlert[];
    debt_advice: BudgetDebtAdvice;
    allocations: Array<{
        id: string;
        destination: "opening_balance" | "saving" | "debt_advance";
        amount: MoneyString;
        debt: string | null;
        target_budget: string | null;
        payment_date: string | null;
        is_applied: boolean;
    }>;
    sections: BudgetSection[];
    cash_flow_summary: BudgetSummary & {
        total_income: BudgetAmountSummary;
        total_outflow: BudgetAmountSummary;
        balance: BudgetAmountSummary;
        available: { projected: MoneyString; real: MoneyString };
    };
    financial_summary: BudgetSummary & {
        net_income: BudgetAmountSummary;
    };
};

export type MonthlyBudgetResponse = {
    success: boolean;
    message?: string;
    budget: MonthlyBudget;
};

export type BudgetLineItemWrite = {
    id?: string;
    section?: string;
    name?: string;
    description?: string | null;
    category?: string | null;
    planned_amount?: number | string;
    actual_amount?: number | string;
    due_date?: string | null;
    priority?: "low" | "medium" | "high";
    reminder_enabled?: boolean;
    reminder_days_before?: number;
    order?: number;
};

export type MonthlyBudgetSavePayload = {
    year: number;
    month: number;
    title?: string | null;
    notes?: string | null;
    minimum_liquidity_reserve?: number | string;
    debt_payment_strategy?: "avalanche" | "snowball" | "liquidity" | "mixed";
    items?: BudgetLineItemWrite[];
};

export type MonthlyBudgetReplicatePayload = {
    source_year: number;
    source_month: number;
    target_year: number;
    target_months: number[];
    copy_planned_amounts?: boolean;
    copy_categories?: boolean;
    copy_due_dates?: boolean;
    copy_movements?: boolean;
};

export type MonthlyBudgetReplicateResponse = {
    success: boolean;
    message?: string;
    result: {
        source: {
            year: number;
            month: number;
            month_name: string;
        };
        target_year: number;
        months: Array<{
            month: number;
            month_name: string;
            created: number;
            updated: number;
            skipped_source: boolean;
        }>;
        totals: {
            created: number;
            updated: number;
            skipped: number;
        };
        replicated_items: number;
    };
};

export type AnnualBudgetMonth = {
    month: number;
    month_name: string;
    budget_id: string | null;
    income: BudgetAmountSummary;
    cash_balance: BudgetAmountSummary;
    net_income: BudgetAmountSummary;
    lifecycle_status: "open" | "closed" | "reopened" | null;
    health_tone: "current" | "future" | "deficit" | "adjusted" | "healthy";
};

export type AnnualBudget = {
    year: number;
    months: AnnualBudgetMonth[];
    totals: {
        income: BudgetAmountSummary;
        cash_balance: BudgetAmountSummary;
        net_income: BudgetAmountSummary;
    };
};

export type AnnualBudgetResponse = {
    success: boolean;
    annual_budget: AnnualBudget;
};

export type BudgetExpenseRecord = {
    id: string;
    line_item: string;
    category_name: string;
    section: string;
    section_name: string;
    date: string;
    description: string | null;
    amount: MoneyString;
    created_at: string;
    updated_at: string;
};

export type BudgetExpensePayload = {
    line_item: string;
    date: string;
    description?: string | null;
    amount: number | string;
};

export type BudgetExpenseResponse = {
    success: boolean;
    message: string;
    expense: BudgetExpenseRecord;
    budget: MonthlyBudget;
};

export type BudgetMovementPayload = {
    amount: number | string;
    date: string;
    description?: string | null;
};

export type BudgetMovementResponse = {
    success: boolean;
    message?: string;
    movement?: BudgetMovement;
    budget: MonthlyBudget;
};

export type BudgetCloseAllocation = {
    destination: "opening_balance" | "saving" | "debt_advance";
    amount: number | string;
    debt?: string | null;
};

export const getDebtTypes = async (): Promise<DebtType[]> => {
    const response = await api.get<DebtType[]>(DEBT_ENDPOINTS.types);
    return response.data;
};

export const getDebts = async (): Promise<Debt[]> => {
    const response = await getDebtPortfolio();
    return response.results;
};

export const getDebtPortfolio = async (): Promise<DebtListResponse> => {
    const response = await api.get<DebtListResponse>(DEBT_ENDPOINTS.list);
    return response.data;
};

export const getDebt = async (debtId: string): Promise<Debt> => {
    const response = await api.get<Debt>(DEBT_ENDPOINTS.detail(debtId));
    return response.data;
};

export const getDebtPaymentAccounts = async (): Promise<Account[]> => {
    const response = await api.get<{ success: boolean; results: Account[] }>(
        DEBT_ENDPOINTS.paymentAccounts,
    );
    return response.data.results;
};

export const archiveDebt = async (
    debtId: string,
): Promise<{ success: boolean; message: string; debt_id: string }> => {
    const response = await api.delete<{
        success: boolean;
        message: string;
        debt_id: string;
    }>(DEBT_ENDPOINTS.detail(debtId));
    return response.data;
};

export const updateDebtPayoffQuote = async (
    debtId: string,
    payload: { amount: number | string; quote_date: string },
): Promise<{ success: boolean; message: string; debt: Debt }> => {
    const response = await api.post<{ success: boolean; message: string; debt: Debt }>(
        DEBT_ENDPOINTS.payoffQuote(debtId),
        payload,
    );
    return response.data;
};

export const createDebt = async (payload: DebtCreatePayload): Promise<DebtCreateResponse> => {
    const response = await api.post<DebtCreateResponse>(DEBT_ENDPOINTS.list, payload);
    return response.data;
};

export const importDebtContract = async (
    file: File,
    password = "",
): Promise<DebtContractImportResponse> => {
    const formData = new FormData();
    formData.append("file", file);
    if (password) formData.append("password", password);
    const response = await api.post<DebtContractImportResponse>(DEBT_ENDPOINTS.importContract, formData, {
        headers: {
            "Content-Type": "multipart/form-data",
        },
    });
    return response.data;
};

export const getDebtDocumentCandidates = async (): Promise<DebtDocumentCandidate[]> => {
    const response = await api.get<{ results: DebtDocumentCandidate[] }>(
        DEBT_ENDPOINTS.documentCandidates,
    );
    return response.data.results;
};

export const updateDebtDocumentCandidate = async (
    candidateId: string,
    extractedFields: DebtDocumentFields,
): Promise<DebtDocumentCandidate> => {
    const response = await api.patch<DebtDocumentCandidate>(
        DEBT_ENDPOINTS.documentCandidate(candidateId),
        extractedFields,
    );
    return response.data;
};

export const unlockDebtDocument = async (
    candidateId: string,
    password: string,
    file?: File | null,
): Promise<DebtDocumentCandidate> => {
    const formData = new FormData();
    formData.append("password", password);
    if (file) formData.append("file", file);
    const response = await api.post<DebtDocumentCandidate>(
        DEBT_ENDPOINTS.unlockDocument(candidateId),
        formData,
        { headers: { "Content-Type": "multipart/form-data" } },
    );
    return response.data;
};

export const confirmDebtDocument = async (
    candidateId: string,
    extractedFields: DebtDocumentFields,
): Promise<{
    candidate: DebtDocumentCandidate;
    statement: CreditCardStatement | null;
    debt: Debt | null;
}> => {
    const response = await api.post<{
        candidate: DebtDocumentCandidate;
        statement: CreditCardStatement | null;
        debt: Debt | null;
    }>(DEBT_ENDPOINTS.confirmDocument(candidateId), extractedFields);
    return response.data;
};

export const reconcileDebtDocument = async (
    candidateId: string,
): Promise<CreditCardStatement> => {
    const response = await api.post<CreditCardStatement>(
        DEBT_ENDPOINTS.reconcileDocument(candidateId),
    );
    return response.data;
};

export const discardDebtDocument = async (
    candidateId: string,
): Promise<DebtDocumentCandidate> => {
    const response = await api.post<DebtDocumentCandidate>(
        DEBT_ENDPOINTS.discardDocument(candidateId),
    );
    return response.data;
};

export const getCreditCardStatements = async (): Promise<CreditCardStatement[]> => {
    const response = await api.get<{ results: CreditCardStatement[] }>(
        DEBT_ENDPOINTS.creditCardStatements,
    );
    return response.data.results;
};

export const previewDebtSchedule = async (
    payload: DebtSchedulePreviewPayload,
): Promise<DebtSchedulePreviewResponse> => {
    const response = await api.post<DebtSchedulePreviewResponse>(DEBT_ENDPOINTS.preview, payload);
    return response.data;
};

export const getDebtInstallments = async (debtId: string): Promise<DebtInstallment[]> => {
    const response = await api.get<DebtInstallment[]>(DEBT_ENDPOINTS.installments(debtId));
    return response.data;
};

export const createDebtPayment = async (
    debtId: string,
    payload: DebtPaymentPayload,
): Promise<DebtPaymentResponse> => {
    const response = await api.post<DebtPaymentResponse>(DEBT_ENDPOINTS.payments(debtId), payload);
    return response.data;
};

export type DebtExtraPaymentPreviewResponse = {
    success: boolean;
    preview: {
        amount: MoneyString;
        avoided_interest: MoneyString;
        months_saved: number;
        previous_end_date: string;
        projected_end_date: string;
        remaining_installments: number;
    };
};

export const previewDebtExtraPayment = async (
    debtId: string,
    payload: Omit<DebtPaymentPayload, "installment">,
): Promise<DebtExtraPaymentPreviewResponse> => {
    const response = await api.post<DebtExtraPaymentPreviewResponse>(
        DEBT_ENDPOINTS.extraPaymentPreview(debtId),
        payload,
    );
    return response.data;
};

export const createDebtExtraPayment = async (
    debtId: string,
    payload: Omit<DebtPaymentPayload, "installment">,
): Promise<DebtCreateResponse & { payment: DebtPayment }> => {
    const response = await api.post<DebtCreateResponse & { payment: DebtPayment }>(
        DEBT_ENDPOINTS.extraPayment(debtId),
        payload,
    );
    return response.data;
};

export type DebtMicroLoanSimulationPayload = {
    late_days?: number;
};

export type DebtMicroLoanSimulationResponse = {
    success: boolean;
    current_payoff_amount: number;
    estimated_late_fee: number;
    overdue_days: number;
    amount_if_paid_today: number;
    amount_if_paid_on_due_date: number;
    amount_if_paid_late: number;
    cost_additional_for_delay: number;
    recommendation: string;
    risk_level: "MEDIUM" | "HIGH" | "VERY_HIGH" | "CRITICAL";
};

export const simulateMicroLoanPayment = async (
    debtId: string,
    payload: DebtMicroLoanSimulationPayload,
): Promise<DebtMicroLoanSimulationResponse> => {
    const response = await api.post<DebtMicroLoanSimulationResponse>(
        DEBT_ENDPOINTS.simulateMicroLoan(debtId),
        payload,
    );
    return response.data;
};

export const simulateDebtAmortization = async (
    debtId: string,
    payload: {
        strategy: DebtSimulationStrategy;
        monthly_extra?: number | string;
        one_time_extra?: number | string;
        one_time_period?: number;
        custom_payment?: number | string;
    },
): Promise<DebtAmortizationSimulation> => {
    const response = await api.post<{
        success: boolean;
        simulation: DebtAmortizationSimulation;
    }>(DEBT_ENDPOINTS.amortizationSimulation(debtId), payload);
    return response.data.simulation;
};

export default api;
