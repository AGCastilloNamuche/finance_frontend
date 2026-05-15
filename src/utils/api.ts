import axios, {
    AxiosError,
    type AxiosInstance,
    type AxiosRequestConfig,
    type InternalAxiosRequestConfig,
} from "axios";
import { getCookie, removeCookie, setCookie } from "./useCookie";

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
    login: "/api/auth/login/",
    register: "/api/auth/register/",
    refresh: "/api/auth/refresh/",
} as const;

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
    errors?: Record<string, string | string[]>;
};

type RetryableRequestConfig = AxiosRequestConfig & {
    _retry?: boolean;
};

type FailedRequest = {
    resolve: (token: string) => void;
    reject: (error: unknown) => void;
};

type UserData = {
    id: number;
    first_name: string;
    last_name: string;
    email: string;
    phone: string;
    address: string;
}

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

const setUserData = (userData: UserData): void => setCookie<UserData>(USER_DATA_KEY, userData);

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

const api: AxiosInstance = axios.create({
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

export const refreshAccessToken = async (): Promise<string> => {
    const refresh = getRefreshToken();

    if (!refresh) {
        throw new Error("No se encontro refresh token.");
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
    if (axios.isAxiosError<ApiErrorResponse>(error)) {
        const data = error.response?.data;

        if (typeof data === "string") {
            return data;
        }

        if (data?.detail) return data.detail;
        if (data?.message) return data.message;
        if (data?.error) return data.error;
        if (data?.non_field_errors?.length) return data.non_field_errors[0];

        const firstFieldError = data?.errors
            ? Object.values(data.errors).find(Boolean)
            : null;

        if (Array.isArray(firstFieldError)) {
            return firstFieldError[0] || fallback;
        }

        if (typeof firstFieldError === "string") {
            return firstFieldError;
        }
    }

    if (error instanceof Error) {
        return error.message;
    }

    return fallback;
};

export default api;
