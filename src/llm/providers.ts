/**
 * Builds the agent's model client from the config: routing on OpenAI's Decisions API, and tool
 * planning and answer writing each on OpenAI (Responses API) or Claude (Messages API).
 */

import type { Config, ModelRole } from '../config.ts';
import { AnthropicClient } from './anthropic.ts';
import { OpenAiClient } from './openai.ts';
import type { LlmClient, TextWriter, ToolPlanner } from './types.ts';

export function createLlmClient(config: Config, fetchImpl?: typeof fetch): LlmClient {
  const withFetch = fetchImpl ? { fetch: fetchImpl } : {};
  const openai = (model: string) => new OpenAiClient({ ...config.openai, model, ...withFetch });
  const forRole = (role: ModelRole): ToolPlanner & TextWriter => {
    if (role.provider === 'openai') return openai(role.model);
    if (!config.anthropic) throw new Error('ANTHROPIC_API_KEY is required when a step uses Claude.');
    return new AnthropicClient({ ...config.anthropic, model: role.model, effort: role.effort, ...withFetch });
  };

  const decider = openai(config.openai.model);
  const planner = forRole(config.planner);
  const writer = forRole(config.writer);
  return {
    decide: (input, questions, signal) => decider.decide(input, questions, signal),
    callTools: (request) => planner.callTools(request),
    streamText: (request) => writer.streamText(request),
  };
}

/** One line for the startup log, e.g. "routing openai gpt-6-luna · planner anthropic claude-opus-5-5 (medium) · ...". */
export function describeModels(config: Config): string {
  return `routing openai ${config.openai.decisionModel} · planner ${describeRole(config.planner)} · answers ${describeRole(config.writer)}`;
}

function describeRole(role: ModelRole): string {
  return `${role.provider} ${role.model}${role.provider === 'anthropic' ? ` (effort ${role.effort})` : ''}`;
}
