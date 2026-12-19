import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AppProvider } from './hooks/useAppContext';
import { DashboardLayout } from './layouts/DashboardLayout';
import { AnalyticsPage } from './pages/AnalyticsPage';
import { AuditLogsPage } from './pages/AuditLogsPage';
import { CertificatesPage } from './pages/CertificatesPage';
import { LoginPage } from './pages/LoginPage';
import { OverviewPage } from './pages/OverviewPage';
import { SettingsPage } from './pages/SettingsPage';
import { TrainingPage } from './pages/TrainingPage';
import { VerifyPage } from './pages/VerifyPage';
import { WorkersPage } from './pages/WorkersPage';

export default function App() {
  return (
    <AppProvider>
      <BrowserRouter>
        <Routes>
          <Route path="/login" element={<LoginPage />} />
          <Route element={<DashboardLayout />}>
            <Route index element={<OverviewPage />} />
            <Route path="/workers" element={<WorkersPage />} />
            <Route path="/training" element={<TrainingPage />} />
            <Route path="/certificates" element={<CertificatesPage />} />
            <Route path="/verify" element={<VerifyPage />} />
            <Route path="/analytics" element={<AnalyticsPage />} />
            <Route path="/audit-logs" element={<AuditLogsPage />} />
            <Route path="/settings" element={<SettingsPage />} />
          </Route>
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </BrowserRouter>
    </AppProvider>
  );
}
