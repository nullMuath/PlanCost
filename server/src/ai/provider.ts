import type { AiTrace } from '../../../src/ai/trace.ts';
import { claude, claudeConfigured } from './claude.ts';
import { gemini, geminiConfigured } from './gemini.ts';

export interface ToolSpec {
  name: string;
  description: string;
  /** JSON Schema of the input. Inputs are checked again by the code that runs the tool. */
  parameters: object;
}

export interface ChatRequest {
  system: string;
  turns: { role: 'user' | 'assistant'; text: string }[];
  tools: ToolSpec[];
  /** Runs a tool the model asked for and returns what the model gets back. */
  runTool: (name: string, input: unknown) => { ok: boolean; output: unknown };
  onText: (text: string) => void;
  signal: AbortSignal;
}

/** What the routes need from an AI model. */
export interface Provider {
  name: string;
  company: string;
  /** One request whose answer must follow the JSON schema. */
  structured(system: string, schema: object, content: string, signal: AbortSignal): Promise<{ raw: unknown; trace: AiTrace }>;
  /** A conversation turn. The model may call tools several times before it answers. */
  chat(request: ChatRequest): Promise<AiTrace>;
}

/** The model to use: Gemini when its key is set, otherwise Claude, otherwise none. */
export function provider(): Provider | null {
  if (geminiConfigured()) return gemini;
  if (claudeConfigured()) return claude;
  return null;
}
