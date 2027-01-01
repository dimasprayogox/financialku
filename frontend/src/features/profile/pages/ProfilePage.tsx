import { FormEvent, useState } from "react";
import { useNavigate } from "react-router-dom";
import { LogOut } from "lucide-react";
import { Card } from "../../../components/ui/Card";
import { Button } from "../../../components/ui/Button";
import { Input } from "../../../components/ui/Input";
import { useAuth } from "../../../hooks/useAuth";
import { getErrorMessage, getFieldErrors } from "../../../services/api";
import { updateProfile } from "../../auth/services/authService";

export function ProfilePage() {
  const { user, logout, updateUser } = useAuth();
  const navigate = useNavigate();
  const [name, setName] = useState(user?.name ?? "");
  const [email, setEmail] = useState(user?.email ?? "");
  const [payday, setPayday] = useState(String(user?.payday_day ?? 25));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setError("");
    setSuccess("");
    const errors: Record<string, string> = {};
    const day = Number(payday);
    if (!name.trim()) errors.name = "Nama wajib diisi.";
    if (!email.trim() || !/^\S+@\S+\.\S+$/.test(email.trim())) errors.email = "Format email tidak valid.";
    if (!Number.isInteger(day) || day < 1 || day > 31) errors.payday_day = "Tanggal gajian harus 1 sampai 31.";
    setFieldErrors(errors);
    if (Object.keys(errors).length) return;

    setSaving(true);
    try {
      const updated = await updateProfile({ name: name.trim(), email: email.trim(), payday_day: day });
      updateUser(updated);
      setSuccess("Profil berhasil diperbarui.");
    } catch (err) {
      setError(getErrorMessage(err, "Gagal memperbarui profil."));
      setFieldErrors(getFieldErrors(err));
    } finally {
      setSaving(false);
    }
  }

  async function handleLogout() {
    await logout();
    navigate("/login", { replace: true });
  }

  return (
    <div className="flex flex-col gap-4">
      <header className="flex items-center gap-3">
        <div
          className="flex h-14 w-14 items-center justify-center rounded-full bg-primary-light text-[18px] font-bold text-primary"
          aria-hidden="true"
        >
          {(user?.name || "F").slice(0, 1).toUpperCase()}
        </div>
        <div className="min-w-0">
          <h1 className="truncate text-[24px] font-bold text-gray-900">{user?.name}</h1>
          <p className="truncate text-sm text-muted">{user?.email}</p>
        </div>
      </header>

      <Card>
        <h2 className="text-[18px] font-semibold text-gray-900">Edit profil</h2>
        <p className="mt-0.5 mb-4 text-xs text-muted">Tanggal gajian dipakai untuk perhitungan siklus bulanan.</p>
        {error && (
          <p role="alert" className="mb-4 rounded-[12px] bg-danger-light px-3 py-2 text-sm text-danger">
            {error}
          </p>
        )}
        {success && (
          <p role="status" className="mb-4 rounded-[12px] bg-success-light px-3 py-2 text-sm text-success">
            {success}
          </p>
        )}
        <form onSubmit={handleSubmit} className="flex flex-col gap-4" noValidate>
          <Input id="profile-name" label="Nama lengkap" value={name} error={fieldErrors.name} onChange={(e) => setName(e.target.value)} />
          <Input id="profile-email" label="Email" type="email" value={email} error={fieldErrors.email} onChange={(e) => setEmail(e.target.value)} />
          <Input
            id="profile-payday"
            label="Tanggal gajian"
            type="number"
            min={1}
            max={31}
            value={payday}
            error={fieldErrors.payday_day}
            onChange={(e) => setPayday(e.target.value)}
          />
          <Button type="submit" loading={saving}>
            Simpan profil
          </Button>
        </form>
      </Card>

      <Card>
        <h2 className="text-[18px] font-semibold text-gray-900">Sesi</h2>
        <p className="mt-0.5 mb-4 text-xs text-muted">Keluar dari akun di perangkat ini.</p>
        <Button variant="secondary" onClick={handleLogout}>
          <LogOut className="h-5 w-5" aria-hidden="true" />
          Keluar
        </Button>
      </Card>
    </div>
  );
}
