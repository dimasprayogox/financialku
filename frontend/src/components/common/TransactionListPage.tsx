import { useCallback, useEffect, useState } from "react";
import { Link, useNavigate, useOutletContext } from "react-router-dom";
import { Plus, Search, Trash2 } from "lucide-react";
import { Card } from "../ui/Card";
import { Input } from "../ui/Input";
import { Modal } from "../ui/Modal";
import { Button } from "../ui/Button";
import { EmptyState, ErrorState, LoadingState } from "./States";
import { Pagination } from "./Pagination";
import { TransactionItem, TransactionShell } from "./TransactionItem";
import { useDebounce } from "../../hooks/useDebounce";
import { getErrorMessage } from "../../services/api";
import { formatDate, formatRupiah } from "../../utils/format";
import type { PagedList } from "../../types";

export interface LayoutContext {
  notify: (message: string) => void;
}

export interface TransactionRow {
  id: string;
  type: "income" | "expense";
  title: string;
  label: string;
  date: string;
  amount: number;
}

type FetchParams = {
  page: number;
  limit: number;
  search: string;
  start_date?: string;
  end_date?: string;
  source?: string;
  category?: string;
};

interface Props {
  kind: "income" | "expense";
  title: string;
  description: string;
  addHref: string;
  editHref: (id: string) => string;
  emptyTitle: string;
  emptyDescription: string;
  fetchPage: (params: FetchParams) => Promise<PagedList<TransactionRow>>;
  onDelete: (id: string) => Promise<void>;
  categories?: readonly string[];
  categoryKey?: "source" | "category";
}

export function TransactionListPage({
  kind,
  title,
  description,
  addHref,
  editHref,
  emptyTitle,
  emptyDescription,
  fetchPage,
  onDelete,
  categories,
  categoryKey = "category",
}: Props) {
  const { notify } = useOutletContext<LayoutContext>();
  const navigate = useNavigate();
  const [search, setSearch] = useState("");
  const debouncedSearch = useDebounce(search);
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [category, setCategory] = useState("");
  const [page, setPage] = useState(1);
  const [data, setData] = useState<PagedList<TransactionRow> | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [deleting, setDeleting] = useState<TransactionRow | null>(null);
  const [deleteLoading, setDeleteLoading] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const res = await fetchPage({
        page,
        limit: 10,
        search: debouncedSearch,
        start_date: startDate || undefined,
        end_date: endDate || undefined,
        [categoryKey]: category || undefined,
      });
      setData(res);
    } catch (err) {
      setError(getErrorMessage(err, `Gagal memuat data ${kind === "income" ? "pemasukan" : "pengeluaran"}.`));
    } finally {
      setLoading(false);
    }
  }, [fetchPage, page, debouncedSearch, startDate, endDate, category, categoryKey, kind]);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    setPage(1);
  }, [debouncedSearch, startDate, endDate, category]);

  async function confirmDelete() {
    if (!deleting) return;
    setDeleteLoading(true);
    try {
      await onDelete(deleting.id);
      notify("Transaksi berhasil dihapus.");
      setDeleting(null);
      load();
    } catch (err) {
      notify(getErrorMessage(err, "Gagal menghapus transaksi."));
    } finally {
      setDeleteLoading(false);
    }
  }

  const total = data?.total ?? 0;
  const rows = data?.items ?? [];

  return (
    <div className="flex flex-col gap-4">
      <header className="flex items-start justify-between gap-3">
        <div>
          <h1 className="text-[24px] font-bold text-gray-900">{title}</h1>
          <p className="text-sm text-muted">{description}</p>
        </div>
        <Link
          to={addHref}
          className="inline-flex min-h-[44px] shrink-0 items-center gap-2 rounded-[12px] bg-primary px-4 text-sm font-semibold text-white hover:bg-primary-dark"
        >
          <Plus className="h-5 w-5" aria-hidden="true" />
          Tambah
        </Link>
      </header>

      <Card className="flex flex-col gap-3">
        <div className="relative">
          <Search className="pointer-events-none absolute top-1/2 left-3 h-5 w-5 -translate-y-1/2 text-gray-400" aria-hidden="true" />
          <label htmlFor="tx-search" className="sr-only">
            Cari transaksi
          </label>
          <input
            id="tx-search"
            type="search"
            placeholder="Cari catatan atau kategori"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="min-h-[44px] w-full rounded-[12px] border border-line bg-white pr-3 pl-10 text-sm text-gray-700 placeholder:text-gray-400 focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20"
          />
        </div>
        <div className="grid gap-3 sm:grid-cols-3">
          <Input id="tx-start" label="Dari tanggal" type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} />
          <Input id="tx-end" label="Sampai tanggal" type="date" value={endDate} onChange={(e) => setEndDate(e.target.value)} />
          {categories && (
            <div className="flex flex-col gap-1.5">
              <label htmlFor="tx-category" className="text-sm font-medium text-gray-700">
                {categoryKey === "source" ? "Sumber" : "Kategori"}
              </label>
              <select
                id="tx-category"
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="min-h-[44px] w-full rounded-[12px] border border-line bg-white px-3 text-sm text-gray-700 focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20"
              >
                <option value="">Semua</option>
                {categories.map((item) => (
                  <option key={item} value={item}>
                    {item}
                  </option>
                ))}
              </select>
            </div>
          )}
        </div>
        <p className="text-xs text-muted">{loading ? "Memuat..." : `${total} transaksi ditemukan`}</p>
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
            title={emptyTitle}
            description={emptyDescription}
            action={
              <Link
                to={addHref}
                className="inline-flex min-h-[44px] items-center rounded-[12px] bg-primary px-4 text-sm font-semibold text-white hover:bg-primary-dark"
              >
                Tambah sekarang
              </Link>
            }
          />
        </Card>
      ) : (
        <>
          <TransactionShell>
            {rows.map((row) => (
              <div key={row.id} className="flex items-center justify-between gap-3">
                <button
                  type="button"
                  onClick={() => navigate(editHref(row.id))}
                  className="min-w-0 flex-1 text-left hover:opacity-80"
                >
                  <TransactionItem
                    type={row.type}
                    title={row.title}
                    label={row.label}
                    date={formatDate(row.date)}
                    amount={formatRupiah(row.amount)}
                  />
                </button>
                <div className="flex shrink-0 items-center gap-1">
                  <Button
                    variant="ghost"
                    size="sm"
                    aria-label={`Hapus transaksi ${row.title}`}
                    onClick={() => setDeleting(row)}
                  >
                    <Trash2 className="h-4 w-4" aria-hidden="true" />
                  </Button>
                </div>
              </div>
            ))}
          </TransactionShell>
          <Pagination page={page} totalPages={data?.total_pages ?? 1} onChange={setPage} />
        </>
      )}

      <Modal
        open={deleting !== null}
        title="Hapus transaksi"
        onClose={() => !deleteLoading && setDeleting(null)}
        footer={
          <>
            <Button variant="secondary" onClick={() => setDeleting(null)} disabled={deleteLoading}>
              Batal
            </Button>
            <Button variant="danger" onClick={confirmDelete} loading={deleteLoading}>
              Hapus
            </Button>
          </>
        }
      >
        <p>
          Transaksi <strong>{deleting?.title}</strong> sebesar {deleting ? formatRupiah(deleting.amount) : ""} akan
          dihapus permanen. Perhitungan dashboard akan ikut berubah.
        </p>
      </Modal>
    </div>
  );
}
