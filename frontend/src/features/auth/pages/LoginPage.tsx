import { FormEvent, useState } from "react";
import { Link, Navigate, useLocation, useNavigate } from "react-router-dom";
import { Eye, EyeOff } from "lucide-react";
import { Button } from "../../../components/ui/Button";
import { Input } from "../../../components/ui/Input";
import { OtpInput } from "../../../components/ui/OtpInput";
import { useAuth } from "../../../hooks/useAuth";
import { getErrorMessage } from "../../../services/api";
import { requestLoginOTP, verifyLoginOTP } from "../services/authService";

export function LoginPage() {
  const { user, login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const notice =
    (location.state as { registered?: boolean; reset?: boolean } | null)?.registered
      ? "Akun berhasil dibuat. Silakan masuk."
      : (location.state as { reset?: boolean } | null)?.reset
        ? "Password berhasil direset. Silakan masuk."
        : "";
  const [step, setStep] = useState<"credentials" | "otp">("credentials");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [code, setCode] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  if (user) return <Navigate to="/" replace />;

  async function handleCredentials(event: FormEvent) {
    event.preventDefault();
    setError("");
    const errors: Record<string, string> = {};
    if (!email.trim()) errors.email = "Email wajib diisi.";
    else if (!/^\S+@\S+\.\S+$/.test(email.trim())) errors.email = "Format email tidak valid.";
    if (!password) errors.password = "Password wajib diisi.";
    setFieldErrors(errors);
    if (Object.keys(errors).length) return;

    setLoading(true);
    try {
      await requestLoginOTP({ email: email.trim(), password });
      setStep("otp");
    } catch (err) {
      setError(getErrorMessage(err, "Gagal masuk. Periksa email dan password."));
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
      const tokens = await verifyLoginOTP({ email: email.trim(), code: code.trim() });
      if (!tokens.user) throw new Error("Data pengguna tidak tersedia.");
      login(tokens.token, tokens.refresh_token, tokens.user);
      navigate("/", { replace: true });
    } catch (err) {
      setError(getErrorMessage(err, "Kode OTP tidak valid."));
    } finally {
      setLoading(false);
    }
  }

  return (
    <div>
      <h2 className="text-[18px] font-semibold text-gray-900">
        {step === "credentials" ? "Masuk ke akun" : "Verifikasi email"}
      </h2>
      <p className="mt-1 mb-5 text-sm text-muted">
        {step === "credentials"
          ? "Gunakan email dan password yang terdaftar."
          : `Kode 6 digit dikirim ke ${email.trim()}.`}
      </p>

      {notice && !error && (
        <p role="status" className="mb-4 rounded-[12px] bg-success-light px-3 py-2 text-sm text-success">
          {notice}
        </p>
      )}

      {error && (
        <p role="alert" className="mb-4 rounded-[12px] bg-danger-light px-3 py-2 text-sm text-danger">
          {error}
        </p>
      )}

      {step === "credentials" ? (
        <form onSubmit={handleCredentials} className="flex flex-col gap-4" noValidate>
          <Input
            id="login-email"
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
              id="login-password"
              label="Password"
              type={showPassword ? "text" : "password"}
              autoComplete="current-password"
              placeholder="Masukkan password"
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
          <div className="text-right">
            <Link to="/forgot-password" className="text-sm font-medium text-primary hover:underline">
              Lupa password?
            </Link>
          </div>
          <Button type="submit" loading={loading} fullWidth>
            Lanjutkan
          </Button>
          <p className="text-center text-sm text-muted">
            Belum punya akun?{" "}
            <Link to="/register" className="font-medium text-primary hover:underline">
              Daftar
            </Link>
          </p>
        </form>
      ) : (
        <form onSubmit={handleOtp} className="flex flex-col gap-4" noValidate>
          <OtpInput
            id="login-code"
            label="Kode OTP"
            value={code}
            error={fieldErrors.code}
            onChange={setCode}
          />
          <Button type="submit" loading={loading} fullWidth>
            Verifikasi dan masuk
          </Button>
          <Button variant="secondary" fullWidth onClick={() => setStep("credentials")} disabled={loading}>
            Kembali
          </Button>
        </form>
      )}
    </div>
  );
}
