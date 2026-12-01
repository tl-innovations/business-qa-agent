/** The web UI's pure logic: SSE parsing, the run reducer, CSV export and table sorting. */

import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import type { AgentEvent } from '../src/events.ts';
import { csvFileName, toCsv } from '../web/src/lib/csv.ts';
import { compareSortable, formatDuration, formatPercent, sortableValue, timeAgo } from '../web/src/lib/format.ts';
import { applyEvent, endRun, isActive, newRun } from '../web/src/lib/run.ts';
import { parseBlock, readSse } from '../web/src/lib/sse.ts';

function streamOf(chunks: string[]): ReadableStream<Uint8Array> {
  const encoder = new TextEncoder();
  return new ReadableStream({
    start(controller) {
      for (const chunk of chunks) controller.enqueue(encoder.encode(chunk));
      controller.close();
    },
  });
}

async function collect(chunks: string[]): Promise<unknown[]> {
  const out: unknown[] = [];
  for await (const event of readSse(streamOf(chunks))) out.push(event);
  return out;
}

describe('readSse', () => {
  it('parses events split across chunks, skipping heartbeat comments', async () => {
    const events = await collect([
      'event: run.started\ndata: {"type":"run.st',
      'arted","runId":"r1"}\n\n: keep-alive\n\n',
      'event: answer.delta\r\ndata: {"type":"answer.delta","text":"é"}\r\n\r\n',
    ]);
    assert.deepEqual(events, [
      { type: 'run.started', runId: 'r1' },
      { type: 'answer.delta', text: 'é' },
    ]);
  });

  it('decodes multi-byte characters split between chunks', async () => {
    const bytes = new TextEncoder().encode('data: {"text":"€"}\n\n');
    const stream = new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(bytes.slice(0, 15));
        controller.enqueue(bytes.slice(15));
        controller.close();
      },
    });
    const out: unknown[] = [];
    for await (const event of readSse(stream)) out.push(event);
    assert.deepEqual(out, [{ text: '€' }]);
  });

  it('keeps a final event that has no trailing blank line', async () => {
    assert.deepEqual(await collect(['data: {"a":1}']), [{ a: 1 }]);
  });

  it('ignores comments, empty blocks and unparseable data', () => {
    assert.equal(parseBlock(': keep-alive'), undefined);
    assert.equal(parseBlock(''), undefined);
    assert.equal(parseBlock('data: {nope'), undefined);
    assert.deepEqual(parseBlock('data: [1,\ndata: 2]'), [1, 2]);
  });
});

describe('run reducer', () => {
  const at = '2026-12-01T12:00:00.000Z';
  const events: AgentEvent[] = [
    { type: 'run.started', runId: 'srv-1', question: 'q', at },
    { type: 'step.started', runId: 'srv-1', step: 'route', key: 'route', label: 'Routing', at },
    {
      type: 'step.completed',
      runId: 'srv-1',
      step: 'route',
      key: 'route',
      label: 'Routing',
      durationMs: 12,
      data: { purpose: 'business_data' },
      at,
    },
    { type: 'step.skipped', runId: 'srv-1', step: 'search_documents', key: 'search_documents', reason: 'No', at },
    { type: 'step.started', runId: 'srv-1', step: 'run_tool', key: 'run_tool:a', label: 'Running a', at },
    { type: 'step.started', runId: 'srv-1', step: 'run_tool', key: 'run_tool:b', label: 'Running b', at },
    {
      type: 'step.failed',
      runId: 'srv-1',
      step: 'run_tool',
      key: 'run_tool:b',
      error: 'timeout',
      durationMs: 5,
      at,
    },
    { type: 'answer.delta', runId: 'srv-1', text: 'Hello ' },
    { type: 'answer.delta', runId: 'srv-1', text: 'world' },
  ];

  it('folds events into steps, keyed so repeated steps stay separate', () => {
    const run = events.reduce(applyEvent, newRun('c1', 'q', at));
    assert.equal(run.status, 'running');
    assert.equal(run.serverRunId, 'srv-1');
    assert.deepEqual(
      run.steps.map((s) => [s.key, s.status]),
      [
        ['route', 'completed'],
        ['search_documents', 'skipped'],
        ['run_tool:a', 'running'],
        ['run_tool:b', 'failed'],
      ],
    );
    assert.deepEqual(run.steps[0]?.data, { purpose: 'business_data' });
    assert.equal(run.steps[1]?.label, 'Searching documents');
    assert.equal(run.steps[1]?.reason, 'No');
    assert.equal(run.steps[3]?.label, 'Running b');
    assert.equal(run.steps[3]?.error, 'timeout');
    assert.equal(run.answer, 'Hello world');
    assert.equal(run.deltaCount, 2);
    assert.equal(run.events.length, 7, 'answer deltas are counted, not stored');
  });

  it('replaces the streamed text with the final answer', () => {
    const done = applyEvent(events.reduce(applyEvent, newRun('c1', 'q', at)), {
      type: 'run.completed',
      runId: 'srv-1',
      answer: 'Hello, world.',
      answerTemplate: 'Hello, {{x.y}}.',
      citations: [],
      data: [],
      merge: null,
      durationMs: 40,
      at,
    });
    assert.equal(done.status, 'completed');
    assert.equal(isActive(done), false);
    assert.equal(done.answer, 'Hello, world.');
    assert.equal(done.result?.answerTemplate, 'Hello, {{x.y}}.');
    assert.equal(done.durationMs, 40);
  });

  it('marks steps still running as stopped when the run fails or is canceled', () => {
    const partial = events.slice(0, 5).reduce(applyEvent, newRun('c1', 'q', at));
    const failed = applyEvent(partial, { type: 'run.failed', runId: 'srv-1', error: 'boom', durationMs: 9, at });
    assert.equal(failed.status, 'failed');
    assert.equal(failed.error, 'boom');
    assert.equal(failed.steps.find((s) => s.key === 'run_tool:a')?.status, 'failed');

    const canceled = endRun(partial, 'canceled', null, Date.parse(at) + 1_500);
    assert.equal(canceled.status, 'canceled');
    assert.equal(canceled.durationMs, 1_500);
    assert.equal(canceled.steps.find((s) => s.key === 'run_tool:a')?.error, 'Stopped.');
    assert.equal(endRun(failed, 'canceled', null, 0), failed, 'a finished run is left alone');
  });
});

