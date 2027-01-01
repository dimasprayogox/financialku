import { FormEvent, useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { Button } from "../../../components/ui/Button";
import { Input, Select, Textarea } from "../../../components/ui/Input";
import { Card } from "../../../components/ui/Card";
import { ErrorState, LoadingState } from "../../../components/common/States";
import { EXPENSE_CATEGORIES } from "../../../constants";
import { getErrorMessage, getFieldErrors } from "../../../services/api";
import { todayISO } from "../../../utils/format";
import { createExpense, getExpense, updateExpense } from "../services/expenseService";

interface Props {
  mode: "create" | "edit";
}

export function ExpenseFormPage({ mode }: Props) {
  const { id } = useParams();
  const navigate = useNavigate();
  const [amount, setAmount] = useState("");
  const [category, setCategory] = useState("");
  const [date, setDate] = useState(todayISO());
  const [description, setDescription] = useState("");
  const [loading, setLoading] = useState(mode === "edit");
  const [loadError, setLoadError] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  useEffect(() => {
    if (mode !== "edit" || !id) return;
    let active = true;
    getExpense(id)
      .then((item) => {
        if (!active) return;
        setAmount(String(item.amount));
        setCategory(item.category);
        setDate(item.transaction_date.slice(0, 10));
        setDescription(item.description ?? "");
      })
      .catch((err) => active && setLoadError(getErrorMessage(err, "Gagal memuat data pengeluaran.")))
      .finally(() => active && setLoading(false));
    return () => {
      active = false;
    };
  }, [mode, id]);

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setError("");
    const numeric = Number(amount.replace(/[^\d]/g, ""));
    const errors: Record<string, string> = {};
    if (!numeric || numeric <= 0) errors.amount = "Nominal harus lebih besar dari nol.";
    if (!category) errors.category = "Kategori pengeluaran wajib dipilih.";
    if (!date) errors.transaction_date = "Tanggal transaksi wajib diisi.";
    setFieldErrors(errors);
    if (Object.keys(errors).length) return;

    setSaving(true);
    try {
      const payload = { amount: numeric, category, transaction_date: date, description: description.trim() };
      if (mode === "edit" && id) await updateExpense(id, payload);
      else await createExpense(payload);
      navigate("/expenses", { replace: true });
    } catch (err) {
      setError(getErrorMessage(err, "Gagal menyimpan pengeluaran."));
      setFieldErrors(getFieldErrors(err));
    } finally {
      setSaving(false);
    }
  }

  if (loading) return <Card><LoadingState /></Card>;
  if (loadError) return <Card><ErrorState message={loadError} onRetry={() => navigate("/expenses")} /></Card>;

  return (
    <div className="flex flex-col gap-4">
      <header>
        <h1 className="text-[24px] font-bold text-gray-900">{mode === "create" ? "Tambah Pengeluaran" : "Ubah Pengeluaran"}</h1>
        <p className="text-sm text-muted">Catat pengeluaran agar saldo tetap akurat.</p>
      </header>
      <Card>
        {error && (
          <p role="alert" className="mb-4 rounded-[12px] bg-danger-light px-3 py-2 text-sm text-danger">
            {error}
          </p>
        )}
        <form onSubmit={handleSubmit} className="flex flex-col gap-4" noValidate>
          <Input
            id="expense-amount"
            label="Nominal"
            inputMode="numeric"
            placeholder="25000"
            value={amount}
            error={fieldErrors.amount}
            onChange={(e) => setAmount(e.target.value.replace(/[^\d]/g, ""))}
          />
          <Select
            id="expense-category"
            label="Kategori pengeluaran"
            placeholder="Pilih kategori"
            options={EXPENSE_CATEGORIES}
            value={category}
            error={fieldErrors.category}
            onChange={(e) => setCategory(e.target.value)}
          />
          <Input
            id="expense-date"
            label="Tanggal"
            type="date"
            value={date}
            error={fieldErrors.transaction_date}
            onChange={(e) => setDate(e.target.value)}
          />
          <Textarea
            id="expense-description"
            label="Catatan (opsional)"
            placeholder="Contoh: Makan siang"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
          />
          <div className="flex gap-2">
            <Button type="submit" loading={saving}>
              Simpan Pengeluaran
            </Button>
            <Button variant="secondary" onClick={() => navigate("/expenses")} disabled={saving}>
              Batal
            </Button>
          </div>
        </form>
      </Card>
    </div>
  );
}
