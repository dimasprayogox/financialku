import { useCallback, useEffect, useState } from "react";
import { NavLink, Outlet } from "react-router-dom";
import { ArrowLeftRight, ChartPie, LayoutDashboard, UserRound } from "lucide-react";
import { useAuth } from "../../hooks/useAuth";

const NAV = [
  { to: "/", label: "Dashboard", icon: LayoutDashboard, end: true },
  { to: "/transactions", label: "Transaksi", icon: ArrowLeftRight, end: false },
  { to: "/reports", label: "Laporan", icon: ChartPie, end: false },
  { to: "/profile", label: "Profil", icon: UserRound, end: false },
];

export function MainLayout() {
  const { user } = useAuth();
  const [toast, setToast] = useState<string | null>(null);

  const notify = useCallback((message: string) => setToast(message), []);

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), 3000);
    return () => clearTimeout(timer);
  }, [toast]);

  return (
    <div className="min-h-dvh bg-page pb-20 md:pb-0">
      <div className="mx-auto flex max-w-6xl md:gap-6 md:px-6">
        <aside className="sticky top-0 hidden h-dvh w-56 shrink-0 flex-col gap-1 py-6 md:flex">
          <div className="mb-6 px-3">
            <span className="text-[18px] font-bold text-primary">Financialku</span>
            <p className="truncate text-xs text-muted">{user?.name}</p>
          </div>
          <nav aria-label="Navigasi utama" className="flex flex-col gap-1">
            {NAV.map(({ to, label, icon: Icon, end }) => (
              <NavLink
                key={to}
                to={to}
                end={end}
                className={({ isActive }) =>
                  `flex min-h-[44px] items-center gap-3 rounded-[12px] px-3 text-sm font-medium transition-colors ${
                    isActive ? "bg-primary-light text-primary" : "text-gray-700 hover:bg-gray-100"
                  }`
                }
              >
                <Icon className="h-5 w-5" aria-hidden="true" />
                {label}
              </NavLink>
            ))}
          </nav>
        </aside>

        <main className="min-w-0 flex-1 px-5 py-5 md:px-0 md:py-6">
          <Outlet context={{ notify }} />
        </main>
      </div>

      <nav
        aria-label="Navigasi utama"
        className="fixed inset-x-0 bottom-0 z-40 border-t border-line bg-white pb-[env(safe-area-inset-bottom)] md:hidden"
      >
        <div className="grid grid-cols-4">
          {NAV.map(({ to, label, icon: Icon, end }) => (
            <NavLink
              key={to}
              to={to}
              end={end}
              className={({ isActive }) =>
                `flex min-h-[56px] flex-col items-center justify-center gap-0.5 text-[11px] font-medium ${
                  isActive ? "text-primary" : "text-muted"
                }`
              }
            >
              <Icon className="h-5 w-5" aria-hidden="true" />
              {label}
            </NavLink>
          ))}
        </div>
      </nav>

      <div
        aria-live="polite"
        className="pointer-events-none fixed inset-x-0 bottom-20 z-50 flex justify-center px-4 md:bottom-6"
      >
        {toast && (
          <div className="rounded-[12px] bg-gray-900 px-4 py-2.5 text-sm text-white shadow-md" role="status">
            {toast}
          </div>
        )}
      </div>
    </div>
  );
}
