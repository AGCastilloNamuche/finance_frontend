import type { Debt } from "../utils/api";

export type MoneyValue = string | number;

export type DebtPaymentStrategy =
  | "avalanche"
  | "snowball"
  | "liquidity"
  | "mixed";

export type BudgetView = "board" | "annual";
export type BudgetModal =
  | "new-line"
  | "movement"
  | "replicate"
  | "close"
  | "credit-simulation"
  | null;

export type BudgetLifecycleStatus = "open" | "closed" | "reopened";

export type BudgetAmountSummary = {
  planned: MoneyValue;
  actual: MoneyValue;
  difference: MoneyValue;
};

export type BudgetSummary = {
  income: {
    planned: number;
    real: number;
  };
  expenses: {
    planned: number;
    real: number;
  };
  cash_balance: {
    planned: number;
    real: number;
  };
  net_financial: {
    planned: number;
    real: number;
  };
};

export type BudgetMovement = {
  id: string;
  source: "budget_movement" | "debt_payment";
  transaction_id?: string | null;
  match_source?: string | null;
  kind: string;
  amount: MoneyValue;
  date: string;
  description: string | null;
  editable: boolean;
};

export type BudgetLineFinancialStatus =
  | "PENDIENTE"
  | "PARCIAL"
  | "PAGADO"
  | "EXCEDIDO"
  | "VENCIDO"
  | "VENCE_PRONTO"
  | "A_FAVOR";

export type BudgetLineItem = {
  id: string;
  code?: string;
  section: string;
  section_name: string;
  name: string;
  description: string | null;
  category: string | null;
  category_id?: string | null;
  category_name: string | null;
  planned_amount: MoneyValue;
  actual_amount: MoneyValue;
  pending_amount: MoneyValue;
  difference_amount: MoneyValue;
  progress_percent: number;
  financial_status: BudgetLineFinancialStatus;
  manual_actual_amount: MoneyValue;
  expense_record_amount: MoneyValue;
  difference: MoneyValue;
  due_date: string | null;
  priority: "low" | "medium" | "high";
  priority_label: string;
  reminder_enabled: boolean;
  reminder_days_before: number;
  alert_message?: string | null;
  order: number;
  source_scheduled_transaction: string | null;
  is_fixed_income: boolean;
  amount_behavior?: "EXACT" | "VARIABLE_CAP" | "MINIMUM" | "CREDIT_INSTALLMENT" | "INCOME_EXPECTED" | "SAVING_GOAL";
  movements: BudgetMovement[];
};

export type BudgetAmountBehavior = NonNullable<BudgetLineItem["amount_behavior"]>;

export type BudgetSection = {
  id: string;
  key: string;
  label: string;
  is_income: boolean;
  include_in_net_income: boolean;
  allows_expense_records: boolean;
  planned_total: MoneyValue;
  actual_total: MoneyValue;
  difference: MoneyValue;
  items: BudgetLineItem[];
};

export type BudgetSectionSummary = {
  section: string;
  planned_amount: number;
  actual_amount: number;
  difference_amount: number;
  lines_count: number;
};

export interface BudgetAlert {
  id?: number | string;
  key?: string; // para compatibilidad
  severity?: "danger" | "warning" | "positive"; // para compatibilidad
  item_id?: string | null; // para compatibilidad
  type: string;
  priority: "LOW" | "MEDIUM" | "HIGH" | "CRITICAL";
  title: string;
  message: string;
  line_id?: string | number | null;
  line_name?: string | null;
  amount?: number | null;
  pending_amount?: number | null;
  due_date?: string | null;
  created_at?: string | null;
  action?: string | null;
}

export type BudgetDebtAdvice = {
  strategy: DebtPaymentStrategy;
  available_real: MoneyValue;
  minimum_reserve: MoneyValue;
  pending_outflow?: MoneyValue;
  capacity: MoneyValue;
  data_complete?: boolean;
  pending_reviews?: number;
  blocked_reason?: string | null;
  recommendation: null | {
    debt_id: string;
    debt_name: string;
    amount: MoneyValue;
    avoided_interest: MoneyValue;
    months_saved: number;
    projected_end_date: string;
  };
};

