import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { LoaderCircle } from 'lucide-react';
import { StrictMode, useEffect, useState, type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router';
import { Toaster } from 'sonner';
import { AuthProvider, useAuth } from './auth/AuthProvider';
import { Shell } from './components/Shell';
import { LoadError } from './components/ui';
import './index.css';
import { ApiError } from './lib/api';
import { Dashboard } from './pages/Dashboard';
import { Entries } from './pages/Entries';
import { Login, NoAccess } from './pages/Login';
import { Reports } from './pages/Reports';
import { ResetPassword } from './pages/ResetPassword';
import { Shifts } from './pages/Shifts';

const client = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 15_000,
      // Asking again does not change a 4xx answer.
      retry: (count, error) => count < 2 && !(error instanceof ApiError && error.statusCode >= 400 && error.statusCode < 500),
    },
  },
});

/** Shows the pages to managers and admins. The API and the database check the role again. */
function ManagersOnly({ children }: { children: ReactNode }) {
  const { session, me, error, retry } = useAuth();
  if (session === null) return <Login />;
  if (error && !me) return <div className="grid min-h-dvh place-items-center"><LoadError error={error} retry={retry} /></div>;
  if (!me) {
    return (
      <div className="grid min-h-dvh place-items-center" role="status" aria-label="Loading">
        <LoaderCircle className="size-7 animate-spin text-done" />
      </div>
    );
  }
  return me.role === 'employee' ? <NoAccess /> : children;
}

/** Bottom right on wide screens. On phones at the top, clear of the page navigation. */
function Toasts() {
  const narrow = useMediaQuery('(max-width: 47.99rem)');
  return (
    <Toaster
      position={narrow ? 'top-center' : 'bottom-right'}
      gap={10}
      visibleToasts={4}
      closeButton
      toastOptions={{
        classNames: { toast: 'toast', title: 'font-semibold', description: 'text-soft' },
        style: {
          background: 'color-mix(in srgb, var(--raised) 88%, transparent)',
          backdropFilter: 'blur(14px)',
          color: 'var(--ink)',
          border: '1px solid var(--line)',
          borderRadius: 16,
          boxShadow: 'var(--shade)',
          fontFamily: 'inherit',
        },
      }}
    />
  );
}

function useMediaQuery(query: string): boolean {
  const [matches, setMatches] = useState(() => matchMedia(query).matches);
  useEffect(() => {
    const list = matchMedia(query);
    const update = () => setMatches(list.matches);
    list.addEventListener('change', update);
    return () => list.removeEventListener('change', update);
  }, [query]);
  return matches;
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <QueryClientProvider client={client}>
      <AuthProvider>
        <BrowserRouter>
          <Routes>
            <Route path="/reset-password" element={<ResetPassword />} />
            <Route element={<ManagersOnly><Shell /></ManagersOnly>}>
              <Route index element={<Dashboard />} />
              <Route path="entries" element={<Entries />} />
              <Route path="shifts" element={<Shifts />} />
              <Route path="reports" element={<Reports />} />
              <Route path="*" element={<Navigate to="/" replace />} />
            </Route>
          </Routes>
        </BrowserRouter>
        <Toasts />
      </AuthProvider>
    </QueryClientProvider>
  </StrictMode>,
);
