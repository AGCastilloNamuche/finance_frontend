import { api } from "./api";
import type {
  AnnualBudget,
  AnnualBudgetResponse,
  BudgetClosePayload,
  BudgetExpensePayload,
  BudgetExpenseRecord,
  BudgetMovementPayload,
  BudgetMovementResponse,
  BudgetRecommendationsResponse,
  BudgetSectionSummary,
  BudgetSummary,
  ExtraPaymentCapacity,
  MonthlyBudget,
  MonthlyBudgetReplicatePayload,
  MonthlyBudgetReplicateResponse,
  MonthlyBudgetResponse,
  MonthlyBudgetSavePayload,
  BudgetAlert,
} from "../types/budget.types";

export const BUDGET_ENDPOINTS = {
  monthly: "/api/wallets/budgets/monthly/",
  annual: "/api/wallets/budgets/annual/",
  summary: (budgetId: string) => `/api/monthly-budgets/${budgetId}/summary/`,
  sectionsSummary: (budgetId: string) =>
    `/api/monthly-budgets/${budgetId}/sections-summary/`,
  alerts: (budgetId: string) => `/api/monthly-budgets/${budgetId}/alerts/`,
  recommendations: (budgetId: string) =>
    `/api/monthly-budgets/${budgetId}/recommendations/`,
  extraPaymentCapacity: (budgetId: string) =>
    `/api/monthly-budgets/${budgetId}/extra-payment-capacity/`,
  replicate: (budgetId: string) =>
    `/api/monthly-budgets/${budgetId}/replicate/`,
  close: (budgetId: string) => `/api/monthly-budgets/${budgetId}/close/`,
  reopen: (budgetId: string) => `/api/wallets/budgets/${budgetId}/reopen/`,
  movements: (lineId: string) => `/api/budget-line-items/${lineId}/movements/`,
  movementDelete: (budgetId: string, movementId: string) =>
    `/api/wallets/budgets/${budgetId}/movements/${movementId}/`,
  lineDelete: (budgetId: string, lineId: string) =>
    `/api/wallets/budgets/${budgetId}/items/${lineId}/`,
  expenses: (budgetId: string) => `/api/wallets/budgets/${budgetId}/expenses/`,
} as const;

export const getMonthlyBudget = async (
  year: number,
  month: number,
): Promise<MonthlyBudget> => {
  const response = await api.get<MonthlyBudgetResponse>(BUDGET_ENDPOINTS.monthly, {
    params: { year, month },
  });
  return response.data.budget;
};

export const saveMonthlyBudget = async (
  payload: MonthlyBudgetSavePayload,
): Promise<MonthlyBudgetResponse> => {
  const response = await api.post<MonthlyBudgetResponse>(
    BUDGET_ENDPOINTS.monthly,
    payload,
  );
  return response.data;
};

export const getBudgetSummary = async (
  budgetId: string,
): Promise<BudgetSummary> => {
  const response = await api.get<BudgetSummary>(BUDGET_ENDPOINTS.summary(budgetId));
  return response.data;
};

export const getBudgetSectionsSummary = async (
  budgetId: string,
): Promise<BudgetSectionSummary[]> => {
  const response = await api.get<BudgetSectionSummary[]>(
    BUDGET_ENDPOINTS.sectionsSummary(budgetId),
  );
  return response.data;
};

export const getBudgetRecommendations = async (
  budgetId: string,
): Promise<BudgetRecommendationsResponse> => {
  const response = await api.get<BudgetRecommendationsResponse>(
    BUDGET_ENDPOINTS.recommendations(budgetId),
  );
  return response.data;
};

export const getBudgetAlerts = async (
  budgetId: string,
): Promise<BudgetAlert[]> => {
  const response = await api.get<BudgetAlert[]>(BUDGET_ENDPOINTS.alerts(budgetId));
  return response.data;
};

export const getExtraPaymentCapacity = async (
  budgetId: string,
): Promise<ExtraPaymentCapacity> => {
  const response = await api.get<ExtraPaymentCapacity>(
    BUDGET_ENDPOINTS.extraPaymentCapacity(budgetId),
  );
  return response.data;
};

export const getAnnualBudget = async (year: number): Promise<AnnualBudget> => {
  const response = await api.get<AnnualBudgetResponse>(BUDGET_ENDPOINTS.annual, {
    params: { year },
  });
  return response.data.annual_budget;
};

export const registerBudgetMovement = async (
  lineId: string,
  payload: BudgetMovementPayload,
): Promise<BudgetMovementResponse> => {
  const response = await api.post<BudgetMovementResponse>(
    BUDGET_ENDPOINTS.movements(lineId),
    payload,
  );
  return response.data;
};

export const createBudgetMovement = registerBudgetMovement;

export const replicateMonthlyBudget = async (
  budgetId: string,
  payload: MonthlyBudgetReplicatePayload,
): Promise<MonthlyBudgetReplicateResponse> => {
  const response = await api.post<MonthlyBudgetReplicateResponse>(
    BUDGET_ENDPOINTS.replicate(budgetId),
    payload,
  );
  return response.data;
};

export const closeMonthlyBudget = async (
  budgetId: string,
  payload: BudgetClosePayload,
): Promise<MonthlyBudgetResponse> => {
  const response = await api.post<MonthlyBudgetResponse>(
    BUDGET_ENDPOINTS.close(budgetId),
    payload,
  );
  return response.data;
};

export const reopenMonthlyBudget = async (
  budgetId: string,
): Promise<MonthlyBudgetResponse> => {
  const response = await api.post<MonthlyBudgetResponse>(
    BUDGET_ENDPOINTS.reopen(budgetId),
    { confirmation: true },
  );
  return response.data;
};

export const getBudgetExpenses = async (
  budgetId: string,
): Promise<BudgetExpenseRecord[]> => {
  const response = await api.get<BudgetExpenseRecord[]>(
    BUDGET_ENDPOINTS.expenses(budgetId),
  );
  return response.data;
};

export const createBudgetExpense = async (
  budgetId: string,
  payload: BudgetExpensePayload,
): Promise<{ success: boolean; expense: BudgetExpenseRecord; budget: MonthlyBudget }> => {
  const response = await api.post(
    BUDGET_ENDPOINTS.expenses(budgetId),
    payload,
  );
  return response.data;
};

export const deleteBudgetMovement = async (
  budgetId: string,
  movementId: string,
): Promise<{ success: boolean; message?: string; budget: MonthlyBudget }> => {
  const response = await api.delete(
    BUDGET_ENDPOINTS.movementDelete(budgetId, movementId),
  );
  return response.data;
};

export const deleteBudgetLineItem = async (
  budgetId: string,
  itemId: string,
): Promise<{ success: boolean; message?: string; budget: MonthlyBudget }> => {
  const response = await api.delete(BUDGET_ENDPOINTS.lineDelete(budgetId, itemId));
  return response.data;
};
