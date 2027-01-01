import { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { Card, CardHeader } from "../../../components/ui/Card";
import { TransactionItem } from "../../../components/common/TransactionItem";
import { EmptyState, ErrorState, LoadingState } from "../../../components/common/States";
import { MONTH_LABELS } from "../../../constants";
import { getErrorMessage } from "../../../services/api";
import { useAuth } from "../../../hooks/useAuth";
import { formatCompact, formatDate, formatDayMonth, formatRupiah } from "../../../utils/format";
import type { BreakdownItem, MonthlyChartItem, RecentTransaction, Summary } from "../../../types";
import { getCategories, getChart, getRecentTransactions, getSummary } from "../services/dashboardService";

function greeting(): string {
  const hour = new Date().getHours();
  if (hour < 11) return "Selamat pagi";
  if (hour < 15) return "Selamat siang";
  if (hour < 19) return "Selamat sore";
  return "Selamat malam";
}

const INCOME_COLORS = ["#16a34a", "#0d9488", "#2563eb", "#7c3aed", "#ca8a04", "#0891b2", "#65a30d"];
const EXPENSE_COLORS = ["#dc2626", "#ea580c", "#d97706", "#db2777", "#7c3aed", "#0f766e", "#475569"];

function mixWithWhite(hex: string, ratio: number): string {
  const n = parseInt(hex.slice(1), 16);
  const r = (n >> 16) & 255;
  const g = (n >> 8) & 255;
  const b = n & 255;
  const mix = (c: number) => Math.round(c + (255 - c) * ratio);
  return `#${[mix(r), mix(g), mix(b)].map((c) => c.toString(16).padStart(2, "0")).join("")}`;
}

function buildDonut(items: BreakdownItem[], palette: string[]) {
  const total = items.reduce((sum, item) => sum + item.total, 0);
  let offset = 0;
  const segments = items.map((item, index) => {
    const share = total > 0 ? item.total / total : 0;
    const dash = share * 100;
    const base = palette[index % palette.length];
    const segment = {
      label: item.label,
      color: mixWithWhite(base, Math.min(0.75, Math.max(0, 0.75 - share * 1.5))),
      dash,
      offset,
    };
    offset += dash;
    return segment;
  });
  return { total, segments };
}

export function DashboardPage() {
  const { user } = useAuth();
  const [year, setYear] = useState(new Date().getFullYear());
  const [summary, setSummary] = useState<Summary | null>(null);
  const [chart, setChart] = useState<MonthlyChartItem[]>([]);
  const [categories, setCategories] = useState<BreakdownItem[]>([]);
  const [incomeCategories, setIncomeCategories] = useState<BreakdownItem[]>([]);
  const [recent, setRecent] = useState<RecentTransaction[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [chartError, setChartError] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const [summaryRes, categoryRes, recentRes] = await Promise.all([
        getSummary({ period: "month" }),
        getCategories({ period: "month" }),
        getRecentTransactions(3),
      ]);
      setSummary(summaryRes);
      setCategories(categoryRes.expense_categories ?? []);
      setIncomeCategories(categoryRes.income_sources ?? []);
      setRecent(recentRes ?? []);
    } catch (err) {
      setError(getErrorMessage(err, "Gagal memuat dashboard."));
    } finally {
      setLoading(false);
    }
  }, []);

  const loadChart = useCallback(async (targetYear: number) => {
    setChartError("");
    try {
      const res = await getChart(targetYear);
      setChart(res.items ?? []);
    } catch (err) {
      setChartError(getErrorMessage(err, "Gagal memuat grafik."));
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    loadChart(year);
  }, [loadChart, year]);

  const chartData = useMemo(
    () =>
      chart.map((item, index) => ({
        name: MONTH_LABELS[index] ?? item.month,
        income: item.income,
        expense: item.expense,
      })),
    [chart],
  );

  const expenseDonut = useMemo(() => buildDonut(categories, EXPENSE_COLORS), [categories]);
  const incomeDonut = useMemo(() => buildDonut(incomeCategories, INCOME_COLORS), [incomeCategories]);

  if (loading) {
    return (
      <div className="flex flex-col gap-6">
        <Card>
          <LoadingState label="Memuat ringkasan keuangan..." />
        </Card>
      </div>
    );
  }

  if (error) {
    return (
      <Card>
        <ErrorState message={error} onRetry={load} />
      </Card>
    );
  }

  const s = summary!;

  return (
    <div className="flex flex-col gap-6">
      <header className="flex items-center justify-between gap-3">
        <div>
          <h1 className="text-[24px] font-bold text-gray-900">{greeting()}{user?.name ? ` ${user.name}` : ""}</h1>
          <p className="text-sm text-muted">berikut ringkasan keuangan bulan ini.</p>
        </div>
      </header>

      <section aria-label="Total saldo" className="text-center">
        <p className="text-sm font-light text-gray-700">Saldo Anda</p>
        <p className="text-[44px] font-bold break-words text-gray-900">{formatRupiah(s.total_balance)}</p>
      </section>

      <section className="grid grid-cols-2 gap-3" aria-label="Ringkasan keuangan bulan ini">
        <Card>
          <p className="text-xs font-thin text-gray-700">Incomes This Month</p>
          <p className="mt-2 text-[18px] font-medium break-words text-success">{formatRupiah(s.month_income)}</p>
        </Card>
        <Card>
          <p className="text-xs font-thin text-gray-700">Expenses This Month</p>
          <p className="mt-2 text-[18px] font-medium break-words text-danger">{formatRupiah(s.month_expense)}</p>
        </Card>
      </section>

      <Card>
          <CardHeader
            title="Transaksi Terbaru"
            action={
              <Link to="/transactions" className="text-sm font-light text-primary hover:underline">
                Lihat semua
              </Link>
            }
          />
          {recent.length === 0 ? (
            <EmptyState
              title="Belum ada transaksi"
              description="Mulai catat pemasukan atau pengeluaran pertama Anda."
              action={
                <Link
                  to="/transactions"
                  className="inline-flex min-h-[44px] items-center rounded-[12px] bg-primary px-4 text-sm font-semibold text-white hover:bg-primary-dark"
                >
                  Tambah transaksi
                </Link>
              }
            />
          ) : (
            <ul className="divide-y divide-line">
              {recent.map((item) => (
                <li key={`${item.type}-${item.id}`}>
                  <TransactionItem
                    type={item.type}
                    title={item.description || item.label}
                    label={item.label}
                    date={formatDayMonth(item.transaction_date)}
                    amount={formatRupiah(item.amount)}
                  />
                </li>
              ))}
            </ul>
          )}
        </Card>

      <Card>
        <CardHeader
          title="Keuangan Tahunan"
          description="Rekap satu tahun"
          action={
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => setYear((y) => y - 1)}
                aria-label={`Tahun sebelumnya, ${year - 1}`}
                className="flex h-11 w-11 items-center justify-center rounded-[12px] border border-line text-gray-700 hover:bg-gray-50"
              >
                <ChevronLeft className="h-5 w-5" aria-hidden="true" />
              </button>
              <span className="min-w-[52px] text-center text-sm font-semibold text-gray-900" aria-live="polite">
                {year}
              </span>
              <button
                type="button"
                onClick={() => setYear((y) => y + 1)}
                aria-label={`Tahun berikutnya, ${year + 1}`}
                className="flex h-11 w-11 items-center justify-center rounded-[12px] border border-line text-gray-700 hover:bg-gray-50"
              >
                <ChevronRight className="h-5 w-5" aria-hidden="true" />
              </button>
            </div>
          }
        />
        {chartError ? (
          <ErrorState message={chartError} onRetry={() => loadChart(year)} />
        ) : (
          <div className="h-44 w-full min-w-0" role="img" aria-label="Grafik garis pemasukan dan pengeluaran per bulan">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={chartData} margin={{ top: 4, right: 8, left: -20, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e5e7eb" />
                <XAxis
                  dataKey="name"
                  tick={{ fontSize: 10, fill: "#6b7280" }}
                  tickLine={false}
                  axisLine={false}
                  interval="preserveStartEnd"
                  minTickGap={12}
                />
                <YAxis tickFormatter={(v: number) => formatCompact(v)} tick={{ fontSize: 10, fill: "#6b7280" }} tickLine={false} axisLine={false} width={48} />
                <Tooltip
                  formatter={(value, name) => [formatRupiah(Number(value ?? 0)), name === "income" ? "Pemasukan" : "Pengeluaran"]}
                  labelStyle={{ color: "#111827" }}
                  contentStyle={{ borderRadius: 12, borderColor: "#e5e7eb", fontSize: 12 }}
                />
                <Line
                  type="monotone"
                  dataKey="income"
                  name="Pemasukan"
                  stroke="#16a34a"
                  strokeWidth={2}
                  dot={{ r: 2.5, fill: "#16a34a", strokeWidth: 0 }}
                  activeDot={{ r: 4 }}
                />
                <Line
                  type="monotone"
                  dataKey="expense"
                  name="Pengeluaran"
                  stroke="#dc2626"
                  strokeWidth={2}
                  dot={{ r: 2.5, fill: "#dc2626", strokeWidth: 0 }}
                  activeDot={{ r: 4 }}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
        )}
      </Card>

      <div className="grid grid-cols-2 gap-3">
        <Card className="p-3">
          <h2 className="text-[14px] font-semibold text-success">Pemasukan</h2>
          <p className="text-[11px] text-muted">Sumber, bulan ini</p>
          {incomeCategories.length === 0 ? (
            <p className="py-6 text-center text-xs text-muted">Belum ada pemasukan.</p>
          ) : (
            <div className="mt-2 flex flex-col gap-2">
              <div className="flex items-center justify-center">
                <Donut segments={incomeDonut.segments} label="Donut chart pemasukan per sumber" />
              </div>
              <ul className="flex flex-col gap-1.5">
                {incomeCategories.map((item, index) => (
                  <li key={item.label} className="flex items-center justify-between gap-2 text-[11px]">
                    <span className="flex min-w-0 items-center gap-1.5 text-gray-700">
                      <span
                        className="h-2 w-2 shrink-0 rounded-full"
                        style={{ backgroundColor: incomeDonut.segments[index]?.color ?? INCOME_COLORS[index % INCOME_COLORS.length] }}
                        aria-hidden="true"
                      />
                      <span className="truncate">{item.label}</span>
                    </span>
                    <span className="shrink-0 text-right font-medium text-gray-900">{Math.round(item.percentage)}%</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </Card>
        <Card className="p-3">
          <h2 className="text-[14px] font-semibold text-danger">Pengeluaran</h2>
          <p className="text-[11px] text-muted">Kategori, bulan ini</p>
          {categories.length === 0 ? (
            <p className="py-6 text-center text-xs text-muted">Belum ada pengeluaran.</p>
          ) : (
            <div className="mt-2 flex flex-col gap-2">
              <div className="flex items-center justify-center">
                <Donut segments={expenseDonut.segments} label="Donut chart pengeluaran per kategori" />
              </div>
              <ul className="flex flex-col gap-1.5">
                {categories.map((item, index) => (
                  <li key={item.label} className="flex items-center justify-between gap-2 text-[11px]">
                    <span className="flex min-w-0 items-center gap-1.5 text-gray-700">
                      <span
                        className="h-2 w-2 shrink-0 rounded-full"
                        style={{ backgroundColor: expenseDonut.segments[index]?.color ?? EXPENSE_COLORS[index % EXPENSE_COLORS.length] }}
                        aria-hidden="true"
                      />
                      <span className="truncate">{item.label}</span>
                    </span>
                    <span className="shrink-0 text-right font-medium text-gray-900">{Math.round(item.percentage)}%</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </Card>
      </div>
    </div>
  );
}

function Donut({
  segments,
  label,
}: {
  segments: Array<{ label: string; color: string; dash: number; offset: number }>;
  label: string;
}) {
  return (
    <div className="relative mx-auto h-24 w-24 shrink-0">
      <svg viewBox="0 0 36 36" className="h-24 w-24 -rotate-90" role="img" aria-label={label}>
        <circle cx="18" cy="18" r="14" fill="none" stroke="#f3f4f6" strokeWidth="6" />
        {segments.map((segment) => (
          <circle
            key={segment.label}
            cx="18"
            cy="18"
            r="14"
            fill="none"
            stroke={segment.color}
            strokeWidth="6"
            strokeDasharray={`${segment.dash} ${100 - segment.dash}`}
            strokeDashoffset={-segment.offset}
          />
        ))}
      </svg>
    </div>
  );
}
