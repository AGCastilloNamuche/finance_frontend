import { api } from "./api";

export type MoneyValue = string | number;

export type AccountType = {
  id: string;
  name: string;
  description: string | null;
};

export type Account = {
  id: string;
  name: string;
  description: string | null;
  balance: MoneyValue;
  account_type: string;
  account_type_name: string;
  status_name: string;
  created_at: string;
};

export type Category = {
  id: string;
  name: string;
  type: string;
  type_name: "Ingreso" | "Egreso" | "Transferencia" | string;
  description: string | null;
  color: string | null;
  icon: string | null;
};

export type WalletTransaction = {
  id: string;
  account: string;
  account_name: string;
  category: string;
  category_name: string;
  category_type_name: string;
  amount: MoneyValue;
  description: string | null;
  date: string;
  created_at: string;
};

export type SavingGoal = {
  id: string;
  name: string;
  description: string | null;
  goal_type: "EMERGENCY" | "PERSONAL" | "RESERVE";
  target_amount: MoneyValue;
  current_amount: MoneyValue;
  target_date: string | null;
  priority: "low" | "medium" | "high";
  progress_percent: number;
};

export type PortfolioSummary = {
  market_value: number;
  invested_amount: number;
  gain_loss: number;
  gain_loss_percent: number;
  daily_gain_loss: number;
  monthly_gain_loss: number;
  annual_gain_loss: number;
  positions_count: number;
  allocation: Array<{ label: string; value: number; percent: number }>;
};

export type DashboardAction = {
  type: string;
  title: string;
  message: string;
  priority: "LOW" | "MEDIUM" | "HIGH" | "CRITICAL" | string;
  action?: string | null;
};

export type FinancialDashboard = {
  success: boolean;
  period: { year: number; month: number };
  net_worth: number;
  accounts_balance: number;
  total_debt: number;
  monthly: {
    income_planned: number;
    income_real: number;
    outflow_planned: number;
    outflow_real: number;
    available_real: number;
    net_income_real: number;
  };
  accounts: Account[];
  recent_transactions: WalletTransaction[];
  saving_goals: {
    target_amount: number;
    current_amount: number;
    progress_percent: number;
    items: SavingGoal[];
  };
  portfolio: PortfolioSummary;
  credit: {
    active_debt_balance: number;
    critical_debts: number;
  };
  next_actions: DashboardAction[];
};

export type MarketAssetType = {
  id: string;
  code: string | null;
  name: string;
  description: string | null;
};

export type MarketAsset = {
  id: string;
  symbol: string;
  name: string;
  currency: string;
  current_price: MoneyValue;
  daily_change_percent: MoneyValue;
  monthly_change_percent: MoneyValue;
  annual_return_percent: MoneyValue;
  risk_level: "LOW" | "MEDIUM" | "HIGH";
  market_asset_type: string;
  asset_type_name: string;
  asset_type_code: string | null;
};

export type InvestmentPosition = {
  id: string;
  asset: string;
  asset_symbol: string;
  asset_name: string;
  asset_type: string;
  currency: string;
  risk_level: "LOW" | "MEDIUM" | "HIGH";
  quantity: MoneyValue;
  average_purchase_price: MoneyValue;
  current_price: MoneyValue;
  invested_amount: MoneyValue;
  market_value: MoneyValue;
  gain_loss: MoneyValue;
  gain_loss_percent: number;
  date_invested: string;
  target_allocation_percent: MoneyValue;
  notes: string | null;
};

export type CreditProfile = {
  success: boolean;
  score: number;
  score_label: string;
  generated_at: string;
  metrics: {
    active_debts: number;
    credit_cards: number;
    total_balance: number;
    estimated_utilization_percent: number;
    monthly_payment_commitment: number;
    overdue_debts: number;
    high_risk_debts: number;
  };
  recommendations: string[];
};

export const FINANCE_ENDPOINTS = {
  dashboard: "/api/wallets/dashboard/",
  accountTypes: "/api/wallets/account-types/",
  accounts: "/api/wallets/accounts/",
  transactions: "/api/wallets/transactions/",
  categories: "/api/wallets/categories/",
  savingGoals: "/api/wallets/saving-goals/",
  savingGoalContributions: (goalId: string) =>
    `/api/wallets/saving-goals/${goalId}/contributions/`,
  investmentAssetTypes: "/api/investments/asset-types/",
  investmentAssets: "/api/investments/assets/",
  portfolio: "/api/investments/portfolio/",
  portfolioSummary: "/api/investments/portfolio/summary/",
  investmentTransactions: "/api/investments/transactions/",
  creditProfile: "/api/credit/profile/",
} as const;

