import { useCallback, useEffect, useMemo, useState } from "react";
import { Card, CardHeader } from "../../../components/ui/Card";
import { Input } from "../../../components/ui/Input";
import { EmptyState, ErrorState, LoadingState } from "../../../components/common/States";
import { getErrorMessage } from "../../../services/api";
import { formatDate, formatRupiah, todayISO } from "../../../utils/format";
import type { BreakdownItem, Period, Summary } from "../../../types";
import { getCategories, getSummary } from "../../dashboard/services/dashboardService";

type ReportPeriod = Period | "prev-month";

const PERIODS: { value: ReportPeriod; label: string }[] = [
  { value: "today", label: "Hari ini" },
  { value: "month", label: "Bulan ini" },
  { value: "prev-month", label: "Bulan sebelumnya" },
  { value: "year", label: "Tahun ini" },
  { value: "custom", label: "Rentang tanggal" },
  { value: "all", label: "Semua waktu" },
];

function prevMonthRange() {
  const now = new Date();
  const first = new Date(now.getFullYear(), now.getMonth() - 1, 1);
  const last = new Date(now.getFullYear(), now.getMonth(), 0);
  const iso = (d: Date) => {
    const offset = d.getTimezoneOffset();
    return new Date(d.getTime() - offset * 60_000).toISOString().slice(0, 10);
  };
  return { start: iso(first), end: iso(last) };
}

export function ReportsPage() {
  const [period, setPeriod] = useState<ReportPeriod>("month");
  const [start, setStart] = useState(todayISO());
  const [end, setEnd] = useState(todayISO());
  const [summary, setSummary] = useState<Summary | null>(null);
  const [categories, setCategories] = useState<BreakdownItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    const range = period === "prev-month" ? prevMonthRange() : { start, end };
    if (period === "custom" && (!start || !end)) return;
    setLoading(true);
    setError("");
    try {
      const params =
        period === "custom" || period === "prev-month"
          ? { period: "custom" as const, start_date: range.start, end_date: range.end }
          : { period };
      const [summaryRes, categoryRes] = await Promise.all([getSummary(params), getCategories(params)]);
      setSummary(summaryRes);
      setCategories(categoryRes.expense_categories ?? []);
    } catch (err) {
      setError(getErrorMessage(err, "Gagal memuat laporan."));
    } finally {
      setLoading(false);
    }
  }, [period, start, end]);

  useEffect(() => {
    load();
  }, [load]);

  const totalExpense = useMemo(() => categories.reduce((sum, item) => sum + item.total, 0), [categories]);

  return (
    <div className="flex flex-col gap-4">
      <header>
        <h1 className="text-[24px] font-bold text-gray-900">Laporan</h1>
        <p className="text-sm text-muted">Ringkasan pemasukan dan pengeluaran per periode.</p>
      </header>

      <Card className="flex flex-col gap-3">
        <div className="flex flex-wrap gap-2" role="group" aria-label="Pilih periode laporan">
          {PERIODS.map((item) => (
            <button
              key={item.value}
              type="button"
              onClick={() => setPeriod(item.value)}
              aria-pressed={period === item.value}
              className={`min-h-[40px] rounded-[12px] px-3 text-sm font-medium ${
                period === item.value
                  ? "bg-primary text-white"
                  : "border border-line bg-white text-gray-700 hover:bg-gray-50"
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>
        {period === "custom" && (
          <div className="grid gap-3 sm:grid-cols-2">
            <Input id="report-start" label="Dari tanggal" type="date" value={start} onChange={(e) => setStart(e.target.value)} />
            <Input id="report-end" label="Sampai tanggal" type="date" value={end} onChange={(e) => setEnd(e.target.value)} />
          </div>
        )}
        {summary && (
          <p className="text-xs text-muted">
            {summary.start_date ? `${formatDate(summary.start_date)} - ${formatDate(summary.end_date)}` : "Semua transaksi"}
          </p>
        )}
      </Card>

      {loading ? (
        <Card>
          <LoadingState />
        </Card>
      ) : error ? (
        <Card>
          <ErrorState message={error} onRetry={load} />
        </Card>
      ) : (
        <>
          <section className="grid gap-3 sm:grid-cols-3" aria-label="Ringkasan laporan">
            <Card>
              <p className="text-sm font-medium text-gray-700">Total Pemasukan</p>
              <p className="mt-2 text-[24px] font-bold break-words text-success">{formatRupiah(summary!.total_income)}</p>
            </Card>
            <Card>
              <p className="text-sm font-medium text-gray-700">Total Pengeluaran</p>
              <p className="mt-2 text-[24px] font-bold break-words text-danger">{formatRupiah(summary!.total_expense)}</p>
            </Card>
            <Card>
              <p className="text-sm font-medium text-gray-700">Selisih Periode</p>
              <p className="mt-2 text-[24px] font-bold break-words text-gray-900">
                {formatRupiah(summary!.total_income - summary!.total_expense)}
              </p>
            </Card>
          </section>

          <Card>
            <CardHeader title="Distribusi Pengeluaran" description="Berdasarkan kategori pada periode terpilih" />
            {categories.length === 0 ? (
              <EmptyState title="Tidak ada pengeluaran" description="Tidak ada pengeluaran pada periode ini." />
            ) : (
              <ul className="flex flex-col gap-3">
                {categories.map((item) => (
                  <li key={item.label} className="flex flex-col gap-1.5">
                    <div className="flex items-center justify-between gap-3 text-sm">
                      <span className="font-medium text-gray-900">{item.label}</span>
                      <span className="shrink-0 text-right">
                        <span className="font-medium text-gray-900">{formatRupiah(item.total)}</span>
                        <span className="ml-2 text-xs text-muted">{Math.round(item.percentage)}%</span>
                      </span>
                    </div>
                    <div className="h-2 w-full overflow-hidden rounded-full bg-gray-100" aria-hidden="true">
                      <div className="h-full rounded-full bg-primary" style={{ width: `${Math.min(100, item.percentage)}%` }} />
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </Card>

          <p className="text-xs text-muted">Total pengeluaran periode: {formatRupiah(totalExpense)}</p>
        </>
      )}
    </div>
  );
}
