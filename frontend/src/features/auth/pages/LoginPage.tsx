import { FormEvent, useState } from "react";
import { Link, Navigate, useLocation, useNavigate } from "react-router-dom";
import { Eye, EyeOff } from "lucide-react";
import { Button } from "../../../components/ui/Button";
import { Input } from "../../../components/ui/Input";
import { useAuth } from "../../../hooks/useAuth";
import { getErrorMessage } from "../../../services/api";
import { login as loginRequest } from "../services/authService";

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
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  if (user) return <Navigate to="/" replace />;

  async function handleSubmit(event: FormEvent) {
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
      const tokens = await loginRequest({ email: email.trim(), password });
      if (!tokens.user) throw new Error("Data pengguna tidak tersedia.");
      login(tokens.token, tokens.refresh_token, tokens.user);
      navigate("/", { replace: true });
    } catch (err) {
      setError(getErrorMessage(err, "Gagal masuk. Periksa email dan password."));
    } finally {
      setLoading(false);
    }
  }

  return (
    <div>
      <h2 className="text-[18px] font-semibold text-gray-900">Masuk ke akun</h2>
      <p className="mt-1 mb-5 text-sm text-muted">Gunakan email dan password yang terdaftar.</p>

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

      <form onSubmit={handleSubmit} className="flex flex-col gap-4" noValidate>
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
          Masuk
        </Button>
        <p className="text-center text-sm text-muted">
          Belum punya akun?{" "}
          <Link to="/register" className="font-medium text-primary hover:underline">
            Daftar
          </Link>
        </p>
      </form>
    </div>
  );
}
