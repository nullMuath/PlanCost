/**
 * Contract between the UI and any AI provider (mock now, real backend later).
 * The AI only proposes inputs and explains outputs. It never computes results:
 * every number shown comes from src/engine.
 */
import type { CocomoMode, FpType, Rating, DelphiTask } from '../engine';

export interface Suggestion<T> {
  value: T;
  /** Why the AI suggests this value. */
  reason: string;
  /** The sentence from the requirements behind the suggestion (if any). */
  evidence?: string;
}

export interface SizingSuggestion {
  counts: Record<FpType, Suggestion<number>>;
  sumFi: Suggestion<number>;
  mode: Suggestion<CocomoMode>;
  language: Suggestion<string>;
  drivers: Record<string, Suggestion<Rating>>;
  rate: Suggestion<number>;
  deadline: Suggestion<number>;
  /** Things the AI could not decide and wants the team to answer. */
  clarifyingQuestions: string[];
}

export interface DelphiPersona {
  name: string;
  role: string;
  /** Typical lean of this persona's estimates, e.g. +0.25 = 25% higher. */
  bias: number;
}

/** Numbers the assistant may talk about. Always computed by the engine. */
export interface ExplainContext {
  [key: string]: number | string;
}

export interface AiProvider {
  /** Suggest sizing inputs from free requirements text. */
  suggestSizing(requirements: string): Promise<SizingSuggestion>;
  /** Initial, independent task estimates (hours) from a panel of personas. */
  delphiPanel(projectName: string, baseHours: number): { personas: DelphiPersona[]; tasks: DelphiTask[] };
  /** Plain-language explanation of a chart or result. */
  explain(topic: string, context: ExplainContext): string;
}
