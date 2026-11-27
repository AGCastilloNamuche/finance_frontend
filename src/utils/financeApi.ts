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
  credit_limit: MoneyValue | null;
  account_type: string;
  account_type_name: string;
  institution_name: string | null;
  currency: string;
  masked_reference: string | null;
  source: "manual" | "agent" | "system";
  mapping_status: "unmapped" | "pending" | "linked";
  is_provisional: boolean;
  last_reconciled_at: string | null;
  internal_reference: string;
  display_reference: string;
  display_institution: string;
  external_mappings: ExternalAccountMapping[];
  card_account_associations: CardAccountAssociation[];
  credit_card_summary: CreditCardAccountSummary | null;
  status_name: string;
  created_at: string;
};

export type CreditCardAccountSummary = {
  statement_id: string | null;
  statement_total: MoneyValue;
  identified_billed_amount: MoneyValue;
  unidentified_billed_amount: MoneyValue;
  payments_applied: MoneyValue;
  credits_applied: MoneyValue;
  billed_pending: MoneyValue;
  unbilled_debt: MoneyValue;
  total_debt: MoneyValue;
  period_start: string | null;
  period_end: string | null;
  due_date: string | null;
  minimum_payment: MoneyValue;
  status: string | null;
};

export type CardAccountAssociation = {
  id: string;
  institution_name: string;
  card_last4: string;
  account_references: string[];
  status: "yes" | "partial";
  response_source: string;
  responded_at: string | null;
};

export type ExternalAccountMapping = {
  id: string;
  institution: string | null;
  institution_name: string;
  masked_reference: string;
  display_name: string;
  reference_kind: "account" | "card" | "wallet" | "unknown";
  is_primary: boolean;
  verified_at: string | null;
  verification_source: string;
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
  source: "manual" | "agent" | "debt" | "saving" | "investment" | "transfer";
  flow_direction: "income" | "outflow" | "transfer_in" | "transfer_out" | "neutral";
  currency: string;
  transfer_group: string | null;
  balance_after: MoneyValue | null;
  created_at: string;
};

export type AccountFlowPoint = {
  year: number;
  month: number;
  income: MoneyValue;
  outflow: MoneyValue;
  net: MoneyValue;
};

