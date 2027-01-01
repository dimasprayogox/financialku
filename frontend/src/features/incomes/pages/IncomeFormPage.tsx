import { FormEvent, useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { Button } from "../../../components/ui/Button";
import { Input, Select, Textarea } from "../../../components/ui/Input";
import { Card } from "../../../components/ui/Card";
import { ErrorState, LoadingState } from "../../../components/common/States";
import { INCOME_SOURCES } from "../../../constants";
import { getErrorMessage, getFieldErrors } from "../../../services/api";
import { todayISO } from "../../../utils/format";
import { createIncome, getIncome, updateIncome } from "../services/incomeService";

interface Props {
  mode: "create" | "edit";
}

export function IncomeFormPage({ mode }: Props) {
  const { id } = useParams();
  const navigate = useNavigate();
  const [amount, setAmount] = useState("");
  const [source, setSource] = useState("");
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
    getIncome(id)
      .then((item) => {
        if (!active) return;
        setAmount(String(item.amount));
        setSource(item.source);
        setDate(item.transaction_date.slice(0, 10));
        setDescription(item.description ?? "");
      })
      .catch((err) => active && setLoadError(getErrorMessage(err, "Gagal memuat data pemasukan.")))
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
    if (!source) errors.source = "Sumber pemasukan wajib dipilih.";
    if (!date) errors.transaction_date = "Tanggal transaksi wajib diisi.";
    setFieldErrors(errors);
    if (Object.keys(errors).length) return;

    setSaving(true);
    try {
      const payload = { amount: numeric, source, transaction_date: date, description: description.trim() };
      if (mode === "edit" && id) await updateIncome(id, payload);
      else await createIncome(payload);
      navigate("/incomes", { replace: true });
    } catch (err) {
      setError(getErrorMessage(err, "Gagal menyimpan pemasukan."));
      setFieldErrors(getFieldErrors(err));
    } finally {
      setSaving(false);
    }
  }

  if (loading) return <Card><LoadingState /></Card>;
  if (loadError) return <Card><ErrorState message={loadError} onRetry={() => navigate("/incomes")} /></Card>;

  return (
    <div className="flex flex-col gap-4">
      <header>
        <h1 className="text-[24px] font-bold text-gray-900">{mode === "create" ? "Tambah Pemasukan" : "Ubah Pemasukan"}</h1>
        <p className="text-sm text-muted">Catat pemasukan agar saldo tetap akurat.</p>
      </header>
      <Card>
        {error && (
          <p role="alert" className="mb-4 rounded-[12px] bg-danger-light px-3 py-2 text-sm text-danger">
            {error}
          </p>
        )}
        <form onSubmit={handleSubmit} className="flex flex-col gap-4" noValidate>
          <Input
            id="income-amount"
            label="Nominal"
            inputMode="numeric"
            placeholder="5000000"
            value={amount}
            error={fieldErrors.amount}
            onChange={(e) => setAmount(e.target.value.replace(/[^\d]/g, ""))}
          />
          <Select
            id="income-source"
            label="Sumber pemasukan"
            placeholder="Pilih sumber"
            options={INCOME_SOURCES}
            value={source}
            error={fieldErrors.source}
            onChange={(e) => setSource(e.target.value)}
          />
          <Input
            id="income-date"
            label="Tanggal"
            type="date"
            value={date}
            error={fieldErrors.transaction_date}
            onChange={(e) => setDate(e.target.value)}
          />
          <Textarea
            id="income-description"
            label="Catatan (opsional)"
            placeholder="Contoh: Gaji bulan Desember"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
          />
          <div className="flex gap-2">
            <Button type="submit" loading={saving}>
              Simpan Pemasukan
            </Button>
            <Button variant="secondary" onClick={() => navigate("/incomes")} disabled={saving}>
              Batal
            </Button>
          </div>
        </form>
      </Card>
    </div>
  );
}