export type BudgetRecommendation = {
  order: number;
  type: "RESERVE" | "PAY_PENDING_LINES" | "EXTRA_DEBT_PAYMENT" | string;
  amount: number;
  message: string;
  debt_id?: string;
  debt_name?: string;
  strategy?: DebtPaymentStrategy;
};

export type BudgetRecommendationsResponse = {
  available_real: number;
  recommendations: BudgetRecommendation[];
};

export type ExtraPaymentCapacity = {
  available_real: number;
  minimum_reserve: number;
  extra_payment_capacity: number;
  can_pay_extra: boolean;
};

export type BudgetCompactSummary = {
  income: {
    planned: MoneyValue;
    received: MoneyValue;
    pending: MoneyValue;
    excess: MoneyValue;
  };
  outflow: {
    planned: MoneyValue;
    paid: MoneyValue;
    pending: MoneyValue;
  };
  available_real: MoneyValue;
  projected_end_balance: MoneyValue;
  base_currency?: string;
  balances_by_currency?: Record<string, MoneyValue>;
  has_unconverted_currencies?: boolean;
};

export type MonthlyBudget = {
  id: string;
  year: number;
  month: number;
  month_name: string;
  title: string | null;
  notes: string | null;
  minimum_liquidity_reserve: MoneyValue;
  debt_payment_strategy: DebtPaymentStrategy;
  lifecycle_status: BudgetLifecycleStatus;
  is_closed: boolean;
  closed_at: string | null;
  closing_summary: Record<string, string> | null;
  opening_balance: MoneyValue;
  sections: BudgetSection[];
  alerts: BudgetAlert[];
  debt_advice: BudgetDebtAdvice;
  allocations: Array<{
    id: string;
    destination: "opening_balance" | "saving" | "debt_advance";
    amount: MoneyValue;
    debt: string | null;
    target_budget: string | null;
    payment_date: string | null;
    is_applied: boolean;
  }>;
  cash_flow_summary: {
    compact?: BudgetCompactSummary;
    sections: Array<
      BudgetAmountSummary & {
        id: string;
        key: string;
        label: string;
      }
    >;
    total_income: BudgetAmountSummary;
    total_outflow: BudgetAmountSummary;
    balance: BudgetAmountSummary;
    available: {
      projected: MoneyValue;
      real: MoneyValue;
    };
  };
  financial_summary: {
    sections: Array<
      BudgetAmountSummary & {
        id: string;
        key: string;
        label: string;
      }
    >;
    net_income: BudgetAmountSummary;
  };
  compact_summary?: BudgetCompactSummary;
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
  amount_behavior?: BudgetAmountBehavior;
  order?: number;
};

export type MonthlyBudgetSavePayload = {
  year: number;
  month: number;
  title?: string | null;
  notes?: string | null;
  minimum_liquidity_reserve?: number | string;
  debt_payment_strategy?: DebtPaymentStrategy;
  items?: BudgetLineItemWrite[];
};

export type BudgetMovementPayload = {
  amount: number | string;
  movement_type: string;
  movement_date: string;
  description?: string | null;
};

export type BudgetMovementResponse = {
  line_id: string;
  planned_amount: number;
  actual_amount: number;
  pending_amount: number;
  progress_percent: number;
  financial_status: BudgetLineFinancialStatus;
};

