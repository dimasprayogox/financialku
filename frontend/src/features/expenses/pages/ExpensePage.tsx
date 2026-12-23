import { EXPENSE_CATEGORIES } from "../../../constants";
import { TransactionListPage } from "../../../components/common/TransactionListPage";
import { deleteExpense, listExpenses } from "../services/expenseService";

export function ExpensePage() {
  return (
    <TransactionListPage
      kind="expense"
      title="Pengeluaran"
      description="Kelola seluruh pengeluaran Anda."
      addHref="/expenses/new"
      editHref={(id) => `/expenses/${id}/edit`}
      emptyTitle="Belum ada pengeluaran"
      emptyDescription="Catat pengeluaran pertama Anda untuk mulai memantau saldo."
      categories={EXPENSE_CATEGORIES}
      fetchPage={async (params) => {
        const res = await listExpenses({
          page: params.page,
          limit: params.limit,
          search: params.search,
          start_date: params.start_date,
          end_date: params.end_date,
          category: params.category,
        });
        return {
          ...res,
          items: res.items.map((item) => ({
            id: item.id,
            type: "expense" as const,
            title: item.description || item.category,
            label: item.category,
            date: item.transaction_date,
            amount: item.amount,
          })),
        };
      }}
      onDelete={deleteExpense}
    />
  );
}
