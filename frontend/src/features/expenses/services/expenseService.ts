import { api } from "../../../services/api";
import type { APIResponse, Expense, PagedList } from "../../../types";

export interface ExpensePayload {
  amount: number;
  category: string;
  transaction_date: string;
  description: string;
}

export interface ExpenseListParams {
  page?: number;
  limit?: number;
  search?: string;
  start_date?: string;
  end_date?: string;
  category?: string;
}

export async function listExpenses(params: ExpenseListParams): Promise<PagedList<Expense>> {
  const res = await api.get<APIResponse<PagedList<Expense>>>("/expenses", { params });
  return res.data.data;
}

export async function getExpense(id: string): Promise<Expense> {
  const res = await api.get<APIResponse<Expense>>(`/expenses/${id}`);
  return res.data.data;
}

export async function createExpense(payload: ExpensePayload): Promise<Expense> {
  const res = await api.post<APIResponse<Expense>>("/expenses", payload);
  return res.data.data;
}

export async function updateExpense(id: string, payload: ExpensePayload): Promise<Expense> {
  const res = await api.put<APIResponse<Expense>>(`/expenses/${id}`, payload);
  return res.data.data;
}

export async function deleteExpense(id: string): Promise<void> {
  await api.delete(`/expenses/${id}`);
}
