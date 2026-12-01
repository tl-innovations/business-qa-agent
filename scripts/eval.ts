/**
 * Golden-question eval: ask a running agent each question in a golden file, check the route, the
 * tools it called and their arguments, and that a whole answer came back. Writes a run log.
 *
 *   npm run eval                                        http://127.0.0.1:8787 and evals/golden.json
 *   npm run eval -- --url https://qa.example.com        API_TOKEN (env) is sent as the bearer token
 *   npm run eval -- --only pipeline_by_rep,revenue_by_month
 *   npm run eval -- --file evals/other.json --label "planner on claude"
 *
 * Expectations per question (all optional):
 *   route      "database" | "documents" | "general" | "clarify"
 *   tools      tool names that must all be called
 *   anyTools   tool names, at least one of which must be called
 *   noTools    true when no database tool may be called
 *   arguments  { "<tool>": { "<param>": value } }: argument values the call must use
 *   rows       true when at least one call must return rows
 *
 * Every question must also finish without an error and leave no unresolved merge field.
 *
 * The run log (evals/runs/<timestamp>.json, gitignored) keeps each question with the following:
 * the route, the calls and their arguments, row counts, the answer *template* (merge fields, not
 * values), timings and failed checks. It never stores rows or the merged answer.
 */

import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { parseArgs } from 'node:util';

type Route = 'database' | 'documents' | 'general' | 'clarify';
type Value = string | number | boolean | null;

interface GoldenQuestion {
  id: string;
  question: string;
  route?: Route;
  tools?: string[];
  anyTools?: string[];
  noTools?: boolean;
  arguments?: Record<string, Record<string, Value>>;
  rows?: boolean;
  note?: string;
}

interface StepEvent {
  type: string;
  step?: string;
  key?: string;
  durationMs?: number;
  data?: Record<string, unknown>;
  error?: string;
  reason?: string;
}

interface AskResponse {
  answerTemplate?: string | null;
  answer?: string;
  merge?: { unresolved?: unknown[] } | null;
  events?: StepEvent[];
  error?: string;
}

interface CallSummary {
  tool: string;
  arguments: Record<string, unknown>;
  rowCount: number | null;
  error: string | null;
}

interface QuestionResult {
  id: string;
  question: string;
  passed: boolean;
  failures: string[];
  route: Route | null;
  calls: CallSummary[];
  answerTemplate: string | null;
  answerCharacters: number;
  durationMs: number;
  stepMs: Record<string, number>;
}

async function main(): Promise<void> {
  const { values } = parseArgs({
    options: {
      url: { type: 'string', default: process.env.EVAL_URL ?? 'http://127.0.0.1:8787' },
      file: { type: 'string', default: 'evals/golden.json' },
      only: { type: 'string' },
      label: { type: 'string' },
    },
  });
  const base = values.url.replace(/\/+$/, '');
  const golden = parseGolden(JSON.parse(await readFile(values.file, 'utf8')));
  const only = values.only ? new Set(values.only.split(',').map((s) => s.trim())) : null;
  const questions = only ? golden.filter((q) => only.has(q.id)) : golden;
  if (questions.length === 0) throw new Error('No questions to run.');

  const health = await getJson(`${base}/health`);
  const models = typeof health.models === 'string' ? health.models : null;
  console.log(`Agent at ${base}: ${models ?? 'models not reported'}\n`);

  const results: QuestionResult[] = [];
  for (const q of questions) {
    // One at a time: the timings are part of the result, and the agent is a single test instance.
    // oxlint-disable-next-line no-await-in-loop
    const result = await runQuestion(base, q);
    results.push(result);
    const mark = result.passed ? 'PASS' : 'FAIL';
    const tools = result.calls.map((c) => c.tool).join(', ') || '-';
    console.log(
      `${mark}  ${q.id}  (${(result.durationMs / 1000).toFixed(1)}s; route ${result.route ?? '?'}; ${tools})`,
    );
    for (const failure of result.failures) console.log(`        ${failure}`);
  }

  const passed = results.filter((r) => r.passed).length;
  const started = new Date();
  const log = {
    at: started.toISOString(),
    label: values.label ?? null,
    url: base,
    models,
    goldenFile: values.file,
    passed,
    total: results.length,
    results,
  };
  await mkdir('evals/runs', { recursive: true });
  const path = `evals/runs/${started.toISOString().replace(/[:.]/g, '-')}.json`;
  await writeFile(path, `${JSON.stringify(log, null, 2)}\n`);
  console.log(`\n${passed}/${results.length} passed. Log: ${path}`);
  if (passed < results.length) process.exitCode = 1;
}

