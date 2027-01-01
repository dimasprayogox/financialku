export interface APIResponse<T> {
  success: boolean;
  message: string;
  data: T;
  errors?: Record<string, string>;
}

export interface User {
  id: string;
  name: string;
  email: string;
  payday_day: number;
}

export interface AuthTokens {
  token: string;
  refresh_token: string;
  user?: User;
}

export interface Income {
  id: string;
  amount: number;
  source: string;
  transaction_date: string;
  description: string | null;
  created_at: string;
  updated_at: string;
}

export interface Expense {
  id: string;
  amount: number;
  category: string;
  transaction_date: string;
  description: string | null;
  created_at: string;
  updated_at: string;
}

export interface PagedList<T> {
  items: T[];
  page: number;
  limit: number;
  total: number;
  total_pages: number;
}

export type Period = "today" | "month" | "year" | "custom" | "all";
export type Cycle = "calendar" | "payday";

export interface Summary {
  total_balance: number;
  total_income: number;
  total_expense: number;
  month_income: number;
  month_expense: number;
  current_month: string;
  period: Period;
  start_date: string;
  end_date: string;
  cycle: Cycle;
}

export interface MonthlyChartItem {
  month: string;
  income: number;
  expense: number;
}

export interface BreakdownItem {
  label: string;
  total: number;
  percentage: number;
}

export interface RecentTransaction {
  id: string;
  type: "income" | "expense";
  amount: number;
  label: string;
  transaction_date: string;
  description: string | null;
}

export interface PeriodParams {
  period?: Period;
  cycle?: Cycle;
  start_date?: string;
  end_date?: string;
}
