import { useRef, useState } from "react";

interface Props {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  error?: string;
  /** Nilai autoComplete untuk digit pertama. Default "one-time-code". */
  autoComplete?: string;
}

const LENGTH = 6;

export function OtpInput({ id, label, value, onChange, error, autoComplete = "one-time-code" }: Props) {
  const inputsRef = useRef<Array<HTMLInputElement | null>>([]);
  const [hint, setHint] = useState("");
  const digits = Array.from({ length: LENGTH }, (_, i) => value[i] ?? "");

  function write(next: string) {
    onChange(next.replace(/\D/g, "").slice(0, LENGTH));
  }

  // Semua perubahan membaca `value` sebagai satu-satunya sumber kebenaran.
  // Dengan begitu autofill one-time-code (iOS/Safari/Android/Chrome), paste,
  // dan ketik manual memakai jalur yang sama.
  function handleChange(index: number, raw: string) {
    setHint("");
    const clean = raw.replace(/\D/g, "");
    if (!clean) {
      write(value.slice(0, index));
      return;
    }
    if (clean.length > 1) {
      write(value.slice(0, index) + clean);
      inputsRef.current[LENGTH - 1]?.focus();
      return;
    }
    write(value.slice(0, index) + clean + value.slice(index + 1));
    if (index < LENGTH - 1) inputsRef.current[index + 1]?.focus();
  }

  function handleKeyDown(index: number, event: React.KeyboardEvent<HTMLInputElement>) {
    if (event.key === "Backspace") {
      event.preventDefault();
      setHint("");
      if (digits[index]) {
        write(value.slice(0, index) + value.slice(index + 1));
      } else if (index > 0) {
        write(value.slice(0, index - 1) + value.slice(index));
        inputsRef.current[index - 1]?.focus();
      }
    } else if (event.key === "ArrowLeft" && index > 0) {
      event.preventDefault();
      inputsRef.current[index - 1]?.focus();
    } else if (event.key === "ArrowRight" && index < LENGTH - 1) {
      event.preventDefault();
      inputsRef.current[index + 1]?.focus();
    }
  }

  function handlePaste(event: React.ClipboardEvent<HTMLInputElement>) {
    const pasted = event.clipboardData.getData("text").replace(/\D/g, "");
    if (!pasted) {
      setHint("Kode OTP hanya berisi angka.");
      return;
    }
    event.preventDefault();
    setHint("");
    write(pasted);
    inputsRef.current[Math.min(pasted.length, LENGTH - 1)]?.focus();
  }

  return (
    <div className="flex flex-col gap-1.5">
      <span id={`${id}-label`} className="text-sm font-medium text-gray-700">
        {label}
      </span>
      <div role="group" aria-labelledby={`${id}-label`} className="flex items-center gap-1 sm:gap-2">
        {digits.map((digit, index) => (
          <input
            key={index}
            ref={(el) => {
              inputsRef.current[index] = el;
            }}
            id={index === 0 ? id : undefined}
            type="text"
            inputMode="numeric"
            autoComplete={index === 0 ? autoComplete : "off"}
            maxLength={1}
            value={digit}
            aria-label={`Digit ${index + 1} dari ${LENGTH}`}
            aria-invalid={error ? true : undefined}
            aria-describedby={error ? `${id}-error` : undefined}
            autoFocus={index === 0}
            onChange={(e) => handleChange(index, e.target.value)}
            onKeyDown={(e) => handleKeyDown(index, e)}
            onPaste={handlePaste}
            onFocus={(e) => e.target.select()}
            className={`h-12 w-full min-w-0 rounded-[12px] border bg-white text-center text-[18px] font-semibold text-gray-900 focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20 ${
              error ? "border-danger" : "border-line"
            }`}
          />
        ))}
      </div>
      {error ? (
        <p id={`${id}-error`} role="alert" className="text-xs font-medium text-danger">
          {error}
        </p>
      ) : (
        hint && (
          <p role="status" className="text-xs text-muted">
            {hint}
          </p>
        )
      )}
    </div>
  );
}
