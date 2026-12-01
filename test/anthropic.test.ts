import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { loadConfig } from '../src/config.ts';
import { AnthropicClient, toClaudeTool, type AnthropicOptions } from '../src/llm/anthropic.ts';
import { createLlmClient } from '../src/llm/providers.ts';
import { ModelRefusalError, type FunctionToolDef } from '../src/llm/types.ts';
import { jsonBody, streamingResponse, urlOf } from './helpers.ts';

type Captured = { url: string; init: RequestInit };

function client(respond: (captured: Captured, index: number) => Response, options: Partial<AnthropicOptions> = {}) {
  const calls: Captured[] = [];
  const c = new AnthropicClient({
    apiKey: 'sk-ant-test',
    baseUrl: 'https://anthropic.example.test',
    model: 'claude-opus-5-5',
    effort: 'medium',
    fallbacks: true,
    timeoutMs: 5_000,
    ...options,
    fetch: async (url, init) => {
      const captured = { url: urlOf(url), init: init ?? {} };
      calls.push(captured);
      return respond(captured, calls.length - 1);
    },
  });
  return { c, calls };
}

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

function message(content: unknown[], stop_reason = 'end_turn', stop_details: unknown = null) {
  return {
    id: 'msg_1',
    type: 'message',
    role: 'assistant',
    model: 'claude-opus-5-5',
    content,
    stop_reason,
    stop_sequence: null,
    stop_details,
    usage: { input_tokens: 10, output_tokens: 5 },
  };
}

const header = (init: RequestInit, name: string) => new Headers(init.headers).get(name);

const revenueTool: FunctionToolDef = {
  type: 'function',
  name: 'revenue_by_month',
  description: 'Completed revenue per month.',
  parameters: {
    type: 'object',
    additionalProperties: false,
    properties: {
      start_date: { type: 'string', description: 'First day. Format YYYY-MM-DD.' },
      service_line: { type: ['string', 'null'], enum: ['hvac', 'plumbing', null], description: 'Optional.' },
      limit: { type: ['integer', 'null'], description: 'Optional.' },
    },
    required: ['start_date', 'service_line', 'limit'],
  },
  strict: true,
};

describe('Claude tool schema', () => {
  it('turns nullable type arrays into anyOf and keeps required and additionalProperties', () => {
    const tool = toClaudeTool(revenueTool);
    assert.equal(tool.strict, true);
    const schema = tool.input_schema as Record<string, unknown> & { properties: Record<string, unknown> };
    assert.equal(schema.additionalProperties, false);
    assert.deepEqual(schema.required, ['start_date', 'service_line', 'limit']);
    assert.deepEqual(schema.properties.start_date, revenueTool.parameters.properties!['start_date' as never]);
    assert.deepEqual(schema.properties.service_line, {
      description: 'Optional.',
      anyOf: [{ enum: ['hvac', 'plumbing'], type: 'string' }, { type: 'null' }],
    });
    assert.deepEqual(schema.properties.limit, {
      description: 'Optional.',
      anyOf: [{ type: 'integer' }, { type: 'null' }],
    });
  });
});

