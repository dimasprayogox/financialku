import { INCOME_SOURCES } from "../../../constants";
import { TransactionListPage } from "../../../components/common/TransactionListPage";
import { deleteIncome, listIncomes } from "../services/incomeService";

export function IncomePage() {
  return (
    <TransactionListPage
      kind="income"
      title="Pemasukan"
      description="Kelola seluruh pemasukan Anda."
      addHref="/incomes/new"
      editHref={(id) => `/incomes/${id}/edit`}
      emptyTitle="Belum ada pemasukan"
      emptyDescription="Catat pemasukan pertama Anda untuk mulai memantau saldo."
      categories={INCOME_SOURCES}
      categoryKey="source"
      fetchPage={async (params) => {
        const res = await listIncomes({
          page: params.page,
          limit: params.limit,
          search: params.search,
          start_date: params.start_date,
          end_date: params.end_date,
          source: params.source,
        });
        return {
          ...res,
          items: res.items.map((item) => ({
            id: item.id,
            type: "income" as const,
            title: item.description || item.source,
            label: item.source,
            date: item.transaction_date,
            amount: item.amount,
          })),
        };
      }}
      onDelete={deleteIncome}
    />
  );
}
