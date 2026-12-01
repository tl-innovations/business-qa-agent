/** Calls to the agent's HTTP API. Every route is same-origin; the token is a bearer header. */

import { queryOptions } from '@tanstack/react-query';
import type { AgentEvent } from '../../../src/events.ts';
import type { Catalog } from '../../../src/server/catalog.ts';
import { readSse } from '../lib/sse.ts';
import { getSettings } from '../state/settings.ts';

export type { Catalog, CatalogTool } from '../../../src/server/catalog.ts';

export interface Health {
  ok: boolean;
  database: boolean;
  documents: boolean;
  models?: string;
  /** Whether the server wants a bearer token. */
  auth?: boolean;
}

export class ApiError extends Error {
  readonly status: number;
  constructor(status: number, message: string) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
  }
}

export function isUnauthorized(error: unknown): boolean {
  return error instanceof ApiError && error.status === 401;
}

function authHeaders(): Record<string, string> {
  const token = getSettings().token.trim();
  return token ? { Authorization: `Bearer ${token}` } : {};
}

async function errorFrom(res: Response): Promise<ApiError> {
  let message = `${res.status} ${res.statusText}`.trim();
  try {
    const body = (await res.json()) as { error?: unknown };
    if (typeof body.error === 'string') message = body.error;
  } catch {
    // Not JSON; keep the status text.
  }
  if (res.status === 401) message = 'The server did not accept the API token (missing or wrong). Check it in Settings.';
  return new ApiError(res.status, message);
}

async function getJson<T>(path: string, signal?: AbortSignal): Promise<T> {
  const res = await fetch(path, { headers: { Accept: 'application/json', ...authHeaders() }, signal: signal ?? null });
  if (!res.ok) throw await errorFrom(res);
  return (await res.json()) as T;
}

export const healthQuery = queryOptions({
  queryKey: ['health'],
  queryFn: ({ signal }) => getJson<Health>('/health', signal),
  refetchInterval: 30_000,
  retry: 1,
});

export function catalogQuery(token: string) {
  return queryOptions({
    // The token is part of the key so a new token refetches; it's never sent anywhere but this server.
    queryKey: ['catalog', token],
    queryFn: ({ signal }) => getJson<Catalog>('/tools', signal),
    staleTime: 5 * 60_000,
    retry: (count, error) => !isUnauthorized(error) && count < 2,
  });
}

/** POST /ask/stream and call onEvent for each agent event, in order. Resolves when the stream ends. */
export async function streamAsk(
  question: string,
  onEvent: (event: AgentEvent) => void,
  signal: AbortSignal,
): Promise<void> {
  const res = await fetch('/ask/stream', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'text/event-stream', ...authHeaders() },
    body: JSON.stringify({ question }),
    signal,
  });
  if (!res.ok) throw await errorFrom(res);
  if (!res.body) throw new ApiError(0, 'The server sent no stream.');
  for await (const event of readSse(res.body)) {
    if (isAgentEvent(event)) onEvent(event);
  }
}

function isAgentEvent(value: unknown): value is AgentEvent {
  return typeof value === 'object' && value !== null && typeof (value as { type?: unknown }).type === 'string';
}
