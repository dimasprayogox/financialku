import { ReactNode } from "react";
import { Navigate, Route, Routes } from "react-router-dom";
import { AuthLayout } from "../components/layout/AuthLayout";
import { MainLayout } from "../components/layout/MainLayout";
import { LoadingState } from "../components/common/States";
import { useAuth } from "../hooks/useAuth";
import { LoginPage } from "../features/auth/pages/LoginPage";
import { RegisterPage } from "../features/auth/pages/RegisterPage";
import { ForgotPasswordPage } from "../features/auth/pages/ForgotPasswordPage";
import { DashboardPage } from "../features/dashboard/pages/DashboardPage";
import { TransactionsPage } from "../features/transactions/pages/TransactionsPage";
import { ReportsPage } from "../features/reports/pages/ReportsPage";
import { ProfilePage } from "../features/profile/pages/ProfilePage";
import { IncomePage } from "../features/incomes/pages/IncomePage";
import { IncomeFormPage } from "../features/incomes/pages/IncomeFormPage";
import { ExpensePage } from "../features/expenses/pages/ExpensePage";
import { ExpenseFormPage } from "../features/expenses/pages/ExpenseFormPage";

function Protected({ children }: { children: ReactNode }) {
  const { user, loading } = useAuth();
  if (loading) return <LoadingState label="Memeriksa sesi..." />;
  if (!user) return <Navigate to="/login" replace />;
  return <>{children}</>;
}

export function AppRoutes() {
  return (
    <Routes>
      <Route element={<AuthLayout />}>
        <Route path="/login" element={<LoginPage />} />
        <Route path="/register" element={<RegisterPage />} />
        <Route path="/forgot-password" element={<ForgotPasswordPage />} />
      </Route>
      <Route
        element={
          <Protected>
            <MainLayout />
          </Protected>
        }
      >
        <Route path="/" element={<DashboardPage />} />
        <Route path="/transactions" element={<TransactionsPage />} />
        <Route path="/reports" element={<ReportsPage />} />
        <Route path="/profile" element={<ProfilePage />} />
        <Route path="/incomes" element={<IncomePage />} />
        <Route path="/incomes/new" element={<IncomeFormPage mode="create" />} />
        <Route path="/incomes/:id/edit" element={<IncomeFormPage mode="edit" />} />
        <Route path="/expenses" element={<ExpensePage />} />
        <Route path="/expenses/new" element={<ExpenseFormPage mode="create" />} />
        <Route path="/expenses/:id/edit" element={<ExpenseFormPage mode="edit" />} />
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