describe('Claude — tool planning', () => {
  it('sends adaptive thinking, effort, strict tools with tool_choice auto and the fallback beta', async () => {
    const { c, calls } = client(() =>
      json(
        message(
          [
            { type: 'thinking', thinking: '', signature: 'sig' },
            {
              type: 'tool_use',
              id: 'toolu_1',
              name: 'revenue_by_month',
              input: { start_date: '2026-01-01', service_line: null, limit: null },
            },
          ],
          'tool_use',
        ),
      ),
    );
    const result = await c.callTools({
      instructions: 'Pick tools.',
      input: 'Revenue this year?',
      tools: [revenueTool],
    });

    assert.deepEqual(result, [
      {
        callId: 'toolu_1',
        name: 'revenue_by_month',
        arguments: '{"start_date":"2026-01-01","service_line":null,"limit":null}',
      },
    ]);
    assert.equal(calls.length, 1);
    assert.match(calls[0]!.url, /^https:\/\/anthropic\.example\.test\/v1\/messages/);
    assert.equal(header(calls[0]!.init, 'authorization'), 'Bearer sk-ant-test');
    assert.match(header(calls[0]!.init, 'anthropic-beta') ?? '', /server-side-fallback-2026-07-01/);
    const sent = jsonBody(calls[0]!.init);
    assert.equal(sent.model, 'claude-opus-5-5');
    assert.deepEqual(sent.thinking, { type: 'adaptive' });
    assert.deepEqual(sent.output_config, { effort: 'medium' });
    assert.equal(sent.fallbacks, 'default');
    assert.deepEqual(sent.tool_choice, { type: 'auto' });
    assert.equal(sent.tools[0].strict, true);
    assert.match(sent.system, /^Pick tools\.\n/);
    assert.deepEqual(sent.messages, [{ role: 'user', content: 'Revenue this year?' }]);
    assert.equal(sent.betas, undefined, 'betas travel as a header, not in the body');
  });

  it('asks once more, keeping the first reply, when Claude answers without a tool call', async () => {
    const { c, calls } = client((_, index) =>
      index === 0
        ? json(message([{ type: 'text', text: 'Revenue was strong.' }]))
        : json(message([{ type: 'tool_use', id: 'toolu_2', name: 'revenue_by_month', input: {} }], 'tool_use')),
    );
    const result = await c.callTools({ instructions: 'x', input: 'Revenue?', tools: [revenueTool] });
    assert.equal(result.length, 1);
    assert.equal(calls.length, 2);
    const second = jsonBody(calls[1]!.init);
    assert.equal(second.messages.length, 3);
    assert.deepEqual(second.messages[1], {
      role: 'assistant',
      content: [{ type: 'text', text: 'Revenue was strong.' }],
    });
    assert.match(second.messages[2].content, /Call one or more of the provided tools now/);
  });

  it('sends no fallback to models without one, or when fallbacks are off', async () => {
    for (const options of [{ model: 'claude-haiku-5-5' }, { fallbacks: false }]) {
      const { c, calls } = client(
        () => json(message([{ type: 'tool_use', id: 't', name: 'revenue_by_month', input: {} }], 'tool_use')),
        options,
      );
      // Sequential so each client's captured calls are checked on their own.
      // oxlint-disable-next-line no-await-in-loop
      await c.callTools({ instructions: 'x', input: 'y', tools: [revenueTool] });
      assert.equal(jsonBody(calls[0]!.init).fallbacks, undefined);
      assert.equal(header(calls[0]!.init, 'anthropic-beta'), null);
    }
  });

  it('raises refusals, cut-offs and API errors', async () => {
    const refused = client(() =>
      json(message([], 'refusal', { type: 'refusal', category: 'cyber', explanation: 'Declined by policy.' })),
    );
    await assert.rejects(
      refused.c.callTools({ instructions: 'x', input: 'y', tools: [revenueTool] }),
      (error: Error) => error instanceof ModelRefusalError && error.message === 'Declined by policy.',
    );

    const cut = client(() => json(message([{ type: 'tool_use', id: 't', name: 'x', input: {} }], 'max_tokens')));
    await assert.rejects(cut.c.callTools({ instructions: 'x', input: 'y', tools: [revenueTool] }), /cut off/);

    const denied = client(() =>
      json({ type: 'error', error: { type: 'authentication_error', message: 'invalid x-api-key' } }, 401),
    );
    await assert.rejects(
      denied.c.callTools({ instructions: 'x', input: 'y', tools: [revenueTool] }),
      /Anthropic API 401.*invalid x-api-key/,
    );
  });
});

const sse = (events: Array<Record<string, unknown>>) =>
  events.map((event) => `event: ${String(event.type)}\ndata: ${JSON.stringify(event)}\n\n`);