describe('CSV export', () => {
  const fields = [
    { name: 'rep', description: '', label: 'Sales rep' },
    { name: 'note', description: '' },
    { name: 'value', description: '', format: 'currency' as const },
  ];

  it('quotes, escapes and uses labels, with raw values', () => {
    const csv = toCsv(fields, [
      { rep: 'Lee, Ana', note: 'said "hi"\nthen left', value: '1200.50' },
      { rep: null, note: undefined, value: -5 },
    ]);
    assert.equal(csv, 'Sales rep,note,value\r\n"Lee, Ana","said ""hi""\nthen left",1200.50\r\n,,-5\r\n');
  });

  it('neutralizes spreadsheet formulas but not negative numbers', () => {
    const csv = toCsv(fields, [{ rep: '=HYPERLINK("x")', note: '+1 call', value: '-12.5' }]);
    assert.equal(csv.split('\r\n')[1], `"'=HYPERLINK(""x"")",'+1 call,-12.5`);
  });

  it('makes safe file names', () => {
    assert.equal(csvFileName('open_pipeline_by_rep'), 'open_pipeline_by_rep.csv');
    assert.equal(csvFileName('../x y'), '_x_y.csv');
  });
});

describe('table values', () => {
  it('sorts numeric strings as numbers and empty cells last', () => {
    const values = ['100', '9.5', null, '25'].map((v) => sortableValue(v, 'currency'));
    assert.deepEqual(values.toSorted(compareSortable), [9.5, 25, 100, undefined]);
    assert.deepEqual(['b10', 'B2', 'a'].toSorted(compareSortable), ['a', 'B2', 'b10']);
    assert.equal(sortableValue('t', 'boolean'), 1);
    assert.equal(sortableValue({ a: 1 }, 'text'), '{"a":1}');
  });

  it('formats durations, percentages and ages', () => {
    assert.equal(formatDuration(850), '850 ms');
    assert.equal(formatDuration(2_340), '2.3 s');
    assert.equal(formatDuration(125_000), '2 min 5 s');
    assert.equal(formatDuration(null), '');
    assert.equal(formatPercent(0.876), '88%');
    assert.equal(formatPercent(undefined), '–');
    const now = Date.parse('2026-12-01T12:00:00Z');
    assert.equal(timeAgo('2026-12-01T11:59:50Z', now), 'just now');
    assert.equal(timeAgo('2026-12-01T11:30:00Z', now), '30 min ago');
    assert.equal(timeAgo('2026-11-30T12:00:00Z', now), 'yesterday');
  });
});
