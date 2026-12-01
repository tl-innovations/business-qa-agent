import { createRootRoute, createRoute, createRouter } from '@tanstack/react-router';
import { AppLayout } from './components/AppLayout.tsx';
import { AskPage } from './pages/AskPage.tsx';
import { CatalogPage } from './pages/CatalogPage.tsx';
import { NotFoundPage } from './pages/NotFoundPage.tsx';
import { RunPage } from './pages/RunPage.tsx';

export const RUN_TABS = ['answer', 'data', 'template', 'events'] as const;
export type RunTab = (typeof RUN_TABS)[number];

const rootRoute = createRootRoute({
  component: AppLayout,
  notFoundComponent: NotFoundPage,
});

/** `?q=` prefills the composer (from "Edit question" and catalog links). */
const askRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/',
  validateSearch: (search: Record<string, unknown>): { q?: string } =>
    typeof search.q === 'string' && search.q.trim() !== '' ? { q: search.q.slice(0, 2_000) } : {},
  component: AskPage,
});

const runRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/run/$runId',
  validateSearch: (search: Record<string, unknown>): { tab?: RunTab } =>
    RUN_TABS.includes(search.tab as RunTab) ? { tab: search.tab as RunTab } : {},
  component: RunPage,
});

const catalogRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/catalog',
  validateSearch: (search: Record<string, unknown>): { tool?: string } =>
    typeof search.tool === 'string' ? { tool: search.tool } : {},
  component: CatalogPage,
});

export const router = createRouter({
  routeTree: rootRoute.addChildren([askRoute, runRoute, catalogRoute]),
  defaultPreload: 'intent',
  scrollRestoration: true,
});

declare module '@tanstack/react-router' {
  interface Register {
    router: typeof router;
  }
}
