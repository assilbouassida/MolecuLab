import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render } from '@testing-library/react';
import type { ReactElement } from 'react';
import { MemoryRouter } from 'react-router-dom';
import { FeedbackProvider } from './components/feedback';

/** Renders a component with the providers the real application gives it. */
export function renderApp(ui: ReactElement, route = '/') {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={[route]}><FeedbackProvider>{ui}</FeedbackProvider></MemoryRouter>
    </QueryClientProvider>,
  );
}
