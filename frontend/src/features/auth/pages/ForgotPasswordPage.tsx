import { FormEvent, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Button } from "../../../components/ui/Button";
import { Input } from "../../../components/ui/Input";
import { OtpInput } from "../../../components/ui/OtpInput";
import { getErrorMessage } from "../../../services/api";
import { requestPasswordReset, resetPassword } from "../services/authService";

export function ForgotPasswordPage() {
  const navigate = useNavigate();
  const [step, setStep] = useState<"email" | "reset">("email");
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  async function handleEmail(event: FormEvent) {
    event.preventDefault();
    setError("");
    const errors: Record<string, string> = {};
    if (!email.trim()) errors.email = "Email wajib diisi.";
    else if (!/^\S+@\S+\.\S+$/.test(email.trim())) errors.email = "Format email tidak valid.";
    setFieldErrors(errors);
    if (Object.keys(errors).length) return;

    setLoading(true);
    try {
      await requestPasswordReset(email.trim());
      setStep("reset");
    } catch (err) {
      setError(getErrorMessage(err, "Gagal mengirim kode reset."));
    } finally {
      setLoading(false);
    }
  }

  async function handleReset(event: FormEvent) {
    event.preventDefault();
    setError("");
    const errors: Record<string, string> = {};
    if (!/^\d{6}$/.test(code.trim())) errors.code = "Kode OTP harus 6 digit angka.";
    if (password.length < 8) errors.password = "Password minimal 8 karakter.";
    if (confirm !== password) errors.confirm_password = "Password tidak sama.";
    setFieldErrors(errors);
    if (Object.keys(errors).length) return;

    setLoading(true);
    try {
      await resetPassword({
        email: email.trim(),
        code: code.trim(),
        new_password: password,
        confirm_password: confirm,
      });
      navigate("/login", { replace: true, state: { reset: true } });
    } catch (err) {
      setError(getErrorMessage(err, "Gagal mereset password."));
    } finally {
      setLoading(false);
    }
  }

  return (
    <div>
      <h2 className="text-[18px] font-semibold text-gray-900">
        {step === "email" ? "Lupa password" : "Buat password baru"}
      </h2>
      <p className="mt-1 mb-5 text-sm text-muted">
        {step === "email"
          ? "Masukkan email akun Anda untuk menerima kode reset."
          : `Masukkan kode yang dikirim ke ${email.trim()} dan password baru.`}
      </p>

      {error && (
        <p role="alert" className="mb-4 rounded-[12px] bg-danger-light px-3 py-2 text-sm text-danger">
          {error}
        </p>
      )}

      {step === "email" ? (
        <form onSubmit={handleEmail} className="flex flex-col gap-4" noValidate>
          <Input
            id="forgot-email"
            label="Email"
            type="email"
            autoComplete="email"
            placeholder="nama@email.com"
            value={email}
            error={fieldErrors.email}
            onChange={(e) => setEmail(e.target.value)}
          />
          <Button type="submit" loading={loading} fullWidth>
            Kirim kode reset
          </Button>
          <p className="text-center text-sm text-muted">
            Ingat password Anda?{" "}
            <Link to="/login" className="font-medium text-primary hover:underline">
              Masuk
            </Link>
          </p>
        </form>
      ) : (
        <form onSubmit={handleReset} className="flex flex-col gap-4" noValidate>
          <OtpInput
            id="reset-code"
            label="Kode OTP"
            autoComplete="one-time-code"
            value={code}
            error={fieldErrors.code}
            onChange={setCode}
          />
          <Input
            id="reset-password"
            label="Password baru"
            type="password"
            autoComplete="new-password"
            placeholder="Minimal 8 karakter"
            value={password}
            error={fieldErrors.password}
            onChange={(e) => setPassword(e.target.value)}
          />
          <Input
            id="reset-confirm"
            label="Konfirmasi password baru"
            type="password"
            autoComplete="new-password"
            placeholder="Ulangi password"
            value={confirm}
            error={fieldErrors.confirm_password}
            onChange={(e) => setConfirm(e.target.value)}
          />
          <Button type="submit" loading={loading} fullWidth>
            Simpan password baru
          </Button>
        </form>
      )}
    </div>
  );
}
