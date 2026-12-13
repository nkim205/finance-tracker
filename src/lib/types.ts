export type Kind = 'expense' | 'income' | 'savings' | 'transfer'
export type CategoryKind = 'expense' | 'income' | 'savings'
export type IncomeType = 'recurring' | 'bonus' | 'other'
export type AccountType =
  | 'checking' | 'hysa' | 'brokerage' | 'retirement' | 'hsa' | 'credit_card' | 'loan' | 'other'
export type Frequency = 'monthly' | 'semimonthly' | 'biweekly'
export type FundEntryType = 'contribution' | 'withdrawal' | 'interest' | 'adjustment'

export interface Account {
  id: string
  name: string
  type: AccountType
  is_asset: boolean
  include_in_runway: boolean
  archived: boolean
}

export interface Category {
  id: string
  name: string
  kind: CategoryKind
  color: string
  sort_order: number
  archived: boolean
}

export interface Transaction {
  id: string
  date: string
  amount_cents: number
  kind: Kind
  category_id: string | null
  account_id: string | null
  note: string | null
  income_type: IncomeType | null
  is_payroll: boolean
  recurring_rule_id: string | null
  occurrence_key: string | null
  status: 'posted' | 'skipped'
}

export interface RecurringRule {
  id: string
  name: string
  frequency: Frequency
  day_of_month: number | null
  day_of_month_2: number | null
  anchor_date: string | null
  start_date: string
  end_date: string | null
  active: boolean
}

export interface RuleLine {
  id: string
  rule_id: string
  amount_cents: number
  kind: CategoryKind
  category_id: string | null
  account_id: string | null
  is_payroll: boolean
}

export interface Budget {
  id: string
  month: string
  category_id: string
  target_cents: number
}

export interface Fund {
  id: string
  name: string
  account_id: string | null
  category_id: string | null
  target_cents: number | null
  monthly_goal_cents: number | null
  archived: boolean
}

export interface FundEntry {
  id: string
  fund_id: string
  date: string
  amount_cents: number // signed
  type: FundEntryType
  note: string | null
  created_at?: string
}

export interface Snapshot {
  id: string
  account_id: string
  date: string
  balance_cents: number
}

export interface PlannedExpense {
  id: string
  name: string
  date: string
  amount_cents: number
  category_id: string | null
  paid: boolean
}

export interface ExtraAllocation {
  id: string
  month: string
  label: string
  amount_cents: number
  fund_id: string | null
  fund_entry_id: string | null
  note: string | null
}

export interface SplitRow {
  label: string
  fund_id: string | null
  percent: number
}

export interface UserSettings {
  user_id: string
  first_paycheck_date: string | null
  runway_start_date: string | null
  runway_target_cents: number
  runway_monthly_living_cents: number
  plan_income_cents: number
  extra_split: SplitRow[]
}
