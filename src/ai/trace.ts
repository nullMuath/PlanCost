/** How an answer was produced, reported by the server so people can check it. */
export interface AiTrace {
  /** The model that answered, as reported by the API. */
  model: string;
  inputTokens: number;
  outputTokens: number;
  /** Requests made to the model for this answer. */
  requests: number;
  /** Each time the model used the calculation engine: the tool, and the inputs that passed the checks. */
  engineCalls: { tool: string; input: unknown }[];
}