async function runQuestion(base: string, q: GoldenQuestion): Promise<QuestionResult> {
  const started = Date.now();
  const failures: string[] = [];
  let body: AskResponse = {};
  try {
    const response = await fetch(`${base}/ask`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(process.env.API_TOKEN ? { Authorization: `Bearer ${process.env.API_TOKEN}` } : {}),
      },
      body: JSON.stringify({ question: q.question }),
      signal: AbortSignal.timeout(180_000),
    });
    body = (await response.json()) as AskResponse;
    if (!response.ok) failures.push(`HTTP ${response.status}: ${body.error ?? 'no error message'}`);
  } catch (error) {
    failures.push(`Request failed: ${error instanceof Error ? error.message : String(error)}`);
  }
  const durationMs = Date.now() - started;

  const events = body.events ?? [];
  const route = routeOf(events);
  const calls = callsOf(events);
  const stepMs: Record<string, number> = {};
  for (const e of events) {
    if (e.type === 'step.completed' && e.step) {
      stepMs[e.step] = Math.max(stepMs[e.step] ?? 0, e.durationMs ?? 0);
    }
  }
  for (const e of events) {
    if (e.type === 'step.failed') failures.push(`Step ${e.step ?? '?'} failed: ${e.error ?? ''}`);
  }

  if (q.route && route !== q.route) failures.push(`Route: expected ${q.route}, got ${route ?? 'none'}.`);
  const called = new Set(calls.map((c) => c.tool));
  for (const tool of q.tools ?? []) if (!called.has(tool)) failures.push(`Tool ${tool} wasn't called.`);
  if (q.anyTools && !q.anyTools.some((t) => called.has(t))) {
    failures.push(`None of ${q.anyTools.join(', ')} was called.`);
  }
  if (q.noTools && calls.length > 0) failures.push(`Expected no tool calls, got ${[...called].join(', ')}.`);
  for (const [tool, expected] of Object.entries(q.arguments ?? {})) {
    const matching = calls.filter((c) => c.tool === tool);
    if (matching.length === 0) continue; // already reported as not called when listed in tools
    const ok = matching.some((c) => Object.entries(expected).every(([k, v]) => sameValue(c.arguments[k], v)));
    if (!ok) {
      failures.push(
        `${tool} arguments: expected ${JSON.stringify(expected)}, got ${matching.map((c) => JSON.stringify(c.arguments)).join(' / ')}.`,
      );
    }
  }
  if (q.rows && !calls.some((c) => (c.rowCount ?? 0) > 0)) failures.push('No call returned rows.');
  const unresolved = body.merge?.unresolved?.length ?? 0;
  if (unresolved > 0) failures.push(`${unresolved} merge field(s) left unresolved.`);
  if (!body.error && !body.answer?.trim()) failures.push('Empty answer.');

  return {
    id: q.id,
    question: q.question,
    passed: failures.length === 0,
    failures,
    route,
    calls,
    answerTemplate: body.answerTemplate ?? null,
    answerCharacters: body.answer?.length ?? 0,
    durationMs,
    stepMs,
  };
}

function routeOf(events: StepEvent[]): Route | null {
  const step = events.find((e) => e.type === 'step.completed' && e.step === 'route');
  if (!step?.data) return null;
  if (step.data.clarify === true) return 'clarify';
  if (step.data.useDatabase === true) return 'database';
  if (step.data.useDocuments === true) return 'documents';
  return 'general';
}

function callsOf(events: StepEvent[]): CallSummary[] {
  const plan = events.find((e) => e.type === 'step.completed' && e.step === 'plan_tool_calls');
  const planned = Array.isArray(plan?.data?.calls) ? (plan.data.calls as Array<Record<string, unknown>>) : [];
  return planned.map((p) => {
    const id = String(p.id);
    const done = events.find((e) => e.type === 'step.completed' && e.step === 'run_tool' && e.data?.id === id);
    const failed = events.find((e) => e.type === 'step.failed' && e.key === `run_tool:${id}`);
    return {
      tool: String(p.tool),
      arguments: (p.arguments as Record<string, unknown>) ?? {},
      rowCount: typeof done?.data?.rowCount === 'number' ? done.data.rowCount : null,
      error: failed?.error ?? null,
    };
  });
}

function sameValue(actual: unknown, expected: Value): boolean {
  if (typeof expected === 'string' && typeof actual === 'string')
    return actual.toLowerCase() === expected.toLowerCase();
  return actual === expected;
}

function parseGolden(raw: unknown): GoldenQuestion[] {
  const list = Array.isArray(raw) ? raw : (raw as { questions?: unknown }).questions;
  if (!Array.isArray(list)) throw new Error('The golden file must be an array, or an object with "questions".');
  const ids = new Set<string>();
  return list.map((item, index) => {
    const q = item as GoldenQuestion;
    if (typeof q.id !== 'string' || typeof q.question !== 'string') {
      throw new Error(`Question ${index} needs a string "id" and "question".`);
    }
    if (ids.has(q.id)) throw new Error(`Duplicate question id "${q.id}".`);
    ids.add(q.id);
    return q;
  });
}

async function getJson(url: string): Promise<Record<string, unknown>> {
  const response = await fetch(url, { signal: AbortSignal.timeout(10_000) });
  if (!response.ok) throw new Error(`${url} returned HTTP ${response.status}.`);
  return (await response.json()) as Record<string, unknown>;
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
