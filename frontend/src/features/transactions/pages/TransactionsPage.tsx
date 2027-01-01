import { FormEvent, useCallback, useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { ChevronDown, Plus, Search } from "lucide-react";
import { Card } from "../../../components/ui/Card";
import { Button } from "../../../components/ui/Button";
import { Modal } from "../../../components/ui/Modal";
import { Input, Select } from "../../../components/ui/Input";
import { EmptyState, ErrorState, LoadingState } from "../../../components/common/States";
import { TransactionItem, TransactionShell } from "../../../components/common/TransactionItem";
import { useDebounce } from "../../../hooks/useDebounce";
import { getErrorMessage, getFieldErrors } from "../../../services/api";
import { addDaysISO, formatDate, formatRupiah, todayISO } from "../../../utils/format";
import { EXPENSE_CATEGORIES, INCOME_SOURCES } from "../../../constants";
import { createIncome, listIncomes } from "../../incomes/services/incomeService";
import { createExpense, listExpenses } from "../../expenses/services/expenseService";

type FilterType = "all" | "income" | "expense";

function monthRange(month: number, year: number) {
  const first = new Date(year, month, 1);
  const last = new Date(year, month + 1, 0);
  const iso = (d: Date) => {
    const offset = d.getTimezoneOffset();
    return new Date(d.getTime() - offset * 60_000).toISOString().slice(0, 10);
  };
  return { start: iso(first), end: iso(last) };
}

function dayLabel(date: string): string {
  const day = date.slice(0, 10);
  const today = todayISO();
  if (day === today) return "Hari ini";
  if (day === addDaysISO(today, -1)) return "Kemarin";
  const d = new Date(`${day}T00:00:00`);
  return new Intl.DateTimeFormat("id-ID", { day: "numeric", month: "long", year: "numeric" }).format(d);
}

function groupByDay(rows: Row[]) {
  const groups = new Map<string, Row[]>();
  for (const row of rows) {
    const day = row.date.slice(0, 10);
    const list = groups.get(day) ?? [];
    list.push(row);
    groups.set(day, list);
  }
  return Array.from(groups.entries()).sort((a, b) => b[0].localeCompare(a[0]));
}

interface Row {
  id: string;
  type: "income" | "expense";
  title: string;
  label: string;
  date: string;
  amount: number;
  created_at?: string;
}

export function TransactionsPage() {
  const [type, setType] = useState<FilterType>("all");
  const now = new Date();
  const [month, setMonth] = useState(now.getMonth());
  const [year, setYear] = useState(now.getFullYear());
  const [search, setSearch] = useState("");
  const debounced = useDebounce(search);
  const [rows, setRows] = useState<Row[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [open, setOpen] = useState(false);
  const [expandedDays, setExpandedDays] = useState<Set<string>>(new Set());

  const today = todayISO();

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const { start, end } = monthRange(month, year);
      const fetchAll = async <T,>(fetchPage: (params: { page: number; limit: number; search: string; start_date: string; end_date: string }) => Promise<{ items: T[]; total_pages: number }>) => {
        const first = await fetchPage({ page: 1, limit: 100, search: debounced, start_date: start, end_date: end });
        const pages = first.total_pages;
        if (pages <= 1) return first.items;
        const rest = await Promise.all(
          Array.from({ length: pages - 1 }, (_, i) =>
            fetchPage({ page: i + 2, limit: 100, search: debounced, start_date: start, end_date: end }),
          ),
        );
        return [...first.items, ...rest.flatMap((r) => r.items)];
      };
      const [incomeItems, expenseItems] = await Promise.all([
        type === "expense" ? Promise.resolve([]) : fetchAll(listIncomes),
        type === "income" ? Promise.resolve([]) : fetchAll(listExpenses),
      ]);
      setRows(
        [
          ...incomeItems.map((item) => ({
            id: item.id,
            type: "income" as const,
            title: item.description || item.source,
            label: item.source,
            date: item.transaction_date,
            amount: item.amount,
            created_at: item.created_at,
          })),
          ...expenseItems.map((item) => ({
            id: item.id,
            type: "expense" as const,
            title: item.description || item.category,
            label: item.category,
            date: item.transaction_date,
            amount: item.amount,
            created_at: item.created_at,
          })),
        ].sort((a, b) => {
          const diff = new Date(b.date).getTime() - new Date(a.date).getTime();
          if (diff !== 0) return diff;
          return (b.created_at ?? "").localeCompare(a.created_at ?? "");
        }),
      );
    } catch (err) {
      setError(getErrorMessage(err, "Gagal memuat transaksi."));
    } finally {
      setLoading(false);
    }
  }, [type, debounced, month, year]);

  useEffect(() => {
    load();
  }, [load]);

  return (
    <div className="flex flex-col gap-4">
      <header className="flex items-start justify-between gap-3">
        <div>
          <h1 className="text-[24px] font-bold text-gray-900">Transaksi</h1>
          <p className="text-sm text-muted">Riwayat pemasukan dan pengeluaran Anda.</p>
        </div>
        <Button onClick={() => setOpen(true)}>
          <Plus className="h-5 w-5" aria-hidden="true" />
          Catat
        </Button>
      </header>

      <Card className="flex flex-col gap-3">
        <div className="relative">
          <Search className="pointer-events-none absolute top-1/2 left-3 h-5 w-5 -translate-y-1/2 text-gray-400" aria-hidden="true" />
          <label htmlFor="trx-search" className="sr-only">
            Cari transaksi
          </label>
          <input
            id="trx-search"
            type="search"
            placeholder="Cari catatan atau kategori"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="min-h-[44px] w-full rounded-[12px] border border-line bg-white pr-3 pl-10 text-sm text-gray-700 placeholder:text-gray-400 focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20"
          />
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div className="flex flex-col gap-1.5">
            <label htmlFor="trx-month" className="text-sm font-medium text-gray-700">
              Bulan
            </label>
            <select
              id="trx-month"
              value={month}
              onChange={(e) => setMonth(Number(e.target.value))}
              className="min-h-[44px] w-full rounded-[12px] border border-line bg-white px-3 text-sm text-gray-700 focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20"
            >
              {Array.from({ length: 12 }, (_, i) => (
                <option key={i} value={i}>
                  {new Intl.DateTimeFormat("id-ID", { month: "long" }).format(new Date(2024, i, 1))}
                </option>
              ))}
            </select>
          </div>
          <div className="flex flex-col gap-1.5">
            <label htmlFor="trx-year" className="text-sm font-medium text-gray-700">
              Tahun
            </label>
            <select
              id="trx-year"
              value={year}
              onChange={(e) => setYear(Number(e.target.value))}
              className="min-h-[44px] w-full rounded-[12px] border border-line bg-white px-3 text-sm text-gray-700 focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20"
            >
              {Array.from({ length: 7 }, (_, i) => now.getFullYear() - 5 + i).map((y) => (
                <option key={y} value={y}>
                  {y}
                </option>
              ))}
            </select>
          </div>
        </div>
        <div role="tablist" aria-label="Filter jenis transaksi" className="grid grid-cols-3 gap-1 rounded-[12px] bg-gray-100 p-1">
          {(
            [
              ["all", "Semua"],
              ["income", "Pemasukan"],
              ["expense", "Pengeluaran"],
            ] as const
          ).map(([value, label]) => (
            <button
              key={value}
              type="button"
              role="tab"
              aria-selected={type === value}
              onClick={() => setType(value)}
              className={`min-h-[40px] rounded-[10px] text-sm font-medium transition-colors ${
                type === value ? "bg-white text-primary" : "text-muted hover:text-gray-900"
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </Card>

      {loading ? (
        <Card>
          <LoadingState />
        </Card>
      ) : error ? (
        <Card>
          <ErrorState message={error} onRetry={load} />
        </Card>
      ) : rows.length === 0 ? (
        <Card>
          <EmptyState
            title="Belum ada transaksi"
            description="Catat pemasukan atau pengeluaran pertama Anda."
            action={
              <Button onClick={() => setOpen(true)}>
                <Plus className="h-5 w-5" aria-hidden="true" />
                Tambah transaksi
              </Button>
            }
          />
        </Card>
      ) : (
        <div className="flex flex-col gap-4">
          {groupByDay(rows).map(([day, items]) => {
            const isToday = day === today;
            const expanded = isToday || expandedDays.has(day);
            return (
              <section key={day} aria-label={dayLabel(day)}>
                {isToday ? (
                  <h2 className="mb-2 text-sm font-semibold text-gray-900">{dayLabel(day)}</h2>
                ) : (
                  <button
                    type="button"
                    aria-expanded={expanded}
                    aria-controls={`day-${day}`}
                    onClick={() =>
                      setExpandedDays((prev) => {
                        const next = new Set(prev);
                        if (next.has(day)) next.delete(day);
                        else next.add(day);
                        return next;
                      })
                    }
                    className="mb-2 flex min-h-[44px] w-full items-center justify-between gap-2 rounded-[12px] px-1 text-sm font-semibold text-gray-900 hover:bg-gray-50"
                  >
                    <span>
                      {dayLabel(day)} <span className="font-normal text-muted">({items.length})</span>
                    </span>
                    <ChevronDown
                      className={`h-4 w-4 text-muted transition-transform ${expanded ? "rotate-180" : ""}`}
                      aria-hidden="true"
                    />
                  </button>
                )}
                {expanded && (
                  <div id={`day-${day}`}>
                    <TransactionShell>
                      {items.map((row) => (
                        <Link
                          key={`${row.type}-${row.id}`}
                          to={row.type === "income" ? `/incomes/${row.id}/edit` : `/expenses/${row.id}/edit`}
                          className="block hover:bg-gray-50"
                        >
                          <TransactionItem
                            type={row.type}
                            title={row.title}
                            label={row.label}
                            date={formatDate(row.date)}
                            amount={formatRupiah(row.amount)}
                          />
                        </Link>
                      ))}
                    </TransactionShell>
                  </div>
                )}
              </section>
            );
          })}
        </div>
      )}

      <QuickAddModal open={open} onClose={() => setOpen(false)} onSaved={() => setOpen(false)} />
    </div>
  );
}

function QuickAddModal({ open, onClose, onSaved }: { open: boolean; onClose: () => void; onSaved: () => void }) {
  const navigate = useNavigate();
  const [kind, setKind] = useState<"income" | "expense">("expense");
  const [amount, setAmount] = useState("");
  const [label, setLabel] = useState("");
  const [date, setDate] = useState(todayISO());
  const [note, setNote] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  useEffect(() => {
    if (open) {
      setAmount("");
      setLabel("");
      setDate(todayISO());
      setNote("");
      setError("");
      setFieldErrors({});
    }
  }, [open, kind]);

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setError("");
    const numeric = Number(amount.replace(/[^\d]/g, ""));
    const errors: Record<string, string> = {};
    if (!numeric || numeric <= 0) errors.amount = "Nominal harus lebih besar dari nol.";
    if (!label) errors.label = "Kategori wajib dipilih.";
    if (!date) errors.date = "Tanggal wajib diisi.";
    setFieldErrors(errors);
    if (Object.keys(errors).length) return;

    setSaving(true);
    try {
      if (kind === "income") {
        await createIncome({ amount: numeric, source: label, transaction_date: date, description: note.trim() });
      } else {
        await createExpense({ amount: numeric, category: label, transaction_date: date, description: note.trim() });
      }
      onSaved();
      navigate(kind === "income" ? "/incomes" : "/expenses");
    } catch (err) {
      setError(getErrorMessage(err, "Gagal menyimpan transaksi."));
      setFieldErrors(getFieldErrors(err));
    } finally {
      setSaving(false);
    }
  }

  const options = kind === "income" ? INCOME_SOURCES : EXPENSE_CATEGORIES;

  return (
    <Modal open={open} title="Catat transaksi" onClose={onClose}>
      {error && (
        <p role="alert" className="mb-4 rounded-[12px] bg-danger-light px-3 py-2 text-sm text-danger">
          {error}
        </p>
      )}
      <div role="tablist" aria-label="Jenis transaksi" className="mb-4 grid grid-cols-2 gap-1 rounded-[12px] bg-gray-100 p-1">
        {(
          [
            ["expense", "Pengeluaran"],
            ["income", "Pemasukan"],
          ] as const
        ).map(([value, text]) => (
          <button
            key={value}
            type="button"
            role="tab"
            aria-selected={kind === value}
            onClick={() => setKind(value)}
            className={`min-h-[40px] rounded-[10px] text-sm font-medium ${
              kind === value ? "bg-white text-primary" : "text-muted hover:text-gray-900"
            }`}
          >
            {text}
          </button>
        ))}
      </div>
      <form onSubmit={handleSubmit} className="flex flex-col gap-4" noValidate>
        <Input
          id="quick-amount"
          label="Nominal"
          inputMode="numeric"
          placeholder="25000"
          value={amount}
          error={fieldErrors.amount}
          onChange={(e) => setAmount(e.target.value.replace(/[^\d]/g, ""))}
        />
        <Select
          id="quick-label"
          label={kind === "income" ? "Sumber pemasukan" : "Kategori pengeluaran"}
          placeholder="Pilih kategori"
          options={options}
          value={label}
          error={fieldErrors.label ?? fieldErrors.source ?? fieldErrors.category}
          onChange={(e) => setLabel(e.target.value)}
        />
        <Input
          id="quick-date"
          label="Tanggal"
          type="date"
          value={date}
          error={fieldErrors.date ?? fieldErrors.transaction_date}
          onChange={(e) => setDate(e.target.value)}
        />
        <Input
          id="quick-note"
          label="Catatan (opsional)"
          placeholder="Contoh: Makan siang"
          value={note}
          onChange={(e) => setNote(e.target.value)}
        />
        <Button type="submit" loading={saving} fullWidth>
          Simpan transaksi
        </Button>
      </form>
    </Modal>
  );
}
