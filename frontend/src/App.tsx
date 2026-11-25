import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext';
import { Layout } from './components/Layout';
import { OverviewPage } from './pages/OverviewPage';
import { BankingPage } from './pages/BankingPage';
import { AttackLabPage } from './pages/AttackLabPage';
import { ProtectionLabPage } from './pages/ProtectionLabPage';
import { RequestInspectorPage } from './pages/RequestInspectorPage';
import { MonitoringPage } from './pages/MonitoringPage';
import { ComparisonPage } from './pages/ComparisonPage';
import { ResearchPage } from './pages/ResearchPage';
import { TestsAndSettingsPage } from './pages/TestsAndSettingsPage';

export function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <Layout>
          <Routes>
            <Route path="/" element={<OverviewPage />} />
            <Route path="/banking" element={<BankingPage />} />
            <Route path="/attack-lab" element={<AttackLabPage />} />
            <Route path="/protection-lab" element={<ProtectionLabPage />} />
            <Route path="/inspector" element={<RequestInspectorPage />} />
            <Route path="/monitoring" element={<MonitoringPage />} />
            <Route path="/comparison" element={<ComparisonPage />} />
            <Route path="/research" element={<ResearchPage />} />
            <Route path="/tests" element={<TestsAndSettingsPage />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </Layout>
      </AuthProvider>
    </BrowserRouter>
  );
}

export default App;
