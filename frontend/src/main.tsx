import React from "react";
import ReactDOM from "react-dom/client";
import { BrowserRouter, Route, Routes } from "react-router-dom";
import { QueryClient, QueryClientProvider, useQuery } from "@tanstack/react-query";
import "./index.css";

import { ApiError, api } from "./lib/api";
import type { User } from "./lib/types";
import Layout from "./components/Layout";
import { ConfirmProvider } from "./components/Confirm";
import { ToastProvider } from "./components/Toast";
import { ThemeProvider } from "./components/Theme";
import { Spinner } from "./components/ui";
import { OfflineScreen, isUnreachable } from "./components/Offline";
import Login from "./pages/Login";
import DashboardPage from "./pages/Dashboard";
import TransactionsPage from "./pages/Transactions";
import BudgetPage from "./pages/Budget";
import ReportsPage from "./pages/Reports";
import RecurringPage from "./pages/Recurring";
import ImportPage from "./pages/Import";
import RulesPage from "./pages/Rules";
import CategoriesPage from "./pages/Categories";
import AccountsPage from "./pages/Accounts";
import BackupPage from "./pages/Backup";
import AiSettingsPage from "./pages/AiSettings";
import AppearancePage from "./pages/Appearance";
import ApiDocsPage from "./pages/ApiDocs";
import HelpPage from "./pages/Help";

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: (count, error) => !(error instanceof ApiError && error.status === 401) && count < 2,
      refetchOnWindowFocus: false,
      staleTime: 30_000,
    },
  },
});

function App() {
  const { data: user, isLoading, error, refetch, isFetching } = useQuery({
    queryKey: ["me"],
    queryFn: () => api.get<User>("/api/auth/me"),
    retry: false,
  });

  if (isLoading) return <Spinner />;
  if (!user && isUnreachable(error)) {
    return <OfflineScreen onRetry={() => void refetch()} retrying={isFetching} />;
  }
  if (!user) return <Login />;

  return (
    <Routes>
      <Route element={<Layout user={user} />}>
        <Route index element={<DashboardPage />} />
        <Route path="transacties" element={<TransactionsPage />} />
        <Route path="budget" element={<BudgetPage />} />
        <Route path="rapportage" element={<ReportsPage />} />
        <Route path="terugkerend" element={<RecurringPage />} />
        <Route path="importeren" element={<ImportPage />} />
        <Route path="regels" element={<RulesPage />} />
        <Route path="categorieen" element={<CategoriesPage />} />
        <Route path="rekeningen" element={<AccountsPage />} />
        <Route path="backup" element={<BackupPage />} />
        <Route path="ai-instellingen" element={<AiSettingsPage />} />
        <Route path="weergave" element={<AppearancePage />} />
        <Route path="api" element={<ApiDocsPage />} />
        <Route path="uitleg" element={<HelpPage />} />
        <Route path="*" element={<DashboardPage />} />
      </Route>
    </Routes>
  );
}

// Only in a real build - a service worker in front of the Vite dev server gets in the
// way of HMR, and would cache dev assets that no build ever serves.
if ("serviceWorker" in navigator && !import.meta.env.DEV) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("/sw.js").catch(() => {});
  });
}

ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <QueryClientProvider client={queryClient}>
      <ThemeProvider>
        <ToastProvider>
          <ConfirmProvider>
            <BrowserRouter>
              <App />
            </BrowserRouter>
          </ConfirmProvider>
        </ToastProvider>
      </ThemeProvider>
    </QueryClientProvider>
  </React.StrictMode>,
);
