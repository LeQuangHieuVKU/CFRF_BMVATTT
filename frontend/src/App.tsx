import { Suspense, lazy } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext';
import { LanguageProvider } from './context/LanguageContext';
import { Layout } from './components/Layout';
import { SkeletonCards } from './components/UiPrimitives';

const OverviewPage = lazy(() =>
  import('./pages/OverviewPage').then((m) => ({ default: m.OverviewPage })),
);
const BankingPage = lazy(() =>
  import('./pages/BankingPage').then((m) => ({ default: m.BankingPage })),
);
const AttackLabPage = lazy(() =>
  import('./pages/AttackLabPage').then((m) => ({ default: m.AttackLabPage })),
);
const ProtectionLabPage = lazy(() =>
  import('./pages/ProtectionLabPage').then((m) => ({ default: m.ProtectionLabPage })),
);
const RequestInspectorPage = lazy(() =>
  import('./pages/RequestInspectorPage').then((m) => ({ default: m.RequestInspectorPage })),
);
const MonitoringPage = lazy(() =>
  import('./pages/MonitoringPage').then((m) => ({ default: m.MonitoringPage })),
);
const ComparisonPage = lazy(() =>
  import('./pages/ComparisonPage').then((m) => ({ default: m.ComparisonPage })),
);
const ResearchPage = lazy(() =>
  import('./pages/ResearchPage').then((m) => ({ default: m.ResearchPage })),
);
const TestsAndSettingsPage = lazy(() =>
  import('./pages/TestsAndSettingsPage').then((m) => ({ default: m.TestsAndSettingsPage })),
);

export function App() {
  return (
    <BrowserRouter>
      <LanguageProvider>
        <AuthProvider>
          <Layout>
            <Suspense fallback={<SkeletonCards count={3} />}>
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
            </Suspense>
          </Layout>
        </AuthProvider>
      </LanguageProvider>
    </BrowserRouter>
  );
}

export default App;
