import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { RouterProvider } from '@tanstack/react-router';
import { useEffect, useMemo } from 'react';
import ReactDOM from 'react-dom/client';
import { AuthProvider, useAuth } from './context/auth';
import { ThemeProvider } from './context/theme';
import { createAppRouter } from './router';

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      retry: 1,
      refetchOnWindowFocus: false,
    },
  },
});

const router = createAppRouter({
  queryClient,
  auth: {
    user: null,
    session: null,
    isLoading: true,
    signIn: async () => {
      throw new Error('AuthProvider not mounted');
    },
    signOut: async () => {},
  },
});

function InnerApp() {
  const auth = useAuth();
  const context = useMemo(() => ({ queryClient, auth }), [auth]);

  useEffect(() => {
    void router.invalidate();
  }, [auth.isLoading, auth.user]);

  return <RouterProvider router={router} context={context} />;
}

const rootElement = document.getElementById('app')!;

if (!rootElement.innerHTML) {
  const root = ReactDOM.createRoot(rootElement);
  root.render(
    <ThemeProvider>
      <QueryClientProvider client={queryClient}>
        <AuthProvider>
          <InnerApp />
        </AuthProvider>
      </QueryClientProvider>
    </ThemeProvider>
  );
}