export type AccountOverview = {
  success: boolean;
  period: { year: number; month: number };
  available_balance: MoneyValue;
  base_currency: string;
  balances_by_currency: Record<string, MoneyValue>;
  has_unconverted_currencies: boolean;
  month_income: MoneyValue;
  month_outflow: MoneyValue;
  month_real_income: MoneyValue;
  month_real_expense: MoneyValue;
  month_cash_in: MoneyValue;
  month_cash_out: MoneyValue;
  flow_history: AccountFlowPoint[];
  pending_candidates: number;
  first_pending_candidate_id: string | null;
  provisional_accounts: number;
  accounts: Account[];
  recent_transactions: WalletTransaction[];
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
  target_account: string | null;
  monthly_planned_amount: MoneyValue;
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

export type FinancialIntelligence = {
  period: { year: number; month: number };
  generated_at?: string;
  summary: {
    headline: string;
    detail: string;
    signals: string[];
  };
  projection: {
    income_recorded?: number;
    outflow_recorded?: number;
    income_projected?: number;
    outflow_projected?: number;
    upcoming_known?: number;
    current_liquidity?: number;
    projected_closing_balance?: number;
    status?: "risk" | "tight" | "healthy";
    reason?: string;
  };
  subscriptions: Array<{
    merchant: string;
    amount: number;
    frequency: string;
    occurrences: number;
    next_charge_date: string;
    confidence: "high" | "medium";
    reason: string;
  }>;
  upcoming_payments: Array<{
    source: "scheduled" | "debt" | "detected_subscription";
    name: string;
    date: string;
    amount: number;
    category: string;
  }>;
  anomalies: Array<{
    transaction_id: string;
    merchant: string;
    date: string;
    amount: number;
    usual_amount: number;
    difference_percent: number;
    reason: string;
  }>;
  spending_leaks: Array<{
    merchant: string;
    occurrences: number;
    total_90_days: number;
    average: number;
    reason: string;
  }>;
  trends: Array<{
    category: string;
    current_amount: number;
    previous_amount: number;
    change_amount: number;
    change_percent: number | null;
    direction: "up" | "down";
    reason: string;
  }>;
  possible_duplicates: Array<{
    date: string;
    merchant: string;
    amount: number;
    count: number;
    transaction_ids: string[];
    reason: string;
  }>;
  dynamic_budget: {
    available: boolean;
    message?: string;
    items: Array<{
      line_item_id: string;
      name: string;
      planned: number;
      spent: number;
      remaining: number;
      pace_percent: number;
      suggestion: string;
    }>;
  };
  smart_goals: Array<{
    goal_id: string;
    name: string;
    gap: number;
    required_monthly: number;
    planned_monthly: number;
    feasible: boolean;
    target_date: string | null;
    reason: string;
  }>;
  recommendations: Array<{
    priority: "low" | "medium" | "high" | "critical";
    type: string;
    title: string;
    message: string;
    action: string | null;
  }>;
  method: {
    engine: string;
    uses_ai: boolean;
    currency: string;
    notice?: string;
  };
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
  debt_health?: {
    on_time_payments: number;
    overdue_installments: number;
    debt_burden_percent: number;
    coverage_months: number;
    balance_trend: number;
  };
  agent_review?: {
    pending_candidates: number;
    uncategorized_movements: number;
    unmapped_accounts: number;
  };
  next_actions: DashboardAction[];
  data_quality?: {
    is_complete: boolean;
    pending_candidates: number;
    unmapped_accounts: number;
    message: string;
  };
  balances_by_currency?: Record<string, MoneyValue>;
  has_unconverted_currencies?: boolean;
  health?: {
    tone: "risk" | "strong" | "steady" | "neutral";
    message: string;
  };
  financial_intelligence?: FinancialIntelligence;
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

export type InvestmentOperation = {
  id: string;
  asset: string;
  asset_symbol: string;
  kind: "BUY" | "SELL" | "DIVIDEND" | "INTEREST";
  quantity: MoneyValue;
  price: MoneyValue;
  amount: MoneyValue;
  date: string;
  notes: string | null;
  account: string;
  wallet_transaction: string;
  created_at: string;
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
  accountsOverview: "/api/wallets/accounts/overview/",
  accountDetail: (accountId: string) => `/api/wallets/accounts/${accountId}/`,
  externalMapping: (mappingId: string) =>
    `/api/integrations/account-mappings/${mappingId}/`,
  transactions: "/api/wallets/transactions/",
  transactionDetail: (transactionId: string) =>
    `/api/wallets/transactions/${transactionId}/`,
  transactionReconciliation: (transactionId: string) =>
    `/api/wallets/transactions/${transactionId}/reconciliation/`,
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

export const getAccountOverview = async (
  year?: number,
  month?: number,
): Promise<AccountOverview> => {
  const response = await api.get<AccountOverview>(FINANCE_ENDPOINTS.accountsOverview, {
    params: { year, month },
  });
  return response.data;
};

export const createAccount = async (payload: {
  name: string;
  description?: string | null;
  account_type: string;
  institution_name?: string | null;
  currency?: string;
  masked_reference?: string | null;
  credit_limit?: MoneyValue | null;
  opening_balance?: MoneyValue;
}): Promise<Account> => {
  const response = await api.post<{ success: boolean; account: Account }>(
    FINANCE_ENDPOINTS.accounts,
    payload,
  );
  return response.data.account;
};

export const updateAccount = async (
  accountId: string,
  payload: {
    name?: string;
    description?: string | null;
    account_type?: string;
    institution_name?: string | null;
    currency?: string;
    masked_reference?: string | null;
    credit_limit?: MoneyValue | null;
    mapping_status?: Account["mapping_status"];
    associate_provisional?: string;
  },
): Promise<Account> => {
  const response = await api.patch<{ success: boolean; account: Account }>(
    FINANCE_ENDPOINTS.accountDetail(accountId),
    payload,
  );
  return response.data.account;
};

export const archiveAccount = async (accountId: string): Promise<void> => {
  await api.delete(FINANCE_ENDPOINTS.accountDetail(accountId));
};

export const updateExternalAccountMapping = async (
  mappingId: string,
  payload: {
    account?: string;
    display_name?: string;
    reference_kind?: ExternalAccountMapping["reference_kind"];
    is_primary?: boolean;
  },
): Promise<ExternalAccountMapping> => {
  const response = await api.patch<ExternalAccountMapping>(
    FINANCE_ENDPOINTS.externalMapping(mappingId),
    payload,
  );
  return response.data;
};

export const unlinkExternalAccountMapping = async (mappingId: string): Promise<void> => {
  await api.delete(FINANCE_ENDPOINTS.externalMapping(mappingId));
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

export const updateTransaction = async (
  transactionId: string,
  payload: {
    account?: string;
    category?: string;
    amount?: number | string;
    date?: string;
    description?: string | null;
  },
): Promise<WalletTransaction> => {
  const response = await api.patch<{ success: boolean; transaction: WalletTransaction }>(
    FINANCE_ENDPOINTS.transactionDetail(transactionId),
    payload,
  );
  return response.data.transaction;
};

export const deleteTransaction = async (transactionId: string): Promise<void> => {
  await api.delete(FINANCE_ENDPOINTS.transactionDetail(transactionId));
};

export type SavingGuidance = {
  essential_monthly: MoneyValue;
  basic_emergency_target: MoneyValue;
  recommended_emergency_target: MoneyValue;
  message: string;
};

export type SavingSummary = {
  target_amount: MoneyValue;
  current_amount: MoneyValue;
  progress_percent: MoneyValue;
  active_goals: number;
};

export const getSavingGoals = async (): Promise<{
  goals: SavingGoal[];
  guidance: SavingGuidance;
  summary: SavingSummary;
}> => {
  const response = await api.get<{
    success: boolean;
    results: SavingGoal[];
    guidance: SavingGuidance;
    summary: SavingSummary;
  }>(
    FINANCE_ENDPOINTS.savingGoals,
  );
  return { goals: response.data.results, guidance: response.data.guidance, summary: response.data.summary };
};

export const createSavingGoal = async (payload: {
  name: string;
  description?: string | null;
  goal_type: SavingGoal["goal_type"];
  target_amount: number | string;
  target_date?: string | null;
  priority?: SavingGoal["priority"];
  target_account?: string | null;
  monthly_planned_amount?: number | string;
}): Promise<SavingGoal> => {
  const response = await api.post<{ success: boolean; goal: SavingGoal }>(
    FINANCE_ENDPOINTS.savingGoals,
    payload,
  );
  return response.data.goal;
};

export const createSavingGoalContribution = async (
  goalId: string,
  payload: {
    amount: number | string;
    date: string;
    source_account: string;
    description?: string | null;
  },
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

export const createInvestmentOperation = async (payload: {
  asset: string;
  account: string;
  kind: InvestmentOperation["kind"];
  quantity?: number | string;
  price?: number | string;
  amount?: number | string;
  date: string;
  notes?: string | null;
}): Promise<InvestmentOperation> => {
  const response = await api.post<{ success: boolean; transaction: InvestmentOperation }>(
    FINANCE_ENDPOINTS.investmentTransactions,
    payload,
  );
  return response.data.transaction;
};

export const getCreditProfile = async (): Promise<CreditProfile> => {
  const response = await api.get<CreditProfile>(FINANCE_ENDPOINTS.creditProfile);
  return response.data;
};