function streamEvents(texts: string[], stop_reason = 'end_turn', stop_details: unknown = null) {
  return sse([
    { type: 'message_start', message: message([], null as unknown as string) },
    { type: 'content_block_start', index: 0, content_block: { type: 'thinking', thinking: '', signature: '' } },
    { type: 'content_block_delta', index: 0, delta: { type: 'signature_delta', signature: 'sig' } },
    { type: 'content_block_stop', index: 0 },
    { type: 'content_block_start', index: 1, content_block: { type: 'text', text: '' } },
    ...texts.map((text) => ({ type: 'content_block_delta', index: 1, delta: { type: 'text_delta', text } })),
    { type: 'content_block_stop', index: 1 },
    { type: 'message_delta', delta: { stop_reason, stop_sequence: null, stop_details }, usage: { output_tokens: 9 } },
    { type: 'message_stop' },
  ]);
}

describe('Claude — streaming answers', () => {
  it('emits text deltas (not thinking) and resolves with the full text', async () => {
    const { c, calls } = client(() => streamingResponse(streamEvents(['Revenue was ', '{{revenue.total}}', '.'])));
    const deltas: string[] = [];
    const text = await c.streamText({
      instructions: 'Write the answer.',
      input: 'Question: revenue?',
      onDelta: (d) => deltas.push(d),
    });
    assert.deepEqual(deltas, ['Revenue was ', '{{revenue.total}}', '.']);
    assert.equal(text, 'Revenue was {{revenue.total}}.');
    const sent = jsonBody(calls[0]!.init);
    assert.equal(sent.stream, true);
    assert.equal(sent.system, 'Write the answer.');
    assert.deepEqual(sent.messages, [{ role: 'user', content: 'Question: revenue?' }]);
    assert.equal(sent.max_tokens, 64_000);
  });

  it('fails when the whole chain refuses', async () => {
    const { c } = client(() =>
      streamingResponse(streamEvents(['Partial'], 'refusal', { type: 'refusal', category: null, explanation: null })),
    );
    await assert.rejects(c.streamText({ instructions: 'x', input: 'y', onDelta: () => {} }), ModelRefusalError);
  });
});

describe('provider wiring', () => {
  it('keeps routing on the Decisions API and sends each step to its configured provider', async () => {
    const config = loadConfig({
      OPENAI_API_KEY: 'sk-x',
      ANTHROPIC_API_KEY: 'sk-ant-x',
      ANTHROPIC_BASE_URL: 'https://anthropic.example.test',
      OPENAI_BASE_URL: 'https://openai.example.test/v1',
      PLANNER_PROVIDER: 'anthropic',
      ANSWER_MODEL: 'gpt-answer',
    });
    const urls: string[] = [];
    const bodies: Array<Record<string, unknown>> = [];
    const llm = createLlmClient(config, async (url, init) => {
      urls.push(urlOf(url));
      bodies.push(jsonBody(init ?? {}));
      if (urlOf(url).includes('/decisions')) return json({ answers: [] });
      if (urlOf(url).includes('anthropic')) {
        return json(message([{ type: 'tool_use', id: 't', name: 'revenue_by_month', input: {} }], 'tool_use'));
      }
      return streamingResponse([
        'data: {"type":"response.output_text.delta","delta":"ok"}\n\n',
        'data: {"type":"response.completed"}\n\n',
      ]);
    });

    await llm.decide('q', []);
    await llm.callTools({ instructions: 'x', input: 'q', tools: [revenueTool] });
    await llm.streamText({ instructions: 'x', input: 'q', onDelta: () => {} });

    assert.equal(urls[0], 'https://openai.example.test/v1/decisions');
    assert.equal(bodies[0]!.model, 'gpt-6-luna');
    assert.match(urls[1]!, /^https:\/\/anthropic\.example\.test\/v1\/messages/);
    assert.equal(bodies[1]!.model, 'claude-opus-5-5');
    assert.equal(urls[2], 'https://openai.example.test/v1/responses');
    assert.equal(bodies[2]!.model, 'gpt-answer');
  });
});
