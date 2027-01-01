import { ReactNode } from "react";

export function TransactionItem({
  type,
  title,
  label,
  date,
  amount,
}: {
  type: "income" | "expense";
  title: string;
  label: string;
  date: string;
  amount: string;
}) {
  return (
    <div className="flex items-center justify-between gap-3 py-3">
      <div className="min-w-0">
        <p className="truncate text-sm font-light text-gray-900">{title}</p>
        <p className="text-xs text-muted">
          {label} · {date}
        </p>
      </div>
      <p className={`shrink-0 text-sm font-medium ${type === "income" ? "text-success" : "text-danger"}`}>
        {type === "income" ? "+" : "-"}
        {amount}
      </p>
    </div>
  );
}

export function TransactionShell({ children }: { children: ReactNode }) {
  return <div className="flex flex-col divide-y divide-line rounded-[16px] border border-line bg-white px-4">{children}</div>;
}
