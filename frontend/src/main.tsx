import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { lazy, StrictMode, Suspense } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter, Link, Navigate, Route, Routes, useSearchParams } from 'react-router-dom';
import { useAuth } from './auth';
import { ErrorBoundary, FeedbackProvider } from './components/feedback';
import { Empty, ErrorNotice, Loading } from './components/ui';
import './index.css';
import LabLayout from './layouts/LabLayout';
import { safeNext, VerificationBanner } from './pages/AccountPages';
import LabsPage from './pages/LabsPage';
import LibraryPage from './pages/LibraryPage';
import MembersPage from './pages/MembersPage';
import MoleculePage from './pages/MoleculePage';
import ProjectPage from './pages/ProjectPage';
import ProjectsPage from './pages/ProjectsPage';
import ReportPage from './pages/ReportPage';
import ReportsPage from './pages/ReportsPage';

// Heavy libraries (Ketcher, Recharts) load only on the pages that need them.
const DashboardPage = lazy(() => import('./pages/DashboardPage'));
const ComparePage = lazy(() => import('./pages/ComparePage'));
const ArchivePage = lazy(() => import('./pages/ArchivePage'));
const ClusteringPage = lazy(() => import('./pages/ClusteringPage'));
const EditorPage = lazy(() => import('./pages/EditorPage'));
const LandingPage = lazy(() => import('./pages/LandingPage'));
const AuthPage = lazy(() => import('./pages/AuthPage'));
const ForgotPasswordPage = lazy(() => import('./pages/AccountPages').then((m) => ({ default: m.ForgotPasswordPage })));
const ResetPasswordPage = lazy(() => import('./pages/AccountPages').then((m) => ({ default: m.ResetPasswordPage })));
const VerifyEmailPage = lazy(() => import('./pages/AccountPages').then((m) => ({ default: m.VerifyEmailPage })));
const InvitationPage = lazy(() => import('./pages/AccountPages').then((m) => ({ default: m.InvitationPage })));
const ProfilePage = lazy(() => import('./pages/AccountPages').then((m) => ({ default: m.ProfilePage })));

/** After signing in, go back to where the person was headed (an invitation, a confirmation link). */
function AfterSignIn() {
  const [params] = useSearchParams();
  return <Navigate to={safeNext(params.get('next')) ?? '/'} replace />;
}

const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false, refetchOnWindowFocus: false } } });

function App() {
  const { user, isLoading, error } = useAuth();
  if (isLoading) return <Loading />;
  if (error) return <div className="mx-auto mt-20 max-w-md"><ErrorNotice error={error} /></div>;
  if (!user) {
    return (
      <Routes>
        <Route path="/" element={<LandingPage />} />
        <Route path="/accueil" element={<LandingPage />} />
        <Route path="/login" element={<AuthPage mode="login" />} />
        <Route path="/register" element={<AuthPage mode="register" />} />
        <Route path="/forgot-password" element={<ForgotPasswordPage />} />
        <Route path="/reset-password" element={<ResetPasswordPage />} />
        <Route path="/verify-email/:id/:hash" element={<VerifyEmailPage />} />
        <Route path="/invitation/:token" element={<InvitationPage />} />
        <Route path="*" element={<Navigate to="/login" replace />} />
      </Routes>
    );
  }
  return (
    <>
    <VerificationBanner />
    <Routes>
      <Route path="/" element={<LabsPage />} />
      <Route path="/accueil" element={<LandingPage />} />
      <Route path="/login" element={<AfterSignIn />} />
      <Route path="/register" element={<AfterSignIn />} />
      <Route path="/profil" element={<ProfilePage />} />
      <Route path="/forgot-password" element={<ForgotPasswordPage />} />
      <Route path="/reset-password" element={<ResetPasswordPage />} />
      <Route path="/verify-email/:id/:hash" element={<VerifyEmailPage />} />
      <Route path="/invitation/:token" element={<InvitationPage />} />

      <Route path="/labs/:labId" element={<LabLayout />}>
        <Route index element={<DashboardPage />} />
        <Route path="editor" element={<EditorPage />} />
        <Route path="molecules" element={<LibraryPage />} />
        <Route path="molecules/:moleculeId" element={<MoleculePage />} />
        <Route path="molecules/:moleculeId/edit" element={<EditorPage />} />
        <Route path="compare" element={<ComparePage />} />
        <Route path="clustering" element={<ClusteringPage />} />
        <Route path="projects" element={<ProjectsPage />} />
        <Route path="projects/:projectId" element={<ProjectPage />} />
        <Route path="reports" element={<ReportsPage />} />
        <Route path="reports/:reportId" element={<ReportPage />} />
        <Route path="members" element={<MembersPage />} />
        <Route path="archive" element={<ArchivePage />} />
      </Route>
      <Route path="*" element={<div className="mx-auto mt-20 max-w-md"><Empty title="Page introuvable"><Link to="/" className="text-brand-700 underline">Retour aux laboratoires</Link></Empty></div>} />
    </Routes>
    </>
  );
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <BrowserRouter>
        <ErrorBoundary>
          <FeedbackProvider>
            <Suspense fallback={<Loading />}><App /></Suspense>
          </FeedbackProvider>
        </ErrorBoundary>
      </BrowserRouter>
    </QueryClientProvider>
  </StrictMode>,
);
