/**
 * The state of one question, built by folding the agent's events (the same objects every
 * transport sends; see src/events.ts). Pure, so it can be tested without a browser.
 */

import type { AgentEvent, Citation, DataResult, StepName } from '../../../src/events.ts';
import type { MergeReport } from '../../../src/merge/merge.ts';

export type StepStatus = 'running' | 'completed' | 'skipped' | 'failed';
export type RunStatus = 'connecting' | 'running' | 'completed' | 'failed' | 'canceled';

export interface StepState {
  key: string;
  step: StepName;
  label: string;
  status: StepStatus;
  durationMs: number | null;
  data: Record<string, unknown> | null;
  reason: string | null;
  error: string | null;
}

export interface RunResult {
  answerTemplate: string | null;
  citations: Citation[];
  data: DataResult[];
  merge: MergeReport | null;
}

export interface RunState {
  /** Client-side id: the run exists before the server assigns its own runId. */
  id: string;
  question: string;
  createdAt: string;
  serverRunId: string | null;
  status: RunStatus;
  steps: StepState[];
  /** Answer text with merge fields filled in; streamed, then replaced by the final answer. */
  answer: string;
  result: RunResult | null;
  error: string | null;
  durationMs: number | null;
  /** Every event except answer deltas, for the raw event log. */
  events: AgentEvent[];
  deltaCount: number;
  /** Set when saved history had to drop this run's rows to fit in browser storage. */
  rowsDropped?: boolean;
}

export function newRun(id: string, question: string, createdAt: string): RunState {
  return {
    id,
    question,
    createdAt,
    serverRunId: null,
    status: 'connecting',
    steps: [],
    answer: '',
    result: null,
    error: null,
    durationMs: null,
    events: [],
    deltaCount: 0,
  };
}

export function isActive(run: RunState): boolean {
  return run.status === 'connecting' || run.status === 'running';
}

export function applyEvent(run: RunState, event: AgentEvent): RunState {
  if (event.type === 'answer.delta') {
    return { ...run, status: 'running', answer: run.answer + event.text, deltaCount: run.deltaCount + 1 };
  }
  const next: RunState = { ...run, events: [...run.events, event] };
  switch (event.type) {
    case 'run.started':
      return { ...next, status: 'running', serverRunId: event.runId };
    case 'step.started':
      return {
        ...next,
        status: 'running',
        steps: upsertStep(next.steps, event.key, {
          step: event.step,
          label: event.label,
          status: 'running',
        }),
      };
    case 'step.completed':
      return {
        ...next,
        steps: upsertStep(next.steps, event.key, {
          step: event.step,
          label: event.label,
          status: 'completed',
          durationMs: event.durationMs,
          data: event.data,
        }),
      };
    case 'step.skipped':
      return {
        ...next,
        steps: upsertStep(next.steps, event.key, {
          step: event.step,
          label: SKIPPED_LABELS[event.step],
          status: 'skipped',
          reason: event.reason,
        }),
      };
    case 'step.failed':
      return {
        ...next,
        steps: upsertStep(next.steps, event.key, {
          step: event.step,
          status: 'failed',
          durationMs: event.durationMs,
          error: event.error,
        }),
      };
    case 'run.completed':
      return {
        ...next,
        status: 'completed',
        serverRunId: event.runId,
        answer: event.answer,
        durationMs: event.durationMs,
        result: {
          answerTemplate: event.answerTemplate,
          citations: event.citations,
          data: event.data,
          merge: event.merge,
        },
      };
    case 'run.failed':
      return { ...next, status: 'failed', error: event.error, durationMs: event.durationMs, steps: settle(next.steps) };
  }
}

/** End a run from the client side: the request failed, or the user canceled it. */
export function endRun(run: RunState, status: 'failed' | 'canceled', error: string | null, now: number): RunState {
  if (!isActive(run)) return run;
  return {
    ...run,
    status,
    error,
    durationMs: now - Date.parse(run.createdAt),
    steps: settle(run.steps),
  };
}

/** Steps still running when a run ends didn't finish. */
function settle(steps: StepState[]): StepState[] {
  return steps.map((s) => (s.status === 'running' ? { ...s, status: 'failed', error: s.error ?? 'Stopped.' } : s));
}

function upsertStep(steps: StepState[], key: string, patch: Partial<StepState> & { step: StepName }): StepState[] {
  const index = steps.findIndex((s) => s.key === key);
  if (index === -1) {
    return [
      ...steps,
      {
        key,
        label: patch.label ?? SKIPPED_LABELS[patch.step],
        status: 'running',
        durationMs: null,
        data: null,
        reason: null,
        error: null,
        ...patch,
      },
    ];
  }
  return steps.map((s, i) => (i === index ? { ...s, ...patch, label: patch.label ?? s.label } : s));
}

/** Skipped steps never start, so they have no label from the server. */
export const SKIPPED_LABELS: Record<StepName, string> = {
  route: 'Working out what the question needs',
  select_tools: 'Choosing database tools',
  plan_tool_calls: 'Filling in tool parameters',
  run_tool: 'Running a database tool',
  search_documents: 'Searching documents',
  write_answer: 'Writing the answer',
};
