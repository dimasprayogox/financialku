import { FormEvent, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Eye, EyeOff } from "lucide-react";
import { Button } from "../../../components/ui/Button";
import { Input } from "../../../components/ui/Input";
import { OtpInput } from "../../../components/ui/OtpInput";
import { getErrorMessage } from "../../../services/api";
import { requestRegisterOTP, verifyRegisterOTP } from "../services/authService";

export function RegisterPage() {
  const navigate = useNavigate();
  const [step, setStep] = useState<"form" | "otp">("form");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [code, setCode] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  async function handleForm(event: FormEvent) {
    event.preventDefault();
    setError("");
    const errors: Record<string, string> = {};
    if (!name.trim()) errors.name = "Nama wajib diisi.";
    if (!email.trim()) errors.email = "Email wajib diisi.";
    else if (!/^\S+@\S+\.\S+$/.test(email.trim())) errors.email = "Format email tidak valid.";
    if (password.length < 8) errors.password = "Password minimal 8 karakter.";
    if (confirm !== password) errors.confirm_password = "Password tidak sama.";
    setFieldErrors(errors);
    if (Object.keys(errors).length) return;

    setLoading(true);
    try {
      await requestRegisterOTP({
        name: name.trim(),
        email: email.trim(),
        password,
        confirm_password: confirm,
      });
      setStep("otp");
    } catch (err) {
      setError(getErrorMessage(err, "Gagal mendaftar."));
    } finally {
      setLoading(false);
    }
  }

  async function handleOtp(event: FormEvent) {
    event.preventDefault();
    setError("");
    const errors: Record<string, string> = {};
    if (!/^\d{6}$/.test(code.trim())) errors.code = "Kode OTP harus 6 digit angka.";
    setFieldErrors(errors);
    if (Object.keys(errors).length) return;

    setLoading(true);
    try {
      await verifyRegisterOTP({ email: email.trim(), code: code.trim() });
      navigate("/login", { replace: true, state: { registered: true } });
    } catch (err) {
      setError(getErrorMessage(err, "Kode OTP tidak valid."));
    } finally {
      setLoading(false);
    }
  }

  return (
    <div>
      <h2 className="text-[18px] font-semibold text-gray-900">
        {step === "form" ? "Buat akun baru" : "Verifikasi email"}
      </h2>
      <p className="mt-1 mb-5 text-xs text-muted">
        {step === "form"
          ? ""
          : `Kode OTP dikirim ke ${email.trim()}.`}
      </p>

      {error && (
        <p role="alert" className="mb-4 rounded-[12px] bg-danger-light px-3 py-2 text-sm text-danger">
          {error}
        </p>
      )}

      {step === "form" ? (
        <form onSubmit={handleForm} className="flex flex-col gap-4" noValidate>
          <Input
            id="register-name"
            label="Nama lengkap"
            autoComplete="name"
            placeholder="Nama Anda"
            value={name}
            error={fieldErrors.name}
            onChange={(e) => setName(e.target.value)}
          />
          <Input
            id="register-email"
            label="Email"
            type="email"
            autoComplete="email"
            placeholder="nama@email.com"
            value={email}
            error={fieldErrors.email}
            onChange={(e) => setEmail(e.target.value)}
          />
          <div className="relative">
            <Input
              id="register-password"
              label="Password"
              type={showPassword ? "text" : "password"}
              autoComplete="new-password"
              placeholder="Minimal 8 karakter"
              value={password}
              error={fieldErrors.password}
              onChange={(e) => setPassword(e.target.value)}
              className="pr-12"
            />
            <button
              type="button"
              onClick={() => setShowPassword((v) => !v)}
              aria-label={showPassword ? "Sembunyikan password" : "Tampilkan password"}
              className="absolute top-[34px] right-1 flex h-11 w-11 items-center justify-center rounded-[12px] text-muted hover:text-gray-700"
            >
              {showPassword ? <EyeOff className="h-5 w-5" aria-hidden="true" /> : <Eye className="h-5 w-5" aria-hidden="true" />}
            </button>
          </div>
          <Input
            id="register-confirm"
            label="Konfirmasi password"
            type={showPassword ? "text" : "password"}
            autoComplete="new-password"
            placeholder="Ulangi password"
            value={confirm}
            error={fieldErrors.confirm_password}
            onChange={(e) => setConfirm(e.target.value)}
          />
          <Button type="submit" loading={loading} fullWidth>
            Daftar
          </Button>
          <p className="text-center text-sm text-muted">
            Sudah punya akun?{" "}
            <Link to="/login" className="font-medium text-primary hover:underline">
              Masuk
            </Link>
          </p>
        </form>
      ) : (
        <form onSubmit={handleOtp} className="flex flex-col gap-4" noValidate>
          <OtpInput
            id="register-code"
            label="Kode OTP"
            autoComplete="one-time-code"
            value={code}
            error={fieldErrors.code}
            onChange={setCode}
          />
          <Button type="submit" loading={loading} fullWidth>
            Verifikasi dan buat akun
          </Button>
          <Button variant="secondary" fullWidth onClick={() => setStep("form")} disabled={loading}>
            Kembali
          </Button>
        </form>
      )}
    </div>
  );
}
