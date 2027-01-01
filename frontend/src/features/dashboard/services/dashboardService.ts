import { api } from "../../../services/api";
import type { APIResponse, BreakdownItem, MonthlyChartItem, PeriodParams, RecentTransaction, Summary } from "../../../types";

export async function getSummary(params: PeriodParams): Promise<Summary> {
  const res = await api.get<APIResponse<Summary>>("/dashboard/summary", { params });
  return res.data.data;
}

export async function getChart(year: number): Promise<{ year: number; items: MonthlyChartItem[] }> {
  const res = await api.get<APIResponse<{ year: number; items: MonthlyChartItem[] }>>("/dashboard/chart", {
    params: { year },
  });
  return res.data.data;
}

export async function getCategories(
  params: PeriodParams,
): Promise<{ expense_categories: BreakdownItem[]; income_sources: BreakdownItem[] }> {
  const res = await api.get<APIResponse<{ expense_categories: BreakdownItem[]; income_sources: BreakdownItem[] }>>(
    "/dashboard/categories",
    { params },
  );
  return res.data.data;
}

export async function getRecentTransactions(limit = 5): Promise<RecentTransaction[]> {
  const res = await api.get<APIResponse<{ items: RecentTransaction[] }>>("/dashboard/recent-transactions", {
    params: { limit },
  });
  return res.data.data.items;
}
