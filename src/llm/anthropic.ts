/**
 * Claude (Anthropic Messages API) for the two generative steps: planning tool calls and writing the
 * answer. Routing and tool selection stay on OpenAI's Decisions API, which has no Claude equivalent.
 *
 * - Official SDK (`@anthropic-ai/sdk`), adaptive thinking, effort set per step.
 * - Requests go through `client.beta.messages` only for server-side refusal fallbacks
 *   (`server-side-fallback-2026-07-01`, `fallbacks: "default"`): if a safety classifier declines,
 *   the API retries on a fallback model inside the same call. Models without it are sent no beta.
 * - Current Claude models reject forced tool use (`tool_choice` "any"/"tool"), so planning uses
 *   "auto", says in the system prompt that only tool calls count, and asks once more if none came.
 * - Same privacy rule as the OpenAI client: the agent only ever passes the question, tool
 *   definitions and result descriptions here. Row values never reach this module.
 */

import Anthropic, { APIError, APIUserAbortError } from '@anthropic-ai/sdk';
import type { ClaudeEffort } from '../config.ts';
import {
  ModelRefusalError,
  type FunctionCall,
  type FunctionToolDef,
  type TextStreamRequest,
  type TextWriter,
  type ToolCallRequest,
  type ToolPlanner,
} from './types.ts';

export interface AnthropicOptions {
  apiKey: string;
  baseUrl: string;
  model: string;
  effort: ClaudeEffort;
  /** Use server-side refusal fallbacks on models that support them. */
  fallbacks: boolean;
  timeoutMs: number;
  fetch?: typeof fetch;
}

type CreateParams = Anthropic.Beta.Messages.MessageCreateParamsNonStreaming;
type ClaudeMessage = Anthropic.Beta.Messages.BetaMessage;
type ClaudeTool = Anthropic.Beta.Messages.BetaTool;

/** Models that accept `fallbacks: "default"`. Claude Haiku and older models have no server-side fallback. */
export const FALLBACK_MODELS: ReadonlySet<string> = new Set([
  'claude-fable-5-2',
  'claude-fable-5-1',
  'claude-fable-5',
  'claude-opus-5-5',
  'claude-opus-5',
  'claude-sonnet-5-5',
]);
const FALLBACK_BETA = 'server-side-fallback-2026-07-01';

const PLAN_MAX_TOKENS = 16_000;
const ANSWER_MAX_TOKENS = 64_000;

const CALL_TOOLS_ONLY =
  'Respond only by calling one or more of the provided tools. A reply without a tool call is discarded.';
const CALL_TOOLS_NOW = 'You replied without calling a tool. Call one or more of the provided tools now.';

export class AnthropicClient implements ToolPlanner, TextWriter {
  private readonly client: Anthropic;
  private readonly options: AnthropicOptions;

  constructor(options: AnthropicOptions) {
    this.options = options;
    this.client = new Anthropic({
      apiKey: options.apiKey,
      baseURL: options.baseUrl,
      timeout: options.timeoutMs,
      ...(options.fetch ? { fetch: options.fetch } : {}),
    });
  }

  async callTools(request: ToolCallRequest): Promise<FunctionCall[]> {
    const params: CreateParams = {
      ...this.common(),
      max_tokens: PLAN_MAX_TOKENS,
      system: `${request.instructions}\n${CALL_TOOLS_ONLY}`,
      messages: [{ role: 'user', content: request.input }],
      tools: request.tools.map(toClaudeTool),
      tool_choice: { type: 'auto' },
    };
    const first = await this.create(params, request.signal);
    const calls = functionCalls(first);
    if (calls.length > 0) return calls;

    // `auto` doesn't guarantee a call: ask once more, keeping the first reply unchanged in the history.
    const second = await this.create(
      {
        ...params,
        messages: [
          ...params.messages,
          { role: 'assistant', content: first.content },
          { role: 'user', content: CALL_TOOLS_NOW },
        ],
      },
      request.signal,
    );
    return functionCalls(second);
  }

