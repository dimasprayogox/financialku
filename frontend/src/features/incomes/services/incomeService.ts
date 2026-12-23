import { api } from "../../../services/api";
import type { APIResponse, Income, PagedList } from "../../../types";

export interface IncomePayload {
  amount: number;
  source: string;
  transaction_date: string;
  description: string;
}

export interface IncomeListParams {
  page?: number;
  limit?: number;
  search?: string;
  start_date?: string;
  end_date?: string;
  source?: string;
}

export async function listIncomes(params: IncomeListParams): Promise<PagedList<Income>> {
  const res = await api.get<APIResponse<PagedList<Income>>>("/incomes", { params });
  return res.data.data;
}

export async function getIncome(id: string): Promise<Income> {
  const res = await api.get<APIResponse<Income>>(`/incomes/${id}`);
  return res.data.data;
}

export async function createIncome(payload: IncomePayload): Promise<Income> {
  const res = await api.post<APIResponse<Income>>("/incomes", payload);
  return res.data.data;
}

export async function updateIncome(id: string, payload: IncomePayload): Promise<Income> {
  const res = await api.put<APIResponse<Income>>(`/incomes/${id}`, payload);
  return res.data.data;
}

export async function deleteIncome(id: string): Promise<void> {
  await api.delete(`/incomes/${id}`);
}