export type MonthlyBudgetReplicatePayload = {
  target_months: Array<{
    month: number;
    year: number;
  }>;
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
            id?: string;
            year: number;
            month: number;
            month_name: string;
        };
        targets: Array<{
            month: number;
            year: number;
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

export type BudgetCloseAllocation = {
  type: "INITIAL_BALANCE" | "DEBT_EXTRA_PAYMENT" | "SAVING";
  amount: number | string;
  debt_id?: string | null;
};

export type BudgetClosePayload = {
  carryover_enabled?: boolean;
  target_month?: number | null;
  target_year?: number | null;
  allocations?: BudgetCloseAllocation[];
};

export type AnnualBudgetMonth = {
  month: number;
  month_name: string;
  budget_id: string | null;
  income: BudgetAmountSummary;
  cash_balance: BudgetAmountSummary;
  net_income: BudgetAmountSummary;
  lifecycle_status: BudgetLifecycleStatus | null;
  health_tone: "current" | "future" | "deficit" | "adjusted" | "healthy";
};

export type YearlyBudgetSummary = {
  year: number;
  months: AnnualBudgetMonth[];
  totals: {
    income: BudgetAmountSummary;
    cash_balance: BudgetAmountSummary;
    net_income: BudgetAmountSummary;
  };
};

export type AnnualBudget = YearlyBudgetSummary;

export type ItemDraft = {
  name: string;
  description: string;
  planned_amount: string;
  actual_amount: string;
  due_date: string;
  order: number;
};

export type EditableItemField =
  | "name"
  | "planned_amount"
  | "actual_amount"
  | "due_date";

export type NewItemForm = {
  section: string;
  name: string;
  description: string;
  planned_amount: string;
  actual_amount: string;
  due_date: string;
  priority: "low" | "medium" | "high";
  reminder_enabled: boolean;
  reminder_days_before: string;
  amount_behavior: BudgetAmountBehavior;
};

export type DebtBudgetForm = {
  debt_type: string;
  annual_interest_rate: string;
  tcea: string;
  installment_amount: string;
  insurance_annual_rate: string;
  fee_amount: string;
  total_installments: string;
  disbursement_date: string;
  first_payment_date: string;
  generate_schedule: boolean;
  provider_name: string;
  total_repayment_amount: string;
  tcem: string;
  due_date: string;
  payment_mode: "SINGLE_PAYMENT" | "INSTALLMENTS";
  payment_frequency: "" | "DAILY" | "WEEKLY" | "BIWEEKLY" | "MONTHLY";
  late_fee_amount: string;
  late_fee_daily_rate: string;
};

export type ReplicateBudgetForm = {
  source_year: number;
  source_month: number;
  target_year: number;
  scope: "all" | "selected";
  target_months: number[];
  copy_planned_amounts: boolean;
  copy_categories: boolean;
  copy_due_dates: boolean;
  copy_movements: boolean;
};

export type CloseBudgetForm = {
  opening_balance: string;
  saving: string;
  debt_advance: string;
  debt: string;
  carryover_enabled: boolean;
};

export type MovementForm = {
  amount: string;
  movement_date: string;
  description: string;
};

export type CreditSimulationForm = {
  debt_id: string;
  amount: string;
  payment_date: string;
};

export type DeleteItemTarget = {
  item: BudgetLineItem;
  section: BudgetSection;
};

export type MovementTarget = {
  item: BudgetLineItem;
  section: BudgetSection;
};

export type CreditSimulationTarget = {
  debt: Debt | null;
  amount: string;
};

export type BudgetItemStatus = {
  key:
    | "pending"
    | "partial"
    | "paid"
    | "exceeded"
    | "favorable"
    | "overdue"
    | "soon";
  label: string;
  cardTone: "todo" | "progress" | "done" | "risk";
  summary: string;
};

export type DueStatus = {
  key: "scheduled" | "soon" | "overdue" | "settled";
  label: string;
};

export type BudgetExpenseRecord = {
  id: string;
  line_item: string;
  category_name: string;
  section: string;
  section_name: string;
  amount: MoneyValue;
  date: string;
  description: string;
};

export type BudgetExpensePayload = {
  amount: number | string;
  date: string;
  description?: string;
};

export type AnnualBudgetResponse = {
  annual_budget: AnnualBudget;
};