  async streamText(request: TextStreamRequest): Promise<string> {
    let full = '';
    const message = await this.guard(async () => {
      const stream = this.client.beta.messages.stream(
        {
          ...this.common(),
          max_tokens: ANSWER_MAX_TOKENS,
          system: request.instructions,
          messages: [{ role: 'user', content: request.input }],
        },
        requestOptions(request.signal),
      );
      stream.on('text', (delta) => {
        full += delta;
        request.onDelta(delta);
      });
      return stream.finalMessage();
    });
    checkStop(message);
    return full;
  }

  private common() {
    const fallbacks = this.options.fallbacks && FALLBACK_MODELS.has(this.options.model);
    return {
      model: this.options.model,
      thinking: { type: 'adaptive' as const },
      output_config: { effort: this.options.effort },
      ...(fallbacks ? { betas: [FALLBACK_BETA], fallbacks: 'default' as const } : {}),
    };
  }

  private async create(params: CreateParams, signal?: AbortSignal): Promise<ClaudeMessage> {
    const message = await this.guard(() => this.client.beta.messages.create(params, requestOptions(signal)));
    checkStop(message);
    return message;
  }

  /** Give API errors the same "Provider API …" shape as the OpenAI client. Aborts pass through unchanged. */
  private async guard<T>(run: () => Promise<T>): Promise<T> {
    try {
      return await run();
    } catch (error) {
      if (error instanceof APIUserAbortError) throw error;
      if (error instanceof APIError) {
        throw new Error(`Anthropic API ${error.message}`, { cause: error });
      }
      throw error;
    }
  }
}

function requestOptions(signal?: AbortSignal): { signal: AbortSignal } | undefined {
  return signal ? { signal } : undefined;
}

/** Check stop_reason before reading content: a refusal or a cut-off reply must not be used. */
export function checkStop(message: ClaudeMessage): void {
  switch (message.stop_reason) {
    case 'refusal':
      throw new ModelRefusalError(message.stop_details?.explanation ?? 'Claude declined to answer this request.');
    case 'max_tokens':
    case 'model_context_window_exceeded':
      throw new Error(`Claude's output was cut off (${message.stop_reason}).`);
    default:
  }
}

/** tool_use blocks as function calls. Arguments become a JSON string, like the OpenAI client returns. */
export function functionCalls(message: ClaudeMessage): FunctionCall[] {
  const calls: FunctionCall[] = [];
  for (const block of message.content) {
    if (block.type === 'tool_use') {
      calls.push({ callId: block.id, name: block.name, arguments: JSON.stringify(block.input ?? {}) });
    }
  }
  return calls;
}

/**
 * The shared function definition as a strict Claude tool. Optional parameters arrive as
 * `{"type": [T, "null"]}` (OpenAI's strict-mode form); Claude's strict mode documents `anyOf`
 * for nullable values, so those become `anyOf: [{type: T}, {type: "null"}]`.
 */
export function toClaudeTool(def: FunctionToolDef): ClaudeTool {
  const properties = def.parameters.properties;
  const converted: Record<string, unknown> = {};
  if (properties && typeof properties === 'object') {
    for (const [name, schema] of Object.entries(properties)) converted[name] = nullableAsAnyOf(schema);
  }
  return {
    name: def.name,
    description: def.description,
    input_schema: { ...def.parameters, type: 'object', properties: converted },
    strict: true,
  };
}

function nullableAsAnyOf(schema: unknown): unknown {
  if (!schema || typeof schema !== 'object') return schema;
  const source = schema as Record<string, unknown>;
  const types = source.type;
  if (!Array.isArray(types) || !types.includes('null')) return schema;
  const others = types.filter((t) => t !== 'null');
  if (others.length !== 1) return schema;

  const branch: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(source)) {
    if (key === 'type' || key === 'description') continue;
    branch[key] = key === 'enum' && Array.isArray(value) ? value.filter((v) => v !== null) : value;
  }
  branch.type = others[0];
  return {
    ...(source.description === undefined ? {} : { description: source.description }),
    anyOf: [branch, { type: 'null' }],
  };
}
