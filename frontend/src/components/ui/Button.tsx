import { ReactNode } from "react";

function cx(...parts: Array<string | false | null | undefined>) {
  return parts.filter(Boolean).join(" ");
}

interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: "primary" | "secondary" | "danger" | "ghost";
  size?: "md" | "sm";
  loading?: boolean;
  fullWidth?: boolean;
  children: ReactNode;
}

export function Button({
  variant = "primary",
  size = "md",
  loading = false,
  fullWidth = false,
  className,
  children,
  disabled,
  type = "button",
  ...rest
}: ButtonProps) {
  const base =
    "inline-flex items-center justify-center gap-2 rounded-[12px] font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 disabled:opacity-60";
  const sizes = { md: "min-h-[44px] px-4 text-sm", sm: "min-h-[36px] px-3 text-xs" };
  const variants = {
    primary: "bg-primary text-white hover:bg-primary-dark active:bg-primary-dark",
    secondary: "border border-line bg-white text-gray-700 hover:bg-gray-50 active:bg-gray-100",
    danger: "bg-danger text-white hover:bg-red-700 active:bg-red-800",
    ghost: "text-gray-700 hover:bg-gray-100 active:bg-gray-200",
  };

  return (
    <button
      type={type}
      className={cx(base, sizes[size], variants[variant], fullWidth && "w-full", className)}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      {...rest}
    >
      {loading && (
        <span
          className="h-4 w-4 animate-spin rounded-full border-2 border-current border-t-transparent"
          aria-hidden="true"
        />
      )}
      {children}
    </button>
  );
}