export const getFinancialDashboard = async (
  year?: number,
  month?: number,
): Promise<FinancialDashboard> => {
  const response = await api.get<FinancialDashboard>(FINANCE_ENDPOINTS.dashboard, {
    params: { year, month },
  });
  return response.data;
};

export const getAccountTypes = async (): Promise<AccountType[]> => {
  const response = await api.get<AccountType[]>(FINANCE_ENDPOINTS.accountTypes);
  return response.data;
};

export const getAccounts = async (): Promise<Account[]> => {
  const response = await api.get<{ success: boolean; results: Account[] }>(
    FINANCE_ENDPOINTS.accounts,
  );
  return response.data.results;
};

export const createAccount = async (payload: {
  name: string;
  description?: string | null;
  account_type: string;
}): Promise<Account> => {
  const response = await api.post<{ success: boolean; account: Account }>(
    FINANCE_ENDPOINTS.accounts,
    payload,
  );
  return response.data.account;
};

export const getCategories = async (type?: string): Promise<Category[]> => {
  const response = await api.get<Category[]>(FINANCE_ENDPOINTS.categories, {
    params: { type },
  });
  return response.data;
};

export const getTransactions = async (): Promise<WalletTransaction[]> => {
  const response = await api.get<{ success: boolean; results: WalletTransaction[] }>(
    FINANCE_ENDPOINTS.transactions,
  );
  return response.data.results;
};

export const createTransaction = async (payload: {
  account: string;
  category: string;
  amount: number | string;
  date: string;
  description?: string | null;
  target_account?: string | null;
}): Promise<WalletTransaction> => {
  const response = await api.post<{ success: boolean; transaction: WalletTransaction }>(
    FINANCE_ENDPOINTS.transactions,
    payload,
  );
  return response.data.transaction;
};

export const getSavingGoals = async (): Promise<SavingGoal[]> => {
  const response = await api.get<{ success: boolean; results: SavingGoal[] }>(
    FINANCE_ENDPOINTS.savingGoals,
  );
  return response.data.results;
};

export const createSavingGoal = async (payload: {
  name: string;
  description?: string | null;
  goal_type: SavingGoal["goal_type"];
  target_amount: number | string;
  target_date?: string | null;
  priority?: SavingGoal["priority"];
}): Promise<SavingGoal> => {
  const response = await api.post<{ success: boolean; goal: SavingGoal }>(
    FINANCE_ENDPOINTS.savingGoals,
    payload,
  );
  return response.data.goal;
};

export const createSavingGoalContribution = async (
  goalId: string,
  payload: { amount: number | string; date: string; description?: string | null },
): Promise<SavingGoal> => {
  const response = await api.post<{ success: boolean; goal: SavingGoal }>(
    FINANCE_ENDPOINTS.savingGoalContributions(goalId),
    payload,
  );
  return response.data.goal;
};

export const getMarketAssetTypes = async (): Promise<MarketAssetType[]> => {
  const response = await api.get<MarketAssetType[]>(FINANCE_ENDPOINTS.investmentAssetTypes);
  return response.data;
};

export const getMarketAssets = async (): Promise<MarketAsset[]> => {
  const response = await api.get<{ success: boolean; results: MarketAsset[] }>(
    FINANCE_ENDPOINTS.investmentAssets,
  );
  return response.data.results;
};

export const createMarketAsset = async (payload: {
  symbol: string;
  name: string;
  currency?: string;
  current_price: number | string;
  daily_change_percent?: number | string;
  monthly_change_percent?: number | string;
  annual_return_percent?: number | string;
  risk_level?: MarketAsset["risk_level"];
  market_asset_type: string;
}): Promise<MarketAsset> => {
  const response = await api.post<{ success: boolean; asset: MarketAsset }>(
    FINANCE_ENDPOINTS.investmentAssets,
    payload,
  );
  return response.data.asset;
};

export const getPortfolio = async (): Promise<{
  summary: PortfolioSummary;
  results: InvestmentPosition[];
}> => {
  const response = await api.get<{
    success: boolean;
    summary: PortfolioSummary;
    results: InvestmentPosition[];
  }>(FINANCE_ENDPOINTS.portfolio);
  return { summary: response.data.summary, results: response.data.results };
};

export const createInvestmentPosition = async (payload: {
  asset: string;
  quantity: number | string;
  average_purchase_price: number | string;
  date_invested: string;
  target_allocation_percent?: number | string;
  notes?: string | null;
}): Promise<InvestmentPosition> => {
  const response = await api.post<{ success: boolean; position: InvestmentPosition }>(
    FINANCE_ENDPOINTS.portfolio,
    payload,
  );
  return response.data.position;
};

export const getCreditProfile = async (): Promise<CreditProfile> => {
  const response = await api.get<CreditProfile>(FINANCE_ENDPOINTS.creditProfile);
  return response.data;
};
