/**
 * The model calls the agent needs. Routing and tool selection always use OpenAI's Decisions API;
 * tool planning and answer writing can each run on OpenAI or Claude (see src/llm/providers.ts).
 * Tests use a fake.
 */

export type DecisionQuestion =
  | { type: 'predicate'; name: string; instructions: string }
  | {
      type: 'choice';
      name: string;
      instructions: string;
      choices: Array<{ value: string; description: string }>;
    };

export type DecisionAnswer =
  | { type: 'predicate'; name: string; probability: number }
  | {
      type: 'choice';
      name: string;
      choice: string;
      probabilities: Array<{ value: string; probability: number }>;
      confidence: number;
    }
  | { type: 'refusal'; name: string | null };

export interface TextStreamRequest {
  instructions: string;
  input: string;
  onDelta: (text: string) => void;
  signal?: AbortSignal;
}

export interface FunctionToolDef {
  type: 'function';
  name: string;
  description: string;
  parameters: Record<string, unknown>;
  strict: true;
}

export interface ToolCallRequest {
  instructions: string;
  input: string;
  tools: FunctionToolDef[];
  signal?: AbortSignal;
}

export interface FunctionCall {
  callId: string;
  name: string;
  /** JSON-encoded arguments, exactly as the model sent them. */
  arguments: string;
}

export interface Decider {
  /** OpenAI Decisions API: typed answers (probabilities and choices), no generated text. */
  decide(input: string, questions: DecisionQuestion[], signal?: AbortSignal): Promise<DecisionAnswer[]>;
}

export interface ToolPlanner {
  /** Function calling: the model calls one or more of the given tools. Nothing is executed here. */
  callTools(request: ToolCallRequest): Promise<FunctionCall[]>;
}

export interface TextWriter {
  /** Streaming text. Calls onDelta for each text fragment and resolves with the full text. */
  streamText(request: TextStreamRequest): Promise<string>;
}

export interface LlmClient extends Decider, ToolPlanner, TextWriter {}

export class ModelRefusalError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ModelRefusalError';
  }
}
