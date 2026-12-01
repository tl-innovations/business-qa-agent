/**
 * Every question asked in this browser: started here, streamed from /ask/stream, folded into
 * RunState by lib/run.ts. Finished runs are kept in localStorage (when history is on) so the
 * sidebar survives a reload; rows stay on this device and are dropped first when space runs out.
 */

import { useSyncExternalStore } from 'react';
import type { AgentEvent } from '../../../src/events.ts';
import { ApiError, isUnauthorized, streamAsk } from '../api/client.ts';
import { applyEvent, endRun, isActive, newRun, type RunState } from '../lib/run.ts';
import { readJson, writeText } from '../lib/storage.ts';
import { getSettings, openSettings } from './settings.ts';

const STORAGE_KEY = 'bqa.runs';
const MAX_RUNS = 30;

interface Snapshot {
  /** Newest first. */
  runs: RunState[];
}

let snapshot: Snapshot = { runs: loadRuns() };
const listeners = new Set<() => void>();
const controllers = new Map<string, AbortController>();

function loadRuns(): RunState[] {
  if (!getSettings().keepHistory) return [];
  const saved = readJson<unknown>(STORAGE_KEY, []);
  if (!Array.isArray(saved)) return [];
  return (saved as RunState[])
    .filter((r) => r && typeof r.id === 'string' && typeof r.question === 'string' && Array.isArray(r.steps))
    .map((r) =>
      isActive(r) ? endRun(r, 'failed', 'The page was reloaded before the answer finished.', Date.now()) : r,
    );
}

function emit(next: Snapshot, persistNow: boolean): void {
  snapshot = next;
  for (const listener of listeners) listener();
  if (persistNow) persist();
}

/** Save finished runs; when the quota is hit, drop the oldest runs' rows, then the oldest runs. */
export function persist(): void {
  if (!getSettings().keepHistory) {
    writeText(STORAGE_KEY, null);
    return;
  }
  let runs = snapshot.runs.filter((r) => !isActive(r)).slice(0, MAX_RUNS);
  for (let attempt = 0; attempt < 40; attempt++) {
    if (writeText(STORAGE_KEY, JSON.stringify(runs))) return;
    const withRows = runs.findLastIndex((r) => r.result?.data.some((d) => d.rows.length > 0));
    if (withRows !== -1) runs = runs.map((r, i) => (i === withRows ? withoutRows(r) : r));
    else if (runs.length > 1) runs = runs.slice(0, -1);
    else return;
  }
}

function withoutRows(run: RunState): RunState {
  if (!run.result) return run;
  return {
    ...run,
    rowsDropped: true,
    result: { ...run.result, data: run.result.data.map((d) => ({ ...d, rows: [] })) },
  };
}

function update(id: string, change: (run: RunState) => RunState, persistNow = false): void {
  const runs = snapshot.runs.map((r) => (r.id === id ? change(r) : r));
  emit({ runs }, persistNow);
}

function makeId(): string {
  try {
    return crypto.randomUUID();
  } catch {
    return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
  }
}

/** Start a run and return its client id right away; the stream fills it in. */
export function startRun(question: string): string {
  const id = makeId();
  const run = newRun(id, question.trim(), new Date().toISOString());
  emit({ runs: [run, ...snapshot.runs].slice(0, MAX_RUNS + 5) }, false);

  const controller = new AbortController();
  controllers.set(id, controller);
  const onEvent = (event: AgentEvent): void => {
    const ends = event.type === 'run.completed' || event.type === 'run.failed';
    update(id, (r) => applyEvent(r, event), ends);
  };
  void (async () => {
    try {
      await streamAsk(run.question, onEvent, controller.signal);
      // The stream closed without a final event (server restarted, proxy timeout).
      update(id, (r) => endRun(r, 'failed', 'The connection closed before the answer finished.', Date.now()), true);
    } catch (error) {
      if (controller.signal.aborted) {
        update(id, (r) => endRun(r, 'canceled', null, Date.now()), true);
        return;
      }
      if (isUnauthorized(error)) {
        openSettings(
          getSettings().token
            ? 'The server did not accept this API token. Check it and ask again.'
            : 'The server needs an API token to answer questions.',
        );
      }
      const message =
        error instanceof ApiError ? error.message : error instanceof Error ? error.message : 'Request failed.';
      update(id, (r) => endRun(r, 'failed', message, Date.now()), true);
    } finally {
      controllers.delete(id);
    }
  })();
  return id;
}

/** Stop a run: the server sees the disconnect and aborts the model and database calls. */
export function cancelRun(id: string): void {
  controllers.get(id)?.abort();
}

export function removeRun(id: string): void {
  cancelRun(id);
  emit({ runs: snapshot.runs.filter((r) => r.id !== id) }, true);
}

export function clearRuns(): void {
  for (const controller of controllers.values()) controller.abort();
  emit({ runs: [] }, true);
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

const getSnapshot = (): Snapshot => snapshot;

export function useRuns(): RunState[] {
  return useSyncExternalStore(subscribe, getSnapshot, getSnapshot).runs;
}

export function useRun(id: string): RunState | undefined {
  return useRuns().find((r) => r.id === id);
}
