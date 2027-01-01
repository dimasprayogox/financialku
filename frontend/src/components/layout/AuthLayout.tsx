import { Outlet } from "react-router-dom";

export function AuthLayout() {
  return (
    <div className="flex min-h-dvh items-center justify-center bg-gray-50 px-5 py-10">
      <div className="w-full max-w-sm">
        <div className="mb-6 text-center">
          <h1 className="text-[24px] font-bold text-primary">Financialku</h1>
          <p className="mt-1 text-sm text-muted">Catat pemasukan dan pengeluaran Anda.</p>
        </div>
        <div className="rounded-[16px] border border-line bg-white p-5">
          <Outlet />
        </div>
      </div>
    </div>
  );
}
